import { requireSocietyBooks, resolveSociety } from '../lib/society-scope.js';
import { Router } from 'express';
import { z } from 'zod';
import { query, queryOne, transaction } from '../db.js';
import { parse, wrap, notFound, forbidden } from '../lib/http.js';
import { requirePermission } from '../lib/auth.js';
import { clientIp, newId, orNull, parseJson } from '../lib/util.js';
import { writeAudit } from '../services/core.js';
import { getWithdrawalVerificationSettings } from '../services/withdrawal-verification.js';

const router = Router();
router.use(resolveSociety);

const societySchema = z.object({
  name: z.string().min(1),
  registration_number: z.string().optional().nullable(),
  registration_date: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
  city: z.string().optional().nullable(),
  district: z.string().optional().nullable(),
  state: z.string().optional().nullable(),
  pincode: z.string().optional().nullable(),
  contact_number: z.string().optional().nullable(),
  email: z.string().optional().nullable(),
  pan: z.string().optional().nullable(),
  gstin: z.string().optional().nullable(),
  logo_url: z.string().optional().nullable(),
  financial_year_start: z.string().optional().nullable(),
  financial_year_end: z.string().optional().nullable(),
  working_days: z.array(z.string()).default([]),
});

const shapeSociety = (s) =>
  s
    ? {
        ...s,
        working_days: parseJson(s.working_days),
        holidays: parseJson(s.holidays),
        interest_config: parseJson(s.interest_config),
      }
    : null;

router.get(
  '/',
  requirePermission('society', 'view'),
  wrap(async (req, res) => {
    const society = await queryOne('SELECT * FROM societies WHERE id=?', [req.user.society_id]);
    if (!society) return res.json({ society: null, branches: [], series: [] });

    const [branches, series] = await Promise.all([
      query('SELECT * FROM branches WHERE society_id = ? AND (? IS NULL OR id=?) ORDER BY code', [society.id, req.user.branch_id ?? null, req.user.branch_id ?? null]),
      query('SELECT * FROM numbering_series WHERE society_id = ? ORDER BY series_key', [society.id]),
    ]);
    res.json({ society: shapeSociety(society), branches: branches ?? [], series: series ?? [] });
  }),
);

router.post(
  '/update',
  requireSocietyBooks,
  requirePermission('society', 'edit'),
  wrap(async (req, res) => {
    const data = parse(z.object({ id: z.string().min(1), values: societySchema }), req.body);
    if (data.id !== req.user.society_id) throw notFound('Society not found');
    const clean = Object.fromEntries(
      Object.entries(data.values).map(([k, v]) => [k, v === '' ? null : v]),
    );

    await transaction(async (tx) => {
      const before = await tx.queryOne('SELECT * FROM societies WHERE id = ?', [data.id]);
      if (!before) throw notFound('Society not found');

      await tx.execute(
        `UPDATE societies SET name=?, registration_number=?, registration_date=?, address=?, city=?, district=?,
            state=?, pincode=?, contact_number=?, email=?, pan=?, gstin=?, logo_url=?, financial_year_start=?,
            financial_year_end=?, working_days=?
          WHERE id=?`,
        [
          clean.name,
          orNull(clean.registration_number),
          orNull(clean.registration_date),
          orNull(clean.address),
          orNull(clean.city),
          orNull(clean.district),
          orNull(clean.state),
          orNull(clean.pincode),
          orNull(clean.contact_number),
          orNull(clean.email),
          orNull(clean.pan),
          orNull(clean.gstin),
          orNull(clean.logo_url),
          orNull(clean.financial_year_start),
          orNull(clean.financial_year_end),
          JSON.stringify(clean.working_days ?? []),
          data.id,
        ],
      );

      await writeAudit(tx, req.user, {
        action: 'update',
        module: 'society',
        recordId: data.id,
        description: 'Society profile updated',
        oldValue: before,
        newValue: clean,
        ip: clientIp(req),
      });
    });

    res.json({ ok: true });
  }),
);

router.post(
  '/numbering-series/update',
  requireSocietyBooks,
  requirePermission('settings', 'manage'),
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        id: z.string().min(1),
        prefix: z.string().max(10),
        next_number: z.coerce.number().int().min(1),
        padding: z.coerce.number().int().min(1).max(12),
      }),
      req.body,
    );

    await transaction(async (tx) => {
      if (!await tx.queryOne('SELECT id FROM numbering_series WHERE id=? AND society_id=? FOR UPDATE',
        [data.id, req.user.society_id])) throw notFound('Numbering series not found');
      await tx.execute('UPDATE numbering_series SET prefix=?, next_number=?, padding=? WHERE id=?', [
        data.prefix,
        data.next_number,
        data.padding,
        data.id,
      ]);
      await writeAudit(tx, req.user, {
        action: 'update',
        module: 'settings',
        recordId: data.id,
        description: 'Numbering series updated',
        newValue: { prefix: data.prefix, next_number: data.next_number, padding: data.padding },
        ip: clientIp(req),
      });
    });

    res.json({ ok: true });
  }),
);

router.get(
  '/withdrawal-verification',
  requirePermission('society', 'view'),
  wrap(async (req, res) => {
    const settings = await getWithdrawalVerificationSettings({ queryOne }, req.user.society_id);
    let updatedByName = null;
    if (settings.updated_by) {
      const u = await queryOne('SELECT full_name FROM users WHERE id = ?', [settings.updated_by]);
      updatedByName = u?.full_name || null;
    }
    res.json({
      require_photo_verification: settings.require_photo_verification,
      require_signature_verification: settings.require_signature_verification,
      updated_at: settings.updated_at,
      updated_by_name: updatedByName,
    });
  }),
);

router.put(
  '/withdrawal-verification',
  requireSocietyBooks,
  wrap(async (req, res) => {
    const roles = req.access?.roles ?? [];
    if (!Array.isArray(roles) || !roles.includes('super_admin')) {
      throw forbidden('Only Super Admin is authorized to modify Cash Withdrawal Verification settings.');
    }
    const body = parse(
      z.object({
        require_photo_verification: z.boolean(),
        require_signature_verification: z.boolean(),
        reason: z.string().trim().min(3, 'Please provide a reason for changing verification settings').max(300),
      }),
      req.body ?? {},
    );

    const before = await getWithdrawalVerificationSettings({ queryOne }, req.user.society_id);
    const nextValue = {
      require_photo_verification: body.require_photo_verification,
      require_signature_verification: body.require_signature_verification,
    };

    await transaction(async (tx) => {
      await tx.execute(
        `INSERT INTO system_settings (id, society_id, setting_key, setting_value, updated_by)
         VALUES (?, ?, 'withdrawal_verification', ?, ?)
         ON DUPLICATE KEY UPDATE
           setting_value = VALUES(setting_value),
           updated_by = VALUES(updated_by),
           updated_at = CURRENT_TIMESTAMP(6)`,
        [newId(), req.user.society_id, JSON.stringify(nextValue), req.user.id],
      );

      await writeAudit(tx, req.user, {
        action: 'withdrawal_verification_updated',
        module: 'society_settings',
        recordId: req.user.society_id,
        description: `Cash withdrawal verification updated: photo=${nextValue.require_photo_verification}, signature=${nextValue.require_signature_verification}. Reason: ${body.reason}`,
        oldValue: {
          require_photo_verification: before.require_photo_verification,
          require_signature_verification: before.require_signature_verification,
        },
        newValue: { ...nextValue, reason: body.reason },
        ip: clientIp(req),
      });
    });

    res.json({
      ...nextValue,
      updated_at: new Date().toISOString(),
      updated_by_name: req.user.full_name || 'Super Admin',
    });
  }),
);

export default router;
