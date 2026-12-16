import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { execute, queryOne } from '../db.js';
import { ApiError } from './http.js';

const sessionError = (code) => new ApiError(401, 'Member session unavailable', { code });

export function signMemberToken(session) {
  const exp = Math.min(Math.floor(Date.now() / 1000) + 900, Math.floor(+session.expires_at / 1000));
  return jwt.sign(
    { sub: session.subject_id, typ: 'member', sid: session.family_id, exp },
    config.jwt.memberSecret,
  );
}

export async function activeMember(payload) {
  if (payload.typ !== 'member' || !payload.sid || !payload.sub) throw sessionError('MEMBER_EXPIRED');
  const member = await queryOne(
    `SELECT m.id, m.society_id, m.member_number, m.full_name, m.mobile, m.email, m.status, m.must_change_password,
            m.joined_date, m.photo_url, r.last_activity_at
       FROM members m JOIN refresh_tokens r ON r.subject_id = m.id AND r.subject_type = 'member'
      WHERE m.id = ? AND m.deleted_at IS NULL AND m.status = 'active' AND m.password_hash IS NOT NULL
        AND (m.portal_locked_until IS NULL OR m.portal_locked_until <= NOW(6))
        AND r.family_id = ? AND r.revoked_at IS NULL AND r.device_public_key IS NOT NULL AND r.expires_at > ?`,
    [payload.sub, payload.sid, new Date()],
  );
  if (!member) throw sessionError('MEMBER_EXPIRED');
  // Bound write frequency on busy dashboards. This timestamp never affects expiry.
  if (Date.now() - member.last_activity_at >= 60000)
    await execute(
      `UPDATE refresh_tokens SET last_activity_at = NOW(6)
       WHERE family_id = ? AND subject_type = 'member' AND revoked_at IS NULL
         AND last_activity_at < NOW(6) - INTERVAL 1 MINUTE`,
      [payload.sid],
    );
  delete member.last_activity_at;
  return member;
}

export async function requireMemberAuth(req, _res, next) {
  try {
    if (req.member) return next(); // Mounted member routers share this middleware.
    const header = req.headers.authorization || '';
    let payload;
    try {
      payload = jwt.verify(header.startsWith('Bearer ') ? header.slice(7) : '', config.jwt.memberSecret, {
        algorithms: ['HS256'],
      });
    } catch (error) {
      throw sessionError(error.name === 'TokenExpiredError' ? 'MEMBER_RENEW' : 'MEMBER_EXPIRED');
    }
    req.member = await activeMember(payload);
    req.memberSessionId = payload.sid;
    next();
  } catch (error) {
    next(error);
  }
}
