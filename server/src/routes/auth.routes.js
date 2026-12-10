import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { config } from '../config.js';
import { query, queryOne, execute, transaction } from '../db.js';
import { parse, wrap, badRequest, unauthorized, forbidden } from '../lib/http.js';
import { hashPassword, loadAccess, requireAuth, signToken, verifyPassword } from '../lib/auth.js';
import {
  STAFF_REFRESH_COOKIE,
  extractRefreshToken,
  issueRefreshToken,
  revokeRefreshToken,
  rotateRefreshToken,
} from '../lib/refresh-tokens.js';
import { clientIp, newId, parseJson } from '../lib/util.js';
import { writeAudit } from '../services/core.js';

const router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please try again later.' },
});

const credentials = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

async function securitySettings() {
  const row = await queryOne(`SELECT setting_value FROM system_settings WHERE setting_key = 'security' LIMIT 1`);
  const value = parseJson(row?.setting_value) ?? {};
  return {
    maxFailedLogins: Number(value.max_failed_logins ?? 5),
    lockoutMinutes: Number(value.lockout_minutes ?? 15),
  };
}

const publicUser = (user) => ({
  id: user.id,
  society_id: user.society_id,
  branch_id: user.branch_id,
  full_name: user.full_name,
  email: user.email,
  phone: user.phone,
  is_active: !!user.is_active,
  must_change_password: !!user.must_change_password,
  last_login_at: user.last_login_at,
});

router.post(
  '/login',
  authLimiter,
  wrap(async (req, res) => {
    const data = parse(credentials, req.body);
    const { maxFailedLogins, lockoutMinutes } = await securitySettings();

    const user = await queryOne('SELECT * FROM users WHERE email = ? LIMIT 1', [data.email.toLowerCase()]);
    if (!user) throw unauthorized('Invalid email or password');
    if (!user.is_active) throw forbidden('This account has been deactivated');
    if (user.locked_until && new Date(user.locked_until).getTime() > Date.now()) {
      throw forbidden('Account temporarily locked after too many failed attempts. Try again later.');
    }

    const ok = await verifyPassword(data.password, user.password_hash);
    if (!ok) {
      const attempts = Number(user.failed_login_attempts ?? 0) + 1;
      const lock = attempts >= maxFailedLogins;
      await execute(
        `UPDATE users SET failed_login_attempts = ?, locked_until = ${lock ? `DATE_ADD(NOW(), INTERVAL ? MINUTE)` : 'NULL'} WHERE id = ?`,
        lock ? [attempts, lockoutMinutes, user.id] : [attempts, user.id],
      );
      throw unauthorized('Invalid email or password');
    }

    await execute(
      'UPDATE users SET failed_login_attempts = 0, locked_until = NULL, last_login_at = NOW(6) WHERE id = ?',
      [user.id],
    );

    const access = await loadAccess(user.id);
    const [{ refreshToken }] = await Promise.all([
      issueRefreshToken(req, res, { subjectType: 'staff', subjectId: user.id }),
      transaction((tx) =>
        writeAudit(tx, user, {
          action: 'login',
          module: 'auth',
          recordId: user.id,
          description: `Signed in as ${user.email}`,
          ip: clientIp(req),
        }),
      ),
    ]);

    res.json({
      token: signToken(user),
      refreshToken,
      expiresIn: config.jwt.expiresIn,
      user: publicUser(user),
      roles: access.roles,
      permissions: access.permissions,
    });
  }),
);

/**
 * Self-service registration. Only allowed while no user exists yet, so the
 * first person to sign up becomes the super admin (mirrors the old trigger).
 */
router.post(
  '/register',
  authLimiter,
  wrap(async (req, res) => {
    const data = parse(
      credentials.extend({ full_name: z.string().min(2), password: z.string().min(8) }),
      req.body,
    );

    const count = await queryOne('SELECT COUNT(*) AS c FROM users');
    if (Number(count.c) > 0) {
      throw forbidden('Self sign-up is closed. Ask an administrator to create your account.');
    }

    const society = await queryOne('SELECT id FROM societies ORDER BY created_at LIMIT 1');
    const id = newId();
    await execute(
      `INSERT INTO users (id, society_id, full_name, email, password_hash, is_active) VALUES (?,?,?,?,?,1)`,
      [id, society?.id ?? null, data.full_name, data.email.toLowerCase(), await hashPassword(data.password)],
    );
    await execute('INSERT INTO user_roles (id, user_id, role_code, society_id) VALUES (?,?,?,?)', [
      newId(),
      id,
      'super_admin',
      society?.id ?? null,
    ]);

    const user = await queryOne('SELECT * FROM users WHERE id = ?', [id]);
    const [access, { refreshToken }] = await Promise.all([
      loadAccess(id),
      issueRefreshToken(req, res, { subjectType: 'staff', subjectId: id }),
    ]);
    res.status(201).json({
      token: signToken(user),
      refreshToken,
      user: publicUser(user),
      roles: access.roles,
      permissions: access.permissions,
    });
  }),
);

router.post(
  '/refresh',
  wrap(async (req, res) => {
    const rawToken = extractRefreshToken(req, STAFF_REFRESH_COOKIE);
    const { subjectId, refreshToken } = await rotateRefreshToken(req, res, {
      subjectType: 'staff',
      rawToken,
    });

    const user = await queryOne('SELECT * FROM users WHERE id = ? LIMIT 1', [subjectId]);
    if (!user) throw unauthorized('Account no longer exists');
    if (!user.is_active) throw forbidden('This account has been deactivated');

    res.json({
      token: signToken(user),
      refreshToken,
      expiresIn: config.jwt.expiresIn,
    });
  }),
);

router.post(
  '/logout',
  wrap(async (req, res) => {
    const rawToken = extractRefreshToken(req, STAFF_REFRESH_COOKIE);
    await revokeRefreshToken(req, res, { subjectType: 'staff', rawToken });
    res.json({ ok: true });
  }),
);

router.get(
  '/signup-open',
  wrap(async (_req, res) => {
    const count = await queryOne('SELECT COUNT(*) AS c FROM users');
    res.json({ open: Number(count.c) === 0 });
  }),
);

router.get(
  '/session',
  requireAuth,
  wrap(async (req, res) => {
    const society = req.user.society_id
      ? await queryOne('SELECT * FROM societies WHERE id = ?', [req.user.society_id])
      : await queryOne('SELECT * FROM societies ORDER BY created_at LIMIT 1');
    res.json({
      userId: req.user.id,
      profile: publicUser(req.user),
      roles: req.access.roles,
      permissions: req.access.permissions,
      society: society ? { ...society, working_days: parseJson(society.working_days), holidays: parseJson(society.holidays), interest_config: parseJson(society.interest_config) } : null,
    });
  }),
);

router.post(
  '/change-password',
  authLimiter,
  requireAuth,
  wrap(async (req, res) => {
    const data = parse(
      z.object({ current_password: z.string().min(1), new_password: z.string().min(8) }),
      req.body,
    );
    const user = await queryOne('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
    if (!(await verifyPassword(data.current_password, user.password_hash))) {
      throw badRequest('Current password is incorrect');
    }
    await execute('UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?', [
      await hashPassword(data.new_password),
      req.user.id,
    ]);
    res.json({ ok: true });
  }),
);

router.post(
  '/touch-login',
  requireAuth,
  wrap(async (req, res) => {
    await execute(
      'UPDATE users SET last_login_at = NOW(6), failed_login_attempts = 0, locked_until = NULL WHERE id = ?',
      [req.user.id],
    );
    res.json({ ok: true });
  }),
);

router.get(
  '/permissions',
  requireAuth,
  wrap(async (req, res) => {
    const rows = await query('SELECT module, action FROM permissions ORDER BY module, action');
    res.json({ all: rows, granted: req.access.permissions, roles: req.access.roles });
  }),
);

export default router;
