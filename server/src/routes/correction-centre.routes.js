import { Router } from 'express';
import { z } from 'zod';
import { query, transaction } from '../db.js';
import { forbidden, parse, wrap } from '../lib/http.js';
import { clientIp, parseJson } from '../lib/util.js';
import { requireSocietyBooks, resolveSociety } from '../lib/society-scope.js';
import {
  applyCorrection,
  CORRECTION_MODULES,
  getCorrectionRecordDetail,
  listCorrectionHistory,
  previewCorrection,
  searchCorrectionRecords,
} from '../services/correction-centre.js';

const router = Router();

/**
 * Backend enforcement: ONLY Super Admin accounts may access Correction Centre APIs.
 * Normal admins, staff, accountants, loan officers, cashiers, and members are strictly blocked.
 */
router.use((req, _res, next) => {
  const roles = req.access?.roles ?? [];
  if (!req.user || !Array.isArray(roles) || !roles.includes('super_admin')) {
    return next(forbidden('Only Super Admin is authorized to access the Correction Centre.'));
  }
  next();
});

router.use(resolveSociety, requireSocietyBooks);

router.post(
  '/search',
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        query: z.string().optional().default(''),
        module: z.enum(['all', ...CORRECTION_MODULES]).default('all'),
      }),
      req.body ?? {},
    );
    const societyId = req.user.society_id;
    const items = await searchCorrectionRecords(societyId, data.query, data.module);
    res.json({ items });
  }),
);

router.post(
  '/record',
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        module: z.enum(CORRECTION_MODULES),
        record_id: z.string().uuid(),
      }),
      req.body,
    );
    const societyId = req.user.society_id;
    const detail = await getCorrectionRecordDetail(societyId, data.module, data.record_id);
    res.json(detail);
  }),
);

router.post(
  '/preview',
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        module: z.enum(CORRECTION_MODULES),
        action_type: z.string().min(2),
        record_id: z.string().uuid(),
        changes: z.record(z.any()).default({}),
        effective_date: z.string().optional(),
      }),
      req.body,
    );
    const preview = await previewCorrection(req.user.society_id, data);
    res.json(preview);
  }),
);

router.post(
  '/apply',
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        module: z.enum(CORRECTION_MODULES),
        action_type: z.string().min(2),
        record_id: z.string().uuid(),
        changes: z.record(z.any()).default({}),
        reason: z.string().min(5, 'Correction reason must be at least 5 characters'),
        supporting_document: z.any().optional().nullable(),
        password: z.string().optional(),
        idempotency_key: z.string().max(120).optional().nullable(),
        effective_date: z.string().optional(),
      }),
      req.body,
    );
    const result = await transaction((tx) => applyCorrection(tx, req.user, data, clientIp(req)));
    res.json(result);
  }),
);

router.post(
  '/history',
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        module: z.string().optional().default('all'),
        action_type: z.string().optional().default('all'),
        status: z.string().optional().default('all'),
        from: z.string().optional(),
        to: z.string().optional(),
        search: z.string().optional(),
      }),
      req.body ?? {},
    );
    const societyId = req.user.society_id;
    const items = await listCorrectionHistory(societyId, data);
    res.json({ items });
  }),
);

router.post(
  '/config-versions',
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        entity_id: z.string().uuid().optional(),
        module: z.string().optional(),
      }),
      req.body ?? {},
    );
    const where = ['cv.society_id = ?'];
    const params = [req.user.society_id];
    if (data.entity_id) {
      where.push('cv.entity_id = ?');
      params.push(data.entity_id);
    }
    if (data.module) {
      where.push('cv.module = ?');
      params.push(data.module);
    }
    const rows = await query(
      `SELECT cv.*, u.full_name AS changed_by_name
         FROM configuration_versions cv
         LEFT JOIN users u ON u.id = cv.changed_by
        WHERE ${where.join(' AND ')}
        ORDER BY cv.created_at DESC LIMIT 200`,
      params,
    );
    res.json({
      items: rows.map((r) => ({
        ...r,
        previous_config: parseJson(r.previous_config),
        new_config: parseJson(r.new_config),
      })),
    });
  }),
);

export default router;
