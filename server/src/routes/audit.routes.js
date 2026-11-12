import { Router } from 'express';
import { z } from 'zod';
import { query, queryOne } from '../db.js';
import { parse, wrap } from '../lib/http.js';
import { requirePermission } from '../lib/auth.js';
import { transaction } from '../db.js';
import { clientIp } from '../lib/util.js';
import { writeAudit } from '../services/core.js';

const router = Router();

router.post(
  '/list',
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

    const where = [];
    const params = [];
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

    const countRow = await queryOne(`SELECT COUNT(*) AS c FROM audit_logs ${whereSql}`, params);
    const total = Number(countRow?.c ?? 0);

    const start = (data.page - 1) * data.pageSize;
    const rows = await query(
      `SELECT * FROM audit_logs ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      [...params, data.pageSize, start],
    );

    res.json({ items: rows ?? [], total, page: data.page, pageSize: data.pageSize });
  }),
);

router.post(
  '/log',
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        action: z.string().min(1),
        module: z.string().min(1),
        description: z.string().min(1),
        recordId: z.string().optional(),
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
