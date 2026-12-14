import crypto from 'node:crypto';
import { execute, queryOne, transaction } from '../db.js';
import { unauthorized } from './http.js';
import { clientIp, newId } from './util.js';

export const STAFF_REFRESH_COOKIE = 'cs_staff_rt';
export const MEMBER_REFRESH_COOKIE = 'cs_member_rt';
const REFRESH_TTL_DAYS = Math.max(1, Number(process.env.REFRESH_TOKEN_DAYS || 7));

export function hashRefreshToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

export function parseCookies(req) {
  const header = req.headers?.cookie || '';
  const out = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

export function extractRefreshToken(req, cookieName) {
  const cookies = parseCookies(req);
  if (cookies[cookieName]) return cookies[cookieName];
  if (typeof req.body?.refreshToken === 'string' && req.body.refreshToken.trim()) {
    return req.body.refreshToken.trim();
  }
  return null;
}

function isHttpsRequest(req) {
  return Boolean(req.secure || req.headers['x-forwarded-proto'] === 'https');
}

export function setRefreshCookie(req, res, cookieName, rawToken) {
  const maxAgeSec = REFRESH_TTL_DAYS * 24 * 60 * 60;
  const parts = [
    `${cookieName}=${encodeURIComponent(rawToken)}`,
    'Path=/api',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSec}`,
  ];
  if (isHttpsRequest(req)) parts.push('Secure');
  res.append('Set-Cookie', parts.join('; '));
}

export function clearRefreshCookie(req, res, cookieName) {
  const parts = [
    `${cookieName}=`,
    'Path=/api',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
  ];
  if (isHttpsRequest(req)) parts.push('Secure');
  res.append('Set-Cookie', parts.join('; '));
}

export async function issueRefreshToken(req, res, { subjectType, subjectId, familyId = null }) {
  const rawToken = crypto.randomBytes(48).toString('base64url');
  const tokenHash = hashRefreshToken(rawToken);
  const fam = familyId || newId();
  const expiresAt = new Date(Date.now() + REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000);

  await execute(
    `INSERT INTO refresh_tokens (id, token_hash, family_id, subject_type, subject_id, expires_at, ip_address, user_agent)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      newId(),
      tokenHash,
      fam,
      subjectType,
      subjectId,
      expiresAt,
      clientIp(req),
      String(req.headers['user-agent'] || '').slice(0, 250),
    ],
  );

  const cookieName = subjectType === 'member' ? MEMBER_REFRESH_COOKIE : STAFF_REFRESH_COOKIE;
  setRefreshCookie(req, res, cookieName, rawToken);
  return { refreshToken: rawToken, familyId: fam };
}

export async function rotateRefreshToken(req, res, { subjectType, rawToken }) {
  if (!rawToken) {
    throw unauthorized('Your session has expired. Please log in again.');
  }
  const tokenHash = hashRefreshToken(rawToken);

  const txResult = await transaction(async (tx) => {
    const row = await tx.queryOne(
      `SELECT * FROM refresh_tokens WHERE token_hash = ? AND subject_type = ? LIMIT 1 FOR UPDATE`,
      [tokenHash, subjectType],
    );

    if (!row) {
      return { status: 'missing' };
    }

    // Replay detection: revoke the whole token family and commit before throwing 401
    if (row.revoked_at) {
      await tx.execute(
        `UPDATE refresh_tokens SET revoked_at = NOW(6) WHERE family_id = ? AND revoked_at IS NULL`,
        [row.family_id],
      );
      return { status: 'replayed' };
    }

    if (new Date(row.expires_at).getTime() <= Date.now()) {
      await tx.execute(`UPDATE refresh_tokens SET revoked_at = NOW(6) WHERE id = ?`, [row.id]);
      return { status: 'expired' };
    }

    const nextRaw = crypto.randomBytes(48).toString('base64url');
    const nextHash = hashRefreshToken(nextRaw);
    const nextExpires = new Date(Date.now() + REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000);

    await tx.execute(
      `UPDATE refresh_tokens SET revoked_at = NOW(6), replaced_by_hash = ? WHERE id = ?`,
      [nextHash, row.id],
    );

    await tx.execute(
      `INSERT INTO refresh_tokens (id, token_hash, family_id, subject_type, subject_id, expires_at, ip_address, user_agent)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        newId(),
        nextHash,
        row.family_id,
        subjectType,
        row.subject_id,
        nextExpires,
        clientIp(req),
        String(req.headers['user-agent'] || '').slice(0, 250),
      ],
    );

    return { status: 'ok', subjectId: row.subject_id, refreshToken: nextRaw };
  });

  if (txResult.status === 'replayed') {
    throw unauthorized('Session revoked. Please log in again.');
  }
  if (txResult.status !== 'ok') {
    throw unauthorized('Your session has expired. Please log in again.');
  }

  const cookieName = subjectType === 'member' ? MEMBER_REFRESH_COOKIE : STAFF_REFRESH_COOKIE;
  setRefreshCookie(req, res, cookieName, txResult.refreshToken);
  return { subjectId: txResult.subjectId, refreshToken: txResult.refreshToken };
}

export async function revokeRefreshToken(req, res, { subjectType, rawToken }) {
  const cookieName = subjectType === 'member' ? MEMBER_REFRESH_COOKIE : STAFF_REFRESH_COOKIE;
  clearRefreshCookie(req, res, cookieName);
  if (!rawToken) return;
  const tokenHash = hashRefreshToken(rawToken);
  const existing = await queryOne(`SELECT family_id FROM refresh_tokens WHERE token_hash = ? AND subject_type = ? LIMIT 1`, [tokenHash, subjectType]);
  if (existing?.family_id) {
    await execute(
      `UPDATE refresh_tokens SET revoked_at = NOW(6) WHERE family_id = ? AND revoked_at IS NULL`,
      [existing.family_id],
    );
  }
}
