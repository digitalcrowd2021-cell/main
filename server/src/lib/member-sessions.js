import crypto from 'node:crypto';
import { config } from '../config.js';
import { queryOne, transaction } from '../db.js';
import { ApiError, badRequest, forbidden } from './http.js';
import { MEMBER_REFRESH_COOKIE, parseCookies, hashRefreshToken } from './refresh-tokens.js';
import { clientIp, newId } from './util.js';

const lifetime = 30 * 24 * 3600_000;
const expired = () => new ApiError(401, 'Session expired or revoked. Sign in again.', { code: 'MEMBER_EXPIRED' });
const mac = (data) => crypto.createHmac('sha256', config.jwt.memberSecret).update(data).digest('base64url');
const cookie = (req) => parseCookies(req)[MEMBER_REFRESH_COOKIE];

export function memberCookieGuard(req, res, next) {
  if (
    !config.corsOrigins.includes(req.get('Origin')) ||
    req.get('X-Unity-Member') !== '1' ||
    !req.is('application/json')
  ) {
    return next(forbidden('Untrusted member request.'));
  }
  next();
}

function setCookie(req, res, value, expires) {
  res.cookie(MEMBER_REFRESH_COOKIE, value, {
    path: '/api',
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production' || req.secure || req.get('x-forwarded-proto') === 'https',
    maxAge: Math.max(0, expires - Date.now()),
  });
}

export function clearMemberCookie(req, res) {
  setCookie(req, res, '', 0);
}

function deviceKey(encoded) {
  try {
    const key = crypto.createPublicKey({ key: Buffer.from(encoded, 'base64'), type: 'spki', format: 'der' });
    if (key.asymmetricKeyType === 'ec' && key.asymmetricKeyDetails.namedCurve === 'prime256v1') return key;
  } catch {
    /* malformed key */
  }
  throw badRequest('Invalid device key.');
}

export function revokeMemberSessions(tx, memberId) {
  return tx.execute(
    "UPDATE refresh_tokens SET revoked_at = NOW(6) WHERE subject_type = 'member' AND subject_id = ? AND revoked_at IS NULL",
    [memberId],
  );
}

function revokeFamily(tx, id) {
  return tx.execute(
    "UPDATE refresh_tokens SET revoked_at = NOW(6) WHERE subject_type = 'member' AND family_id = ? AND revoked_at IS NULL",
    [id],
  );
}

async function revokeCurrent(tx, req) {
  const raw = cookie(req);
  if (!raw) return;
  const row = await tx.queryOne(
    "SELECT family_id FROM refresh_tokens WHERE subject_type = 'member' AND token_hash = ? FOR UPDATE",
    [hashRefreshToken(raw)],
  );
  if (row) await revokeFamily(tx, row.family_id);
  return row?.family_id;
}

export async function logoutMember(req, res) {
  await transaction(async (tx) => {
    const family = await revokeCurrent(tx, req);
    if (family) {
      // Covers explicit logout from the lock screen, including a deferred offline logout.
      await tx.execute(
        'UPDATE member_device_tokens SET is_active = 0, disabled_at = NOW(6) WHERE session_family_id = ? AND is_active = 1',
        [family],
      ).catch((err) => console.error('[push] logout cleanup failed', err.code));
    }
  });
  clearMemberCookie(req, res);
}

async function insert(tx, req, row, raw) {
  await tx.execute(
    `INSERT INTO refresh_tokens (id, token_hash, family_id, subject_type, subject_id, expires_at,
       ip_address, user_agent, device_public_key, session_started_at, last_activity_at)
     VALUES (?, ?, ?, 'member', ?, ?, ?, ?, ?, ?, ?)`,
    [
      newId(),
      hashRefreshToken(raw),
      row.family_id,
      row.subject_id,
      row.expires_at,
      clientIp(req),
      String(req.get('user-agent') || '').slice(0, 250),
      row.device_public_key,
      row.session_started_at,
      new Date(),
    ],
  );
}

export async function startMemberSession(req, res, member, publicKey) {
  deviceKey(publicKey);
  const raw = crypto.randomBytes(48).toString('base64url');
  const row = {
    subject_id: member.id,
    family_id: newId(),
    device_public_key: publicKey,
    session_started_at: new Date(),
    expires_at: new Date(Date.now() + lifetime),
  };
  await transaction(async (tx) => {
    // A reset or deactivation may have raced password verification.
    const result = await tx.execute(
      `UPDATE members SET portal_failed_attempts = 0, portal_locked_until = NULL, last_portal_login_at = NOW(6)
       WHERE id = ? AND mobile = ? AND BINARY password_hash = ? AND status = 'active' AND deleted_at IS NULL
       AND (portal_locked_until IS NULL OR portal_locked_until <= NOW(6))`,
      [member.id, member.mobile, member.password_hash],
    );
    if (!result.affectedRows) throw expired();
    await revokeCurrent(tx, req);
    await insert(tx, req, row, raw);
  });
  setCookie(req, res, raw, row.expires_at);
  return row;
}

// The challenge is bound to the cookie and its rotation state. No raw refresh
// credential or cookie hash is sent to JavaScript.
function challengeMac(row, prefix) {
  return mac(`challenge:${row.token_hash}:${row.replaced_by_hash || ''}:${prefix}`);
}

export async function memberChallenge(req) {
  const raw = cookie(req);
  if (!raw) throw expired();
  const row = await queryOne("SELECT * FROM refresh_tokens WHERE token_hash = ? AND subject_type = 'member'", [
    hashRefreshToken(raw),
  ]);
  if (!row?.device_public_key || +row.expires_at <= Date.now() || (row.revoked_at && !row.replaced_by_hash))
    throw expired();
  const prefix = Date.now() + '.' + newId();
  return prefix + '.' + challengeMac(row, prefix);
}

export async function renewMemberSession(req, res, proof) {
  const raw = cookie(req);
  if (!raw) throw expired();
  const [time, nonce, tag] = proof.challenge.split('.');
  const age = Date.now() - Number(time);
  const next = mac(`rotate:${raw}:${proof.attempt}`);
  const nextHash = hashRefreshToken(next);
  const session = await transaction(async (tx) => {
    const row = await tx.queryOne(
      "SELECT * FROM refresh_tokens WHERE token_hash = ? AND subject_type = 'member' FOR UPDATE",
      [hashRefreshToken(raw)],
    );
    if (!row?.device_public_key || +row.expires_at <= Date.now()) return null;
    const valid =
      age >= 0 &&
      age <= 90_000 &&
      tag === challengeMac(row, time + '.' + nonce) &&
      crypto.verify(
        'sha256',
        Buffer.from('unity-member:' + proof.challenge + ':' + proof.attempt),
        { key: deviceKey(row.device_public_key), dsaEncoding: proof.encoding },
        Buffer.from(proof.signature, 'base64'),
      );
    const member = await tx.queryOne(
      `SELECT id FROM members WHERE id = ? AND status = 'active' AND deleted_at IS NULL
         AND password_hash IS NOT NULL AND (portal_locked_until IS NULL OR portal_locked_until <= NOW(6)) FOR UPDATE`,
      [row.subject_id],
    );
    if (!member) {
      await revokeFamily(tx, row.family_id);
      return null;
    }
    if (row.revoked_at) {
      // Only a NEW proof for the same unfinished operation can recover a
      // Set-Cookie lost in transit. Replaying the original request revokes.
      if (
        valid &&
        row.replaced_by_hash === nextHash &&
        (await tx.queryOne(
          'SELECT id FROM refresh_tokens WHERE token_hash = ? AND revoked_at IS NULL FOR UPDATE',
          [nextHash],
        ))
      )
        return row;
      await revokeFamily(tx, row.family_id);
      return null;
    }
    if (!valid) throw expired();
    await tx.execute('UPDATE refresh_tokens SET revoked_at = NOW(6), replaced_by_hash = ? WHERE id = ?', [
      nextHash,
      row.id,
    ]);
    await insert(tx, req, row, next);
    return row;
  });
  if (!session) throw expired();
  setCookie(req, res, next, session.expires_at);
  return session;
}
