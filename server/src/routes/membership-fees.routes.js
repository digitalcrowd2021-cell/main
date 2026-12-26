import { requireSocietyBooks, resolveSociety } from '../lib/society-scope.js';
import { Router } from 'express';
import { z } from 'zod';
import { query, queryOne, transaction } from '../db.js';
import { badRequest, notFound, parse, wrap } from '../lib/http.js';
import { requireAnyPermission, requirePermission } from '../lib/auth.js';
import { clientIp, parseJson, today } from '../lib/util.js';
import {
  MEMBERSHIP_FEE_AMOUNT,
  cancelMembershipFee,
  collectMembershipFee,
  formatPaymentModeLabel,
  reverseMembershipFee,
} from '../services/membership-fees.js';

const router = Router();

const collectSchema = z.object({
  member_id: z.string().uuid('Valid member ID is required'),
  amount: z.coerce.number().optional(),
  payment_mode: z.string().optional(),
  payment_reference: z.string().max(120).optional().nullable(),
  collection_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Collection date must be YYYY-MM-DD')
    .optional(),
  idempotency_key: z.string().max(120).optional(),
  remarks: z.string().max(500).optional().nullable(),
});

const reasonSchema = z.object({
  reason: z.string().trim().min(3, 'A reason of at least 3 characters is required').max(500),
  txn_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

function resolveDateRange(dateRange, from, to) {
  const now = new Date();
  const fmt = (d) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  if (dateRange === 'today') {
    const t = fmt(now);
    return { from: t, to: t };
  }
  if (dateRange === 'yesterday') {
    const y = new Date(now);
    y.setDate(y.getDate() - 1);
    const ys = fmt(y);
    return { from: ys, to: ys };
  }
  if (dateRange === 'week') {
    const w = new Date(now);
    w.setDate(w.getDate() - 6);
    return { from: fmt(w), to: fmt(now) };
  }
  if (dateRange === 'month') {
    const m = new Date(now.getFullYear(), now.getMonth(), 1);
    return { from: fmt(m), to: fmt(now) };
  }
  if (dateRange === 'year') {
    const y = new Date(now.getFullYear(), 0, 1);
    return { from: fmt(y), to: fmt(now) };
  }
  if (dateRange === 'custom') {
    return { from: from || null, to: to || null };
  }
  return { from: from || null, to: to || null };
}

async function fetchReceiptPayload(feeId) {
  const row = await queryOne(
    `SELECT mf.*,
            m.member_number, m.full_name AS member_name, m.mobile AS member_mobile,
            u.full_name AS collected_by_name,
            je.voucher_number
       FROM membership_fees mf
       JOIN members m ON m.id = mf.member_id
       LEFT JOIN users u ON u.id = mf.collected_by
       LEFT JOIN journal_entries je ON je.id = mf.journal_entry_id
      WHERE mf.id = ?
      LIMIT 1`,
    [feeId],
  );
  if (!row) throw notFound('Membership fee record not found');
  if (row.payment_status !== 'paid') {
    throw badRequest('Receipt is only available for paid membership fees');
  }

  const societyRow = await queryOne(`SELECT * FROM societies WHERE id = ? LIMIT 1`, [row.society_id]);
  const society = societyRow
    ? {
        id: societyRow.id,
        name: societyRow.name,
        registration_number: societyRow.registration_number,
        address: societyRow.address,
        city: societyRow.city,
        district: societyRow.district,
        state: societyRow.state,
        pincode: societyRow.pincode,
        contact_number: societyRow.contact_number,
        logo_url: societyRow.logo_url,
      }
    : null;

  return {
    id: row.id,
    receipt_number: row.receipt_number,
    payment_reference: row.payment_reference || null,
    collection_date: row.collection_date,
    collected_at: row.collected_at,
    member_id: row.member_id,
    member_name: row.member_name,
    member_number: row.member_number,
    member_mobile: row.member_mobile,
    description: 'Membership Fee Received',
    amount: Number(row.fee_amount),
    amount_words: row.amount_words || `Rupees ${Number(row.fee_amount).toLocaleString('en-IN')} Only`,
    payment_mode: formatPaymentModeLabel(row.payment_mode).toUpperCase(),
    collected_by: row.collected_by,
    collected_by_name: row.collected_by_name || 'Authorized Staff',
    remarks: row.remarks || null,
    voucher_number: row.voucher_number,
    journal_entry_id: row.journal_entry_id,
    society,
  };
}

router.get(
  '/config',
  requireAnyPermission([
    ['membership_fee', 'view'],
    ['members', 'view'],
    ['members', 'create'],
  ]),
  wrap(async (_req, res) => {
    const head = await queryOne(
      `SELECT id, code, name, account_type FROM account_heads
        WHERE LOWER(name) = 'membership fee' OR code = '4200'
        LIMIT 1`,
    );
    res.json({
      amount: MEMBERSHIP_FEE_AMOUNT,
      payment_modes: ['cash', 'upi', 'bank'],
      account_head: head || { code: '4200', name: 'Membership Fee', account_type: 'income' },
    });
  }),
);

router.get(
  '/member/:memberId',
  requireAnyPermission([
    ['membership_fee', 'view'],
    ['members', 'view'],
  ]),
  wrap(async (req, res) => {
    const { memberId } = req.params;
    const rows = await query(
      `SELECT mf.*,
              u.full_name AS collected_by_name,
              je.voucher_number
         FROM membership_fees mf
         LEFT JOIN users u ON u.id = mf.collected_by
         LEFT JOIN journal_entries je ON je.id = mf.journal_entry_id
        WHERE mf.member_id = ?
        ORDER BY CASE WHEN mf.payment_status IN ('paid', 'pending') THEN 0 ELSE 1 END, mf.created_at DESC`,
      [memberId],
    );
    res.json({
      current: rows[0] ?? null,
      history: rows,
    });
  }),
);

router.get(
  '/reports',
  requireAnyPermission([
    ['membership_fee', 'view'],
    ['reports', 'view'],
  ]),
  wrap(async (req, res) => {
    const from = typeof req.query.from === 'string' && req.query.from ? req.query.from : '1900-01-01';
    const to = typeof req.query.to === 'string' && req.query.to ? req.query.to : '2999-12-31';

    const [totals, staffWise, daily, yearly, byMode] = await Promise.all([
      queryOne(
        `SELECT
           COALESCE(SUM(CASE WHEN payment_status = 'paid' THEN fee_amount ELSE 0 END), 0) AS totalCollected,
           SUM(CASE WHEN payment_status = 'paid' THEN 1 ELSE 0 END) AS totalPaid,
           SUM(CASE WHEN payment_status = 'pending' THEN 1 ELSE 0 END) AS totalPending,
           SUM(CASE WHEN payment_status = 'cancelled' THEN 1 ELSE 0 END) AS totalCancelled,
           SUM(CASE WHEN payment_status = 'reversed' THEN 1 ELSE 0 END) AS totalReversed
         FROM membership_fees
         WHERE (payment_status != 'paid' OR (collection_date >= ? AND collection_date <= ?))`,
        [from, to],
      ),
      query(
        `SELECT mf.collected_by AS staff_id,
                COALESCE(u.full_name, 'System') AS staff_name,
                COUNT(*) AS paid_count,
                COALESCE(SUM(mf.fee_amount), 0) AS total_amount
           FROM membership_fees mf
           LEFT JOIN users u ON u.id = mf.collected_by
          WHERE mf.payment_status = 'paid'
            AND mf.collection_date >= ? AND mf.collection_date <= ?
          GROUP BY mf.collected_by, u.full_name
          ORDER BY total_amount DESC`,
        [from, to],
      ),
      query(
        `SELECT mf.collection_date,
                COUNT(*) AS paid_count,
                COALESCE(SUM(mf.fee_amount), 0) AS total_amount
           FROM membership_fees mf
          WHERE mf.payment_status = 'paid'
            AND mf.collection_date >= ? AND mf.collection_date <= ?
          GROUP BY mf.collection_date
          ORDER BY mf.collection_date DESC
          LIMIT 90`,
        [from, to],
      ),
      query(
        `SELECT YEAR(mf.collection_date) AS year,
                COUNT(*) AS paid_count,
                COALESCE(SUM(mf.fee_amount), 0) AS total_amount
           FROM membership_fees mf
          WHERE mf.payment_status = 'paid'
            AND mf.collection_date IS NOT NULL
          GROUP BY YEAR(mf.collection_date)
          ORDER BY year DESC`,
      ),
      query(
        `SELECT mf.payment_mode,
                COUNT(*) AS paid_count,
                COALESCE(SUM(mf.fee_amount), 0) AS total_amount
           FROM membership_fees mf
          WHERE mf.payment_status = 'paid'
            AND mf.collection_date >= ? AND mf.collection_date <= ?
          GROUP BY mf.payment_mode`,
        [from, to],
      ),
    ]);

    res.json({ totals, staffWise, daily, yearly, byMode });
  }),
);

router.get(
  '/',
  requireAnyPermission([
    ['membership_fee', 'view'],
    ['reports', 'view'],
  ]),
  wrap(async (req, res) => {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status : 'all';
    const dateRange = typeof req.query.dateRange === 'string' ? req.query.dateRange : 'all';
    const collectedBy = typeof req.query.collectedBy === 'string' ? req.query.collectedBy : 'all';
    const page = Math.max(1, Number(req.query.page || 1));
    const pageSize = Math.min(200, Math.max(5, Number(req.query.pageSize || 20)));

    const { from, to } = resolveDateRange(
      dateRange,
      typeof req.query.from === 'string' ? req.query.from : undefined,
      typeof req.query.to === 'string' ? req.query.to : undefined,
    );

    const where = ['m.deleted_at IS NULL'];
    const params = [];

    if (search) {
      const term = `%${search}%`;
      where.push('(m.full_name LIKE ? OR m.member_number LIKE ? OR mf.receipt_number LIKE ? OR m.mobile LIKE ?)');
      params.push(term, term, term, term);
    }
    if (status && status !== 'all') {
      where.push('mf.payment_status = ?');
      params.push(status);
    }
    if (collectedBy && collectedBy !== 'all') {
      where.push('mf.collected_by = ?');
      params.push(collectedBy);
    }
    if (from) {
      where.push('COALESCE(mf.collection_date, DATE(mf.created_at)) >= ?');
      params.push(from);
    }
    if (to) {
      where.push('COALESCE(mf.collection_date, DATE(mf.created_at)) <= ?');
      params.push(to);
    }

    const whereSql = `WHERE ${where.join(' AND ')}`;
    const countRow = await queryOne(
      `SELECT COUNT(*) AS c
         FROM membership_fees mf
         JOIN members m ON m.id = mf.member_id
       ${whereSql}`,
      params,
    );
    const total = Number(countRow?.c ?? 0);
    const offset = (page - 1) * pageSize;

    const rows = await query(
      `SELECT mf.*,
              m.member_number, m.full_name AS member_name, m.mobile AS member_mobile,
              u.full_name AS collected_by_name,
              je.voucher_number
         FROM membership_fees mf
         JOIN members m ON m.id = mf.member_id
         LEFT JOIN users u ON u.id = mf.collected_by
         LEFT JOIN journal_entries je ON je.id = mf.journal_entry_id
       ${whereSql}
        ORDER BY COALESCE(mf.collected_at, mf.created_at) DESC
        LIMIT ? OFFSET ?`,
      [...params, pageSize, offset],
    );

    const todayStr = today();
    const monthStartStr = `${todayStr.slice(0, 7)}-01`;
    const yearStartStr = `${todayStr.slice(0, 4)}-01-01`;
    const [summaryRow, staffOptions] = await Promise.all([
      queryOne(
        `SELECT
           COALESCE(SUM(CASE WHEN payment_status = 'paid' THEN fee_amount ELSE 0 END), 0) AS totalCollected,
           SUM(CASE WHEN payment_status = 'paid' THEN 1 ELSE 0 END) AS totalPaidMemberships,
           SUM(CASE WHEN payment_status = 'pending' THEN 1 ELSE 0 END) AS pendingMembershipFees,
           COALESCE(SUM(CASE WHEN payment_status = 'paid' AND collection_date = ? THEN fee_amount ELSE 0 END), 0) AS todayCollection,
           COALESCE(SUM(CASE WHEN payment_status = 'paid' AND collection_date >= ? THEN fee_amount ELSE 0 END), 0) AS monthCollection,
           COALESCE(SUM(CASE WHEN payment_status = 'paid' AND collection_date >= ? THEN fee_amount ELSE 0 END), 0) AS yearCollection
         FROM membership_fees`,
        [todayStr, monthStartStr, yearStartStr],
      ),
      query(
        `SELECT DISTINCT u.id, u.full_name
           FROM membership_fees mf
           JOIN users u ON u.id = mf.collected_by
          WHERE mf.collected_by IS NOT NULL
          ORDER BY u.full_name ASC`,
      ),
    ]);

    res.json({
      rows,
      total,
      page,
      pageSize,
      summary: {
        totalCollected: Number(summaryRow?.totalCollected ?? 0),
        totalPaidMemberships: Number(summaryRow?.totalPaidMemberships ?? 0),
        pendingMembershipFees: Number(summaryRow?.pendingMembershipFees ?? 0),
        todayCollection: Number(summaryRow?.todayCollection ?? 0),
        monthCollection: Number(summaryRow?.monthCollection ?? 0),
        yearCollection: Number(summaryRow?.yearCollection ?? 0),
      },
      staffOptions,
    });
  }),
);

router.post(
  '/collect',
  requireAnyPermission([
    ['membership_fee', 'collect'],
    ['members', 'create'],
  ]),
  wrap(async (req, res) => {
    const data = parse(collectSchema, req.body);
    const result = await transaction((tx) =>
      collectMembershipFee(
        tx,
        req.user,
        {
          memberId: data.member_id,
          amount: data.amount,
          paymentMode: data.payment_mode,
          paymentReference: data.payment_reference,
          collectionDate: data.collection_date,
          idempotencyKey: data.idempotency_key || req.headers['x-idempotency-key'],
          remarks: data.remarks,
        },
        clientIp(req),
      ),
    );
    res.json({ ok: true, fee: result });
  }),
);

router.get(
  '/:id/receipt',
  requireAnyPermission([
    ['membership_fee', 'view'],
    ['membership_fee', 'print'],
    ['members', 'view'],
  ]),
  wrap(async (req, res) => {
    const receipt = await fetchReceiptPayload(req.params.id);
    res.json(receipt);
  }),
);

router.get(
  '/:id/accounting',
  requireAnyPermission([
    ['membership_fee', 'view'],
    ['accounting', 'view'],
  ]),
  wrap(async (req, res) => {
    const fee = await queryOne(`SELECT * FROM membership_fees WHERE id = ? LIMIT 1`, [req.params.id]);
    if (!fee) throw notFound('Membership fee record not found');
    if (!fee.journal_entry_id) {
      return res.json({ entry: null, reversalEntry: null });
    }

    const loadEntry = async (entryId) => {
      if (!entryId) return null;
      const entry = await queryOne(`SELECT * FROM journal_entries WHERE id = ?`, [entryId]);
      if (!entry) return null;
      const lines = await query(
        `SELECT jl.*, ah.code, ah.name, ah.account_type
           FROM journal_lines jl
           JOIN account_heads ah ON ah.id = jl.account_id
          WHERE jl.entry_id = ?
          ORDER BY jl.debit DESC`,
        [entryId],
      );
      return { ...entry, lines };
    };

    const [entry, reversalEntry] = await Promise.all([
      loadEntry(fee.journal_entry_id),
      loadEntry(fee.reversal_journal_id),
    ]);

    res.json({ entry, reversalEntry });
  }),
);

router.post(
  '/:id/cancel',
  requireAnyPermission([
    ['membership_fee', 'manage'],
    ['membership_fee', 'reverse'],
  ]),
  wrap(async (req, res) => {
    const data = parse(reasonSchema, req.body);
    const updated = await transaction((tx) =>
      cancelMembershipFee(tx, req.user, { feeId: req.params.id, reason: data.reason }, clientIp(req)),
    );
    res.json({ ok: true, fee: updated });
  }),
);

router.post(
  '/:id/reverse',
  resolveSociety,
  requireSocietyBooks,
  requireAnyPermission([
    ['membership_fee', 'reverse'],
    ['membership_fee', 'manage'],
    ['accounting', 'approve'],
  ]),
  wrap(async (req, res) => {
    const data = parse(reasonSchema, req.body);
    const updated = await transaction((tx) =>
      reverseMembershipFee(
        tx,
        req.user,
        { feeId: req.params.id, reason: data.reason, txnDate: data.txn_date },
        clientIp(req),
      ),
    );
    res.json({ ok: true, fee: updated });
  }),
);

export const membershipsFeeAliasRouter = Router();

membershipsFeeAliasRouter.post(
  '/:id/collect-fee',
  requireAnyPermission([
    ['membership_fee', 'collect'],
    ['members', 'create'],
  ]),
  wrap(async (req, res) => {
    const data = parse(collectSchema.omit({ member_id: true }), req.body ?? {});
    const result = await transaction((tx) =>
      collectMembershipFee(
        tx,
        req.user,
        {
          memberId: req.params.id,
          amount: data.amount,
          paymentMode: data.payment_mode,
          paymentReference: data.payment_reference,
          collectionDate: data.collection_date,
          idempotencyKey: data.idempotency_key || req.headers['x-idempotency-key'],
          remarks: data.remarks,
        },
        clientIp(req),
      ),
    );
    res.json({ ok: true, fee: result });
  }),
);

membershipsFeeAliasRouter.get(
  '/:id/fee-status',
  requireAnyPermission([
    ['membership_fee', 'view'],
    ['members', 'view'],
  ]),
  wrap(async (req, res) => {
    const rows = await query(
      `SELECT mf.*, u.full_name AS collected_by_name, je.voucher_number
         FROM membership_fees mf
         LEFT JOIN users u ON u.id = mf.collected_by
         LEFT JOIN journal_entries je ON je.id = mf.journal_entry_id
        WHERE mf.member_id = ?
        ORDER BY CASE WHEN mf.payment_status IN ('paid', 'pending') THEN 0 ELSE 1 END, mf.created_at DESC`,
      [req.params.id],
    );
    res.json({ current: rows[0] ?? null, history: rows });
  }),
);

export default router;
