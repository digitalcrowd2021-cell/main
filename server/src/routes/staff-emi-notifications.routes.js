import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { requirePermission } from '../lib/auth.js';
import { forbidden, parse, wrap } from '../lib/http.js';
import { resolveSociety } from '../lib/society-scope.js';
import { clientIp } from '../lib/util.js';
import {
  createLoanFollowup,
  getStaffEmiSettings,
  getStaffEmiSummary,
  getStaffPopupPayload,
  listLoanFollowups,
  listStaffEmiReminders,
  listStaffNotifications,
  markAllStaffNotificationsRead,
  markStaffNotificationRead,
  recordStaffPopupAction,
  runStaffEmiReminderCycleForSociety,
  updateStaffEmiSettings,
} from '../services/staff-emi-notifications.js';

const router = Router();
router.use(resolveSociety);

function requireSuperAdmin(req, _res, next) {
  const roles = req.access?.roles ?? [];
  if (!req.user || !Array.isArray(roles) || !roles.includes('super_admin')) {
    return next(forbidden('Only Super Admin is authorized to modify EMI Notification Settings.'));
  }
  next();
}

router.get(
  '/config',
  requirePermission('loans', 'view'),
  wrap(async (req, res) => {
    const s = await getStaffEmiSettings(req.user.society_id);
    res.json({
      enabled: Boolean(s.enabled),
      login_popup_enabled: Boolean(s.login_popup_enabled),
      bell_enabled: Boolean(s.bell_enabled),
      upcoming_days_before: Number(s.upcoming_days_before || 1),
      default_snooze_minutes: Number(s.default_snooze_minutes || 30),
      auto_refresh_seconds: Math.max(15, Number(s.auto_refresh_seconds || 60)),
      popup_frequency: s.popup_frequency,
      staff_visibility: s.staff_visibility,
    });
  }),
);

router.get(
  '/summary',
  requirePermission('loans', 'view'),
  wrap(async (req, res) => {
    const summary = await getStaffEmiSummary(
      req.user.society_id,
      req.user,
      req.access?.roles ?? [],
      req.user.branch_id ?? null,
    );
    res.json(summary);
  }),
);

router.get(
  '/list',
  requirePermission('loans', 'view'),
  wrap(async (req, res) => {
    const data = await listStaffEmiReminders(
      req.user.society_id,
      req.user,
      req.access?.roles ?? [],
      req.user.branch_id ?? null,
      req.query,
    );
    res.json(data);
  }),
);

router.get(
  '/filters-meta',
  requirePermission('loans', 'view'),
  wrap(async (req, res) => {
    const [products, staff] = await Promise.all([
      query(
        'SELECT id, code, name, repayment_frequency FROM loan_products WHERE society_id = ? ORDER BY name',
        [req.user.society_id],
      ),
      query(
        'SELECT id, full_name, email FROM users WHERE society_id = ? AND is_active = 1 ORDER BY full_name',
        [req.user.society_id],
      ),
    ]);
    res.json({ products, staff });
  }),
);

router.get(
  '/notifications',
  requirePermission('loans', 'view'),
  wrap(async (req, res) => {
    const data = await listStaffNotifications(
      req.user.society_id,
      req.user,
      req.access?.roles ?? [],
      {
        limit: req.query.limit,
        offset: req.query.offset,
        unread_only: req.query.unread_only === 'true' || req.query.unread_only === '1',
      },
    );
    res.json(data);
  }),
);

router.post(
  '/notifications/:id/read',
  requirePermission('loans', 'view'),
  wrap(async (req, res) => {
    res.json(await markStaffNotificationRead(req.user.society_id, req.user.id, req.params.id));
  }),
);

router.post(
  '/notifications/read-all',
  requirePermission('loans', 'view'),
  wrap(async (req, res) => {
    res.json(await markAllStaffNotificationsRead(req.user.society_id, req.user, req.access?.roles ?? []));
  }),
);

router.get(
  '/popup',
  requirePermission('loans', 'view'),
  wrap(async (req, res) => {
    res.json(
      await getStaffPopupPayload(
        req.user.society_id,
        req.user,
        req.access?.roles ?? [],
        req.user.branch_id ?? null,
      ),
    );
  }),
);

router.post(
  '/popup/action',
  requirePermission('loans', 'view'),
  wrap(async (req, res) => {
    const body = parse(
      z.object({
        action: z.enum(['shown', 'snooze', 'dismiss']),
        snooze_minutes: z.coerce.number().int().min(1).max(480).optional(),
      }),
      req.body,
    );
    res.json(await recordStaffPopupAction(req.user.society_id, req.user.id, body.action, body.snooze_minutes));
  }),
);

router.get(
  '/followups',
  requirePermission('loans', 'view'),
  wrap(async (req, res) => {
    const { loan_id } = parse(z.object({ loan_id: z.string().uuid() }), req.query);
    res.json(await listLoanFollowups(req.user.society_id, loan_id));
  }),
);

router.post(
  '/followups',
  requirePermission('loans', 'view'),
  wrap(async (req, res) => {
    const body = parse(
      z.object({
        loan_id: z.string().uuid(),
        schedule_id: z.string().uuid().optional().nullable(),
        status: z.enum([
          'member_contacted',
          'promised_to_pay',
          'not_reachable',
          'followup_scheduled',
          'payment_collected',
          'escalated_to_admin',
        ]),
        remarks: z.string().max(1000).optional().nullable(),
        promised_payment_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable().or(z.literal('')),
        next_followup_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable().or(z.literal('')),
      }),
      req.body,
    );
    res.status(201).json(await createLoanFollowup(req.user.society_id, req.user, body, clientIp(req)));
  }),
);

router.get(
  '/settings',
  requireSuperAdmin,
  wrap(async (req, res) => {
    res.json(await getStaffEmiSettings(req.user.society_id));
  }),
);

const settingsBodySchema = z.object({
  enabled: z.boolean(),
  login_popup_enabled: z.boolean(),
  bell_enabled: z.boolean(),
  upcoming_enabled: z.boolean(),
  upcoming_days_before: z.coerce.number().int().min(1).max(30),
  morning_reminder_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM 24h format'),
  evening_pending_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM 24h format'),
  overdue_frequency_days: z.string().regex(/^\d+(,\d+)*$/, 'Comma-separated integers e.g. 1,3,7,30'),
  minor_overdue_max_days: z.coerce.number().int().min(1).max(30),
  moderate_overdue_max_days: z.coerce.number().int().min(2).max(60),
  serious_overdue_max_days: z.coerce.number().int().min(3).max(180),
  critical_overdue_min_days: z.coerce.number().int().min(4).max(365),
  partial_payment_alerts: z.boolean(),
  payment_confirmation_alerts: z.boolean(),
  reversal_alerts: z.boolean(),
  followup_reminders_enabled: z.boolean(),
  default_snooze_minutes: z.coerce.number().int().min(5).max(240),
  auto_refresh_seconds: z.coerce.number().int().min(15).max(600),
  popup_frequency: z.enum(['once_per_day', 'every_login', 'disabled']),
  retention_days: z.coerce.number().int().min(7).max(730),
  staff_visibility: z.enum(['all_staff', 'assigned_only']),
});

const handleUpdateSettings = wrap(async (req, res) => {
  const body = parse(settingsBodySchema, req.body);
  res.json(await updateStaffEmiSettings(req.user.society_id, req.user, body, clientIp(req)));
});

router.put('/settings', requireSuperAdmin, handleUpdateSettings);
router.patch('/settings', requireSuperAdmin, handleUpdateSettings);

router.get(
  '/settings/audit',
  requireSuperAdmin,
  wrap(async (req, res) => {
    const rows = await query(
      `SELECT al.id, al.action, al.description, al.old_value, al.new_value, al.created_at,
              u.full_name AS actor_name
         FROM audit_logs al
         LEFT JOIN users u ON u.id = al.actor_id
        WHERE al.society_id = ? AND al.module = 'staff_emi_settings'
        ORDER BY al.created_at DESC
        LIMIT 30`,
      [req.user.society_id],
    );
    res.json(rows);
  }),
);

router.post(
  '/run-cycle',
  requireSuperAdmin,
  wrap(async (req, res) => {
    res.json(await runStaffEmiReminderCycleForSociety(req.user.society_id));
  }),
);

export default router;
