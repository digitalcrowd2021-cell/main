import crypto from 'node:crypto';
import { config } from '../config.js';
import { execute, query, queryOne, transaction } from '../db.js';
import { badRequest, forbidden, notFound } from '../lib/http.js';
import { newId } from '../lib/util.js';
import { getEffectiveSettings, maskAccountNumber } from './fund-transfers.js';
import { writeAudit } from './core.js';

const QR_PREFIX = 'UNITYPAY:v1:';

function signQrToken(qrToken) {
  return crypto
    .createHmac('sha256', config.jwt.memberSecret)
    .update(`unity-qr:${qrToken}`)
    .digest('hex')
    .slice(0, 16);
}

export function buildQrPayload(qrToken) {
  return `${QR_PREFIX}${qrToken}:${signQrToken(qrToken)}`;
}

export function parseAndVerifyQrPayload(rawPayload) {
  const str = String(rawPayload || '').trim();
  if (!str.startsWith(QR_PREFIX)) {
    throw badRequest('Invalid QR code: this is not a Unity Credit payment QR');
  }
  const rest = str.slice(QR_PREFIX.length);
  const parts = rest.split(':');
  if (parts.length !== 2) {
    throw badRequest('Invalid or corrupted Unity Credit QR payload');
  }
  const [qrToken, sig] = parts;
  if (!/^[a-f0-9]{32,64}$/i.test(qrToken) || !/^[a-f0-9]{16}$/i.test(sig)) {
    throw badRequest('Unsupported Unity Credit QR format');
  }
  const expected = signQrToken(qrToken);
  const a = Buffer.from(sig, 'hex');
  const b = Buffer.from(expected, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw badRequest('QR code signature verification failed');
  }
  return qrToken;
}

export async function getMemberQrCodes(societyId, memberId) {
  const settings = await getEffectiveSettings(null, societyId, memberId);
  const accounts = await query(
    `SELECT sa.id, sa.account_number, sa.status, sa.balance, m.full_name, m.member_number
       FROM savings_accounts sa
       JOIN members m ON m.id = sa.member_id
      WHERE sa.member_id = ? AND sa.status = 'active'
      ORDER BY sa.opened_date ASC`,
    [memberId],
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

    if (!qrRow && settings.qr_generation_enabled !== 0) {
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
  if (settings.qr_transfer_enabled === 0) {
    throw forbidden('QR Code Fund Transfers are currently disabled by the society administrator');
  }
  if (fromGallery && settings.qr_gallery_scan_enabled === 0) {
    throw forbidden('Scanning QR codes from gallery images is currently disabled');
  }

  const qrToken = parseAndVerifyQrPayload(rawPayload);
  const row = await queryOne(
    `SELECT qr.id AS qr_id, qr.is_active, qr.revoked_at,
            sa.id AS account_id, sa.account_number, sa.status AS account_status,
            m.id AS member_id, m.full_name, m.member_number, m.status AS member_status, m.deleted_at
       FROM member_qr_codes qr
       JOIN savings_accounts sa ON sa.id = qr.savings_account_id
       JOIN members m ON m.id = qr.member_id
      WHERE qr.qr_token = ? AND qr.society_id = ?
      LIMIT 1`,
    [qrToken, societyId],
  );

  if (!row) throw notFound('QR code is not registered or belongs to another society');
  if (!row.is_active || row.revoked_at) {
    throw badRequest('This QR code has been revoked or deactivated. Please ask the receiver for their latest QR.');
  }
  if (row.deleted_at || row.member_status !== 'active') {
    throw badRequest('Receiver member account is not active');
  }
  if (row.account_status !== 'active') {
    throw badRequest('Receiver savings account is not active');
  }
  if (row.member_id === senderMemberId) {
    throw badRequest('Cannot transfer funds to your own account');
  }

  return {
    qr_token_id: row.qr_id,
    member_id: row.member_id,
    account_id: row.account_id,
    full_name: row.full_name,
    member_number: row.member_number,
    masked_account_number: maskAccountNumber(row.account_number),
  };
}
