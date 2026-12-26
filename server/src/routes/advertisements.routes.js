import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { query, queryOne } from '../db.js';
import { badRequest, forbidden, notFound, parse, wrap } from '../lib/http.js';
import { clientIp } from '../lib/util.js';
import { defaultSocietyId } from '../services/core.js';
import { readAdvertisementImageBuffer } from '../lib/ad-images.js';
import {
  changeAdvertisementStatus,
  createAdvertisement,
  formatAdRow,
  runAdvertisementSchedulerTick,
  updateAdvertisement,
} from '../services/advertisements.service.js';

const router = Router();

function requireSuperAdmin(req, _res, next) {
  const roles = req.access?.roles ?? [];
  if (!req.user || !Array.isArray(roles) || !roles.includes('super_admin')) {
    return next(forbidden('Only Super Admin is authorized to manage Advertisements.'));
  }
  next();
}

router.use(requireSuperAdmin);

const optionalAmountSchema = z
  .union([z.coerce.number().positive('Amount must be greater than 0'), z.literal(''), z.null()])
  .optional();

const AD_MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const AD_ALLOWED_MIME = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);

const adUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: AD_MAX_IMAGE_BYTES,
    files: 1,
    fields: 25,
    fieldSize: 256 * 1024,
  },
  fileFilter: (_req, file, cb) => {
    if (!AD_ALLOWED_MIME.has(String(file.mimetype || '').toLowerCase())) {
      cb(badRequest('Only JPG, JPEG, PNG, and WebP images are supported.'));
      return;
    }
    cb(null, true);
  },
});

function handleAdMultipart(req, res, next) {
  if (!req.is('multipart/form-data')) return next();
  adUpload.single('image')(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({ error: 'Advertisement image must be 2 MB or smaller.' });
      }
      if (err.code === 'LIMIT_UNEXPECTED_FILE') {
        return res.status(400).json({ error: 'Unexpected file field. Upload the banner under the "image" field.' });
      }
      return res.status(400).json({ error: `Upload error: ${err.message}` });
    }
    return next(err);
  });
}

const adCreateSchema = z.object({
  title: z.string().trim().min(1, 'Advertisement title is required').max(180),
  description: z.string().max(2000).optional().or(z.literal('')),
  redirect_url: z.string().trim().max(500).optional().or(z.literal('')).nullable(),
  offer_label: z.string().trim().max(80).optional().or(z.literal('')).nullable(),
  price_amount: optionalAmountSchema,
  emi_amount: optionalAmountSchema,
  emi_frequency: z.enum(['daily', 'weekly', 'monthly']).optional().or(z.literal('')).nullable(),
  image_data_url: z.string().optional().or(z.literal('')),
  placement: z.enum(['top_banner', 'featured_offers']).default('featured_offers'),
  display_priority: z.coerce.number().int().min(1).max(999).default(1),
  start_at: z.string().optional().or(z.literal('')),
  expiry_at: z.string().optional().or(z.literal('')).nullable(),
  status: z.enum(['draft', 'active', 'scheduled', 'inactive']).default('draft'),
});

const adUpdateSchema = z.object({
  title: z.string().trim().min(1, 'Advertisement title is required').max(180).optional(),
  description: z.string().max(2000).optional().or(z.literal('')).nullable(),
  redirect_url: z.string().trim().max(500).optional().or(z.literal('')).nullable(),
  offer_label: z.string().trim().max(80).optional().or(z.literal('')).nullable(),
  price_amount: optionalAmountSchema,
  emi_amount: optionalAmountSchema,
  emi_frequency: z.enum(['daily', 'weekly', 'monthly']).optional().or(z.literal('')).nullable(),
  image_data_url: z.string().optional().or(z.literal('')),
  placement: z.enum(['top_banner', 'featured_offers']).optional(),
  display_priority: z.coerce.number().int().min(1).max(999).optional(),
  start_at: z.string().optional().or(z.literal('')),
  expiry_at: z.string().optional().or(z.literal('')).nullable(),
  status: z.enum(['draft', 'active', 'scheduled', 'inactive']).optional(),
});

router.get(
  '/',
  wrap(async (req, res) => {
    await runAdvertisementSchedulerTick().catch(() => {});
    const societyId = req.user.society_id || (await defaultSocietyId({ queryOne }));
    const status = String(req.query.status || 'all');
    const placement = String(req.query.placement || 'all');
    const search = String(req.query.search || '').trim();

    const where = ['a.society_id = ?'];
    const params = [societyId];
    if (status === 'all') {
      where.push("a.status <> 'archived'");
    } else {
      where.push('a.status = ?');
      params.push(status);
    }
    if (placement && placement !== 'all') {
      where.push('a.placement = ?');
      params.push(placement);
    }
    if (search) {
      where.push('(a.title LIKE ? OR a.description LIKE ? OR a.id LIKE ?)');
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }

    const [rows, countsRow] = await Promise.all([
      query(
        `SELECT a.*, u1.full_name AS created_by_name, u2.full_name AS published_by_name
           FROM advertisements a
           LEFT JOIN users u1 ON u1.id = a.created_by
           LEFT JOIN users u2 ON u2.id = a.published_by
          WHERE ${where.join(' AND ')}
          ORDER BY a.display_priority ASC, a.created_at DESC`,
        params,
      ),
      queryOne(
        `SELECT
           COUNT(*) AS total,
           SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active,
           SUM(CASE WHEN status = 'scheduled' THEN 1 ELSE 0 END) AS scheduled,
           SUM(CASE WHEN status = 'inactive' THEN 1 ELSE 0 END) AS inactive,
           SUM(CASE WHEN status = 'expired' THEN 1 ELSE 0 END) AS expired,
           SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END) AS draft,
           SUM(CASE WHEN status = 'archived' THEN 1 ELSE 0 END) AS archived
         FROM advertisements
         WHERE society_id = ?`,
        [societyId],
      ),
    ]);

    res.json({
      items: rows.map(formatAdRow),
      counts: {
        total: Number(countsRow?.total ?? 0),
        active: Number(countsRow?.active ?? 0),
        scheduled: Number(countsRow?.scheduled ?? 0),
        inactive: Number(countsRow?.inactive ?? 0),
        expired: Number(countsRow?.expired ?? 0),
        draft: Number(countsRow?.draft ?? 0),
        archived: Number(countsRow?.archived ?? 0),
      },
    });
  }),
);

router.post(
  '/',
  handleAdMultipart,
  wrap(async (req, res) => {
    const payload = parse(adCreateSchema, req.body ?? {});
    if (!req.file?.buffer && (!payload.image_data_url || payload.image_data_url.length < 10)) {
      throw badRequest('Advertisement banner image is required.');
    }
    const created = await createAdvertisement(
      req.user,
      {
        ...payload,
        ...(req.file?.buffer ? { image_buffer: req.file.buffer } : {}),
      },
      clientIp(req),
    );
    res.status(201).json(created);
  }),
);

const updateHandler = wrap(async (req, res) => {
  const payload = parse(adUpdateSchema, req.body ?? {});
  const updated = await updateAdvertisement(
    req.user,
    req.params.id,
    {
      ...payload,
      ...(req.file?.buffer ? { image_buffer: req.file.buffer } : {}),
    },
    clientIp(req),
  );
  res.json(updated);
});

router.put('/:id', handleAdMultipart, updateHandler);
router.patch('/:id', handleAdMultipart, updateHandler);

router.post(
  '/:id/status',
  wrap(async (req, res) => {
    const { action } = parse(
      z.object({ action: z.enum(['publish', 'activate', 'deactivate', 'archive']) }),
      req.body ?? {},
    );
    const updated = await changeAdvertisementStatus(req.user, req.params.id, action, clientIp(req));
    res.json(updated);
  }),
);

router.get(
  '/:id/audit',
  wrap(async (req, res) => {
    const societyId = req.user.society_id || (await defaultSocietyId({ queryOne }));
    const ad = await queryOne('SELECT id FROM advertisements WHERE id = ? AND society_id = ?', [
      req.params.id,
      societyId,
    ]);
    if (!ad) throw notFound('Advertisement not found');

    const logs = await query(
      `SELECT al.id, al.action, al.description, al.created_at,
              COALESCE(u.full_name, u.email, 'System') AS actor_name
         FROM audit_logs al
         LEFT JOIN users u ON u.id = al.actor_id
        WHERE al.module = 'advertisements' AND al.record_id = ?
        ORDER BY al.created_at DESC
        LIMIT 100`,
      [req.params.id],
    );
    res.json({ logs });
  }),
);

router.get(
  '/image/:id',
  wrap(async (req, res) => {
    const societyId = req.user.society_id || (await defaultSocietyId({ queryOne }));
    const row = await queryOne('SELECT image_file, thumb_file FROM advertisements WHERE id = ? AND society_id = ?', [
      req.params.id,
      societyId,
    ]);
    if (!row) return res.status(404).end();
    const isThumb = req.query.size === 'thumb';
    const buf = await readAdvertisementImageBuffer(isThumb ? row.thumb_file : row.image_file, isThumb);
    if (!buf) return res.status(404).end();
    res.setHeader('Content-Type', 'image/webp');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.send(buf);
  }),
);

export default router;
