import { revokeMemberSessions } from '../lib/member-sessions.js';
import { Router } from 'express';
import { z } from 'zod';
import { query, queryOne, transaction } from '../db.js';
import { parse, wrap, notFound, forbidden, badRequest } from '../lib/http.js';
import { requirePermission, hasPermission, hashPassword } from '../lib/auth.js';
import { clientIp, newId, orNull } from '../lib/util.js';
import { changeMedia, createMember as createMemberSvc, validateIntroducer } from '../services/members.js';
import { resolveSociety } from '../lib/society-scope.js';
import { readMemberPhoto, readMemberPhotoThumbnail, readMemberSignature } from '../lib/member-photos.js';
import { writeAudit } from '../services/core.js';
import { generateMembershipApplicationPdf, getMemberApplicationData } from '../services/membership-application-pdf.js';
import {
  buildIdCardPayload,
  ensureMemberIdCard,
  regenerateMemberIdCard,
  revokeMemberQrToken,
} from '../services/id-cards.js';
import { generateIdCardPdfBuffer, generateIdCardSheets, MEMBERS_PER_SHEET } from '../lib/id-card-pdf.js';

const router = Router();
router.use(resolveSociety);

async function scopedMember(req, id, tx) {
  const sql = 'SELECT * FROM members WHERE id = ? AND society_id = ? AND deleted_at IS NULL AND (? IS NULL OR branch_id=?)';
  const args = [id, req.user.society_id, req.user.branch_id ?? null, req.user.branch_id ?? null];
  const row = tx ? await tx.queryOne(sql + ' FOR UPDATE', args) : await queryOne(sql, args);
  if (!row) throw notFound('Member not found');
  return row;
}


const SORT_COLUMNS = new Set([
  'created_at',
  'full_name',
  'member_number',
  'mobile',
  'status',
  'joined_date',
]);

const memberFilterSchema = z.object({
  search: z.string().optional(),
  status: z.string().optional(),
  kycStatus: z.string().optional(),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(5).max(200).default(20),
  sortBy: z.string().default('created_at'),
  sortDir: z.enum(['asc', 'desc']).default('desc'),
  compact: z.boolean().default(false),
  include_photos: z.boolean().default(false),
});

const memberSchema = z.object({
  introducer_id: z.string().uuid().nullish(),
  full_name: z.string().min(1),
  guardian_name: z.string().optional().nullable(),
  date_of_birth: z.string().optional().nullable(),
  gender: z.enum(['male', 'female', 'other']).default('male'),
  mobile: z.string().min(1),
  email: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
  city: z.string().optional().nullable(),
  district: z.string().optional().nullable(),
  state: z.string().optional().nullable(),
  pincode: z.string().optional().nullable(),
  occupation: z.string().optional().nullable(),
  status: z.enum(['active', 'inactive', 'blocked', 'suspended', 'closed', 'deceased']).default('active'),
  password: z.string().min(8).optional().or(z.literal('')),
  joined_date: z.string().optional().nullable(),
  remarks: z.string().optional().nullable(),
  branch_id: z.string().optional().nullable(),
  society_id: z.string().optional().nullable(),
  kyc: z
    .object({
      aadhaar_number: z.string().optional().nullable(),
      pan_number: z.string().optional().nullable(),
      voter_id: z.string().optional().nullable(),
      other_id_type: z.string().optional().nullable(),
      other_id_number: z.string().optional().nullable(),
      kyc_status: z.string().optional(),
      remarks: z.string().optional().nullable(),
    })
    .optional(),
  nominees: z
    .array(
      z.object({
        full_name: z.string(),
        relationship: z.string(),
        date_of_birth: z.string().optional().nullable(),
        address: z.string().optional().nullable(),
        mobile: z.string().optional().nullable(),
        share_percent: z.coerce.number().optional(),
      }),
    )
    .optional(),
  photo_data_url: z.string().optional().nullable(),
  signature_data_url: z.string().optional().nullable(),
});

router.post(
  '/list',
  requirePermission('members', 'view'),
  wrap(async (req, res) => {
    const data = parse(memberFilterSchema, req.body ?? {});
    const sortBy = SORT_COLUMNS.has(data.sortBy) ? data.sortBy : 'created_at';
    const sortDir = data.sortDir === 'asc' ? 'ASC' : 'DESC';

    const where = ['m.deleted_at IS NULL', 'm.society_id = ?'];
    const params = [req.user.society_id];
    if (req.user.branch_id) {
      where.push('m.branch_id=?');
      params.push(req.user.branch_id);
    }
    if (data.search) {
      const term = `%${data.search.trim()}%`;
      where.push(`(
        m.full_name LIKE ? OR m.member_number LIKE ? OR m.mobile LIKE ?
        OR EXISTS (SELECT 1 FROM savings_accounts sa WHERE sa.member_id = m.id AND sa.account_number LIKE ?)
        OR EXISTS (SELECT 1 FROM deposit_accounts da WHERE da.member_id = m.id AND da.account_number LIKE ?)
        OR EXISTS (SELECT 1 FROM loan_applications la WHERE la.member_id = m.id AND la.application_number LIKE ?)
      )`);
      params.push(term, term, term, term, term, term);
    }
    if (data.status && data.status !== 'all') {
      where.push('m.status = ?');
      params.push(data.status);
    }
    if (data.kycStatus && data.kycStatus !== 'all') {
      if (data.kycStatus === 'pending') {
        where.push("(k.kyc_status IS NULL OR k.kyc_status = 'pending')");
      } else {
        where.push('k.kyc_status = ?');
        params.push(data.kycStatus);
      }
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const from = (data.page - 1) * data.pageSize;
    const joinKyc = !data.compact || (data.kycStatus && data.kycStatus !== 'all');
    const kycJoinSql = joinKyc ? 'LEFT JOIN member_kyc k ON k.member_id = m.id' : '';

    if (data.compact) {
      const rows = await query(
        `SELECT m.id, m.member_number, m.full_name, m.mobile, m.status,
                (SELECT sa.account_number FROM savings_accounts sa WHERE sa.member_id = m.id
                  ORDER BY (sa.account_number LIKE ?) DESC, sa.created_at DESC LIMIT 1) AS primary_account
           FROM members m
           ${kycJoinSql}
           ${whereSql}
           ORDER BY m.${sortBy} ${sortDir}
           LIMIT ? OFFSET ?`,
        [`%${data.search?.trim() ?? ''}%`, ...params, data.pageSize, from],
      );
      return res.json({ items: rows, total: rows.length, page: data.page, pageSize: data.pageSize });
    }

    const [countRow, rows] = await Promise.all([
      queryOne(
        `SELECT COUNT(*) AS c
           FROM members m
           ${kycJoinSql}
           ${whereSql}`,
        params,
      ),
      query(
        `SELECT m.id, m.member_number, m.full_name, m.guardian_name, m.mobile, m.city,
                m.status, m.joined_date, m.created_at, m.photo_url,
                (m.password_hash IS NOT NULL AND m.password_hash <> '') AS has_portal_password,
                k.kyc_status AS kyc_status,
                (SELECT sa.account_number FROM savings_accounts sa WHERE sa.member_id = m.id
                  ORDER BY (sa.account_number LIKE ?) DESC, sa.created_at DESC LIMIT 1) AS primary_account,
                (SELECT COUNT(*) FROM member_nominees n WHERE n.member_id = m.id) AS nominee_count
           FROM members m
           LEFT JOIN member_kyc k ON k.member_id = m.id
           ${whereSql}
           ORDER BY m.${sortBy} ${sortDir}
           LIMIT ? OFFSET ?`,
        [`%${data.search?.trim() ?? ''}%`, ...params, data.pageSize, from],
      ),
    ]);

    const total = Number(countRow?.c ?? 0);
    const items = data.include_photos
      ? await Promise.all(
          rows.map(async ({ photo_url, ...row }) => ({
            ...row,
            has_portal_password: !!row.has_portal_password,
            kyc_status: row.kyc_status ?? 'pending',
            nominee_count: Number(row.nominee_count ?? 0),
            has_photo: Boolean(photo_url),
            photo_data_url: photo_url ? await readMemberPhoto(photo_url).catch(() => null) : null,
          })),
        )
      : rows.map(({ photo_url, ...row }) => ({
          ...row,
          has_portal_password: !!row.has_portal_password,
          kyc_status: row.kyc_status ?? 'pending',
          nominee_count: Number(row.nominee_count ?? 0),
          has_photo: Boolean(photo_url),
          photo_data_url: null,
        }));

    res.json({ items, total, page: data.page, pageSize: data.pageSize });
  }),
);

router.post(
  '/photos/thumbnails',
  requirePermission('members', 'view'),
  wrap(async (req, res) => {
    const { ids } = parse(
      z.object({
        ids: z.array(z.string().uuid()).max(100),
      }),
      req.body ?? {},
    );
    const uniqueIds = Array.from(new Set(ids));
    if (uniqueIds.length === 0) {
      res.setHeader('Cache-Control', 'private, max-age=300');
      return res.json({ thumbnails: {} });
    }
    const placeholders = uniqueIds.map(() => '?').join(', ');
    const rows = await query(
      `SELECT id, photo_url
         FROM members
        WHERE society_id = ?
          AND deleted_at IS NULL
          AND (? IS NULL OR branch_id = ?)
          AND id IN (${placeholders})
          AND photo_url IS NOT NULL`,
      [req.user.society_id, req.user.branch_id ?? null, req.user.branch_id ?? null, ...uniqueIds],
    );
    const entries = await Promise.all(
      rows.map(async (row) => [row.id, await readMemberPhotoThumbnail(row.photo_url, 80).catch(() => null)]),
    );
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.json({ thumbnails: Object.fromEntries(entries) });
  }),
);

router.post(
  '/get',
  requirePermission('members', 'view'),
  wrap(async (req, res) => {
    const data = parse(z.object({ id: z.string().min(1) }), req.body);
    const row = await scopedMember(req, data.id);
    if (!row) throw notFound('Member not found');
    const { password_hash, signature_url, photo_url, ...member } = row;
    member.has_portal_password = !!password_hash;
    member.introducer = row.introducer_id ? await queryOne(
      'SELECT id, full_name, member_number FROM members WHERE id = ? AND society_id = ? AND deleted_at IS NULL AND (? IS NULL OR branch_id=?)',
      [row.introducer_id, row.society_id, req.user.branch_id ?? null, req.user.branch_id ?? null],
    ) : null;

    const [kyc, nominees, documents] = await Promise.all([
      queryOne('SELECT * FROM member_kyc WHERE member_id = ?', [data.id]),
      query('SELECT * FROM member_nominees WHERE member_id = ? ORDER BY created_at', [data.id]),
      query('SELECT * FROM member_documents WHERE member_id = ? ORDER BY created_at', [data.id]),
    ]);

    const reveal = hasPermission(req, 'kyc', 'manage');
    const mask = (v) => {
      if (!v) return v;
      const s = String(v);
      if (s.length <= 4) return '*'.repeat(s.length);
      return `${'*'.repeat(s.length - 4)}${s.slice(-4)}`;
    };
    const maskedKyc = kyc
      ? {
          ...kyc,
          aadhaar_number: reveal ? kyc.aadhaar_number : mask(kyc.aadhaar_number),
          pan_number: reveal ? kyc.pan_number : mask(kyc.pan_number),
          voter_id: reveal ? kyc.voter_id : mask(kyc.voter_id),
          other_id_number: reveal ? kyc.other_id_number : mask(kyc.other_id_number),
        }
      : null;

    res.json({
      member,
      kyc: maskedKyc,
      kycRevealed: reveal,
      nominees: nominees ?? [],
      documents: documents ?? [],
    });
  }),
);

router.post(
  '/create',
  requirePermission('members', 'create'),
  wrap(async (req, res) => {
    const data = parse(memberSchema, req.body);
    if (data.society_id && data.society_id !== req.user.society_id) throw forbidden('Invalid society');
    data.society_id = req.user.society_id;
    if (req.user.branch_id) data.branch_id = req.user.branch_id;
    const result = await transaction((tx) => createMemberSvc(tx, req.user, data, clientIp(req)));

    let idCard = null;
    let idCardError = null;
    try {
      await transaction((tx) => ensureMemberIdCard(tx, req.user, result.id, { ip: clientIp(req) }));
      idCard = await buildIdCardPayload(result.id);
    } catch (err) {
      idCardError = err instanceof Error ? err.message : 'Could not automatically generate ID card';
      console.error('[id-card] auto-generation failed for member', result.id, idCardError);
    }

    res.json({
      ...result,
      id_card_generated: Boolean(idCard?.generated),
      id_card: idCard?.card ?? null,
      id_card_error: idCardError,
    });
  }),
);

router.post(
  '/update',
  requirePermission('members', 'edit'),
  wrap(async (req, res) => {
    const data = parse(z.object({ id: z.string().min(1), values: memberSchema }), req.body);
    const { kyc, nominees, ...member } = data.values;

    await transaction(async (tx) => {
      const before = await scopedMember(req, data.id, tx);
      if (!before) throw notFound('Member not found');
      const introducer = member.introducer_id === undefined || member.introducer_id === before.introducer_id
        ? before.introducer_id
        : await validateIntroducer(tx, before.society_id, before.id, member.introducer_id);

      const existingAadhaar = await tx.queryOne('SELECT aadhaar_number FROM member_kyc WHERE member_id = ?', [data.id]);
      // A masked form (staff without kyc:manage) sends no Aadhaar — keep the stored one.
      const submitted = String(kyc?.aadhaar_number ?? '').replace(/\s+/g, '');
      const aadhaar = /^\d{12}$/.test(submitted) ? submitted : String(existingAadhaar?.aadhaar_number ?? '');
      if (!/^\d{12}$/.test(aadhaar)) throw badRequest('Aadhaar number is mandatory and must be 12 digits');
      const dupAadhaar = await tx.queryOne(
        'SELECT member_id FROM member_kyc WHERE aadhaar_number = ? AND member_id <> ? LIMIT 1',
        [aadhaar, data.id],
      );
      if (dupAadhaar) throw badRequest('This Aadhaar number is already registered to another member');
      const dupMobile = await tx.queryOne('SELECT id FROM members WHERE mobile = ? AND id <> ? LIMIT 1', [
        member.mobile,
        data.id,
      ]);
      if (dupMobile) throw badRequest('This mobile number is already registered to another member');

      await tx.execute(
        `UPDATE members SET full_name=?, guardian_name=?, date_of_birth=?, gender=?, mobile=?, email=?, address=?,
            city=?, district=?, state=?, pincode=?, occupation=?, status=?, joined_date=?, remarks=?, introducer_id=?
          WHERE id=?`,
        [
          member.full_name,
          orNull(member.guardian_name),
          orNull(member.date_of_birth),
          member.gender || 'male',
          member.mobile,
          orNull(member.email),
          orNull(member.address),
          orNull(member.city),
          orNull(member.district),
          orNull(member.state),
          orNull(member.pincode),
          orNull(member.occupation),
          member.status || 'active',
          orNull(member.joined_date),
          orNull(member.remarks),
          introducer,
          data.id,
        ],
      );

      if (member.status && member.status !== 'active') await revokeMemberSessions(tx, data.id);
      const existingKyc = await tx.queryOne('SELECT id FROM member_kyc WHERE member_id = ?', [data.id]);
      const k = kyc ?? {};
      if (existingKyc) {
        await tx.execute(
          `UPDATE member_kyc SET aadhaar_number=?, pan_number=?, voter_id=?, other_id_type=?, other_id_number=?, kyc_status=?, remarks=?
            WHERE member_id=?`,
          [
            aadhaar,
            orNull(k.pan_number),
            orNull(k.voter_id),
            orNull(k.other_id_type),
            orNull(k.other_id_number),
            k.kyc_status || 'pending',
            orNull(k.remarks),
            data.id,
          ],
        );
      } else {
        await tx.execute(
          `INSERT INTO member_kyc (id, member_id, aadhaar_number, pan_number, voter_id, other_id_type, other_id_number, kyc_status, remarks)
           VALUES (?,?,?,?,?,?,?,?,?)`,
          [
            newId(),
            data.id,
            aadhaar,
            orNull(k.pan_number),
            orNull(k.voter_id),
            orNull(k.other_id_type),
            orNull(k.other_id_number),
            k.kyc_status || 'pending',
            orNull(k.remarks),
          ],
        );
      }

      if (nominees) {
        const total = nominees.reduce((sum, n) => sum + Number(n.share_percent ?? 0), 0);
        if (nominees.length > 0 && Math.abs(total - 100) > 0.01) {
          throw badRequest(`Nominee share percentages must total 100 (currently ${total})`);
        }
        await tx.execute('DELETE FROM member_nominees WHERE member_id = ?', [data.id]);
        for (const n of nominees) {
          await tx.execute(
            `INSERT INTO member_nominees (id, member_id, full_name, relationship, date_of_birth, address, mobile, share_percent)
             VALUES (?,?,?,?,?,?,?,?)`,
            [
              newId(),
              data.id,
              n.full_name,
              n.relationship,
              orNull(n.date_of_birth),
              orNull(n.address),
              orNull(n.mobile),
              Number(n.share_percent ?? 100),
            ],
          );
        }
      }

      await writeAudit(tx, req.user, {
        action: 'update',
        module: 'members',
        recordId: data.id,
        description: `Updated member ${before.member_number}${before.introducer_id !== introducer ? ' (introducer changed)' : ''}`,
        oldValue: { ...before, password_hash: undefined, photo_url: undefined, signature_url: undefined },
        newValue: { ...data.values, password: undefined, photo_data_url: undefined, signature_data_url: undefined },
        ip: clientIp(req),
      });
    });

    res.json({ ok: true });
  }),
);

router.post(
  '/set-status',
  requirePermission('members', 'edit'),
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        id: z.string().min(1),
        status: z.enum(['active', 'inactive', 'blocked', 'suspended', 'closed', 'deceased']),
      }),
      req.body,
    );

    await transaction(async (tx) => {
      const { member_number, status } = await scopedMember(req, data.id, tx);
      const before = { member_number, status };
      await tx.execute('UPDATE members SET status = ? WHERE id = ?', [data.status, data.id]);
      if (data.status !== 'active') await revokeMemberSessions(tx, data.id);
      await writeAudit(tx, req.user, {
        action: 'update',
        module: 'members',
        recordId: data.id,
        description: `Status of ${before?.member_number ?? data.id} changed to ${data.status}`,
        oldValue: before,
        newValue: { status: data.status },
        ip: clientIp(req),
      });
    });
    res.json({ ok: true });
  }),
);

router.post(
  '/set-kyc-status',
  requirePermission('kyc', 'manage'),
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        memberId: z.string().min(1),
        kyc_status: z.enum(['pending', 'submitted', 'verified', 'rejected']),
        remarks: z.string().optional(),
      }),
      req.body,
    );

    await transaction(async (tx) => {
      await scopedMember(req, data.memberId, tx);
      const existing = await tx.queryOne('SELECT id FROM member_kyc WHERE member_id = ?', [data.memberId]);
      if (existing) {
        await tx.execute(
          `UPDATE member_kyc SET kyc_status=?, remarks=?, verified_by=?, verified_at=?
            WHERE member_id=?`,
          [
            data.kyc_status,
            orNull(data.remarks),
            data.kyc_status === 'verified' ? req.user.id : null,
            data.kyc_status === 'verified' ? new Date() : null,
            data.memberId,
          ],
        );
      } else {
        await tx.execute(
          `INSERT INTO member_kyc (id, member_id, kyc_status, remarks, verified_by, verified_at)
           VALUES (?,?,?,?,?,?)`,
          [
            newId(),
            data.memberId,
            data.kyc_status,
            orNull(data.remarks),
            data.kyc_status === 'verified' ? req.user.id : null,
            data.kyc_status === 'verified' ? new Date() : null,
          ],
        );
      }

      await writeAudit(tx, req.user, {
        action: data.kyc_status === 'verified' ? 'approve' : 'update',
        module: 'kyc',
        recordId: data.memberId,
        description: `KYC marked ${data.kyc_status}`,
        newValue: { kyc_status: data.kyc_status, remarks: data.remarks ?? null },
        ip: clientIp(req),
      });
    });
    res.json({ ok: true });
  }),
);

router.post(
  '/search',
  requirePermission('members', 'view'),
  wrap(async (req, res) => {
    const data = parse(z.object({ term: z.string().min(1) }), req.body);
    const term = `%${data.term.trim()}%`;
    const members = await query(
      `SELECT id, member_number, full_name, mobile, status FROM members
        WHERE society_id = ? AND deleted_at IS NULL AND (? IS NULL OR branch_id=?) AND (full_name LIKE ? OR member_number LIKE ? OR mobile LIKE ?)
        LIMIT 8`,
      [req.user.society_id, req.user.branch_id ?? null, req.user.branch_id ?? null, term, term, term],
    );
    res.json({ members: members ?? [] });
  }),
);

/* --------------------------------------- member portal password management */

router.post(
  '/set-password',
  requirePermission('members', 'reset_password'),
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        id: z.string().min(1),
        password: z.string().min(8, 'Password must be at least 8 characters'),
        must_change_password: z.boolean().default(true),
      }),
      req.body,
    );

    await transaction(async (tx) => {
      const member = await scopedMember(req, data.id, tx);
      await tx.execute('UPDATE members SET password_hash = ?, must_change_password = ?, portal_failed_attempts = 0, portal_locked_until = NULL WHERE id = ?', [
        await hashPassword(data.password),
        data.must_change_password ? 1 : 0,
        data.id,
      ]);
      await revokeMemberSessions(tx, data.id);
      await tx.execute(
        `UPDATE member_password_resets SET status = 'completed', handled_by = ?, handled_at = NOW(6)
          WHERE member_id = ? AND status = 'pending'`,
        [req.user.id, data.id],
      );
      await writeAudit(tx, req.user, {
        action: 'reset_password',
        module: 'members',
        recordId: data.id,
        description: `Portal password reset for member ${member.member_number}`,
        ip: clientIp(req),
      });
    });

    res.json({ ok: true });
  }),
);

router.post(
  '/password-requests',
  requirePermission('members', 'view'),
  wrap(async (req, res) => {
    const rows = await query(
      `SELECT r.*, m.member_number, m.full_name, m.mobile
         FROM member_password_resets r
         JOIN members m ON m.id = r.member_id
        WHERE r.status = 'pending' AND m.society_id=? AND (? IS NULL OR m.branch_id=?)
        ORDER BY r.created_at DESC
        LIMIT 200`, [req.user.society_id, req.user.branch_id ?? null, req.user.branch_id ?? null],
    );
    res.json(rows);
  }),
);

router.post(
  '/password-requests/reject',
  requirePermission('members', 'reset_password'),
  wrap(async (req, res) => {
    const data = parse(z.object({ id: z.string().min(1), note: z.string().optional() }), req.body);
    await transaction(async (tx) => {
      const request = await tx.queryOne("SELECT member_id FROM member_password_resets WHERE id=? AND status='pending' FOR UPDATE", [data.id]);
      if (!request) throw notFound('Pending request not found');
      await scopedMember(req, request.member_id, tx);
      await tx.execute(
        `UPDATE member_password_resets SET status = 'rejected', note = ?, handled_by = ?, handled_at = NOW(6) WHERE id = ?`,
        [orNull(data.note), req.user.id, data.id],
      );
      await writeAudit(tx, req.user, {
        action: 'reject',
        module: 'members',
        recordId: data.id,
        description: 'Rejected member password reset request',
        ip: clientIp(req),
      });
    });
    res.json({ ok: true });
  }),
);

/* --------------------------------------------------- member profile photo */

for (const kind of ['photo', 'signature']) {
  const read = kind === 'photo' ? readMemberPhoto : readMemberSignature;
  router.post('/' + kind + '/get', requirePermission('members', 'view'), wrap(async (req, res) => {
    if (kind === 'signature' && !hasPermission(req, 'members', 'edit') && !hasPermission(req, 'savings', 'create')) {
      throw forbidden('Specimen signature access denied');
    }
    const { id } = parse(z.object({ id: z.string().uuid() }), req.body);
    const member = await scopedMember(req, id);
    const stored = member[kind + '_url'];
    if (stored) await transaction(tx => writeAudit(tx, req.user, {
      action: 'view_' + kind, module: 'members', recordId: id, ip: clientIp(req),
      description: 'Requested registered ' + kind + ' for ' + member.member_number,
    }));
    res.json({ data_url: await read(stored), registered: !!stored });
  }));

  for (const action of ['upload', 'remove']) {
    router.post('/' + kind + '/' + action, requirePermission('members', 'edit'), wrap(async (req, res) => {
      const { id, data_url, reason } = parse(z.object({
        id: z.string().uuid(),
        data_url: action === 'upload' ? z.string().min(20) : z.undefined(),
        reason: z.string().trim().max(300).optional(),
      }), req.body);
      const stored = await transaction(async tx => {
        const member = await scopedMember(req, id, tx);
        return changeMedia(tx, req.user, member, kind, data_url, reason, clientIp(req));
      });
      res.json({ ok: true, data_url: await read(stored) });
    }));
  }
}

router.get(
  '/:id/application-meta',
  requirePermission('members', 'view'),
  wrap(async (req, res) => {
    const { id } = parse(z.object({ id: z.string().uuid('Invalid member ID') }), req.params);
    await scopedMember(req, id);
    const appData = await getMemberApplicationData(id, { canRevealPan: hasPermission(req, 'kyc', 'manage') });
    res.json({
      memberId: appData.member.id,
      memberNumber: appData.member.member_number,
      fullName: appData.member.full_name,
      applicationNumber: appData.applicationNumber || null,
      missingFields: appData.missingFields,
    });
  }),
);

router.get(
  '/:id/application-pdf',
  requirePermission('members', 'view'),
  wrap(async (req, res) => {
    const { id } = parse(z.object({ id: z.string().uuid('Invalid member ID') }), req.params);
    await scopedMember(req, id);
    const { mode } = parse(
      z.object({ mode: z.enum(['preview', 'download', 'print']).default('preview') }),
      req.query ?? {},
    );
    const { pdfBytes, metadata } = await generateMembershipApplicationPdf(id, {
      canRevealPan: hasPermission(req, 'kyc', 'manage'),
    });

    await transaction((tx) =>
      writeAudit(tx, req.user, {
        action: `application_${mode}`,
        module: 'members',
        recordId: id,
        description: `Membership application form (${mode}) for ${metadata.member.member_number}`,
        ip: clientIp(req),
      }),
    );

    const safeMemberNo = String(metadata.member.member_number || 'MEMBER').replace(/[^a-zA-Z0-9._-]+/g, '-');
    const filename = `Membership_Application_${safeMemberNo}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader(
      'Content-Disposition',
      mode === 'download' ? `attachment; filename="${filename}"` : `inline; filename="${filename}"`,
    );
    res.send(pdfBytes);
  }),
);

/* --------------------------------------------------- membership ID cards */

router.post(
  '/id-cards/pdf',
  requirePermission('members', 'view'),
  wrap(async (req, res) => {
    const options = parse(z.object({
      ids: z.array(z.string().uuid().toLowerCase()).min(1).max(100),
      layout: z.enum(['paired', 'separate']).optional(),
      perPage: z.number().int().min(1).max(10).default(MEMBERS_PER_SHEET),
      sides: z.enum(['front', 'back', 'both']).default('both'),
      flip: z.enum(['long', 'short']).default('long'),
      guides: z.boolean().default(true),
      mode: z.enum(['preview', 'download', 'print']),
    }), req.body);
    if (options.layout === 'paired' && (options.perPage !== MEMBERS_PER_SHEET || options.sides !== 'both')) {
      throw badRequest('Side-by-side printing requires both sides and four members per sheet');
    }
    const { ids, mode } = options;
    if (new Set(ids).size !== ids.length) throw badRequest('Select each member only once');
    const members = await query(
      `SELECT m.id, m.member_number, c.id AS card_id FROM members m
       LEFT JOIN member_id_cards c ON c.member_id = m.id AND c.society_id = m.society_id
         AND c.status = 'active' AND c.revoked_at IS NULL
       WHERE m.id IN (?) AND m.society_id = ? AND m.deleted_at IS NULL AND (? IS NULL OR m.branch_id=?)`,
      [ids, req.user.society_id, req.user.branch_id ?? null, req.user.branch_id ?? null],
    );
    if (members.length !== ids.length) throw notFound('One or more members are unavailable');
    const missing = members.filter((member) => !member.card_id);
    if (missing.length) {
      throw badRequest('Generate an active ID card first for ' + missing.map((m) => m.member_number).join(', '));
    }
    const bytes = await generateIdCardSheets(ids, async (id) => {
      const payload = await buildIdCardPayload(id);
      if (!payload.card || payload.card.id !== members.find((m) => m.id === id)?.card_id) {
        throw badRequest('The card changed during preparation. Please refresh the preview.');
      }
      return payload;
    }, options);
    await transaction((tx) => writeAudit(tx, req.user, {
      action: `id_cards_${mode}`, module: 'members', recordId: ids[0],
      description: `A4 ID card ${mode} for ${ids.length} members`, newValue: options, ip: clientIp(req),
    }));
    res.set('Cache-Control', 'private, no-store');
    res.set('Content-Disposition', `${mode === 'download' ? 'attachment' : 'inline'}; filename="Unity_ID_Cards_A4.pdf"`);
    res.type('application/pdf').send(bytes);
  }),
);

router.get(
  '/:id/id-card',
  requirePermission('members', 'view'),
  wrap(async (req, res) => {
    const { id } = parse(z.object({ id: z.string().uuid('Invalid member ID') }), req.params);
    await scopedMember(req, id);
    const payload = await buildIdCardPayload(id);
    res.json(payload);
  }),
);

router.post(
  '/:id/id-card/generate',
  requirePermission('members', 'edit'),
  wrap(async (req, res) => {
    const { id } = parse(z.object({ id: z.string().uuid('Invalid member ID') }), req.params);
    await scopedMember(req, id);
    await transaction((tx) => ensureMemberIdCard(tx, req.user, id, { ip: clientIp(req) }));
    const payload = await buildIdCardPayload(id);
    res.json(payload);
  }),
);

router.post(
  '/:id/id-card/regenerate',
  requirePermission('members', 'edit'),
  wrap(async (req, res) => {
    const { id } = parse(z.object({ id: z.string().uuid('Invalid member ID') }), req.params);
    await scopedMember(req, id);
    const { rotate_qr, reason } = parse(
      z.object({
        rotate_qr: z.boolean().optional().default(false),
        reason: z.string().trim().max(300).optional(),
      }),
      req.body ?? {},
    );
    await transaction((tx) =>
      regenerateMemberIdCard(tx, req.user, id, {
        rotateQr: rotate_qr,
        reason: reason || '',
        ip: clientIp(req),
      }),
    );
    const payload = await buildIdCardPayload(id);
    res.json(payload);
  }),
);

router.post(
  '/:id/id-card/revoke-qr',
  requirePermission('members', 'edit'),
  wrap(async (req, res) => {
    const { id } = parse(z.object({ id: z.string().uuid('Invalid member ID') }), req.params);
    await scopedMember(req, id);
    const { reason } = parse(
      z.object({ reason: z.string().trim().min(3, 'Please provide a reason for revoking the QR code').max(300) }),
      req.body ?? {},
    );
    await transaction((tx) => revokeMemberQrToken(tx, req.user, id, reason, clientIp(req)));
    const payload = await buildIdCardPayload(id);
    res.json(payload);
  }),
);

router.get(
  '/:id/id-card/pdf',
  requirePermission('members', 'view'),
  wrap(async (req, res) => {
    const { id } = parse(z.object({ id: z.string().uuid('Invalid member ID') }), req.params);
    await scopedMember(req, id);
    const { mode, sides } = parse(
      z.object({
        mode: z.enum(['preview', 'download', 'print']).default('download'),
        sides: z.enum(['front', 'back', 'both']).default('both'),
      }),
      req.query ?? {},
    );
    const payload = await buildIdCardPayload(id);
    if (!payload.generated) {
      throw notFound('Membership ID Card has not been generated for this member yet');
    }
    const pdfBytes = await generateIdCardPdfBuffer(payload, sides);

    await transaction((tx) =>
      writeAudit(tx, req.user, {
        action: `id_card_${mode}`,
        module: 'members',
        recordId: id,
        description: `Membership ID Card (${mode}) for ${payload.member.member_number}`,
        ip: clientIp(req),
      }),
    );

    const safeMemberNo = String(payload.member.member_number || 'MEMBER').replace(/[^a-zA-Z0-9._-]+/g, '-');
    const filename = `Unity_ID_Card_${safeMemberNo}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader(
      'Content-Disposition',
      mode === 'download' ? `attachment; filename="${filename}"` : `inline; filename="${filename}"`,
    );
    res.send(pdfBytes);
  }),
);

export default router;
