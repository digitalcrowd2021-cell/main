import crypto from 'node:crypto';
import { buildVerificationUrl } from './id-cards.js';
import { buildQrPayload, lookupQrTarget } from './qr-target.js';
export { buildQrPayload, parseAndVerifyQrPayload } from './qr-target.js';
import { execute, query, queryOne, transaction } from '../db.js';
import { badRequest, forbidden, notFound } from '../lib/http.js';
import { newId } from '../lib/util.js';
import { getEffectiveSettings, maskAccountNumber } from './fund-transfers.js';
import { writeAudit } from './core.js';

export async function getMemberQrCodes(societyId, memberId) {
  const card = await queryOne(
    "SELECT qr_token FROM member_id_cards WHERE society_id = ? AND member_id = ? AND status = 'active' AND revoked_at IS NULL",
    [societyId, memberId],
  );
  const settings = await getEffectiveSettings(null, societyId, memberId);
  const accounts = await query(
    `SELECT sa.id, sa.account_number, sa.status, sa.balance, m.full_name, m.member_number
       FROM savings_accounts sa
       JOIN members m ON m.id = sa.member_id
      WHERE sa.member_id = ? AND m.society_id = ? AND sa.status = 'active'
      ORDER BY sa.opened_date ASC`,
    [memberId, societyId],
  );

  const items = [];
  for (const acc of accounts) {
    let qrRow = await queryOne(
      `SELECT id, qr_token, is_active, created_at
         FROM member_qr_codes
        WHERE savings_account_id = ? AND member_id = ? AND is_active = 1
        ORDER BY created_at DESC LIMIT 1`,
      [acc.id, memberId],
    );

    if (!card && !qrRow && settings.qr_generation_enabled !== 0) {
      const id = newId();
      const qrToken = crypto.randomBytes(24).toString('hex');
      await execute(
        `INSERT INTO member_qr_codes (id, society_id, member_id, savings_account_id, qr_token, is_active)
         VALUES (?, ?, ?, ?, ?, 1)`,
        [id, societyId, memberId, acc.id, qrToken],
      );
      qrRow = { id, qr_token: qrToken, is_active: 1, created_at: new Date().toISOString() };
    }

    items.push({
      savings_account_id: acc.id,
      account_number: acc.account_number,
      masked_account_number: maskAccountNumber(acc.account_number),
      member_name: acc.full_name,
      member_number: acc.member_number,
      qr_id: qrRow?.id ?? null,
      qr_payload: qrRow ? buildQrPayload(qrRow.qr_token) : null,
      is_active: !!qrRow?.is_active,
      created_at: qrRow?.created_at ?? null,
    });
  }

  return {
    qr_transfer_enabled: settings.qr_transfer_enabled !== 0,
    qr_generation_enabled: settings.qr_generation_enabled !== 0,
    qr_gallery_scan_enabled: settings.qr_gallery_scan_enabled !== 0,
    member_qr: card ? buildVerificationUrl(card.qr_token) : null,
    accounts: items,
  };
}

export async function regenerateMemberQrCode(societyId, member, savingsAccountId, ip = null) {
  const settings = await getEffectiveSettings(null, societyId, member.id);
  if (settings.qr_generation_enabled === 0) {
    throw forbidden('QR code generation is currently disabled by the society administrator');
  }

  return await transaction(async (tx) => {
    const acc = await tx.queryOne(
      `SELECT id, account_number, status FROM savings_accounts WHERE id = ? AND member_id = ? LIMIT 1`,
      [savingsAccountId, member.id],
    );
    if (!acc) throw notFound('Savings account not found');
    if (acc.status !== 'active') throw badRequest('Only active savings accounts can generate a QR code');

    await tx.execute(
      `UPDATE member_qr_codes SET is_active = 0, revoked_at = NOW(6)
        WHERE savings_account_id = ? AND member_id = ? AND is_active = 1`,
      [acc.id, member.id],
    );

    const id = newId();
    const qrToken = crypto.randomBytes(24).toString('hex');
    await tx.execute(
      `INSERT INTO member_qr_codes (id, society_id, member_id, savings_account_id, qr_token, is_active)
       VALUES (?, ?, ?, ?, ?, 1)`,
      [id, societyId, member.id, acc.id, qrToken],
    );

    await writeAudit(tx, { id: null, full_name: member.full_name }, {
      action: 'qr_regenerate',
      module: 'fund_transfer',
      recordId: id,
      description: `Member ${member.member_number} regenerated payment QR for ${maskAccountNumber(acc.account_number)}`,
      ip,
    });

    return {
      qr_id: id,
      savings_account_id: acc.id,
      masked_account_number: maskAccountNumber(acc.account_number),
      member_name: member.full_name,
      qr_payload: buildQrPayload(qrToken),
    };
  });
}

export async function revokeMemberQrCode(societyId, member, savingsAccountId, ip = null) {
  return await transaction(async (tx) => {
    const acc = await tx.queryOne(
      `SELECT id, account_number FROM savings_accounts WHERE id = ? AND member_id = ? LIMIT 1`,
      [savingsAccountId, member.id],
    );
    if (!acc) throw notFound('Savings account not found');

    await tx.execute(
      `UPDATE member_qr_codes SET is_active = 0, revoked_at = NOW(6)
        WHERE savings_account_id = ? AND member_id = ? AND is_active = 1`,
      [acc.id, member.id],
    );

    await writeAudit(tx, { id: null, full_name: member.full_name }, {
      action: 'qr_revoke',
      module: 'fund_transfer',
      recordId: acc.id,
      description: `Member ${member.member_number} revoked payment QR for ${maskAccountNumber(acc.account_number)}`,
      ip,
    });

    return { ok: true };
  });
}

export async function resolveUnityQrPayload(societyId, senderMemberId, rawPayload, { fromGallery = false } = {}) {
  const settings = await getEffectiveSettings(null, societyId, senderMemberId);
  const rows = await lookupQrTarget({ societyId, senderMemberId, rawPayload, fromGallery, settings });
  const accounts = rows.map((r) => ({
    account_id: r.account_id,
    masked_account_number: maskAccountNumber(r.account_number),
  }));
  return {
    qr_token_id: rows[0].qr_id,
    member_id: rows[0].member_id,
    full_name: rows[0].full_name,
    ...accounts[0],
    accounts,
  };
}
