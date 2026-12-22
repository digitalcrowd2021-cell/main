import { requireSocietyBooks, resolveSociety } from '../lib/society-scope.js';
import { Router } from 'express';
import { z } from 'zod';
import { query, transaction } from '../db.js';
import { parse, wrap, badRequest } from '../lib/http.js';
import { requirePermission, requireAnyPermission } from '../lib/auth.js';
import { clientIp } from '../lib/util.js';
import { defaultSocietyId } from '../services/core.js';
import { collectionExpectedTotals, saveCollectionReconciliation } from '../services/collections.js';

const router = Router();
router.use(resolveSociety);
router.use('/reconciliation', requireSocietyBooks);

/* ------------------------------------------------------------- day sheet */

router.post(
  '/list',
  requireAnyPermission([
    ['collections', 'view'],
    ['collections', 'create'],
  ]),
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        from: z.string().optional(),
        to: z.string().optional(),
        module: z.enum(['all', 'savings', 'deposits', 'loans', 'shares']).default('all'),
        payment_mode: z.string().optional(),
        search: z.string().optional(),
      }),
      req.body ?? {},
    );

    const dateWhere = ['m.society_id=?', '(? IS NULL OR m.branch_id=?)'];
    const dateParams = [req.user.society_id, req.user.branch_id ?? null, req.user.branch_id ?? null];
    if (data.from) {
      dateWhere.push('txn_date >= ?');
      dateParams.push(data.from);
    }
    if (data.to) {
      dateWhere.push('txn_date <= ?');
      dateParams.push(data.to);
    }
    if (data.payment_mode && data.payment_mode !== 'all') {
      dateWhere.push('payment_mode = ?');
      dateParams.push(data.payment_mode);
    }
    const whereSql = (extra) => {
      const parts = [...extra, ...dateWhere];
      return parts.length ? `WHERE ${parts.join(' AND ')}` : '';
    };

    const wantsSavings = data.module === 'all' || data.module === 'savings';
    const wantsDeposits = data.module === 'all' || data.module === 'deposits';
    const wantsLoans = data.module === 'all' || data.module === 'loans';
    const wantsShares = data.module === 'all' || data.module === 'shares';

    const [savingsRows, depositRows, loanRows, shareRows] = await Promise.all([
      wantsSavings
        ? query(
            `SELECT st.id, st.txn_number, st.receipt_number, st.txn_type, st.amount, st.payment_mode, st.txn_date,
                    st.created_at, m.member_number, m.full_name, COALESCE(u.full_name, u.email, 'Staff') AS collected_by
               FROM savings_transactions st
               JOIN members m ON m.id = st.member_id AND m.society_id=st.society_id AND st.consolidated_into_txn_id IS NULL
               LEFT JOIN users u ON u.id = st.created_by
               ${whereSql(["st.is_reversed = 0", "st.txn_type IN ('deposit','interest')", "payment_mode <> 'transfer'", "(st.receipt_number IS NULL OR st.receipt_number NOT LIKE 'COR-%')"])
                 .replaceAll('txn_date', 'st.txn_date')
                 .replaceAll('payment_mode', 'st.payment_mode')}
              ORDER BY st.txn_date DESC
              LIMIT 500`,
            dateParams,
          )
        : Promise.resolve([]),
      wantsDeposits
        ? query(
            `SELECT dt.id, dt.txn_number, dt.receipt_number, dt.txn_type, dt.amount, dt.payment_mode, dt.txn_date,
                    dt.created_at, m.member_number, m.full_name, da.account_number, da.deposit_type,
                    COALESCE(u.full_name, u.email, 'Staff') AS collected_by
               FROM deposit_transactions dt
               JOIN members m ON m.id = dt.member_id AND m.society_id=dt.society_id AND dt.consolidated_into_txn_id IS NULL
               JOIN deposit_accounts da ON da.id = dt.deposit_account_id
               LEFT JOIN users u ON u.id = dt.created_by
               ${whereSql(["dt.is_reversed = 0", "dt.txn_type IN ('opening','collection','installment','deposit')", "(dt.receipt_number IS NULL OR dt.receipt_number NOT LIKE 'COR-%')", "(dt.narration IS NULL OR dt.narration NOT LIKE 'Principal correction (%')"])
                 .replaceAll('txn_date', 'dt.txn_date')
                 .replaceAll('payment_mode', 'dt.payment_mode')}
              ORDER BY dt.txn_date DESC
              LIMIT 500`,
            dateParams,
          )
        : Promise.resolve([]),
      wantsLoans
        ? query(
            `SELECT lr.id, lr.txn_number, lr.receipt_number, lr.amount, lr.payment_mode, lr.txn_date, lr.created_at,
                    m.member_number, m.full_name, la.application_number,
                    COALESCE(u.full_name, u.email, 'Staff') AS collected_by
               FROM loan_repayments lr
               JOIN members m ON m.id = lr.member_id AND m.society_id=lr.society_id AND lr.consolidated_into_txn_id IS NULL
               JOIN loan_applications la ON la.id = lr.application_id
               LEFT JOIN users u ON u.id = lr.created_by
               ${whereSql(["lr.is_reversed = 0"]).replaceAll('txn_date', 'lr.txn_date').replaceAll('payment_mode', 'lr.payment_mode')}
              ORDER BY lr.txn_date DESC
              LIMIT 500`,
            dateParams,
          )
        : Promise.resolve([]),
      wantsShares
        ? query(
            `SELECT st.id, st.txn_number, st.shares_count, st.share_value, st.amount, st.payment_mode, st.txn_date,
                    st.created_at, m.member_number, m.full_name, sa.account_number,
                    COALESCE(u.full_name, u.email, 'Staff') AS collected_by
               FROM share_transactions st
               JOIN members m ON m.id = st.member_id AND m.society_id = st.society_id
               JOIN share_accounts sa ON sa.id = st.share_account_id
               LEFT JOIN users u ON u.id = st.created_by
               ${whereSql(["st.is_reversed = 0", "st.txn_type = 'purchase'", "st.payment_mode IN ('cash', 'bank')"])
                 .replaceAll('txn_date', 'st.txn_date')
                 .replaceAll('payment_mode', 'st.payment_mode')}
              ORDER BY st.txn_date DESC
              LIMIT 500`,
            dateParams,
          )
        : Promise.resolve([]),
    ]);

    const rows = [
      ...savingsRows.map((r) => ({
        id: `savings-${r.id}`,
        module: 'Savings',
        account: 'Savings',
        txn_number: r.txn_number,
        receipt_number: r.receipt_number,
        txn_type: r.txn_type,
        shares_count: null,
        share_value: null,
        amount: Number(r.amount),
        payment_mode: r.payment_mode,
        txn_date: r.txn_date,
        created_at: r.created_at,
        collected_by: r.collected_by || 'Staff',
        member: { member_number: r.member_number, full_name: r.full_name },
      })),
      ...depositRows.map((r) => ({
        id: `deposits-${r.id}`,
        module: 'Deposits',
        account: `${r.deposit_type ?? 'Deposit'} ${r.account_number ?? ''}`,
        txn_number: r.txn_number,
        receipt_number: r.receipt_number,
        txn_type: r.txn_type,
        shares_count: null,
        share_value: null,
        amount: Number(r.amount),
        payment_mode: r.payment_mode,
        txn_date: r.txn_date,
        created_at: r.created_at,
        collected_by: r.collected_by || 'Staff',
        member: { member_number: r.member_number, full_name: r.full_name },
      })),
      ...loanRows.map((r) => ({
        id: `loans-${r.id}`,
        module: 'Loans',
        account: r.application_number ?? 'Loan repayment',
        txn_number: r.txn_number,
        receipt_number: r.receipt_number,
        txn_type: 'repayment',
        shares_count: null,
        share_value: null,
        amount: Number(r.amount),
        payment_mode: r.payment_mode,
        txn_date: r.txn_date,
        created_at: r.created_at,
        collected_by: r.collected_by || 'Staff',
        member: { member_number: r.member_number, full_name: r.full_name },
      })),
      ...shareRows.map((r) => ({
        id: `shares-${r.id}`,
        module: 'Shares Value',
        account: r.account_number ?? 'Share Capital',
        txn_number: r.txn_number,
        receipt_number: r.txn_number,
        txn_type: 'purchase',
        shares_count: Number(r.shares_count ?? 0),
        share_value: Number(r.share_value ?? 0),
        amount: Number(r.amount),
        payment_mode: r.payment_mode,
        txn_date: r.txn_date,
        created_at: r.created_at,
        collected_by: r.collected_by || 'Staff',
        member: { member_number: r.member_number, full_name: r.full_name },
      })),
    ];

    const term = data.search?.trim().toLowerCase();
    const filtered = rows
      .filter((r) => {
        if (!term) return true;
        return (
          r.txn_number.toLowerCase().includes(term) ||
          r.receipt_number.toLowerCase().includes(term) ||
          (r.member?.full_name ?? '').toLowerCase().includes(term) ||
          (r.member?.member_number ?? '').toLowerCase().includes(term) ||
          (r.collected_by ?? '').toLowerCase().includes(term) ||
          r.account.toLowerCase().includes(term)
        );
      })
      .sort((a, b) => `${b.txn_date}${b.created_at}`.localeCompare(`${a.txn_date}${a.created_at}`));

    const groupSummary = (keyFn) => {
      const map = new Map();
      for (const r of filtered) {
        const key = keyFn(r);
        const cur = map.get(key) ?? { key, count: 0, cash: 0, bank: 0, transfer: 0, total: 0 };
        cur.count += 1;
        if (r.payment_mode === 'cash') cur.cash += r.amount;
        else if (r.payment_mode === 'bank') cur.bank += r.amount;
        else if (r.payment_mode === 'transfer') cur.transfer += r.amount;
        cur.total += r.amount;
        map.set(key, cur);
      }
      return Array.from(map.values());
    };

    const sharesFiltered = filtered.filter((r) => r.module === 'Shares Value');

    res.json({
      rows: filtered,
      totals: {
        cash: filtered.filter((r) => r.payment_mode === 'cash').reduce((s, r) => s + r.amount, 0),
        bank: filtered.filter((r) => r.payment_mode === 'bank').reduce((s, r) => s + r.amount, 0),
        transfer: filtered.filter((r) => r.payment_mode === 'transfer').reduce((s, r) => s + r.amount, 0),
        adjustment: filtered.filter((r) => r.payment_mode === 'adjustment').reduce((s, r) => s + r.amount, 0),
        sharesValue: sharesFiltered.reduce((s, r) => s + r.amount, 0),
        sharesCount: sharesFiltered.reduce((s, r) => s + Number(r.shares_count ?? 0), 0),
        total: filtered.reduce((s, r) => s + r.amount, 0),
      },
      byModule: groupSummary((r) => r.module),
      byStaff: groupSummary((r) => r.collected_by || 'Staff').sort((a, b) => b.total - a.total),
      byDate: groupSummary((r) => String(r.txn_date).slice(0, 10)).sort((a, b) => b.key.localeCompare(a.key)),
    });
  }),
);

/* --------------------------------------------------------- reconciliation */

const dateSchema = z.object({ collection_date: z.string().min(8) });

router.post(
  '/reconciliation/get',
  requireAnyPermission([
    ['collections', 'view'],
    ['collections', 'create'],
  ]),
  wrap(async (req, res) => {
    const data = parse(dateSchema, req.body);
    const societyId = req.user.society_id ?? (await defaultSocietyId({ queryOne: (sql, params) => query(sql, params).then((r) => r[0] ?? null) }));
    if (!societyId) throw badRequest('No society configured for your account');

    const [expected, batch, collectors] = await Promise.all([
      collectionExpectedTotals({ query }, societyId, data.collection_date),
      query('SELECT * FROM collection_batches WHERE society_id = ? AND collection_date = ? LIMIT 1', [
        societyId,
        data.collection_date,
      ]).then((rows) => rows[0] ?? null),
      query('SELECT id, full_name FROM users WHERE is_active = 1 AND society_id=? ORDER BY full_name LIMIT 200', [societyId]),
    ]);

    const [savings, deposits, loans, shares] = await Promise.all([
      query(
        `SELECT amount, payment_mode FROM savings_transactions
           WHERE society_id=? AND consolidated_into_txn_id IS NULL AND txn_date = ? AND is_reversed = 0 AND txn_type IN ('deposit','interest') AND payment_mode <> 'transfer'
             AND (receipt_number IS NULL OR receipt_number NOT LIKE 'COR-%')`,
        [societyId, data.collection_date],
      ),
      query(
        `SELECT amount, payment_mode FROM deposit_transactions
           WHERE society_id=? AND consolidated_into_txn_id IS NULL AND txn_date = ? AND is_reversed = 0 AND txn_type IN ('opening','collection','installment','deposit')
             AND (receipt_number IS NULL OR receipt_number NOT LIKE 'COR-%')
             AND (narration IS NULL OR narration NOT LIKE 'Principal correction (%')`,
        [societyId, data.collection_date],
      ),
      query(`SELECT amount, payment_mode FROM loan_repayments WHERE society_id=? AND consolidated_into_txn_id IS NULL AND txn_date = ? AND is_reversed = 0`, [
        societyId, data.collection_date,
      ]),
      query(
        `SELECT amount, payment_mode FROM share_transactions
           WHERE society_id=? AND txn_date = ? AND is_reversed = 0 AND txn_type = 'purchase' AND payment_mode IN ('cash', 'bank')`,
        [societyId, data.collection_date],
      ),
    ]);

    const summarise = (label, rows) => {
      const list = rows ?? [];
      const sum = (mode) => list.filter((r) => !mode || r.payment_mode === mode).reduce((s, r) => s + Number(r.amount ?? 0), 0);
      return { module: label, count: list.length, cash: sum('cash'), bank: sum('bank'), transfer: sum('transfer'), total: sum() };
    };

    res.json({
      expected: expected ?? null,
      batch,
      breakdown: [
        summarise('Savings', savings),
        summarise('Deposits', deposits),
        summarise('Loan repayments', loans),
        summarise('Shares Value', shares),
      ],
      collectors,
    });
  }),
);

router.post(
  '/reconciliation/save',
  requirePermission('collections', 'create'),
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        collection_date: z.string().min(8),
        counted_cash: z.number().min(0).default(0),
        counted_bank: z.number().min(0).default(0),
        counted_transfer: z.number().min(0).default(0),
        collector_id: z.string().uuid().optional(),
        remarks: z.string().max(500).optional(),
        action: z.enum(['save', 'close', 'reopen']).default('save'),
      }),
      req.body,
    );

    const result = await transaction(async (tx) => {
      const societyId = req.user.society_id ?? (await defaultSocietyId(tx));
      const status = data.action === 'close' ? 'closed' : data.action === 'reopen' ? 'open' : 'saved';
      return saveCollectionReconciliation(
        tx,
        req.user,
        { ...data, society_id: societyId, status },
        clientIp(req),
      );
    });
    res.json(result);
  }),
);

router.post(
  '/reconciliation/list',
  requireAnyPermission([
    ['collections', 'view'],
    ['collections', 'create'],
  ]),
  wrap(async (req, res) => {
    const data = parse(z.object({ from: z.string().optional(), to: z.string().optional() }), req.body ?? {});
    const where = ['cb.society_id=?'];
    const params = [req.user.society_id];
    if (data.from) {
      where.push('cb.collection_date >= ?');
      params.push(data.from);
    }
    if (data.to) {
      where.push('cb.collection_date <= ?');
      params.push(data.to);
    }
    const rows = await query(
      `SELECT cb.*, u.full_name AS collector_full_name
         FROM collection_batches cb
         LEFT JOIN users u ON u.id = cb.collector_id AND u.society_id=cb.society_id
         ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
        ORDER BY cb.collection_date DESC
        LIMIT 200`,
      params,
    );
    res.json({
      rows: rows.map((r) => ({ ...r, profiles: { full_name: r.collector_full_name } })),
    });
  }),
);

export default router;
