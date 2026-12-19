import { requireSocietyBooks, resolveSociety } from '../lib/society-scope.js';
import { Router } from 'express';
import { z } from 'zod';
import { execute, query, queryOne, transaction } from '../db.js';
import { badRequest, forbidden, parse, wrap } from '../lib/http.js';
import { clientIp, parseJson } from '../lib/util.js';
import { defaultSocietyId, writeAudit } from '../services/core.js';
import {
  dispatchMemberEventNotification,
  getNotificationProviderStatus,
  processNotificationQueue,
} from '../services/notifications.js';
import { runReminderCycle } from '../services/emi-reminder-scheduler.js';

const router = Router();

router.use((req, _res, next) => {
  const roles = req.access?.roles ?? [];
  if (!req.user || !Array.isArray(roles) || !roles.includes('super_admin')) {
    return next(forbidden('Only Super Admin is authorized to manage notifications and reminders.'));
  }
  next();
});

router.use(resolveSociety, requireSocietyBooks);

router.get(
  '/overview',
  wrap(async (req, res) => {
    const societyId = req.user.society_id;
    const [settings, templates, deviceCountRow, statsRows] = await Promise.all([
      queryOne(`SELECT ns.*, dd.setting_value AS daily_enabled
                  FROM notification_settings ns
                  LEFT JOIN system_settings dd ON dd.society_id=ns.society_id AND dd.setting_key='daily_deposit_reminders'
                 WHERE ns.society_id = ? LIMIT 1`, [societyId]),
      query(`SELECT * FROM notification_templates ORDER BY category, event_key`),
      queryOne(`SELECT COUNT(*) AS active_devices, COUNT(DISTINCT d.member_id) AS active_members FROM member_device_tokens d
                 JOIN members m ON m.id=d.member_id WHERE d.is_active=1 AND m.society_id=?`, [societyId]),
      query(
        `SELECT tn.status, COUNT(*) AS cnt
           FROM transaction_notifications tn JOIN members m ON m.id=tn.member_id
          WHERE tn.channel='push' AND m.society_id=?
          GROUP BY tn.status`, [societyId],
      ),
    ]);

    const stats = { pending: 0, sent: 0, delivered: 0, failed: 0 };
    for (const r of statsRows ?? []) {
      if (r.status in stats) stats[r.status] = Number(r.cnt || 0);
    }

    res.json({
      providers: getNotificationProviderStatus(),
      settings: settings
        ? {
            ...settings,
            push_enabled: !!settings.push_enabled,
            emi_reminders_enabled: !!settings.emi_reminders_enabled,
            fd_reminders_enabled: !!settings.fd_reminders_enabled,
            rd_reminders_enabled: !!settings.rd_reminders_enabled,
            daily_reminders_enabled: parseJson(settings.daily_enabled) === true,
            disabled_events: parseJson(settings.disabled_events_json) ?? [],
          }
        : null,
      templates: (templates ?? []).map((t) => ({ ...t, is_enabled: !!t.is_enabled })),
      devices: {
        active_devices: Number(deviceCountRow?.active_devices ?? 0),
        active_members: Number(deviceCountRow?.active_members ?? 0),
      },
      push_stats: stats,
    });
  }),
);

router.put(
  '/settings',
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        push_enabled: z.boolean().optional(),
        emi_reminders_enabled: z.boolean().optional(),
        fd_reminders_enabled: z.boolean().optional(),
        rd_reminders_enabled: z.boolean().optional(),
        daily_reminders_enabled: z.boolean().optional(),
        reminder_time_ist: z.string().regex(/^\d{2}:\d{2}$/, 'Time must be HH:MM').optional(),
        emi_days_before: z.string().max(32).optional(),
        emi_overdue_days: z.string().max(32).optional(),
        fd_days_before: z.string().max(32).optional(),
        rd_days_before: z.string().max(32).optional(),
        disabled_events: z.array(z.string()).optional(),
      }),
      req.body ?? {},
    );

    const societyId = req.user.society_id;
    await transaction(async (tx) => {
      if (data.daily_reminders_enabled !== undefined) {
        await tx.execute(
          `INSERT INTO system_settings (id,society_id,setting_key,setting_value)
           VALUES (UUID(),?,'daily_deposit_reminders',?)
           ON DUPLICATE KEY UPDATE setting_value=VALUES(setting_value)`,
          [societyId, JSON.stringify(data.daily_reminders_enabled)],
        );
      }
      await tx.execute(
        `UPDATE notification_settings
            SET push_enabled = COALESCE(?, push_enabled),
                emi_reminders_enabled = COALESCE(?, emi_reminders_enabled),
                fd_reminders_enabled = COALESCE(?, fd_reminders_enabled),
                rd_reminders_enabled = COALESCE(?, rd_reminders_enabled),
                reminder_time_ist = COALESCE(?, reminder_time_ist),
                emi_days_before = COALESCE(?, emi_days_before),
                emi_overdue_days = COALESCE(?, emi_overdue_days),
                fd_days_before = COALESCE(?, fd_days_before),
                rd_days_before = COALESCE(?, rd_days_before),
                disabled_events_json = COALESCE(?, disabled_events_json),
                updated_by = ?
          WHERE society_id = ?`,
        [
          data.push_enabled === undefined ? null : data.push_enabled ? 1 : 0,
          data.emi_reminders_enabled === undefined ? null : data.emi_reminders_enabled ? 1 : 0,
          data.fd_reminders_enabled === undefined ? null : data.fd_reminders_enabled ? 1 : 0,
          data.rd_reminders_enabled === undefined ? null : data.rd_reminders_enabled ? 1 : 0,
          data.reminder_time_ist ?? null,
          data.emi_days_before ?? null,
          data.emi_overdue_days ?? null,
          data.fd_days_before ?? null,
          data.rd_days_before ?? null,
          data.disabled_events ? JSON.stringify(data.disabled_events) : null,
          req.user.id,
          societyId,
        ],
      );
      await writeAudit(tx, req.user, {
        action: 'update',
        module: 'notifications',
        recordId: societyId,
        description: 'Updated push notification & reminder settings',
        newValue: data,
        ip: clientIp(req),
      });
    });

    res.json({ ok: true });
  }),
);

router.put(
  '/templates/:eventKey',
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        is_enabled: z.boolean().optional(),
        title_tpl: z.string().min(2).max(190).optional(),
        body_tpl: z.string().min(2).max(1000).optional(),
      }),
      req.body ?? {},
    );
    await execute(
      `UPDATE notification_templates
          SET is_enabled = COALESCE(?, is_enabled),
              title_tpl = COALESCE(?, title_tpl),
              body_tpl = COALESCE(?, body_tpl)
        WHERE event_key = ?`,
      [
        data.is_enabled === undefined ? null : data.is_enabled ? 1 : 0,
        data.title_tpl ?? null,
        data.body_tpl ?? null,
        req.params.eventKey,
      ],
    );
    res.json({ ok: true });
  }),
);

router.get(
  '/logs',
  wrap(async (req, res) => {
    const status = typeof req.query.status === 'string' ? req.query.status : 'all';
    const channel = typeof req.query.channel === 'string' ? req.query.channel : 'all';
    const page = Math.max(1, Number(req.query.page || 1));
    const pageSize = Math.min(100, Math.max(10, Number(req.query.pageSize || 30)));
    const offset = (page - 1) * pageSize;

    const where = ['EXISTS (SELECT 1 FROM members owner WHERE owner.id=tn.member_id AND owner.society_id=?)'];
    const params = [req.user.society_id];
    if (status && status !== 'all') {
      where.push('tn.status = ?');
      params.push(status);
    }
    if (channel && channel !== 'all') {
      where.push('tn.channel = ?');
      params.push(channel);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

    const countRow = await queryOne(`SELECT COUNT(*) AS c FROM transaction_notifications tn ${whereSql}`, params);
    const rows = await query(
      `SELECT tn.*, m.full_name AS member_name, m.member_number
         FROM transaction_notifications tn
         LEFT JOIN members m ON m.id = tn.member_id
        ${whereSql}
        ORDER BY tn.created_at DESC
        LIMIT ? OFFSET ?`,
      [...params, pageSize, offset],
    );

    res.json({
      total: Number(countRow?.c ?? 0),
      page,
      pageSize,
      items: rows.map((row) => row.channel === 'push' ? { ...row, recipient_address: null } : row),
    });
  }),
);

router.post(
  '/retry-failed',
  wrap(async (req, res) => {
    await execute(
      `UPDATE transaction_notifications
          SET status = 'pending', attempt_count = 0, next_retry_at = NULL, error_message = NULL
        WHERE status = 'failed' AND channel != 'in_app'
          AND member_id IN (SELECT id FROM members WHERE society_id=?)`, [req.user.society_id],
    );
    const result = await processNotificationQueue({ limit: 50, societyId: req.user.society_id });
    res.json({ ok: true, ...result });
  }),
);

router.post(
  '/run-reminders',
  wrap(async (req, res) => {
    const result = await runReminderCycle({ force: true, societyId: req.user.society_id });
    res.json({ ok: true, ...result });
  }),
);

router.post(
  '/send-test',
  wrap(async (req, res) => {
    const { member_id, title, message } = parse(
      z.object({
        member_id: z.string().uuid(),
        title: z.string().min(2).max(180).default('Unity Credit Test Alert'),
        message: z.string().min(2).max(500).default('This is a test notification from Unity Credit Super Admin.'),
      }),
      req.body ?? {},
    );
    const societyId = req.user.society_id || await defaultSocietyId({ queryOne });
    const target = await queryOne("SELECT id FROM members WHERE id = ? AND society_id = ? AND status = 'active' AND deleted_at IS NULL", [member_id, societyId]);
    if (!target) throw badRequest('Choose an active member of this society');
    const outcome = await dispatchMemberEventNotification({
      memberId: member_id,
      eventType: 'announcement',
      title,
      message,
      idempotencyBase: `test:${member_id}:${Date.now()}`,
      deepLink: '/member/notifications',
    });
    res.json(outcome ?? { ok: false, reason: 'Notifications disabled for this event' });
  }),
);

router.post(
  '/announce',
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        send_to_all: z.boolean().default(false),
        member_ids: z.array(z.string().uuid()).optional(),
        title: z.string().trim().min(3).max(180),
        message: z.string().trim().min(5).max(800),
      }),
      req.body ?? {},
    );

    const societyId = req.user.society_id || await defaultSocietyId({ queryOne });
    let targets = [];
    if (data.send_to_all) {
      targets = await query(`SELECT id FROM members WHERE society_id = ? AND status = 'active' AND deleted_at IS NULL`, [societyId]);
    } else if (data.member_ids && data.member_ids.length > 0) {
      targets = await query("SELECT id FROM members WHERE society_id = ? AND status = 'active' AND deleted_at IS NULL AND id IN (?)", [societyId, data.member_ids]);
      if (targets.length !== new Set(data.member_ids).size) throw badRequest('Choose only active members of this society');
    } else {
      throw badRequest('Select at least one member or enable Send to All');
    }

    const batchKey = `ann:${Date.now()}`;
    for (const m of targets) {
      await dispatchMemberEventNotification({
        memberId: m.id,
        eventType: 'announcement',
        title: data.title,
        message: data.message,
        idempotencyBase: `${batchKey}:${m.id}`,
        deepLink: '/member/notifications',
      });
    }

    res.json({ ok: true, count: targets.length });
  }),
);

export default router;
