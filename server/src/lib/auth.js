import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { query, queryOne } from '../db.js';
import { forbidden, unauthorized } from './http.js';

export const hashPassword = (plain) => bcrypt.hash(plain, 10);
export const verifyPassword = (plain, hash) => bcrypt.compare(plain, hash || '');

export function signToken(user) {
  return jwt.sign({ sub: user.id, email: user.email }, config.jwt.secret, {
    expiresIn: config.jwt.expiresIn,
  });
}

/** Roles + effective permissions for a user (replaces has_role / has_permission). */
export async function loadAccess(userId) {
  const roleRows = await query('SELECT role_code FROM user_roles WHERE user_id = ?', [userId]);
  const roles = roleRows.map((r) => r.role_code);
  if (roles.includes('super_admin')) {
    const all = await query('SELECT module, action FROM permissions');
    return { roles, permissions: all.map((p) => `${p.module}:${p.action}`) };
  }
  if (roles.length === 0) return { roles, permissions: [] };
  const placeholders = roles.map(() => '?').join(',');
  const rows = await query(
    `SELECT DISTINCT p.module, p.action
       FROM role_permissions rp
       JOIN permissions p ON p.id = rp.permission_id
      WHERE rp.role_code IN (${placeholders})`,
    roles,
  );
  return { roles, permissions: rows.map((p) => `${p.module}:${p.action}`) };
}

/** Verify the bearer token and attach req.user / req.access. */
export async function requireAuth(req, _res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) throw unauthorized();

    let payload;
    try {
      payload = jwt.verify(token, config.jwt.secret);
    } catch {
      throw unauthorized('Session expired, please sign in again');
    }

    const user = await queryOne(
      `SELECT id, society_id, branch_id, full_name, email, phone, is_active, must_change_password,
              failed_login_attempts, locked_until, last_login_at, created_at, updated_at
         FROM users WHERE id = ?`,
      [payload.sub],
    );
    if (!user) throw unauthorized('Account no longer exists');
    if (!user.is_active) throw forbidden('This account has been deactivated');

    const access = await loadAccess(user.id);
    req.user = user;
    req.access = access;
    req.userId = user.id;
    next();
  } catch (error) {
    next(error);
  }
}

export const hasPermission = (req, module, action) =>
  req.access?.roles?.includes('super_admin') ||
  req.access?.permissions?.includes(`${module}:${action}`);

/** Route guard: the MySQL replacement for the old RLS policies. */
export const requirePermission = (module, action) => (req, _res, next) => {
  if (!req.user) return next(unauthorized());
  if (!hasPermission(req, module, action)) {
    return next(forbidden(`Not authorised to ${action} ${module.replace(/_/g, ' ')}`));
  }
  next();
};

/** Guard for handlers that accept any of several permissions. */
export const requireAnyPermission = (pairs) => (req, _res, next) => {
  if (!req.user) return next(unauthorized());
  const ok = pairs.some(([m, a]) => hasPermission(req, m, a));
  if (!ok) return next(forbidden('Not authorised for this action'));
  next();
};

export function assertPermission(req, module, action, message) {
  if (!hasPermission(req, module, action)) {
    throw forbidden(message || `Not authorised to ${action} ${module.replace(/_/g, ' ')}`);
  }
}
