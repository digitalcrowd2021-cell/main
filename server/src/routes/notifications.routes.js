import { Router } from 'express';
import { execute, query, queryOne } from '../db.js';
import { requirePermission } from '../lib/auth.js';
import { notFound, wrap } from '../lib/http.js';
import { getNotificationProviderStatus, processNotificationQueue } from '../services/notifications.js';

const router = Router();

router.get(
  '/providers',
  requirePermission('notifications', 'view'),
  wrap(async (_req, res) => {
    res.json(getNotificationProviderStatus());
  }),
);

router.get(
  '/',
  requirePermission('notifications', 'view'),
  wrap(async (req, res) => {
    const channel = typeof req.query.channel === 'string' ? req.query.channel : 'all';
    const status = typeof req.query.status === 'string' ? req.query.status : 'all';
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const page = Math.max(1, Number(req.query.page || 1));
    const pageSize = Math.min(200, Math.max(5, Number(req.query.pageSize || 25)));
    const offset = (page - 1) * pageSize;

    const where = ['1=1'];
    const params = [];
    if (channel && channel !== 'all') {
      where.push('tn.channel = ?');
      params.push(channel);
    }
    if (status && status !== 'all') {
      where.push('tn.status = ?');
      params.push(status);
    }
    if (search) {
      const t = `%${search}%`;
      where.push('(tn.title LIKE ? OR tn.message LIKE ? OR m.full_name LIKE ? OR tn.recipient_address LIKE ?)');
      params.push(t, t, t, t);
    }

    const whereSql = `WHERE ${where.join(' AND ')}`;
    const [countRow, rows, statsRow] = await Promise.all([
      queryOne(
        `SELECT COUNT(*) AS c
           FROM transaction_notifications tn
           LEFT JOIN members m ON m.id = tn.member_id
         ${whereSql}`,
        params,
      ),
      query(
        `SELECT tn.*, m.full_name AS member_name, m.member_number
           FROM transaction_notifications tn
           LEFT JOIN members m ON m.id = tn.member_id
         ${whereSql}
          ORDER BY tn.created_at DESC
          LIMIT ? OFFSET ?`,
        [...params, pageSize, offset],
      ),
      queryOne(`
        SELECT
          COUNT(*) AS total,
          SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending,
          SUM(CASE WHEN status = 'sent' THEN 1 ELSE 0 END) AS sent,
          SUM(CASE WHEN status = 'delivered' THEN 1 ELSE 0 END) AS delivered,
          SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed
        FROM transaction_notifications
      `),
    ]);

    res.json({
      total: Number(countRow?.c ?? 0),
      page,
      pageSize,
      rows: rows.map((row) => row.channel === 'push' ? { ...row, recipient_address: null } : row),
      stats: {
        total: Number(statsRow?.total ?? 0),
        pending: Number(statsRow?.pending ?? 0),
        sent: Number(statsRow?.sent ?? 0),
        delivered: Number(statsRow?.delivered ?? 0),
        failed: Number(statsRow?.failed ?? 0),
      },
    });
  }),
);

router.post(
  '/process',
  requirePermission('notifications', 'retry'),
  wrap(async (_req, res) => {
    const result = await processNotificationQueue({ limit: 50 });
    res.json({ ok: true, ...result });
  }),
);

router.post(
  '/:id/retry',
  requirePermission('notifications', 'retry'),
  wrap(async (req, res) => {
    const row = await queryOne(`SELECT id, channel FROM transaction_notifications WHERE id = ?`, [req.params.id]);
    if (!row) throw notFound('Notification not found');
    if (row.channel === 'in_app') {
      await execute(`UPDATE transaction_notifications SET status = 'sent', error_message = NULL WHERE id = ?`, [row.id]);
      return res.json({ ok: true, processed: 1, sent: 1 });
    }
    await execute(
      `UPDATE transaction_notifications
          SET status = 'pending', attempt_count = 0, next_retry_at = NULL, error_message = NULL
        WHERE id = ?`,
      [row.id],
    );
    const result = await processNotificationQueue({ limit: 10 });
    res.json({ ok: true, ...result });
  }),
);

export default router;
