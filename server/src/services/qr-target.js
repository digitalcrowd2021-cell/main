import crypto from 'node:crypto';
import { config } from '../config.js';
import { badRequest, forbidden, notFound } from '../lib/http.js';
import { query } from '../db.js';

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

// Accept only our printed verification URLs or the original opaque card token.
// Never follow a scanned URL or derive trust from request Host headers.
function cardToken(payload) {
  if (/^[A-Za-z0-9_-]{24,128}$/.test(payload)) return payload;
  const bases = ['https://unitycredit.in', 'https://www.unitycredit.in', process.env.PUBLIC_APP_URL];
  for (const base of bases) {
    if (!base) continue;
    const prefix = base.trim().replace(/\/+$/, '') + '/verify/member/';
    if (!payload.startsWith(prefix)) continue;
    const match = /^([A-Za-z0-9_-]{24,128})\/?$/.exec(payload.slice(prefix.length));
    if (match) return match[1];
  }
  throw badRequest('Scan a valid Unity Credit member QR code');
}

export async function lookupQrTarget({ societyId, senderMemberId, rawPayload, fromGallery, settings, tx }) {
  if (!settings.is_enabled || settings.is_member_suspended || settings.qr_transfer_enabled === 0) {
    throw forbidden('QR transfers are disabled');
  }
  if (fromGallery && settings.qr_gallery_scan_enabled === 0) {
    throw forbidden('Scanning QR codes from gallery images is currently disabled');
  }
  const payload = String(rawPayload ?? '').trim();
  const legacy = payload.startsWith(QR_PREFIX);
  const token = legacy ? parseAndVerifyQrPayload(payload) : cardToken(payload);
  const sql = `SELECT qr.id AS qr_id, m.id AS member_id, m.full_name,
                      sa.id AS account_id, sa.account_number
    FROM ${legacy ? 'member_qr_codes' : 'member_id_cards'} qr
    JOIN members m ON m.id = qr.member_id AND m.society_id = qr.society_id
    JOIN savings_accounts sa ON sa.member_id = m.id AND sa.status = 'active'
      ${legacy ? 'AND sa.id = qr.savings_account_id' : ''}
    WHERE qr.qr_token = BINARY ? AND qr.society_id = ?
      AND ${legacy ? 'qr.is_active = 1' : "qr.status = 'active'"} AND qr.revoked_at IS NULL
      AND m.status = 'active' AND m.deleted_at IS NULL
    ORDER BY sa.opened_date, sa.id ${tx ? 'FOR UPDATE' : ''}`;
  const rows = await (tx ? tx.query(sql, [token, societyId]) : query(sql, [token, societyId]));
  if (!rows.length) throw notFound('Invalid or revoked QR code, or no eligible savings account');
  if (rows[0].member_id === senderMemberId) throw badRequest('Self-transfer is not allowed');
  return rows;
}

export async function checkQrSelection(context, qr, receiverMemberId, receiverAccountId) {
  if (!qr?.payload || !qr.id) throw badRequest('Scan the member QR code again');
  const rows = await lookupQrTarget({ ...context, rawPayload: qr.payload, fromGallery: qr.fromGallery });
  if (
    !rows.some((r) => r.qr_id === qr.id && r.member_id === receiverMemberId && r.account_id === receiverAccountId)
  ) {
    throw badRequest('The selected recipient or account does not match the scanned QR code');
  }
}
