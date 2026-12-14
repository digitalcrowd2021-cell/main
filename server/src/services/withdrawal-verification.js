import { createHash, createHmac, randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { badRequest, forbidden } from '../lib/http.js';
import { readMemberPhoto, readMemberSignature } from '../lib/member-photos.js';

// Domain separation prevents a verification token from being accepted as a login.
function key(req) {
  return createHmac('sha256', config.jwt.secret).update('withdrawal:' + req.headers.authorization).digest();
}

const digest = (photo, signature) => createHash('sha256').update(photo).update(signature).digest('hex');

export function issueVerification(req, row, photo, signature) {
  const id = randomUUID();
  const verification_token = jwt.sign({
    staff: req.user.id, account: row.id, member: row.member_id, balance: Number(row.balance),
    photo: row.photo_version, signature: row.signature_version, images: digest(photo, signature),
  }, key(req), { jwtid: id, expiresIn: '10m' });
  return { verification_token, idempotency_key: id };
}

export function verifyRequest(req, payload) {
  if (payload.override_approved || payload.override_reason) throw forbidden('Withdrawal overrides are not enabled');
  if (!payload.photo_verified || !payload.signature_verified) throw badRequest('Verify both identity images before withdrawal');
  let proof;
  try {
    proof = jwt.verify(payload.verification_token, key(req), { algorithms: ['HS256'] });
  } catch {
    throw forbidden('Verification missing or expired. Select the account again.');
  }
  if (proof.staff !== req.user.id || proof.account !== payload.savings_account_id || proof.jti !== payload.idempotency_key) {
    throw forbidden('Verification does not match this account or request');
  }
  return proof;
}

export async function checkLockedIdentity(member, account, proof) {
  if (!proof || proof.member !== member.id || proof.photo !== member.photo_version ||
      proof.signature !== member.signature_version || proof.balance !== Number(account.balance)) {
    throw badRequest('Account or identity changed. Select the account and verify again.');
  }
  const [photo, signature] = await Promise.all([readMemberPhoto(member.photo_url), readMemberSignature(member.signature_url)]);
  if (!photo || !signature || proof.images !== digest(photo, signature)) {
    throw badRequest('Identity images unavailable or changed. Verify again.');
  }
}
