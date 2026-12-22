import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { requireAnyPermission } from '../lib/auth.js';
import { forbidden, parse, wrap } from '../lib/http.js';
import { resolveSociety } from '../lib/society-scope.js';
import { clientIp } from '../lib/util.js';
import {
  getEmiRoundingAudit,
  getEmiRoundingSettings,
  getRoundOffReport,
  updateEmiRoundingSettings,
} from '../services/emi-rounding.js';

const router = Router();
router.use(resolveSociety);

function requireSuperAdmin(req, _res, next) {
  const roles = req.access?.roles ?? [];
  if (!req.user || !Array.isArray(roles) || !roles.includes('super_admin')) {
    return next(forbidden('Only Super Admin is authorized to manage EMI Rounding settings.'));
  }
  next();
}

router.get(
  '/settings',
  requireSuperAdmin,
  wrap(async (req, res) => {
    const [settings, incomeHeads, products] = await Promise.all([
      getEmiRoundingSettings(req.user.society_id),
      query(
        `SELECT id, code, name FROM account_heads
          WHERE society_id = ? AND account_type = 'income' AND is_active = 1
          ORDER BY code`,
        [req.user.society_id],
      ),
      query(
        `SELECT id, code, name, repayment_frequency, interest_method
           FROM loan_products WHERE society_id = ? AND is_active = 1 ORDER BY name`,
        [req.user.society_id],
      ),
    ]);
    res.json({ settings, income_heads: incomeHeads, products });
  }),
);

const updateSchema = z.object({
  enabled: z.boolean(),
  scope: z.enum(['global', 'selected_products']),
  product_ids: z.array(z.string().uuid()).default([]),
  round_off_account_code: z.string().min(1).max(20),
  effective_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional().or(z.literal('')),
  treatment: z.enum(['adjust_final_installment', 'recognize_gain']),
});

const handleUpdate = wrap(async (req, res) => {
  const body = parse(updateSchema, req.body);
  res.json(await updateEmiRoundingSettings(req.user.society_id, req.user, body, clientIp(req)));
});

router.put('/settings', requireSuperAdmin, handleUpdate);
router.patch('/settings', requireSuperAdmin, handleUpdate);

router.get(
  '/settings/audit',
  requireSuperAdmin,
  wrap(async (req, res) => {
    res.json(await getEmiRoundingAudit(req.user.society_id));
  }),
);

router.get(
  '/report',
  requireAnyPermission([
    ['loans', 'view'],
    ['reports', 'view'],
    ['ca_audit', 'view'],
  ]),
  wrap(async (req, res) => {
    const report = await getRoundOffReport(req.user.society_id, req.query);
    res.json(report);
  }),
);

export default router;
