import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { forbidden, parse, wrap } from '../lib/http.js';
import { requireAuth, requirePermission } from '../lib/auth.js';
import { clientIp } from '../lib/util.js';
import {
  applyManualAdjustment,
  confirmLoanDefault,
  decideMemberEligibility,
  enrolActiveMembers,
  getUcsMemberDetail,
  getUcsOverview,
  getUcsSettings,
  listUcsProfiles,
  previewManualUcsAssessment,
  confirmManualUcsAssessment,
  runScheduledUcsAssessments,
  saveUcsTier,
  updateUcsSettings,
} from '../services/ucs.service.js';

const router = Router();

function requireSuperAdmin(req, _res, next) {
  if (!req.access?.roles?.includes('super_admin')) {
    return next(forbidden('Unity Credit Score (UCS) is restricted to Super Admin only'));
  }
  next();
}

router.use(requireAuth, requireSuperAdmin);

router.get(
  '/overview',
  requirePermission('ucs', 'view'),
  wrap(async (req, res) => {
    const data = await getUcsOverview(req.user.society_id);
    res.json(data);
  }),
);

router.get(
  '/settings',
  requirePermission('ucs', 'view'),
  wrap(async (req, res) => {
    const settings = await getUcsSettings(req.user.society_id);
    res.json({ settings });
  }),
);

router.patch(
  '/settings',
  requirePermission('ucs', 'configure'),
  wrap(async (req, res) => {
    const body = parse(
      z.object({
        enabled: z.boolean().optional(),
        initial_score: z.number().int().min(-100).max(900).optional(),
        max_score: z.number().int().min(-100).max(900).optional(),
        min_score: z.number().int().min(-1000).max(900).optional(),
        first_assessment_days: z.number().int().min(1).max(365).optional(),
        cycle_days: z.number().int().min(1).max(90).optional(),
        daily_deposit_leaves: z.number().int().min(0).max(31).optional(),
        missed_deposit_penalty: z.number().int().min(0).max(100).optional(),
        missed_emi_penalty: z.number().int().min(0).max(100).optional(),
        loan_default_penalty: z.number().int().min(0).max(2000).optional(),
        emi_grace_days: z.number().int().min(0).max(30).optional(),
        historical_enrolment_policy: z.enum(['fresh_observation', 'manual_review']).optional(),
        auto_notify_eligibility: z.boolean().optional(),
      }),
      req.body,
    );
    const settings = await updateUcsSettings(req.user, req.user.society_id, body, clientIp(req));
    res.json({ settings });
  }),
);

router.get(
  '/members',
  requirePermission('ucs', 'view'),
  wrap(async (req, res) => {
    const rows = await listUcsProfiles(req.user.society_id, {
      search: String(req.query.search || ''),
      status: String(req.query.status || ''),
      eligibility: String(req.query.eligibility || ''),
    });
    res.json({ members: rows });
  }),
);

router.get(
  '/members/:memberId',
  requirePermission('ucs', 'view'),
  wrap(async (req, res) => {
    const detail = await getUcsMemberDetail(req.user.society_id, req.params.memberId);
    res.json(detail);
  }),
);

router.post(
  '/enrol',
  requirePermission('ucs', 'manage'),
  wrap(async (req, res) => {
    const body = parse(
      z.object({
        memberIds: z.array(z.string().uuid()).optional().nullable(),
        observationStartDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
      }),
      req.body || {},
    );
    const result = await enrolActiveMembers(req.user, req.user.society_id, body, clientIp(req));
    res.json(result);
  }),
);

router.post(
  '/assessments/run',
  requirePermission('ucs', 'manage'),
  wrap(async (req, res) => {
    const body = parse(
      z.object({
        asOfDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
      }),
      req.body || {},
    );
    const result = await runScheduledUcsAssessments({
      societyId: req.user.society_id,
      asOfDate: body.asOfDate || null,
      actor: req.user,
    });
    res.json(result);
  }),
);

router.post(
  '/members/:memberId/manual-preview',
  requirePermission('ucs', 'manage'),
  wrap(async (req, res) => {
    const body = parse(
      z.object({
        asOfDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
      }),
      req.body || {},
    );
    const preview = await previewManualUcsAssessment(req.user.society_id, req.params.memberId, body.asOfDate || null);
    res.json({ preview });
  }),
);

router.post(
  '/members/:memberId/manual-confirm',
  requirePermission('ucs', 'manage'),
  wrap(async (req, res) => {
    const body = parse(
      z.object({
        reason: z.string().min(5).max(500),
        asOfDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
      }),
      req.body,
    );
    const result = await confirmManualUcsAssessment(req.user, req.user.society_id, req.params.memberId, body, clientIp(req));
    res.json(result);
  }),
);

router.get(
  '/assessments',
  requirePermission('ucs', 'view'),
  wrap(async (req, res) => {
    const rows = await query(
      `SELECT a.*, m.member_number, m.full_name
         FROM ucs_assessments a
         JOIN members m ON m.id = a.member_id
        WHERE a.society_id = ?
        ORDER BY a.period_end DESC, a.created_at DESC
        LIMIT 200`,
      [req.user.society_id],
    );
    res.json({ assessments: rows });
  }),
);

router.get(
  '/events',
  requirePermission('ucs', 'view'),
  wrap(async (req, res) => {
    const rows = await query(
      `SELECT e.*, m.member_number, m.full_name
         FROM ucs_score_events e
         JOIN members m ON m.id = e.member_id
        WHERE e.society_id = ?
        ORDER BY e.event_date DESC, e.created_at DESC
        LIMIT 300`,
      [req.user.society_id],
    );
    res.json({ events: rows });
  }),
);

router.post(
  '/defaults/confirm',
  requirePermission('ucs', 'adjust'),
  wrap(async (req, res) => {
    const body = parse(
      z.object({
        member_id: z.string().uuid(),
        loan_application_id: z.string().uuid(),
        event_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        reason: z.string().min(5).max(500),
      }),
      req.body,
    );
    const result = await confirmLoanDefault(req.user, req.user.society_id, body, clientIp(req));
    res.json(result);
  }),
);

router.post(
  '/adjustments',
  requirePermission('ucs', 'adjust'),
  wrap(async (req, res) => {
    const body = parse(
      z.object({
        member_id: z.string().uuid(),
        event_type: z.enum(['manual_adjustment', 'waiver']),
        points_delta: z.number().int().min(-1000).max(1000).optional(),
        target_event_id: z.string().uuid().optional(),
        reason: z.string().min(5).max(500),
      }),
      req.body,
    );
    const result = await applyManualAdjustment(req.user, req.user.society_id, body, clientIp(req));
    res.json(result);
  }),
);

router.get(
  '/tiers',
  requirePermission('ucs', 'view'),
  wrap(async (req, res) => {
    const [tiers, loanProducts] = await Promise.all([
      query('SELECT * FROM ucs_eligibility_tiers WHERE society_id = ? ORDER BY min_score DESC', [req.user.society_id]),
      query('SELECT id, code, name, max_amount FROM loan_products WHERE society_id = ? AND is_active = 1 ORDER BY name', [req.user.society_id]),
    ]);
    res.json({ tiers, loanProducts });
  }),
);

router.post(
  '/tiers',
  requirePermission('ucs', 'configure'),
  wrap(async (req, res) => {
    const body = parse(
      z.object({
        id: z.string().uuid().optional(),
        tier_name: z.string().min(2).max(80),
        min_score: z.number().int().min(-100).max(900),
        max_score: z.number().int().min(-100).max(900),
        min_membership_days: z.number().int().min(0).max(3650),
        min_savings_balance: z.number().min(0),
        min_share_capital: z.number().min(0),
        max_missed_deposit_days: z.number().int().min(0).max(365),
        max_missed_emis: z.number().int().min(0).max(100),
        max_active_loans: z.number().int().min(0).max(20),
        allow_confirmed_default: z.boolean().default(false),
        require_kyc_verified: z.boolean().default(true),
        max_loan_amount: z.number().min(0),
        eligible_product_ids: z.array(z.string().uuid()).optional(),
        requires_super_admin_approval: z.boolean().optional(),
        is_active: z.boolean().optional(),
      }),
      req.body,
    );
    const tier = await saveUcsTier(req.user, req.user.society_id, body, clientIp(req));
    res.json({ tier });
  }),
);

router.post(
  '/members/:memberId/eligibility',
  requirePermission('ucs', 'approve_eligibility'),
  wrap(async (req, res) => {
    const body = parse(
      z.object({
        decision: z.enum(['pending_review', 'approved', 'hold', 'rejected', 'revoked']),
        tier_id: z.string().uuid().optional().nullable(),
        approved_limit: z.number().min(0).optional().nullable(),
        remarks: z.string().min(5).max(500),
        authorize_notification: z.boolean().optional().default(false),
        is_exception: z.boolean().optional().default(false),
      }),
      req.body,
    );
    const result = await decideMemberEligibility(req.user, req.user.society_id, req.params.memberId, body, clientIp(req));
    res.json(result);
  }),
);

router.get(
  '/audit',
  requirePermission('ucs', 'view'),
  wrap(async (req, res) => {
    const logs = await query(
      `SELECT * FROM audit_logs
        WHERE society_id = ? AND module LIKE 'ucs_%'
        ORDER BY created_at DESC
        LIMIT 200`,
      [req.user.society_id],
    );
    res.json({ logs });
  }),
);

export default router;
