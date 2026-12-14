import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { execute, queryOne, transaction } from '../db.js';
import { parse, wrap, badRequest, forbidden, unauthorized } from '../lib/http.js';
import { hashPassword, verifyPassword } from '../lib/auth.js';
import { requireMemberAuth, signMemberToken } from '../lib/member-auth.js';
import {
  clearMemberCookie, logoutMember, memberChallenge, memberCookieGuard,
  renewMemberSession, revokeMemberSessions, startMemberSession,
} from '../lib/member-sessions.js';
import { clientIp, newId } from '../lib/util.js';
import { writeAudit } from '../services/core.js';

/**
 * Member portal authentication: registered mobile number + password ONLY.
 * There is deliberately no OTP endpoint of any kind in this application.
 */
const router = Router();

const memberAuthLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many attempts. Please try again in a few minutes.' },
});

const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

const publicMember = (m) => ({
  id: m.id,
  member_number: m.member_number,
  full_name: m.full_name,
  mobile: m.mobile,
  email: m.email,
  status: m.status,
  must_change_password: !!m.must_change_password,
});

router.post(
  '/login',
  memberCookieGuard,
  memberAuthLimiter,
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        deviceKey: z.string().min(60).max(256),
        mobile: z.string().regex(/^[6-9]\d{9}$/, 'Enter your registered 10-digit mobile number'),
        password: z.string().min(1, 'Password is required'),
      }),
      req.body,
    );

    const member = await queryOne('SELECT * FROM members WHERE mobile = ? AND deleted_at IS NULL LIMIT 1', [
      data.mobile,
    ]);
    if (!member) throw unauthorized('Invalid mobile number or password');
    if (member.status !== 'active') throw forbidden('This member account is not active. Please contact the society.');
    if (!member.password_hash) {
      throw forbidden('Portal access has not been set up for this account. Please contact the society office.');
    }
    if (member.portal_locked_until && new Date(member.portal_locked_until).getTime() > Date.now()) {
      throw forbidden('Too many failed attempts. Try again in a few minutes.');
    }

    const ok = await verifyPassword(data.password, member.password_hash);
    if (!ok) {
      const attempts = Number(member.portal_failed_attempts ?? 0) + 1;
      const lock = attempts >= MAX_ATTEMPTS;
      await execute(
        `UPDATE members SET portal_failed_attempts = ?, portal_locked_until = ${
          lock ? 'DATE_ADD(NOW(), INTERVAL ? MINUTE)' : 'NULL'
        } WHERE id = ?`,
        lock ? [attempts, LOCK_MINUTES, member.id] : [attempts, member.id],
      );
      throw unauthorized('Invalid mobile number or password');
    }

    const session = await startMemberSession(req, res, member, data.deviceKey);
    res.json({ token: signMemberToken(session), member: publicMember(member) });
  }),
);

router.post('/challenge', memberCookieGuard, wrap(async (req, res) => {
  res.json({ challenge: await memberChallenge(req) });
}));

router.post('/refresh', memberCookieGuard, wrap(async (req, res) => {
  const proof = parse(z.object({
    challenge: z.string().min(1).max(160),
    attempt: z.string().uuid(),
    signature: z.string().min(1).max(160),
    encoding: z.enum(['der', 'ieee-p1363']),
  }), req.body);
  res.json({ token: signMemberToken(await renewMemberSession(req, res, proof)) });
}));

router.post('/logout', memberCookieGuard, wrap(async (req, res) => {
  await logoutMember(req, res);
  res.json({ ok: true });
}));

/**
 * Forgot password — no OTP, no SMS. The member identifies themselves with the
 * mobile + member number pair and the request is queued for staff approval.
 */
router.post(
  '/forgot-password',
  memberAuthLimiter,
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        mobile: z.string().regex(/^[6-9]\d{9}$/, 'Enter your registered 10-digit mobile number'),
        member_number: z.string().min(1, 'Member number is required'),
      }),
      req.body,
    );

    const genericMessage =
      'If the mobile number and member number match our records, your request has been sent to the society office.';

    const member = await queryOne(
      'SELECT * FROM members WHERE mobile = ? AND member_number = ? AND deleted_at IS NULL LIMIT 1',
      [data.mobile, data.member_number.trim()],
    );
    if (!member) {
      return res.json({ ok: true, message: genericMessage });
    }

    await transaction(async (tx) => {
      const open = await tx.queryOne(
        `SELECT id FROM member_password_resets WHERE member_id = ? AND status = 'pending' LIMIT 1`,
        [member.id],
      );
      if (!open) {
        await tx.execute('INSERT INTO member_password_resets (id, member_id, status) VALUES (?,?,?)', [
          newId(),
          member.id,
          'pending',
        ]);
      }
      await writeAudit(tx, { id: null, full_name: member.full_name }, {
        action: 'request',
        module: 'members',
        recordId: member.id,
        description: `Password reset requested by member ${member.member_number}`,
        ip: clientIp(req),
      });
    });

    res.json({
      ok: true,
      message: genericMessage,
    });
  }),
);

router.post(
  '/change-password',
  memberAuthLimiter,
  requireMemberAuth,
  wrap(async (req, res) => {
    const data = parse(
      z.object({ current_password: z.string().min(1), new_password: z.string().min(8) }),
      req.body,
    );
    const row = await queryOne('SELECT password_hash FROM members WHERE id = ?', [req.member.id]);
    if (!(await verifyPassword(data.current_password, row?.password_hash))) {
      throw badRequest('Current password is incorrect');
    }
    await transaction(async (tx) => {
      const result = await tx.execute('UPDATE members SET password_hash = ?, must_change_password = 0 WHERE id = ? AND BINARY password_hash = ?', [
        await hashPassword(data.new_password),
        req.member.id, row.password_hash,
      ]);
      if (!result.affectedRows) throw unauthorized();
      await revokeMemberSessions(tx, req.member.id);
      await tx.execute(
        `UPDATE member_password_resets SET status = 'completed', handled_at = NOW(6) WHERE member_id = ? AND status = 'pending'`,
        [req.member.id],
      );
      await writeAudit(tx, { id: null, full_name: req.member.full_name }, {
        action: 'update',
        module: 'members',
        recordId: req.member.id,
        description: `Member ${req.member.member_number} changed their portal password`,
        ip: clientIp(req),
      });
    });
    clearMemberCookie(req, res);
    res.json({ ok: true });
  }),
);

export default router;
