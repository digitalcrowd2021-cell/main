import crypto from 'node:crypto';
import { execute, queryOne } from '../db.js';
import { badRequest, forbidden, unauthorized } from './http.js';
import { newId, toJson } from './util.js';
import { dispatchMemberEventNotification } from '../services/notifications.js';

export const MAX_MPIN_ATTEMPTS = 5;
export const MPIN_LOCK_MINUTES = 15;
const ARGON2_PARAMS = {
  parallelism: 1,
  memory: 16384,
  passes: 3,
  tagLength: 32,
};

export function validateMpinFormat(pin) {
  if (typeof pin !== 'string' || !/^\d{6}$/.test(pin)) {
    throw badRequest('MPIN must be a 6-digit number');
  }
}

function argon2idAsync(message, nonce, params = ARGON2_PARAMS) {
  return new Promise((resolve, reject) => {
    crypto.argon2(
      'argon2id',
      {
        message,
        nonce,
        parallelism: params.parallelism,
        memory: params.memory,
        passes: params.passes,
        tagLength: params.tagLength,
      },
      (err, derivedKey) => {
        if (err) reject(err);
        else resolve(derivedKey);
      },
    );
  });
}

/**
 * Hashes a 6-digit MPIN using salted Argon2id in standard PHC string format.
 */
export async function hashMpin(pin) {
  validateMpinFormat(pin);
  const salt = crypto.randomBytes(16);
  const derived = await argon2idAsync(pin, salt, ARGON2_PARAMS);
  return `$argon2id$v=19$m=${ARGON2_PARAMS.memory},t=${ARGON2_PARAMS.passes},p=${ARGON2_PARAMS.parallelism}$${salt.toString('base64')}$${derived.toString('base64')}`;
}

/**
 * Verifies a 6-digit MPIN against a stored Argon2id PHC string using timingSafeEqual.
 */
export async function verifyMpinHash(pin, storedHash) {
  if (typeof pin !== 'string' || !/^\d{6}$/.test(pin) || typeof storedHash !== 'string') {
    return false;
  }
  const parts = storedHash.split('$');
  // Expected: ["", "argon2id", "v=19", "m=...,t=...,p=...", "<salt>", "<hash>"]
  if (parts.length !== 6 || parts[1] !== 'argon2id') return false;

  const paramMap = Object.fromEntries(
    parts[3].split(',').map((kv) => {
      const [k, v] = kv.split('=');
      return [k, Number(v)];
    }),
  );
  const salt = Buffer.from(parts[4], 'base64');
  const expected = Buffer.from(parts[5], 'base64');
  if (!salt.length || !expected.length) return false;

  const derived = await argon2idAsync(pin, salt, {
    memory: paramMap.m || ARGON2_PARAMS.memory,
    passes: paramMap.t || ARGON2_PARAMS.passes,
    parallelism: paramMap.p || ARGON2_PARAMS.parallelism,
    tagLength: expected.length,
  });

  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

/**
 * Logs security events without ever recording plaintext MPIN values.
 */
export async function logSecurityEvent(dbOrTx, { memberId = null, eventType, severity = 'info', description, metadata = null, ip = null }) {
  const exec = dbOrTx?.execute ? dbOrTx.execute.bind(dbOrTx) : execute;
  try {
    await exec(
      `INSERT INTO transfer_security_logs (id, member_id, event_type, severity, description, metadata, ip_address)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [newId(), memberId, eventType, severity, description, toJson(metadata), ip],
    );
  } catch (err) {
    console.error('[security-log] failed to write event:', err.message);
  }
}

/**
 * Verifies a member's 6-digit MPIN with 5-attempt lockout tracking.
 */
export async function verifyMemberMpin(memberId, pin, ip = null) {
  validateMpinFormat(pin);

  const row = await queryOne(`SELECT * FROM member_mpin WHERE member_id = ? LIMIT 1`, [memberId]);
  if (!row) {
    throw badRequest('MPIN is not set up yet. Please create your 6-digit MPIN first.');
  }
  if (row.is_transfer_suspended) {
    throw forbidden(row.suspension_reason || 'Fund transfer access is suspended for your account. Contact society office.');
  }
  if (row.locked_until && new Date(row.locked_until).getTime() > Date.now()) {
    throw forbidden('MPIN temporarily locked due to too many failed attempts. Please try again later.');
  }

  const ok = await verifyMpinHash(pin, row.mpin_hash);
  if (!ok) {
    const attempts = Number(row.failed_attempts ?? 0) + 1;
    const locked = attempts >= MAX_MPIN_ATTEMPTS;
    await execute(
      `UPDATE member_mpin
          SET failed_attempts = ?,
              locked_until = ${locked ? 'DATE_ADD(NOW(), INTERVAL ? MINUTE)' : 'NULL'}
        WHERE member_id = ?`,
      locked ? [attempts, MPIN_LOCK_MINUTES, memberId] : [attempts, memberId],
    );

    await logSecurityEvent(null, {
      memberId,
      eventType: locked ? 'mpin_locked' : 'mpin_failed',
      severity: locked ? 'critical' : 'warning',
      description: locked
        ? `MPIN locked for ${MPIN_LOCK_MINUTES} minutes after ${attempts} failed attempts`
        : `Failed MPIN attempt (${attempts}/${MAX_MPIN_ATTEMPTS})`,
      ip,
    });

    if (locked) {
      void dispatchMemberEventNotification({
        memberId,
        eventType: 'suspicious_activity',
        title: 'Security Alert: MPIN Locked',
        message: `Your 6-digit MPIN was temporarily locked for ${MPIN_LOCK_MINUTES} minutes after ${MAX_MPIN_ATTEMPTS} failed attempts.`,
        idempotencyBase: `mpin_lock:${memberId}:${Date.now()}`,
      });
      throw forbidden(`MPIN locked for ${MPIN_LOCK_MINUTES} minutes after ${MAX_MPIN_ATTEMPTS} failed attempts.`);
    }
    throw unauthorized(`Incorrect MPIN. ${MAX_MPIN_ATTEMPTS - attempts} attempt(s) remaining.`);
  }

  await execute(
    `UPDATE member_mpin SET failed_attempts = 0, locked_until = NULL, last_verified_at = NOW(6) WHERE member_id = ?`,
    [memberId],
  );
  return true;
}

/**
 * Issues a short-lived (5 min), single-use server-side transfer authorization
 * bound to exact sender, receiver, and amount.
 */
export async function issueTransferAuthorization({ senderMemberId, senderAccountId, receiverMemberId, receiverAccountId, amount }) {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const id = newId();

  await execute(
    `INSERT INTO mpin_transfer_authorizations (
       id, token_hash, sender_member_id, sender_account_id, receiver_member_id, receiver_account_id, amount, expires_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, DATE_ADD(NOW(6), INTERVAL 5 MINUTE))`,
    [id, tokenHash, senderMemberId, senderAccountId, receiverMemberId, receiverAccountId, Number(amount).toFixed(2)],
  );

  return { authorizationId: id, authorizationToken: rawToken };
}

/**
 * Validates and atomically consumes a single-use transfer authorization inside a DB transaction.
 * Invalidates the token if any bound detail (sender, receiver, amount) was altered.
 */
export async function consumeTransferAuthorization(tx, { rawToken, senderMemberId, senderAccountId, receiverMemberId, receiverAccountId, amount }) {
  const tokenHash = crypto.createHash('sha256').update(String(rawToken)).digest('hex');
  const auth = await tx.queryOne(
    `SELECT * FROM mpin_transfer_authorizations WHERE token_hash = ? FOR UPDATE`,
    [tokenHash],
  );
  if (!auth) {
    throw unauthorized('Invalid or missing transfer authorization');
  }
  if (auth.used_at) {
    throw unauthorized('Transfer authorization has already been used');
  }
  if (new Date(auth.expires_at).getTime() < Date.now()) {
    await tx.execute(`UPDATE mpin_transfer_authorizations SET used_at = NOW(6) WHERE id = ?`, [auth.id]);
    throw unauthorized('Transfer authorization expired. Please verify MPIN again.');
  }

  const matches =
    auth.sender_member_id === senderMemberId &&
    auth.sender_account_id === senderAccountId &&
    auth.receiver_member_id === receiverMemberId &&
    auth.receiver_account_id === receiverAccountId &&
    Number(auth.amount).toFixed(2) === Number(amount).toFixed(2);

  // Always mark used (invalidate immediately if details were tampered with!)
  await tx.execute(`UPDATE mpin_transfer_authorizations SET used_at = NOW(6) WHERE id = ?`, [auth.id]);

  if (!matches) {
    throw badRequest('Transfer details changed after MPIN verification. Authorization invalidated.');
  }

  return auth.id;
}
