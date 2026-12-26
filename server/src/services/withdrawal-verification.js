import { createHash, createHmac, randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { badRequest, forbidden } from '../lib/http.js';
import { readMemberPhoto, readMemberSignature } from '../lib/member-photos.js';
import { parseJson } from '../lib/util.js';

export const DEFAULT_WITHDRAWAL_VERIFICATION = {
  require_photo_verification: true,
  require_signature_verification: true,
};

export async function getWithdrawalVerificationSettings(dbOrTx, societyId) {
  try {
    const row = await dbOrTx.queryOne(
      `SELECT setting_value, updated_at, updated_by FROM system_settings
        WHERE society_id = ? AND setting_key = 'withdrawal_verification' LIMIT 1`,
      [societyId],
    );
    if (!row) {
      return { ...DEFAULT_WITHDRAWAL_VERIFICATION, updated_at: null, updated_by: null };
    }
    const parsed = parseJson(row.setting_value) || {};
    return {
      require_photo_verification: parsed.require_photo_verification !== false,
      require_signature_verification: parsed.require_signature_verification !== false,
      updated_at: row.updated_at || null,
      updated_by: row.updated_by || null,
    };
  } catch {
    return { ...DEFAULT_WITHDRAWAL_VERIFICATION, updated_at: null, updated_by: null };
  }
}

// Domain separation prevents a verification token from being accepted as a login.
function key(req) {
  return createHmac('sha256', config.jwt.secret).update('withdrawal:' + req.headers.authorization).digest();
}

const digest = (photo, signature) =>
  createHash('sha256').update(photo || '').update('|').update(signature || '').digest('hex');

export function issueVerification(req, row, photo, signature, settings = DEFAULT_WITHDRAWAL_VERIFICATION) {
  const reqPhoto = settings.require_photo_verification !== false;
  const reqSig = settings.require_signature_verification !== false;
  const id = randomUUID();
  const verification_token = jwt.sign(
    {
      staff: req.user.id,
      account: row.id,
      member: row.member_id,
      balance: Number(row.balance),
      photo: row.photo_version,
      signature: row.signature_version,
      reqPhoto,
      reqSig,
      images: digest(reqPhoto ? photo : '', reqSig ? signature : ''),
    },
    key(req),
    { jwtid: id, expiresIn: '10m' },
  );
  return { verification_token, idempotency_key: id };
}

export function verifyRequest(req, payload, settings = DEFAULT_WITHDRAWAL_VERIFICATION) {
  if (payload.override_approved || payload.override_reason) throw forbidden('Withdrawal overrides are not enabled');
  const reqPhoto = settings.require_photo_verification !== false;
  const reqSig = settings.require_signature_verification !== false;
  if (reqPhoto && !payload.photo_verified) {
    throw badRequest('Verify the member photograph before withdrawal');
  }
  if (reqSig && !payload.signature_verified) {
    throw badRequest('Verify the specimen signature before withdrawal');
  }
  let proof;
  try {
    proof = jwt.verify(payload.verification_token, key(req), { algorithms: ['HS256'] });
  } catch {
    throw forbidden('Verification missing or expired. Select the account again.');
  }
  if (
    proof.staff !== req.user.id ||
    proof.account !== payload.savings_account_id ||
    proof.jti !== payload.idempotency_key ||
    Boolean(proof.reqPhoto) !== reqPhoto ||
    Boolean(proof.reqSig) !== reqSig
  ) {
    throw forbidden('Verification does not match this account, settings, or request');
  }
  return proof;
}

export async function checkLockedIdentity(member, account, proof, settings = DEFAULT_WITHDRAWAL_VERIFICATION) {
  const reqPhoto = settings.require_photo_verification !== false;
  const reqSig = settings.require_signature_verification !== false;
  if (
    !proof ||
    proof.member !== member.id ||
    proof.photo !== member.photo_version ||
    proof.signature !== member.signature_version ||
    proof.balance !== Number(account.balance) ||
    Boolean(proof.reqPhoto) !== reqPhoto ||
    Boolean(proof.reqSig) !== reqSig
  ) {
    throw badRequest('Account or identity changed. Select the account and verify again.');
  }
  if (!reqPhoto && !reqSig) return;
  const [photo, signature] = await Promise.all([
    reqPhoto ? readMemberPhoto(member.photo_url) : Promise.resolve(''),
    reqSig ? readMemberSignature(member.signature_url) : Promise.resolve(''),
  ]);
  if ((reqPhoto && !photo) || (reqSig && !signature) || proof.images !== digest(photo || '', signature || '')) {
    throw badRequest('Identity images unavailable or changed. Verify again.');
  }
}
