import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { query, queryOne } from '../db.js';
import { forbidden, unauthorized } from './http.js';

export const hashPassword = (plain) => bcrypt.hash(plain, 10);
export const verifyPassword = (plain, hash) => bcrypt.compare(plain, hash || '');

export function signToken(user, familyId) {
  return jwt.sign({ sub: user.id, email: user.email, typ: 'staff', sid: familyId }, config.jwt.secret, {
    expiresIn: config.jwt.expiresIn,
  });
}

const ACCESS_CACHE_TTL_MS = 30_000;
const SESSION_CACHE_TTL_MS = 10_000;
let allPermsCache = { ts: 0, value: null };
const rolePermsCache = new Map();
const sessionContextCache = new Map();

export function invalidateAccessCache() {
  allPermsCache = { ts: 0, value: null };
  rolePermsCache.clear();
  sessionContextCache.clear();
}

export function invalidateUserSessionCache(userId) {
  const prefix = `${userId}:`;
  for (const key of sessionContextCache.keys()) {
    if (key.startsWith(prefix)) sessionContextCache.delete(key);
  }
}

export function invalidateSessionFamily(familyId) {
  if (!familyId) return;
  const suffix = `:${familyId}`;
  for (const key of sessionContextCache.keys()) {
    if (key.endsWith(suffix)) sessionContextCache.delete(key);
  }
}

/** Roles + effective permissions for a user (replaces has_role / has_permission). */
export async function loadAccess(userId) {
  const roleRows = await query('SELECT ur.role_code FROM user_roles ur JOIN users u ON u.id=ur.user_id WHERE ur.user_id = ? AND (ur.society_id IS NULL OR ur.society_id=u.society_id)', [userId]);
  const roles = roleRows.map((r) => r.role_code);
  const now = Date.now();

  if (roles.includes('super_admin')) {
    if (!allPermsCache.value || now - allPermsCache.ts > ACCESS_CACHE_TTL_MS) {
      const all = await query('SELECT module, action FROM permissions');
      allPermsCache = { ts: now, value: all.map((p) => `${p.module}:${p.action}`) };
    }
    return { roles, permissions: allPermsCache.value };
  }
  if (roles.length === 0) return { roles, permissions: [] };

  const cacheKey = [...roles].sort().join(',');
  const cached = rolePermsCache.get(cacheKey);
  if (cached && now - cached.ts <= ACCESS_CACHE_TTL_MS) {
    return { roles, permissions: cached.value };
  }

  const placeholders = roles.map(() => '?').join(',');
  const rows = await query(
    `SELECT DISTINCT p.module, p.action
       FROM role_permissions rp
       JOIN permissions p ON p.id = rp.permission_id
      WHERE rp.role_code IN (${placeholders})`,
    roles,
  );
  const perms = rows.map((p) => `${p.module}:${p.action}`);
  rolePermsCache.set(cacheKey, { ts: now, value: perms });
  return { roles, permissions: perms };
}

/** Verify the bearer token and attach req.user / req.access. */
export async function assertStaffSession(payload) {
  if (payload?.typ !== 'staff' || !payload.sid || !payload.sub) throw unauthorized('Please sign in again');
  const session = await queryOne(
    `SELECT id FROM refresh_tokens WHERE family_id=? AND subject_type='staff' AND subject_id=?
       AND revoked_at IS NULL AND expires_at > NOW(6) LIMIT 1`, [payload.sid, payload.sub]);
  if (!session) throw unauthorized('Session expired, please sign in again');
}

export async function revokeStaffSessions(tx, userId) {
  invalidateUserSessionCache(userId);
  await tx.execute(
    "UPDATE refresh_tokens SET revoked_at=NOW(6) WHERE subject_type='staff' AND subject_id=? AND revoked_at IS NULL",
    [userId],
  );
}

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

    const cacheKey = `${payload.sub}:${payload.sid}`;
    const now = Date.now();
    const cached = sessionContextCache.get(cacheKey);
    if (cached && now - cached.ts <= SESSION_CACHE_TTL_MS) {
      req.user = cached.user;
      req.access = cached.access;
      req.userId = cached.user.id;
      return next();
    }

    await assertStaffSession(payload);
    const [user, access] = await Promise.all([
      queryOne(
        `SELECT id, society_id, branch_id, full_name, email, phone, is_active, must_change_password,
                failed_login_attempts, locked_until, last_login_at, created_at, updated_at
           FROM users WHERE id = ?`,
        [payload.sub],
      ),
      loadAccess(payload.sub),
    ]);
    if (!user) throw unauthorized('Account no longer exists');
    if (!user.is_active) throw forbidden('This account has been deactivated');

    sessionContextCache.set(cacheKey, { ts: now, user, access });
    req.user = user;
    req.access = access;
    req.userId = user.id;
    next();
  } catch (error) {
    if (error.status === 401) error.details = { code: "STAFF_RENEW" };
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
