import { Router } from 'express';
import { z } from 'zod';
import { query, queryOne, transaction } from '../db.js';
import { wrap, parse, notFound } from '../lib/http.js';
import { requirePermission } from '../lib/auth.js';
import { clientIp } from '../lib/util.js';
import { recordShareTransaction, reverseShareTransaction } from '../services/shares.js';

const router = Router();

const shareTransactionSchema = z.object({
  member_id: z.string().uuid(),
  txn_type: z.enum(['purchase', 'transfer_out', 'refund', 'cancellation']),
  shares_count: z.coerce.number().int().min(1),
  share_value: z.coerce.number().min(1),
  payment_mode: z.enum(['cash', 'bank', 'adjustment']).default('cash'),
  counterparty_member_id: z.string().uuid().optional().or(z.literal('')),
  txn_date: z.string().optional().or(z.literal('')),
  remarks: z.string().optional().or(z.literal('')),
});

const reversalSchema = z.object({
  transaction_id: z.string().uuid(),
  reason: z.string().min(5, 'Give a clear reason (at least 5 characters)'),
  txn_date: z.string().optional().or(z.literal('')),
});

/** listShareAccounts */
router.post(
  '/list',
  requirePermission('shares', 'view'),
  wrap(async (req, res) => {
    const { search } = parse(z.object({ search: z.string().optional() }), req.body ?? {});

    const rows = await query(
      `SELECT sa.*,
              JSON_OBJECT('id', m.id, 'member_number', m.member_number, 'full_name', m.full_name,
                          'mobile', m.mobile, 'status', m.status) AS members
         FROM share_accounts sa
         JOIN members m ON m.id = sa.member_id
        ORDER BY sa.created_at DESC
        LIMIT 500`,
    );

    const items = rows
      .map((r) => ({ ...r, members: typeof r.members === 'string' ? JSON.parse(r.members) : r.members }))
      .filter((r) => {
        const term = search?.trim().toLowerCase();
        if (!term) return true;
        const m = r.members;
        return (
          m.full_name.toLowerCase().includes(term) ||
          m.member_number.toLowerCase().includes(term) ||
          (m.mobile ?? '').includes(term) ||
          r.account_number.toLowerCase().includes(term)
        );
      });

    const totals = items.reduce(
      (acc, r) => ({
        shares: acc.shares + Number(r.shares_count ?? 0),
        amount: acc.amount + Number(r.total_amount ?? 0),
      }),
      { shares: 0, amount: 0 },
    );

    res.json({ items, totals });
  }),
);

/** listShareTransactions */
router.post(
  '/transactions',
  requirePermission('shares', 'view'),
  wrap(async (req, res) => {
    const { memberId, from, to } = parse(
      z.object({ memberId: z.string().uuid().optional(), from: z.string().optional(), to: z.string().optional() }),
      req.body ?? {},
    );

    const clauses = [];
    const params = [];
    if (memberId) {
      clauses.push('st.member_id = ?');
      params.push(memberId);
    }
    if (from) {
      clauses.push('st.txn_date >= ?');
      params.push(from);
    }
    if (to) {
      clauses.push('st.txn_date <= ?');
      params.push(to);
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';

    const rows = await query(
      `SELECT st.*,
              JSON_OBJECT('member_number', m.member_number, 'full_name', m.full_name) AS members
         FROM share_transactions st
         JOIN members m ON m.id = st.member_id
         ${where}
        ORDER BY st.txn_date DESC, st.created_at DESC
        LIMIT 500`,
      params,
    );

    res.json(rows.map((r) => ({ ...r, members: typeof r.members === 'string' ? JSON.parse(r.members) : r.members })));
  }),
);

/** listShareCertificates */
router.post(
  '/certificates',
  requirePermission('shares', 'view'),
  wrap(async (req, res) => {
    const { memberId, status } = parse(
      z.object({ memberId: z.string().uuid().optional(), status: z.string().optional() }),
      req.body ?? {},
    );

    const clauses = [];
    const params = [];
    if (memberId) {
      clauses.push('sc.member_id = ?');
      params.push(memberId);
    }
    if (status && status !== 'all') {
      clauses.push('sc.status = ?');
      params.push(status);
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';

    const rows = await query(
      `SELECT sc.*,
              JSON_OBJECT('member_number', m.member_number, 'full_name', m.full_name,
                          'guardian_name', m.guardian_name, 'address', m.address, 'city', m.city) AS members
         FROM share_certificates sc
         JOIN members m ON m.id = sc.member_id
         ${where}
        ORDER BY sc.issued_date DESC
        LIMIT 500`,
      params,
    );

    res.json(rows.map((r) => ({ ...r, members: typeof r.members === 'string' ? JSON.parse(r.members) : r.members })));
  }),
);

/** recordShareTransaction */
router.post(
  '/record',
  requirePermission('shares', 'create'),
  wrap(async (req, res) => {
    const payload = parse(shareTransactionSchema, req.body);
    const result = await transaction((tx) => recordShareTransaction(tx, req.user, payload, clientIp(req)));
    res.json(result);
  }),
);

/** reverseShareTransaction */
router.post(
  '/reverse',
  requirePermission('shares', 'approve'),
  wrap(async (req, res) => {
    const payload = parse(reversalSchema, req.body);
    const result = await transaction((tx) => reverseShareTransaction(tx, req.user, payload, clientIp(req)));
    res.json(result);
  }),
);

export default router;
