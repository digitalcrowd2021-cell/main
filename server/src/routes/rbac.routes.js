import { requireSocietyBooks, resolveSociety } from '../lib/society-scope.js';
import { Router } from 'express';
import { z } from 'zod';
import { query, queryOne, transaction } from '../db.js';
import { parse, wrap, badRequest, forbidden } from '../lib/http.js';
import { hashPassword, invalidateAccessCache, requirePermission, revokeStaffSessions } from '../lib/auth.js';
import { clientIp, newId } from '../lib/util.js';
import { writeAudit } from '../services/core.js';

const router = Router();
router.use(resolveSociety, requireSocietyBooks);

const isSuperAdmin = (req) => Array.isArray(req.access?.roles) && req.access.roles.includes('super_admin');

async function lockStaffTarget(tx, req, userId) {
  const user = await tx.queryOne(
    'SELECT id, email FROM users WHERE id=? AND society_id=? FOR UPDATE', [userId, req.user.society_id]);
  if (!user) throw badRequest('Staff account not found');
  if (!isSuperAdmin(req) && await tx.queryOne(
    "SELECT id FROM user_roles WHERE user_id=? AND role_code='super_admin' LIMIT 1", [userId])) {
    throw forbidden('Only Super Admin can manage another Super Admin');
  }
  return user;
}

router.get(
  '/roles-permissions',
  requirePermission('settings', 'view'),
  wrap(async (_req, res) => {
    const [roles, permissions, rolePermissions] = await Promise.all([
      query('SELECT * FROM roles ORDER BY sort_order'),
      query('SELECT * FROM permissions'),
      query('SELECT role_code, permission_id FROM role_permissions'),
    ]);
    res.json({ roles: roles ?? [], permissions: permissions ?? [], rolePermissions: rolePermissions ?? [] });
  }),
);

router.post(
  '/toggle-permission',
  requirePermission('settings', 'manage'),
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        roleCode: z.string().min(1),
        permissionId: z.string().min(1),
        allowed: z.boolean(),
      }),
      req.body,
    );

    if (!isSuperAdmin(req)) throw forbidden('Only Super Admin can change global permissions');
    if (data.roleCode === 'super_admin') {
      throw badRequest('Super Admin permissions cannot be modified');
    }

    await transaction(async (tx) => {
      if (data.allowed) {
        const existing = await tx.queryOne(
          'SELECT id FROM role_permissions WHERE role_code = ? AND permission_id = ?',
          [data.roleCode, data.permissionId],
        );
        if (!existing) {
          await tx.execute(
            'INSERT INTO role_permissions (id, role_code, permission_id) VALUES (?,?,?)',
            [newId(), data.roleCode, data.permissionId],
          );
        }
      } else {
        await tx.execute('DELETE FROM role_permissions WHERE role_code = ? AND permission_id = ?', [
          data.roleCode,
          data.permissionId,
        ]);
      }

      await writeAudit(tx, req.user, {
        action: data.allowed ? 'create' : 'delete',
        module: 'permissions',
        recordId: data.permissionId,
        description: `Permission ${data.allowed ? 'granted to' : 'revoked from'} role ${data.roleCode}`,
        newValue: { role: data.roleCode, allowed: data.allowed },
        ip: clientIp(req),
      });
    });

    invalidateAccessCache();
    res.json({ ok: true });
  }),
);

router.get(
  '/users',
  requirePermission('users', 'view'),
  wrap(async (req, res) => {
    const [users, userRoles] = await Promise.all([
      query(
        `SELECT id, society_id, branch_id, full_name, email, phone, is_active, must_change_password,
                last_login_at, created_at, updated_at
           FROM users WHERE society_id=? ORDER BY created_at`, [req.user.society_id],
      ),
      query(`SELECT ur.user_id, ur.role_code FROM user_roles ur JOIN users u ON u.id=ur.user_id
              WHERE u.society_id=? AND (ur.society_id IS NULL OR ur.society_id=u.society_id)`, [req.user.society_id]),
    ]);
    const profiles = (users ?? []).map((u) => ({ ...u, is_active: !!u.is_active, must_change_password: !!u.must_change_password }));
    res.json({ profiles, userRoles: userRoles ?? [] });
  }),
);

router.post(
  '/create-user',
  requirePermission('users', 'manage'),
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        full_name: z.string().min(2),
        email: z.string().email(),
        phone: z.string().trim().optional().nullable(),
        password: z.string().min(8),
        role_code: z.string().min(1),
        must_change_password: z.boolean().optional(),
      }),
      req.body,
    );

    const email = data.email.toLowerCase();
    const existing = await queryOne('SELECT id FROM users WHERE email = ? LIMIT 1', [email]);
    if (existing) throw badRequest('A staff account with this email already exists');

    const role = await queryOne('SELECT code FROM roles WHERE code = ?', [data.role_code]);
    if (!role) throw badRequest('Unknown role');
    if (data.role_code === 'super_admin' && !isSuperAdmin(req)) {
      throw forbidden('Only a Super Admin can create a Super Admin account');
    }

    const id = newId();
    const passwordHash = await hashPassword(data.password);

    await transaction(async (tx) => {
      await tx.execute(
        `INSERT INTO users (id, society_id, branch_id, full_name, email, phone, password_hash, is_active, must_change_password)
         VALUES (?,?,?,?,?,?,?,1,?)`,
        [
          id,
          req.user.society_id ?? null,
          req.user.branch_id ?? null,
          data.full_name,
          email,
          data.phone || null,
          passwordHash,
          data.must_change_password === false ? 0 : 1,
        ],
      );
      await tx.execute('INSERT INTO user_roles (id, user_id, role_code, society_id) VALUES (?,?,?,?)', [
        newId(),
        id,
        data.role_code,
        req.user.society_id ?? null,
      ]);
      await writeAudit(tx, req.user, {
        action: 'create',
        module: 'users',
        recordId: id,
        description: `Staff account created for ${email} with role ${data.role_code}`,
        newValue: { email, role: data.role_code },
        ip: clientIp(req),
      });
    });

    res.status(201).json({ ok: true, id });
  }),
);

router.post(
  '/reset-user-password',
  requirePermission('users', 'manage'),
  wrap(async (req, res) => {
    const data = parse(
      z.object({ userId: z.string().min(1), password: z.string().min(8) }),
      req.body,
    );
    const passwordHash = await hashPassword(data.password);
    await transaction(async (tx) => {
      const user = await lockStaffTarget(tx, req, data.userId);
      await revokeStaffSessions(tx, user.id);
      await tx.execute(
        'UPDATE users SET password_hash = ?, must_change_password = 1, failed_login_attempts = 0, locked_until = NULL WHERE id = ?',
        [passwordHash, data.userId],
      );
      await writeAudit(tx, req.user, {
        action: 'update',
        module: 'users',
        recordId: data.userId,
        description: `Password reset for ${user.email}`,
        ip: clientIp(req),
      });
    });

    res.json({ ok: true });
  }),
);

router.post(
  '/set-user-role',
  requirePermission('users', 'manage'),
  wrap(async (req, res) => {
    const data = parse(
      z.object({ userId: z.string().min(1), roleCode: z.string().min(1), assigned: z.boolean() }),
      req.body,
    );

    if (data.roleCode === 'super_admin' && !isSuperAdmin(req)) {
      throw forbidden('Only a Super Admin can assign or remove the Super Admin role');
    }
    if (data.userId === req.user.id && data.roleCode === 'super_admin' && !data.assigned) {
      throw badRequest('You cannot remove your own Super Admin role');
    }

    await transaction(async (tx) => {
      await lockStaffTarget(tx, req, data.userId);
      if (data.assigned) {
        const existing = await tx.queryOne(
          'SELECT id FROM user_roles WHERE user_id = ? AND role_code = ?',
          [data.userId, data.roleCode],
        );
        if (!existing) {
          await tx.execute('INSERT INTO user_roles (id, user_id, role_code, society_id) VALUES (?,?,?,?)', [
            newId(),
            data.userId,
            data.roleCode,
            req.user.society_id,
          ]);
        }
      } else {
        await tx.execute('DELETE FROM user_roles WHERE user_id = ? AND role_code = ?', [
          data.userId,
          data.roleCode,
        ]);
      }

      await writeAudit(tx, req.user, {
        action: data.assigned ? 'create' : 'delete',
        module: 'users',
        recordId: data.userId,
        description: `Role ${data.roleCode} ${data.assigned ? 'assigned' : 'removed'}`,
        newValue: { role: data.roleCode, assigned: data.assigned },
        ip: clientIp(req),
      });
    });

    res.json({ ok: true });
  }),
);

router.post(
  '/set-user-active',
  requirePermission('users', 'manage'),
  wrap(async (req, res) => {
    const data = parse(z.object({ userId: z.string().min(1), isActive: z.boolean() }), req.body);
    if (!data.isActive && data.userId === req.user.id) throw badRequest('Cannot deactivate your own account');
    await transaction(async (tx) => {
      await lockStaffTarget(tx, req, data.userId);
      if (!data.isActive) await revokeStaffSessions(tx, data.userId);
      await tx.execute('UPDATE users SET is_active = ? WHERE id = ?', [data.isActive ? 1 : 0, data.userId]);
      await writeAudit(tx, req.user, {
        action: 'update',
        module: 'users',
        recordId: data.userId,
        description: `Staff account ${data.isActive ? 'activated' : 'deactivated'}`,
        ip: clientIp(req),
      });
    });

    res.json({ ok: true });
  }),
);

export default router;
