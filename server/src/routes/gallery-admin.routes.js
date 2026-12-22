import { Router } from 'express';
import { z } from 'zod';
import { execute, query, queryOne, transaction } from '../db.js';
import { forbidden, notFound, parse, wrap } from '../lib/http.js';
import { clientIp, newId, orNull } from '../lib/util.js';
import { defaultSocietyId, writeAudit } from '../services/core.js';
import {
  deleteGalleryPhotoFiles,
  GALLERY_CATEGORIES,
  readGalleryPhotoBuffer,
  saveGalleryPhoto,
} from '../lib/gallery-photos.js';

const router = Router();

let galleryTableEnsured = false;
export async function ensureGalleryTable() {
  if (galleryTableEnsured) return;
  await execute(`
    CREATE TABLE IF NOT EXISTS public_gallery (
      id CHAR(36) NOT NULL PRIMARY KEY,
      society_id CHAR(36) NOT NULL,
      title VARCHAR(180) NOT NULL,
      description TEXT NULL,
      category VARCHAR(80) NOT NULL,
      event_date DATE NULL,
      display_order INT NOT NULL DEFAULT 0,
      is_featured TINYINT(1) NOT NULL DEFAULT 0,
      is_published TINYINT(1) NOT NULL DEFAULT 0,
      image_file VARCHAR(180) NOT NULL,
      thumb_file VARCHAR(180) NOT NULL,
      created_by CHAR(36) NULL,
      updated_by CHAR(36) NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      KEY idx_public_gallery_pub (society_id, is_published, is_featured, display_order, created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  galleryTableEnsured = true;
}

function requireSuperAdmin(req, _res, next) {
  const roles = req.access?.roles ?? [];
  if (!req.user || !Array.isArray(roles) || !roles.includes('super_admin')) {
    return next(forbidden('Only Super Admin is authorized to manage Website Photo Gallery.'));
  }
  next();
}

router.use(requireSuperAdmin);

function mapRow(row) {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    category: row.category,
    event_date: row.event_date ? String(row.event_date).slice(0, 10) : null,
    display_order: Number(row.display_order ?? 0),
    is_featured: Boolean(row.is_featured),
    is_published: Boolean(row.is_published),
    created_at: row.created_at,
    updated_at: row.updated_at,
    thumb_url: `/api/admin/gallery/image/${row.id}?size=thumb&v=${encodeURIComponent(String(row.updated_at || ''))}`,
    image_url: `/api/admin/gallery/image/${row.id}?v=${encodeURIComponent(String(row.updated_at || ''))}`,
  };
}

router.get(
  '/',
  wrap(async (req, res) => {
    await ensureGalleryTable();
    const societyId = req.user.society_id || (await defaultSocietyId({ queryOne }));
    const search = String(req.query.search || '').trim();
    const category = String(req.query.category || 'all');
    const status = String(req.query.status || 'all');

    const where = ['society_id = ?'];
    const params = [societyId];
    if (search) {
      where.push('(title LIKE ? OR description LIKE ?)');
      params.push(`%${search}%`, `%${search}%`);
    }
    if (category && category !== 'all') {
      where.push('category = ?');
      params.push(category);
    }
    if (status === 'published') {
      where.push('is_published = 1');
    } else if (status === 'unpublished') {
      where.push('is_published = 0');
    }

    const [rows, counts] = await Promise.all([
      query(
        `SELECT * FROM public_gallery
          WHERE ${where.join(' AND ')}
          ORDER BY display_order ASC, created_at DESC`,
        params,
      ),
      queryOne(
        `SELECT COUNT(*) AS total,
                SUM(CASE WHEN is_published = 1 THEN 1 ELSE 0 END) AS published,
                SUM(CASE WHEN is_published = 0 THEN 1 ELSE 0 END) AS unpublished
           FROM public_gallery
          WHERE society_id = ?`,
        [societyId],
      ),
    ]);

    res.json({
      categories: GALLERY_CATEGORIES,
      summary: {
        total: Number(counts?.total ?? 0),
        published: Number(counts?.published ?? 0),
        unpublished: Number(counts?.unpublished ?? 0),
      },
      items: rows.map(mapRow),
    });
  }),
);

router.get(
  '/image/:id',
  wrap(async (req, res) => {
    await ensureGalleryTable();
    const { id } = parse(z.object({ id: z.string().uuid() }), req.params);
    const societyId = req.user.society_id || (await defaultSocietyId({ queryOne }));
    const row = await queryOne(
      'SELECT image_file, thumb_file FROM public_gallery WHERE id = ? AND society_id = ?',
      [id, societyId],
    );
    if (!row) throw notFound('Gallery photo not found');

    const isThumb = req.query.size === 'thumb';
    const buf = await readGalleryPhotoBuffer(isThumb ? row.thumb_file : row.image_file, isThumb);
    if (!buf) throw notFound('Gallery image file missing');

    res.setHeader('Content-Type', 'image/webp');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.send(buf);
  }),
);

const uploadItemSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(180),
  description: z.string().trim().max(1000).optional().nullable(),
  category: z.enum(GALLERY_CATEGORIES),
  event_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable().or(z.literal('')),
  display_order: z.coerce.number().int().min(0).max(9999).default(0),
  is_featured: z.boolean().default(false),
  is_published: z.boolean().default(false),
  data_url: z.string().min(30),
});

router.post(
  '/upload',
  wrap(async (req, res) => {
    await ensureGalleryTable();
    const { photos } = parse(
      z.object({ photos: z.array(uploadItemSchema).min(1).max(20) }),
      req.body ?? {},
    );
    const societyId = req.user.society_id || (await defaultSocietyId({ queryOne }));
    const savedFiles = [];
    const createdIds = [];

    try {
      for (const item of photos) {
        const files = await saveGalleryPhoto(item.data_url);
        savedFiles.push(files);
      }

      await transaction(async (tx) => {
        for (let i = 0; i < photos.length; i++) {
          const item = photos[i];
          const files = savedFiles[i];
          const id = newId();
          createdIds.push(id);
          await tx.execute(
            `INSERT INTO public_gallery
               (id, society_id, title, description, category, event_date, display_order, is_featured, is_published, image_file, thumb_file, created_by, updated_by)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              id,
              societyId,
              item.title,
              orNull(item.description),
              item.category,
              orNull(item.event_date),
              item.display_order,
              item.is_featured ? 1 : 0,
              item.is_published ? 1 : 0,
              files.imageFile,
              files.thumbFile,
              req.user.id,
              req.user.id,
            ],
          );
          await writeAudit(tx, req.user, {
            action: 'gallery_photo_upload',
            module: 'website_gallery',
            recordId: id,
            ip: clientIp(req),
            description: `Uploaded gallery photo "${item.title}" (${item.category})`,
            newValue: {
              title: item.title,
              category: item.category,
              is_published: item.is_published,
              is_featured: item.is_featured,
            },
          });
        }
      });
    } catch (err) {
      await Promise.all(savedFiles.map((f) => deleteGalleryPhotoFiles(f.imageFile, f.thumbFile)));
      throw err;
    }

    res.status(201).json({ ok: true, count: createdIds.length, ids: createdIds });
  }),
);

const updateSchema = z.object({
  title: z.string().trim().min(1).max(180).optional(),
  description: z.string().trim().max(1000).optional().nullable(),
  category: z.enum(GALLERY_CATEGORIES).optional(),
  event_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable().or(z.literal('')),
  display_order: z.coerce.number().int().min(0).max(9999).optional(),
  is_featured: z.boolean().optional(),
  is_published: z.boolean().optional(),
  data_url: z.string().min(30).optional(),
});

router.patch(
  '/:id',
  wrap(async (req, res) => {
    await ensureGalleryTable();
    const { id } = parse(z.object({ id: z.string().uuid() }), req.params);
    const data = parse(updateSchema, req.body ?? {});
    const societyId = req.user.society_id || (await defaultSocietyId({ queryOne }));

    let newFiles = null;
    if (data.data_url) {
      newFiles = await saveGalleryPhoto(data.data_url);
    }

    let oldFiles = null;
    try {
      await transaction(async (tx) => {
        const existing = await tx.queryOne(
          'SELECT * FROM public_gallery WHERE id = ? AND society_id = ? FOR UPDATE',
          [id, societyId],
        );
        if (!existing) throw notFound('Gallery photo not found');
        if (newFiles) {
          oldFiles = { imageFile: existing.image_file, thumbFile: existing.thumb_file };
        }

        const next = {
          title: data.title ?? existing.title,
          description: data.description !== undefined ? orNull(data.description) : existing.description,
          category: data.category ?? existing.category,
          event_date: data.event_date !== undefined ? orNull(data.event_date) : existing.event_date,
          display_order: data.display_order !== undefined ? data.display_order : Number(existing.display_order ?? 0),
          is_featured: data.is_featured !== undefined ? (data.is_featured ? 1 : 0) : existing.is_featured,
          is_published: data.is_published !== undefined ? (data.is_published ? 1 : 0) : existing.is_published,
          image_file: newFiles ? newFiles.imageFile : existing.image_file,
          thumb_file: newFiles ? newFiles.thumbFile : existing.thumb_file,
        };

        await tx.execute(
          `UPDATE public_gallery
              SET title = ?, description = ?, category = ?, event_date = ?, display_order = ?,
                  is_featured = ?, is_published = ?, image_file = ?, thumb_file = ?, updated_by = ?
            WHERE id = ? AND society_id = ?`,
          [
            next.title,
            next.description,
            next.category,
            next.event_date,
            next.display_order,
            next.is_featured,
            next.is_published,
            next.image_file,
            next.thumb_file,
            req.user.id,
            id,
            societyId,
          ],
        );

        await writeAudit(tx, req.user, {
          action: 'gallery_photo_update',
          module: 'website_gallery',
          recordId: id,
          ip: clientIp(req),
          description: `Updated gallery photo "${next.title}"`,
          oldValue: {
            title: existing.title,
            category: existing.category,
            is_published: Boolean(existing.is_published),
            display_order: existing.display_order,
          },
          newValue: {
            title: next.title,
            category: next.category,
            is_published: Boolean(next.is_published),
            display_order: next.display_order,
            replaced_image: Boolean(newFiles),
          },
        });
      });
    } catch (err) {
      if (newFiles) await deleteGalleryPhotoFiles(newFiles.imageFile, newFiles.thumbFile);
      throw err;
    }

    if (oldFiles) {
      await deleteGalleryPhotoFiles(oldFiles.imageFile, oldFiles.thumbFile);
    }

    const updated = await queryOne('SELECT * FROM public_gallery WHERE id = ?', [id]);
    res.json({ ok: true, item: mapRow(updated) });
  }),
);

router.delete(
  '/:id',
  wrap(async (req, res) => {
    await ensureGalleryTable();
    const { id } = parse(z.object({ id: z.string().uuid() }), req.params);
    const societyId = req.user.society_id || (await defaultSocietyId({ queryOne }));
    let filesToDelete = null;

    await transaction(async (tx) => {
      const existing = await tx.queryOne(
        'SELECT * FROM public_gallery WHERE id = ? AND society_id = ? FOR UPDATE',
        [id, societyId],
      );
      if (!existing) throw notFound('Gallery photo not found');
      filesToDelete = { imageFile: existing.image_file, thumbFile: existing.thumb_file };

      await tx.execute('DELETE FROM public_gallery WHERE id = ? AND society_id = ?', [id, societyId]);
      await writeAudit(tx, req.user, {
        action: 'gallery_photo_delete',
        module: 'website_gallery',
        recordId: id,
        ip: clientIp(req),
        description: `Deleted gallery photo "${existing.title}"`,
        oldValue: { title: existing.title, category: existing.category },
      });
    });

    if (filesToDelete) {
      await deleteGalleryPhotoFiles(filesToDelete.imageFile, filesToDelete.thumbFile);
    }
    res.json({ ok: true });
  }),
);

export default router;
