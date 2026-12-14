import crypto from 'node:crypto';
import QRCode from 'qrcode';
import { query, queryOne } from '../db.js';
import { badRequest, forbidden, notFound } from '../lib/http.js';
import { newId } from '../lib/util.js';
import { writeAudit } from './core.js';
import { readMemberPhoto, readMemberSignature } from '../lib/member-photos.js';

const TOKEN_RE = /^[A-Za-z0-9_-]{24,128}$/;

export function generateSecureQrToken() {
  return crypto.randomBytes(32).toString('base64url');
}

export function resolvePublicOrigin(req) {
  const configured = (process.env.PUBLIC_APP_URL || '').trim().replace(/\/+$/, '');
  if (configured) return configured;
  if (process.env.NODE_ENV === 'production') return 'https://unitycredit.in';
  const proto = req?.headers?.['x-forwarded-proto'] || req?.protocol || 'https';
  const host = req?.headers?.['x-forwarded-host'] || req?.headers?.host;
  if (host) return `${proto}://${host}`;
  return 'https://unitycredit.in';
}

export function buildVerificationUrl(token, origin) {
  const base = (origin || process.env.PUBLIC_APP_URL || 'https://unitycredit.in').replace(/\/+$/, '');
  return `${base}/verify/member/${encodeURIComponent(token)}`;
}

export function maskTail(value, keep = 4) {
  if (!value) return null;
  const s = String(value);
  return s.length <= keep ? '*'.repeat(s.length) : `${'*'.repeat(s.length - keep)}${s.slice(-keep)}`;
}

export function maskMemberNumber(memberNumber) {
  if (!memberNumber) return 'MEM-******';
  const s = String(memberNumber);
  if (s.length <= 4) return '*'.repeat(s.length);
  const dash = s.indexOf('-');
  if (dash > 0 && s.length - dash > 3) {
    return `${s.slice(0, dash + 1)}****${s.slice(-2)}`;
  }
  return `${s.slice(0, 3)}****${s.slice(-2)}`;
}

export function calculateAge(dob) {
  if (!dob) return null;
  const d = new Date(dob);
  if (Number.isNaN(d.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) {
    age--;
  }
  return age >= 0 && age <= 130 ? age : null;
}

/**
 * Idempotent, concurrency-safe ID card creation.
 * If the member already has an active ID card, returns it without creating a duplicate.
 */
export async function ensureMemberIdCard(tx, actor, memberId, { ip = null } = {}) {
  const member = await tx.queryOne(
    'SELECT id, society_id, member_number, status FROM members WHERE id = ? AND deleted_at IS NULL FOR UPDATE',
    [memberId],
  );
  if (!member) throw notFound('Member not found');

  const existing = await tx.queryOne(
    `SELECT * FROM member_id_cards WHERE member_id = ? AND status = 'active' LIMIT 1 FOR UPDATE`,
    [memberId],
  );
  if (existing) {
    return { card: existing, created: false };
  }

  const versionRow = await tx.queryOne(
    'SELECT COALESCE(MAX(card_version), 0) AS max_ver FROM member_id_cards WHERE member_id = ?',
    [memberId],
  );
  const nextVersion = Number(versionRow?.max_ver ?? 0) + 1;
  const cardId = newId();
  const qrToken = generateSecureQrToken();

  await tx.execute(
    `INSERT INTO member_id_cards (id, society_id, member_id, card_number, qr_token, status, card_version, generated_by, updated_by)
     VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?)`,
    [cardId, member.society_id, member.id, member.member_number, qrToken, nextVersion, actor?.id ?? null, actor?.id ?? null],
  );

  await writeAudit(tx, actor, {
    action: 'generate_id_card',
    module: 'members',
    recordId: member.id,
    description: `Generated membership ID card ${member.member_number} (v${nextVersion})`,
    newValue: { card_id: cardId, card_number: member.member_number, card_version: nextVersion },
    ip,
  });

  const created = await tx.queryOne('SELECT * FROM member_id_cards WHERE id = ?', [cardId]);
  return { card: created, created: true };
}

/**
 * Regenerate a member's ID card.
 * - Normal regeneration (rotateQr = false): preserves the existing valid QR token and bumps card_version.
 * - Lost/compromised replacement (rotateQr = true): revokes the old QR token and issues a new one.
 */
export async function regenerateMemberIdCard(
  tx,
  actor,
  memberId,
  { rotateQr = false, reason = '', ip = null } = {},
) {
  const member = await tx.queryOne(
    'SELECT id, society_id, member_number, status FROM members WHERE id = ? AND deleted_at IS NULL FOR UPDATE',
    [memberId],
  );
  if (!member) throw notFound('Member not found');

  const existing = await tx.queryOne(
    `SELECT * FROM member_id_cards WHERE member_id = ? AND status = 'active' LIMIT 1 FOR UPDATE`,
    [memberId],
  );

  if (!existing) {
    return ensureMemberIdCard(tx, actor, memberId, { ip });
  }

  if (rotateQr) {
    const cleanReason = reason?.trim() || 'Card replaced / QR rotated by staff';
    await tx.execute(
      `UPDATE member_id_cards
          SET status = 'revoked', revoked_by = ?, revoked_at = NOW(6), revoked_reason = ?, updated_by = ?
        WHERE id = ?`,
      [actor?.id ?? null, cleanReason, actor?.id ?? null, existing.id],
    );

    await writeAudit(tx, actor, {
      action: 'revoke_id_card_qr',
      module: 'members',
      recordId: member.id,
      description: `Revoked QR token for ${member.member_number}: ${cleanReason}`,
      oldValue: { card_id: existing.id, card_version: existing.card_version },
      ip,
    });

    const nextVersion = Number(existing.card_version) + 1;
    const newCardId = newId();
    const newToken = generateSecureQrToken();

    await tx.execute(
      `INSERT INTO member_id_cards (id, society_id, member_id, card_number, qr_token, status, card_version, generated_by, updated_by)
       VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?)`,
      [newCardId, member.society_id, member.id, member.member_number, newToken, nextVersion, actor?.id ?? null, actor?.id ?? null],
    );

    await writeAudit(tx, actor, {
      action: 'regenerate_id_card',
      module: 'members',
      recordId: member.id,
      description: `Regenerated ID card with new QR token for ${member.member_number} (v${nextVersion})`,
      newValue: { card_id: newCardId, card_version: nextVersion, rotated_qr: true },
      ip,
    });

    const updated = await tx.queryOne('SELECT * FROM member_id_cards WHERE id = ?', [newCardId]);
    return { card: updated, created: true, rotatedQr: true };
  }

  const nextVersion = Number(existing.card_version) + 1;
  await tx.execute(
    `UPDATE member_id_cards
        SET card_number = ?, card_version = ?, updated_by = ?, updated_at = NOW(6)
      WHERE id = ?`,
    [member.member_number, nextVersion, actor?.id ?? null, existing.id],
  );

  await writeAudit(tx, actor, {
    action: 'regenerate_id_card',
    module: 'members',
    recordId: member.id,
    description: `Regenerated ID card for ${member.member_number} (v${nextVersion}, QR preserved)`,
    newValue: { card_id: existing.id, card_version: nextVersion, rotated_qr: false },
    ip,
  });

  const updated = await tx.queryOne('SELECT * FROM member_id_cards WHERE id = ?', [existing.id]);
  return { card: updated, created: false, rotatedQr: false };
}

export async function revokeMemberQrToken(tx, actor, memberId, reason, ip = null) {
  const existing = await tx.queryOne(
    `SELECT c.*, m.member_number FROM member_id_cards c
       JOIN members m ON m.id = c.member_id
      WHERE c.member_id = ? AND c.status = 'active' LIMIT 1 FOR UPDATE`,
    [memberId],
  );
  if (!existing) throw notFound('No active ID card found for this member');

  const cleanReason = (reason || '').trim() || 'Revoked by authorized staff';
  await tx.execute(
    `UPDATE member_id_cards
        SET status = 'revoked', revoked_by = ?, revoked_at = NOW(6), revoked_reason = ?, updated_by = ?
      WHERE id = ?`,
    [actor?.id ?? null, cleanReason, actor?.id ?? null, existing.id],
  );

  await writeAudit(tx, actor, {
    action: 'revoke_id_card_qr',
    module: 'members',
    recordId: memberId,
    description: `Revoked ID card QR for ${existing.member_number}: ${cleanReason}`,
    oldValue: { card_id: existing.id, card_version: existing.card_version },
    ip,
  });

  return tx.queryOne('SELECT * FROM member_id_cards WHERE id = ?', [existing.id]);
}

/**
 * Fetches live member + card details + photo/signature/QR data URLs for preview, PDF & printing.
 * Strictly excludes financial, savings, deposit, loan, fee, and ledger fields.
 */
export async function buildIdCardPayload(memberId, { origin } = {}) {
  const member = await queryOne(
    `SELECT m.id, m.society_id, m.branch_id, m.member_number, m.full_name, m.guardian_name,
            m.date_of_birth, m.gender, m.joined_date, m.status, m.photo_url, m.signature_url,
            b.name AS branch_name, b.code AS branch_code,
            s.name AS society_name, s.registration_number AS society_reg_no,
            s.address AS society_address, s.city AS society_city, s.state AS society_state,
            s.pincode AS society_pincode, s.contact_number AS society_contact
       FROM members m
       LEFT JOIN branches b ON b.id = m.branch_id
       LEFT JOIN societies s ON s.id = m.society_id
      WHERE m.id = ? AND m.deleted_at IS NULL`,
    [memberId],
  );
  if (!member) throw notFound('Member not found');

  const card = await queryOne(
    `SELECT id, card_number, qr_token, status, card_version, generated_at, updated_at, revoked_at, revoked_reason
       FROM member_id_cards
      WHERE member_id = ? AND status = 'active'
      ORDER BY generated_at DESC
      LIMIT 1`,
    [memberId],
  );

  const lastRevoked = !card
    ? await queryOne(
        `SELECT id, status, card_version, generated_at, updated_at, revoked_at, revoked_reason
           FROM member_id_cards
          WHERE member_id = ?
          ORDER BY updated_at DESC
          LIMIT 1`,
        [memberId],
      )
    : null;

  const [photoDataUrl, signatureDataUrl] = await Promise.all([
    readMemberPhoto(member.photo_url),
    readMemberSignature(member.signature_url),
  ]);

  let qrDataUrl = null;
  let verificationUrl = null;
  if (card) {
    verificationUrl = buildVerificationUrl(card.qr_token, origin);
    qrDataUrl = await QRCode.toDataURL(verificationUrl, {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 360,
      color: { dark: '#0F1E4A', light: '#FFFFFF' },
    });
  }

  return {
    generated: Boolean(card),
    card: card
      ? {
          id: card.id,
          card_number: card.card_number,
          qr_token: card.qr_token,
          status: card.status,
          card_version: card.card_version,
          generated_at: card.generated_at,
          updated_at: card.updated_at,
          verification_url: verificationUrl,
          qr_data_url: qrDataUrl,
        }
      : null,
    last_revoked: lastRevoked
      ? {
          id: lastRevoked.id,
          status: lastRevoked.status,
          revoked_at: lastRevoked.revoked_at,
          revoked_reason: lastRevoked.revoked_reason,
        }
      : null,
    member: {
      id: member.id,
      member_number: member.member_number,
      full_name: member.full_name,
      joined_date: member.joined_date,
      status: member.status,
      branch_name: member.branch_name || 'Main Branch',
      branch_code: member.branch_code || null,
      photo_data_url: photoDataUrl,
      signature_data_url: signatureDataUrl,
    },
    society: {
      name: member.society_name || 'UNITY MUTUALLY AIDED THRIFT & CREDIT CO-OPERATIVE SOCIETY LTD.',
      registration_number: member.society_reg_no || null,
      address: [member.society_address, member.society_city, member.society_state, member.society_pincode]
        .filter(Boolean)
        .join(', '),
      contact_number: member.society_contact || null,
      website: 'www.unitycredit.in',
    },
  };
}

/**
 * Live QR verification with strict 3-level access control:
 * 1. Public (no auth): only Unity logo, basic status, masked ID, staff login CTA.
 * 2. Member (own card only): permitted personal & membership profile; blocks other members' cards.
 * 3. Authorized Staff: complete permitted personal, contact, KYC (masked by default), membership & nominee profile.
 * Strictly excludes all financial, account, loan, deposit, fee, share, transaction, document & ledger fields.
 */
export async function verifyMemberByQrToken(
  token,
  { staffUser = null, memberUser = null, canRevealKyc = false, revealKyc = false, ip = null } = {},
) {
  if (!token || !TOKEN_RE.test(token)) {
    throw badRequest('Invalid QR verification token format');
  }

  const card = await queryOne(
    `SELECT id, society_id, member_id, card_number, status, card_version, generated_at, updated_at, revoked_at, revoked_reason
       FROM member_id_cards
      WHERE qr_token = ?
      LIMIT 1`,
    [token],
  );

  if (!card) {
    return {
      valid: false,
      status: 'invalid',
      message: 'This QR code is not recognized by Unity Credit.',
      website: 'www.unitycredit.in',
    };
  }

  if (card.status === 'revoked') {
    return {
      valid: false,
      status: 'revoked',
      revoked_at: card.revoked_at,
      message: 'This Membership ID Card QR code has been revoked and is no longer valid.',
      website: 'www.unitycredit.in',
    };
  }

  const member = await queryOne(
    `SELECT m.id, m.society_id, m.branch_id, m.member_number, m.full_name, m.guardian_name,
            m.date_of_birth, m.gender, m.mobile, m.email, m.address, m.city, m.district, m.state,
            m.pincode, m.occupation, m.status, m.joined_date, m.created_at, m.photo_url, m.signature_url,
            b.name AS branch_name, b.code AS branch_code,
            s.name AS society_name, s.registration_number AS society_reg_no
       FROM members m
       LEFT JOIN branches b ON b.id = m.branch_id
       LEFT JOIN societies s ON s.id = m.society_id
      WHERE m.id = ? AND m.deleted_at IS NULL`,
    [card.member_id],
  );

  if (!member) {
    return {
      valid: false,
      status: 'missing_member',
      message: 'Associated member record is inactive or unavailable.',
      website: 'www.unitycredit.in',
    };
  }

  // Public (unauthenticated) verification: zero PII exposure
  if (!staffUser && !memberUser) {
    return {
      valid: true,
      access_level: 'public',
      status: 'active',
      society_name: member.society_name || 'UNITY MUTUALLY AIDED THRIFT & CREDIT CO-OPERATIVE SOCIETY LTD.',
      website: 'www.unitycredit.in',
      masked_member_id: maskMemberNumber(member.member_number),
      membership_status: member.status,
      card_status: card.status,
      card_version: card.card_version,
      verified_at: new Date().toISOString(),
    };
  }

  // Member self-verification only (IDOR protection)
  if (!staffUser && memberUser) {
    if (memberUser.id !== member.id) {
      await query(
        `INSERT INTO audit_logs (id, user_id, user_name, action, module, record_id, description, ip_address)
         VALUES (?, ?, ?, 'unauthorized_qr_access', 'members', ?, ?, ?)`,
        [newId(), memberUser.id, memberUser.full_name || memberUser.member_number, member.id, 'Member attempted to verify another member QR token', ip],
      ).catch(() => {});
      throw forbidden('You are only authorized to verify your own membership ID card.');
    }
  }

  // Staff scope check (non-super_admin must belong to same society)
  if (staffUser && staffUser.society_id && member.society_id !== staffUser.society_id) {
    throw forbidden('Cross-society verification is not permitted.');
  }

  const [kyc, nominees, photoDataUrl, signatureDataUrl] = await Promise.all([
    queryOne(
      'SELECT aadhaar_number, pan_number, voter_id, other_id_type, other_id_number, kyc_status, verified_at FROM member_kyc WHERE member_id = ? LIMIT 1',
      [member.id],
    ),
    query(
      'SELECT id, full_name, relationship, date_of_birth, address, mobile, share_percent FROM member_nominees WHERE member_id = ? ORDER BY created_at',
      [member.id],
    ),
    readMemberPhoto(member.photo_url),
    readMemberSignature(member.signature_url),
  ]);

  if (staffUser) {
    await query(
      `INSERT INTO audit_logs (id, user_id, user_name, action, module, record_id, description, ip_address)
       VALUES (?, ?, ?, 'verify_qr_member', 'members', ?, ?, ?)`,
      [
        newId(),
        staffUser.id,
        staffUser.full_name || staffUser.username || 'Staff',
        member.id,
        `Verified member ${member.member_number} via QR code`,
        ip,
      ],
    ).catch(() => {});
  }

  const shouldReveal = Boolean(staffUser && canRevealKyc && revealKyc);
  const fullAddress = [member.address, member.city, member.district, member.state, member.pincode]
    .filter(Boolean)
    .join(', ');

  return {
    valid: true,
    access_level: staffUser ? 'staff' : 'member',
    status: 'active',
    verified_at: new Date().toISOString(),
    society: {
      name: member.society_name || 'UNITY MUTUALLY AIDED THRIFT & CREDIT CO-OPERATIVE SOCIETY LTD.',
      registration_number: member.society_reg_no || null,
      website: 'www.unitycredit.in',
    },
    card: {
      id: card.id,
      card_number: card.card_number,
      status: card.status,
      card_version: card.card_version,
      generated_at: card.generated_at,
      updated_at: card.updated_at,
    },
    identity: {
      id: member.id,
      member_number: member.member_number,
      full_name: member.full_name,
      guardian_name: member.guardian_name || null,
      date_of_birth: member.date_of_birth || null,
      age: calculateAge(member.date_of_birth),
      gender: member.gender || null,
      photo_data_url: photoDataUrl,
      signature_data_url: signatureDataUrl,
    },
    contact: {
      mobile: member.mobile || null,
      email: member.email || null,
      residential_address: fullAddress || null,
      address: member.address || null,
      city: member.city || null,
      district: member.district || null,
      state: member.state || null,
      pincode: member.pincode || null,
    },
    kyc: kyc
      ? {
          occupation: member.occupation || null,
          aadhaar_number: shouldReveal ? kyc.aadhaar_number : maskTail(kyc.aadhaar_number),
          pan_number: shouldReveal ? kyc.pan_number : maskTail(kyc.pan_number),
          aadhaar_masked: !shouldReveal,
          pan_masked: !shouldReveal,
          can_reveal_kyc: Boolean(staffUser && canRevealKyc),
          voter_id: kyc.voter_id || null,
          other_id_type: kyc.other_id_type || null,
          other_id_number: kyc.other_id_number ? maskTail(kyc.other_id_number) : null,
          kyc_status: kyc.kyc_status || 'pending',
          verified_at: kyc.verified_at || null,
        }
      : {
          occupation: member.occupation || null,
          aadhaar_number: null,
          pan_number: null,
          kyc_status: 'pending',
        },
    membership: {
      member_number: member.member_number,
      registration_date: member.created_at || member.joined_date,
      joined_date: member.joined_date,
      branch_name: member.branch_name || 'Main Branch',
      branch_code: member.branch_code || null,
      status: member.status,
    },
    nominees: (nominees || []).map((n) => ({
      id: n.id,
      full_name: n.full_name,
      relationship: n.relationship,
      date_of_birth: n.date_of_birth || null,
      address: n.address || null,
      mobile: n.mobile || null,
      share_percent: n.share_percent != null ? Number(n.share_percent) : null,
    })),
  };
}
