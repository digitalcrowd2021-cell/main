import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { queryOne } from '../db.js';
import { forbidden, unauthorized } from './http.js';

const MEMBER_TOKEN_TYPE = 'member';

export function signMemberToken(member) {
  return jwt.sign({ sub: member.id, typ: MEMBER_TOKEN_TYPE, mobile: member.mobile }, config.jwt.memberSecret, {
    expiresIn: config.jwt.expiresIn,
  });
}

/** Members may only ever reach their own record — enforced here, once. */
export async function requireMemberAuth(req, _res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) throw unauthorized();

    let payload;
    try {
      payload = jwt.verify(token, config.jwt.memberSecret);
    } catch {
      throw unauthorized('Session expired, please sign in again');
    }
    if (payload.typ !== MEMBER_TOKEN_TYPE) throw forbidden('This session is not a member session');

    const member = await queryOne(
      `SELECT id, society_id, member_number, full_name, mobile, email, status, must_change_password,
              joined_date, photo_url
         FROM members WHERE id = ? AND deleted_at IS NULL`,
      [payload.sub],
    );
    if (!member) throw unauthorized('Account no longer exists');
    if (member.status !== 'active') throw forbidden('This member account is not active. Please contact the society.');

    req.member = member;
    next();
  } catch (error) {
    next(error);
  }
}
