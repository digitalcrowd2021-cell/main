import { Router } from 'express';
import { z } from 'zod';
import { execute, query, queryOne } from '../db.js';
import { badRequest, notFound, parse, wrap } from '../lib/http.js';
import { clientIp, newId, orNull } from '../lib/util.js';
import { defaultSocietyId } from '../services/core.js';
import { GALLERY_CATEGORIES, readGalleryPhotoBuffer } from '../lib/gallery-photos.js';
import { ensureGalleryTable } from './gallery-admin.routes.js';
import { buildEnquiryReference, formatIstTimestamp, sendEnquiryEmail } from '../services/enquiry-mailer.js';

const router = Router();

let tableEnsured = false;
async function ensurePublicEnquiriesTable() {
  if (tableEnsured) return;
  await execute(`
    CREATE TABLE IF NOT EXISTS public_enquiries (
      id CHAR(36) NOT NULL PRIMARY KEY,
      society_id CHAR(36) NULL,
      enquiry_type VARCHAR(40) NOT NULL,
      full_name VARCHAR(150) NOT NULL,
      mobile VARCHAR(25) NOT NULL,
      email VARCHAR(160) NULL,
      city VARCHAR(120) NULL,
      occupation VARCHAR(120) NULL,
      interested_service VARCHAR(120) NULL,
      message TEXT NULL,
      privacy_consent TINYINT(1) NOT NULL DEFAULT 1,
      ip_address VARCHAR(64) NULL,
      status VARCHAR(24) NOT NULL DEFAULT 'new',
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      KEY idx_public_enquiries_mobile_type (mobile, enquiry_type, created_at),
      KEY idx_public_enquiries_created (created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  tableEnsured = true;
}

// Simple per-IP rate limiter for public enquiry submissions (max 5 per 15 minutes).
const ipHits = new Map();
function checkRateLimit(ip) {
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const key = ip || 'unknown';
  const recent = (ipHits.get(key) ?? []).filter((ts) => now - ts < windowMs);
  if (recent.length >= 5) {
    return false;
  }
  recent.push(now);
  ipHits.set(key, recent);
  if (ipHits.size > 1000) {
    const oldestKey = ipHits.keys().next().value;
    if (oldestKey) ipHits.delete(oldestKey);
  }
  return true;
}

const enquirySchema = z.object({
  enquiry_type: z
    .enum(['membership', 'savings', 'fixed_deposit', 'recurring_deposit', 'daily_deposit', 'contact'])
    .default('membership'),
  full_name: z.string().trim().min(2, 'Please enter your full name').max(120),
  mobile: z
    .string()
    .trim()
    .regex(/^[+\d][\d\s-]{8,16}$/, 'Please enter a valid mobile number'),
  email: z
    .string()
    .trim()
    .email('Please enter a valid email address')
    .max(150)
    .optional()
    .or(z.literal('')),
  city: z.string().trim().max(100).optional().or(z.literal('')),
  occupation: z.string().trim().max(100).optional().or(z.literal('')),
  interested_service: z.string().trim().max(120).optional().or(z.literal('')),
  message: z.string().trim().max(1000).optional().or(z.literal('')),
  privacy_consent: z.literal(true, {
    errorMap: () => ({ message: 'Please accept the Privacy Policy consent to submit your enquiry.' }),
  }),
  website: z.string().max(200).optional().or(z.literal('')),
});

router.get(
  '/site-info',
  wrap(async (_req, res) => {
    let androidDownloadUrl = null;
    try {
      const societyId = await defaultSocietyId({ queryOne });
      const appCfg = await queryOne(
        `SELECT play_store_url, is_enabled
           FROM app_version_config
          WHERE society_id = ? AND platform = 'android'
          LIMIT 1`,
        [societyId],
      );
      if (appCfg?.is_enabled && appCfg?.play_store_url && /^https?:\/\//i.test(appCfg.play_store_url)) {
        androidDownloadUrl = appCfg.play_store_url;
      }
    } catch {
      // Public site still renders cleanly even if DB is temporarily unreachable.
    }

    res.setHeader('Cache-Control', 'public, max-age=300');
    res.json({
      society: {
        fullName: 'UNITY MUTUALLY AIDED THRIFT & CREDIT CO-OPERATIVE SOCIETY LTD.',
        shortName: 'UNITY MATCCS LTD.',
        registrationNumber: 'TG/ADB/MACS/2026-10/CRDT',
        governingAct: 'Telangana MACS Act, 1995',
        headOffice: '#2-3-99, Bokkalguda, Adilabad – 504001, Telangana.',
        mobile: '+91 94407 77484',
        email: 'support@unitycredit.in',
        website: 'https://unitycredit.in/',
        officeHours: '10:30 AM – 5:00 PM',
      },
      androidDownloadUrl,
      announcements: [
        {
          id: 'membership-drive-2026',
          tag: 'Membership Drive • Adilabad',
          tone: 'primary',
          title: 'New Member Registrations Open at Head Office',
          body: 'Visit #2-3-99, Bokkalguda with Aadhaar, PAN, and passport photographs to complete your membership KYC.',
        },
        {
          id: 'zero-interest-scheme-2026',
          tag: 'Credit Scheme Notice',
          tone: 'tertiary',
          title: 'Zero-Interest Small Business Support Enquiries',
          body: 'Up to ₹1,00,000 facility for eligible members, subject to confirmed scheme availability and Board approval.',
        },
        {
          id: 'daily-deposit-timings-2026',
          tag: 'Member Advisory',
          tone: 'muted',
          title: 'Daily Deposit Doorstep Collection Timings',
          body: 'Authorized Unity representatives collect daily deposits between 9:30 AM and 5:30 PM with instant receipt verification.',
        },
      ],
    });
  }),
);

router.post(
  '/enquiries',
  wrap(async (req, res) => {
    const ip = clientIp(req);
    if (!checkRateLimit(ip)) {
      return res.status(429).json({
        error: 'Too many enquiry submissions. Please wait a few minutes before trying again.',
      });
    }

    const data = parse(enquirySchema, req.body ?? {});
    if (data.website && data.website.trim().length > 0) {
      throw badRequest('Invalid enquiry submission.');
    }
    const normalizedMobile = data.mobile.replace(/[\s-]/g, '');

    await ensurePublicEnquiriesTable();

    const duplicate = await queryOne(
      `SELECT id
         FROM public_enquiries
        WHERE mobile = ?
          AND enquiry_type = ?
          AND created_at >= (NOW() - INTERVAL 10 MINUTE)
        LIMIT 1`,
      [normalizedMobile, data.enquiry_type],
    );
    if (duplicate) {
      throw badRequest('An enquiry with this mobile number was already submitted recently. Our team will contact you shortly.');
    }

    let societyId = null;
    try {
      societyId = await defaultSocietyId({ queryOne });
    } catch {
      societyId = null;
    }

    const id = newId();
    const now = new Date();
    const referenceNumber = buildEnquiryReference(id, now);
    const submittedAt = formatIstTimestamp(now);

    await sendEnquiryEmail({
      id,
      reference_number: referenceNumber,
      submitted_at: submittedAt,
      enquiry_type: data.enquiry_type,
      full_name: data.full_name,
      mobile: normalizedMobile,
      email: orNull(data.email),
      city: orNull(data.city),
      occupation: orNull(data.occupation),
      interested_service: orNull(data.interested_service),
      message: orNull(data.message),
      ip_address: orNull(ip),
    });

    await execute(
      `INSERT INTO public_enquiries
         (id, society_id, enquiry_type, full_name, mobile, email, city, occupation, interested_service, message, privacy_consent, ip_address)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
      [
        id,
        societyId,
        data.enquiry_type,
        data.full_name,
        normalizedMobile,
        orNull(data.email),
        orNull(data.city),
        orNull(data.occupation),
        orNull(data.interested_service),
        orNull(data.message),
        orNull(ip),
      ],
    );

    res.status(201).json({
      ok: true,
      id,
      referenceNumber,
      submittedAt,
      message:
        'Thank you for contacting Unity Credit Society. Your enquiry has been submitted successfully. Our team will contact you shortly.',
    });
  }),
);

router.get(
  '/gallery',
  wrap(async (req, res) => {
    await ensureGalleryTable();
    const societyId = await defaultSocietyId({ queryOne });
    const category = String(req.query.category || 'all');
    const where = ['society_id = ?', 'is_published = 1'];
    const params = [societyId];
    if (category && category !== 'all') {
      where.push('category = ?');
      params.push(category);
    }

    const rows = await query(
      `SELECT id, title, description, category, event_date, is_featured, display_order, updated_at
         FROM public_gallery
        WHERE ${where.join(' AND ')}
        ORDER BY is_featured DESC, display_order ASC, created_at DESC`,
      params,
    );

    res.setHeader('Cache-Control', 'public, max-age=60');
    res.json({
      categories: GALLERY_CATEGORIES,
      items: rows.map((row) => ({
        id: row.id,
        title: row.title,
        description: row.description,
        category: row.category,
        event_date: row.event_date ? String(row.event_date).slice(0, 10) : null,
        is_featured: Boolean(row.is_featured),
        thumb_url: `/api/public/gallery/image/${row.id}?size=thumb&v=${encodeURIComponent(String(row.updated_at || ''))}`,
        image_url: `/api/public/gallery/image/${row.id}?v=${encodeURIComponent(String(row.updated_at || ''))}`,
      })),
    });
  }),
);

router.get(
  '/gallery/image/:id',
  wrap(async (req, res) => {
    await ensureGalleryTable();
    const { id } = parse(z.object({ id: z.string().uuid() }), req.params);
    const row = await queryOne(
      'SELECT image_file, thumb_file FROM public_gallery WHERE id = ? AND is_published = 1',
      [id],
    );
    if (!row) throw notFound('Gallery photo not found');

    const isThumb = req.query.size === 'thumb';
    const buf = await readGalleryPhotoBuffer(isThumb ? row.thumb_file : row.image_file, isThumb);
    if (!buf) throw notFound('Gallery image file missing');

    res.setHeader('Content-Type', 'image/webp');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(buf);
  }),
);

router.get(
  '/ad-image/:id',
  wrap(async (req, res) => {
    const { id } = parse(z.object({ id: z.string().uuid() }), req.params);
    const { nowIstSql } = await import('../services/advertisements.service.js');
    const { readAdvertisementImageBuffer } = await import('../lib/ad-images.js');
    const nowIst = nowIstSql();
    const row = await queryOne(
      `SELECT image_file, thumb_file
         FROM advertisements
        WHERE id = ? AND status = 'active' AND start_at <= ? AND (expiry_at IS NULL OR expiry_at > ?)`,
      [id, nowIst, nowIst],
    );
    if (!row) throw notFound('Advertisement image not found');

    const isThumb = req.query.size === 'thumb';
    const buf = await readAdvertisementImageBuffer(isThumb ? row.thumb_file : row.image_file, isThumb);
    if (!buf) throw notFound('Advertisement image file missing');

    res.setHeader('Content-Type', 'image/webp');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(buf);
  }),
);

export default router;
