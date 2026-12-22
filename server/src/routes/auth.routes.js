import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { config } from '../config.js';
import { query, queryOne, execute, transaction } from '../db.js';
import { parse, wrap, badRequest, unauthorized, forbidden } from '../lib/http.js';
import { hashPassword, invalidateSessionFamily, loadAccess, requireAuth, revokeStaffSessions, signToken, verifyPassword } from '../lib/auth.js';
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

// Only allow cookie operations from the configured staff app origins.
router.use(['/login', '/register', '/refresh', '/logout'], (req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  const origin = req.get('Origin');
  const cookieOperation = /\/(refresh|logout)\/?$/i.test(req.baseUrl);
  if ((origin && !config.corsOrigins.includes(origin)) ||
      (cookieOperation && (!origin || req.get('X-Unity-Staff') !== '1')) ||
      !req.is('application/json')) {
    return next(forbidden('Invalid staff session request'));
  }
  next();
});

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

async function securitySettings(societyId) {
  const row = await queryOne(`SELECT setting_value FROM system_settings WHERE setting_key = 'security' AND (society_id=? OR society_id IS NULL) ORDER BY society_id IS NULL LIMIT 1`, [societyId]);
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

    const user = await queryOne('SELECT * FROM users WHERE email = ? LIMIT 1', [data.email.toLowerCase()]);
    if (!user) throw unauthorized('Invalid email or password');
    if (!user.is_active) throw forbidden('This account has been deactivated');
    if (user.locked_until && new Date(user.locked_until).getTime() > Date.now()) {
      throw forbidden('Account temporarily locked after too many failed attempts. Try again later.');
    }

    const { maxFailedLogins, lockoutMinutes } = await securitySettings(user.society_id);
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

    const [access, { familyId }, society] = await Promise.all([
      loadAccess(user.id),
      issueRefreshToken(req, res, { subjectType: 'staff', subjectId: user.id }),
      user.society_id
        ? queryOne('SELECT * FROM societies WHERE id = ?', [user.society_id])
        : queryOne('SELECT * FROM societies WHERE (SELECT COUNT(*) FROM societies)=1'),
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
      token: signToken(user, familyId),
      expiresIn: config.jwt.expiresIn,
      user: publicUser(user),
      roles: access.roles,
      permissions: access.permissions,
      society: society
        ? {
            ...society,
            working_days: parseJson(society.working_days),
            holidays: parseJson(society.holidays),
            interest_config: parseJson(society.interest_config),
          }
        : null,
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

    const id = newId();
    const passwordHash = await hashPassword(data.password);
    await transaction(async tx => {
      // A single locked seed row serializes first-administrator registration.
      const role = await tx.queryOne("SELECT code FROM roles WHERE code='super_admin' FOR UPDATE");
      if (!role || await tx.queryOne('SELECT id FROM users LIMIT 1 FOR UPDATE')) {
        throw forbidden('Self sign-up is closed. Ask an administrator to create your account.');
      }
      const society = await tx.queryOne('SELECT MIN(id) AS id FROM societies HAVING COUNT(*) = 1');
      if (!society) throw forbidden('First registration requires one configured society.');
      await tx.execute(
        `INSERT INTO users (id, society_id, full_name, email, password_hash, is_active) VALUES (?,?,?,?,?,1)`,
        [id, society.id, data.full_name, data.email.toLowerCase(), passwordHash],
      );
      await tx.execute('INSERT INTO user_roles (id, user_id, role_code, society_id) VALUES (?,?,?,?)', [
        newId(), id, 'super_admin', society.id,
      ]);
    });

    const user = await queryOne('SELECT * FROM users WHERE id = ?', [id]);
    const [access, { familyId }] = await Promise.all([
      loadAccess(id),
      issueRefreshToken(req, res, { subjectType: 'staff', subjectId: id }),
    ]);
    res.status(201).json({
      token: signToken(user, familyId),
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
    const { subjectId, familyId } = await rotateRefreshToken(req, res, {
      subjectType: 'staff',
      rawToken,
    });

    const [user, access] = await Promise.all([
      queryOne('SELECT * FROM users WHERE id = ? LIMIT 1', [subjectId]),
      loadAccess(subjectId),
    ]);
    if (!user) throw unauthorized('Account no longer exists');
    if (!user.is_active) throw forbidden('This account has been deactivated');

    const society = user.society_id
      ? await queryOne('SELECT * FROM societies WHERE id = ?', [user.society_id])
      : await queryOne('SELECT * FROM societies WHERE (SELECT COUNT(*) FROM societies)=1');

    res.json({
      token: signToken(user, familyId),
      expiresIn: config.jwt.expiresIn,
      user: publicUser(user),
      roles: access.roles,
      permissions: access.permissions,
      society: society
        ? {
            ...society,
            working_days: parseJson(society.working_days),
            holidays: parseJson(society.holidays),
            interest_config: parseJson(society.interest_config),
          }
        : null,
    });
  }),
);

router.post(
  '/logout',
  wrap(async (req, res) => {
    const rawToken = extractRefreshToken(req, STAFF_REFRESH_COOKIE);
    const familyId = await revokeRefreshToken(req, res, { subjectType: 'staff', rawToken });
    if (familyId) invalidateSessionFamily(familyId);
    res.json({ ok: true });
  }),
);

router.get(
  '/signup-open',
  wrap(async (_req, res) => {
    const setup = await queryOne('SELECT (SELECT COUNT(*) FROM users) AS users, (SELECT COUNT(*) FROM societies) AS societies');
    res.json({ open: Number(setup.users) === 0 && Number(setup.societies) === 1 });
  }),
);

router.get(
  '/session',
  requireAuth,
  wrap(async (req, res) => {
    const society = req.user.society_id
      ? await queryOne('SELECT * FROM societies WHERE id = ?', [req.user.society_id])
      : await queryOne('SELECT * FROM societies WHERE (SELECT COUNT(*) FROM societies)=1');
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
    const passwordHash = await hashPassword(data.new_password);
    await transaction(async tx => {
      await tx.execute('UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?', [
        passwordHash, req.user.id,
      ]);
      await revokeStaffSessions(tx, req.user.id);
    });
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
