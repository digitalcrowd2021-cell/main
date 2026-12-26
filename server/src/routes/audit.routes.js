import { requireSocietyBooks, resolveSociety } from '../lib/society-scope.js';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { query, queryOne } from '../db.js';
import { parse, wrap } from '../lib/http.js';
import { requirePermission } from '../lib/auth.js';
import { transaction } from '../db.js';
import { clientIp } from '../lib/util.js';
import { writeAudit } from '../services/core.js';

const router = Router();
router.use(resolveSociety, requireSocietyBooks);

router.post(
  '/list',
  resolveSociety, requireSocietyBooks,
  requirePermission('audit', 'view'),
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        search: z.string().optional(),
        module: z.string().optional(),
        action: z.string().optional(),
        from: z.string().optional(),
        to: z.string().optional(),
        page: z.number().int().min(1).default(1),
        pageSize: z.number().int().min(5).max(200).default(25),
      }),
      req.body ?? {},
    );

    const where = ['EXISTS (SELECT 1 FROM users u WHERE u.id=audit_logs.user_id AND u.society_id=?)'];
    const params = [req.user.society_id];
    if (data.search) {
      where.push('description LIKE ?');
      params.push(`%${data.search}%`);
    }
    if (data.module && data.module !== 'all') {
      where.push('module = ?');
      params.push(data.module);
    }
    if (data.action && data.action !== 'all') {
      where.push('action = ?');
      params.push(data.action);
    }
    if (data.from) {
      where.push('created_at >= ?');
      params.push(data.from);
    }
    if (data.to) {
      where.push('created_at <= ?');
      params.push(`${data.to} 23:59:59`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

    const start = (data.page - 1) * data.pageSize;
    const [countRow, rows] = await Promise.all([
      queryOne(`SELECT COUNT(*) AS c FROM audit_logs ${whereSql}`, params),
      query(
        `SELECT id, user_id, user_name, module, action, record_id, description, ip_address, created_at FROM audit_logs ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
        [...params, data.pageSize, start],
      ),
    ]);
    const total = Number(countRow?.c ?? 0);

    res.json({ items: rows ?? [], total, page: data.page, pageSize: data.pageSize });
  }),
);

const auditLogLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many audit log requests. Please slow down.' },
});

router.post(
  '/log',
  requirePermission('audit', 'view'),
  auditLogLimiter,
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        action: z.string().min(1).max(40),
        module: z.string().min(1).max(40),
        description: z.string().min(1).max(500),
        recordId: z.string().max(64).optional(),
      }),
      req.body,
    );

    await transaction((tx) =>
      writeAudit(tx, req.user, {
        action: data.action,
        module: data.module,
        recordId: data.recordId ?? null,
        description: data.description,
        ip: clientIp(req),
      }),
    );

    res.json({ ok: true });
  }),
);

export default router;
