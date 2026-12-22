import { requireSocietyBooks, resolveSociety } from '../lib/society-scope.js';
import { Router } from 'express';
import { z } from 'zod';
import { query, transaction } from '../db.js';
import { parse, wrap } from '../lib/http.js';
import { requireAnyPermission } from '../lib/auth.js';
import { clientIp, money } from '../lib/util.js';
import { getLiquidBalances } from '../services/accounting-balance.js';
import {
  cancelExpenseEntry,
  createExpenseEntry,
  editExpenseEntry,
  getExpenseDetails,
} from '../services/expenses.js';

const router = Router();
router.use(resolveSociety, requireSocietyBooks);

const createExpenseSchema = z.object({
  expense_date: z.string().min(1, 'Date is required'),
  account_id: z.string().uuid('Please select an expense account'),
  expense_category: z.string().max(120).optional().or(z.literal('')),
  amount: z.coerce.number().positive('Amount must be greater than zero'),
  payment_mode: z.enum(['cash', 'bank']),
  payment_instrument: z.string().max(30).optional().or(z.literal('')),
  paid_to: z.string().optional().or(z.literal('')),
  reference_no: z.string().optional().or(z.literal('')),
  remarks: z.string().optional().or(z.literal('')),
  supporting_doc_name: z.string().max(255).optional().or(z.literal('')),
  supporting_doc_data: z.string().max(3_000_000).optional().or(z.literal('')),
  idempotency_key: z.string().max(120).optional().or(z.literal('')),
});

const editExpenseSchema = createExpenseSchema.extend({
  expense_id: z.string().uuid(),
  edit_reason: z.string().min(5, 'An edit reason is required (at least 5 characters)'),
});

const reverseExpenseSchema = z.object({
  expense_id: z.string().uuid(),
  reason: z.string().min(5, 'A reason is required (at least 5 characters)'),
  txn_date: z.string().optional().or(z.literal('')),
});

/** List active expense and fixed asset account heads for recording expenses/vouchers */
router.get(
  '/accounts',
  requireAnyPermission([
    ['expenses', 'view'],
    ['accounting', 'view'],
  ]),
  wrap(async (req, res) => {
    const rows = await query(
      `SELECT id, code, name, account_type, is_active
         FROM account_heads
        WHERE society_id = ? AND (account_type = 'expense' OR code LIKE '15%' OR name LIKE '%Fixed Asset%')
          AND is_active = 1
        ORDER BY code ASC`,
      [req.user.society_id],
    );
    res.json(rows);
  }),
);

/** List staff who have recorded or edited expenses */
router.get(
  '/staff',
  requireAnyPermission([
    ['expenses', 'view'],
    ['accounting', 'view'],
  ]),
  wrap(async (req, res) => {
    const rows = await query(
      `SELECT id, full_name, email FROM users WHERE society_id = ? AND is_active = 1 ORDER BY full_name ASC`,
      [req.user.society_id],
    );
    res.json(rows);
  }),
);

/** Get current Cash in Hand and Bank balances from centralized accounting balance service */
router.get(
  '/cash-balance',
  requireAnyPermission([
    ['expenses', 'view'],
    ['accounting', 'view'],
  ]),
  wrap(async (req, res) => {
    const { cash, bank } = await getLiquidBalances(null, req.user.society_id);
    res.json({ cash, bank });
  }),
);

/** List expenses with full history filters, sorting, pagination, and totals */
router.post(
  '/list',
  requireAnyPermission([
    ['expenses', 'view'],
    ['accounting', 'view'],
  ]),
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        from: z.string().optional(),
        to: z.string().optional(),
        search: z.string().optional(),
        account_id: z.string().optional(),
        category: z.string().optional(),
        payment_mode: z.string().optional(),
        payment_instrument: z.string().optional(),
        status: z.string().optional(),
        staff_id: z.string().optional(),
        sort_by: z.enum(['expense_date', 'amount', 'voucher_number', 'created_at']).optional().default('expense_date'),
        sort_dir: z.enum(['asc', 'desc']).optional().default('desc'),
        page: z.coerce.number().int().min(1).optional().default(1),
        limit: z.coerce.number().int().min(10).max(500).optional().default(50),
      }),
      req.body ?? {},
    );

    const where = ['e.society_id = ?'];
    const params = [req.user.society_id];

    if (data.from) {
      where.push('e.expense_date >= ?');
      params.push(data.from);
    }
    if (data.to) {
      where.push('e.expense_date <= ?');
      params.push(data.to);
    }
    if (data.account_id && data.account_id !== 'all') {
      where.push('e.account_id = ?');
      params.push(data.account_id);
    }
    if (data.category && data.category !== 'all') {
      where.push('COALESCE(e.expense_category, ah.name) = ?');
      params.push(data.category);
    }
    if (data.payment_mode && data.payment_mode !== 'all') {
      where.push('e.payment_mode = ?');
      params.push(data.payment_mode);
    }
    if (data.payment_instrument && data.payment_instrument !== 'all') {
      where.push('COALESCE(e.payment_instrument, e.payment_mode) = ?');
      params.push(data.payment_instrument);
    }
    if (data.status && data.status !== 'all') {
      if (data.status === 'cancelled') {
        where.push('(e.is_reversed = 1 OR e.status = ?)');
        params.push('cancelled');
      } else if (data.status === 'revised') {
        where.push('e.is_reversed = 0 AND e.is_revised = 1');
      } else if (data.status === 'posted') {
        where.push('e.is_reversed = 0 AND e.is_revised = 0');
      }
    }
    if (data.staff_id && data.staff_id !== 'all') {
      where.push('(e.created_by = ? OR e.updated_by = ?)');
      params.push(data.staff_id, data.staff_id);
    }

    const term = data.search?.trim();
    if (term) {
      where.push(
        '(COALESCE(e.expense_number, e.voucher_number) LIKE ? OR e.voucher_number LIKE ? OR e.paid_to LIKE ? OR e.reference_no LIKE ? OR e.remarks LIKE ? OR ah.name LIKE ? OR COALESCE(e.expense_category, \'\') LIKE ? OR CAST(e.amount AS CHAR) LIKE ?)',
      );
      const like = `%${term}%`;
      params.push(like, like, like, like, like, like, like, like);
    }

    const whereSql = where.join(' AND ');
    const sortColMap = {
      expense_date: 'e.expense_date',
      amount: 'e.amount',
      voucher_number: 'e.voucher_number',
      created_at: 'e.created_at',
    };
    const sortCol = sortColMap[data.sort_by] || 'e.expense_date';
    const sortDir = data.sort_dir === 'asc' ? 'ASC' : 'DESC';

    const allMatching = await query(
      `SELECT e.*,
              ah.code AS account_code,
              ah.name AS account_name,
              je.voucher_number AS journal_voucher_number,
              u.full_name AS created_by_name,
              uu.full_name AS updated_by_name,
              ru.full_name AS reversed_by_name
         FROM expenses e
         JOIN account_heads ah ON ah.id = e.account_id AND ah.society_id = e.society_id
         LEFT JOIN journal_entries je ON je.id = e.journal_entry_id
         LEFT JOIN users u ON u.id = e.created_by AND u.society_id = e.society_id
         LEFT JOIN users uu ON uu.id = e.updated_by AND uu.society_id = e.society_id
         LEFT JOIN users ru ON ru.id = e.reversed_by AND ru.society_id = e.society_id
        WHERE ${whereSql}
        ORDER BY ${sortCol} ${sortDir}, e.created_at DESC`,
      params,
    );

    let totalAmount = 0;
    let reversedAmount = 0;
    let cashTotal = 0;
    let bankTotal = 0;
    let activeCount = 0;
    let cancelledCount = 0;

    for (const r of allMatching) {
      const amt = Number(r.amount);
      if (r.is_reversed || r.status === 'cancelled') {
        reversedAmount += amt;
        cancelledCount += 1;
      } else {
        totalAmount += amt;
        activeCount += 1;
        if (r.payment_mode === 'cash') cashTotal += amt;
        else if (r.payment_mode === 'bank') bankTotal += amt;
      }
    }

    const offset = (data.page - 1) * data.limit;
    const paged = allMatching.slice(offset, offset + data.limit);
    const liquid = await getLiquidBalances(null, req.user.society_id);

    res.json({
      items: paged.map((r) => ({
        ...r,
        expense_number: r.expense_number || r.voucher_number,
        expense_category: r.expense_category || r.account_name,
        payment_instrument: r.payment_instrument || r.payment_mode,
        status: r.is_reversed ? 'cancelled' : r.is_revised ? 'revised' : r.status || 'posted',
        amount: Number(r.amount),
        is_reversed: !!r.is_reversed,
        is_revised: !!r.is_revised,
        revision_count: Number(r.revision_count || 1),
      })),
      totals: {
        totalAmount: money(totalAmount),
        reversedAmount: money(reversedAmount),
        cashTotal: money(cashTotal),
        bankTotal: money(bankTotal),
        count: allMatching.length,
        activeCount,
        cancelledCount,
        page: data.page,
        limit: data.limit,
        availableCash: liquid.cash,
        availableBank: liquid.bank,
      },
    });
  }),
);

/** Get complete expense details, revisions & journal lines */
router.get(
  '/:id/details',
  requireAnyPermission([
    ['expenses', 'view'],
    ['accounting', 'view'],
  ]),
  wrap(async (req, res) => {
    res.json(await getExpenseDetails(req.user.society_id, req.params.id));
  }),
);

/** Create an expense: CPV/BPV voucher, balance check, double-entry journal, revision & audit log */
router.post(
  '/create',
  requireAnyPermission([
    ['expenses', 'create'],
    ['expenses', 'manage'],
    ['accounting', 'create'],
    ['accounting', 'manage'],
  ]),
  wrap(async (req, res) => {
    const payload = parse(createExpenseSchema, req.body);
    const result = await transaction((tx) => createExpenseEntry(tx, req.user, payload, clientIp(req)));
    res.json(result);
  }),
);

/** Edit an expense: non-financial metadata or audited financial reversal + replacement */
router.post(
  '/edit',
  requireAnyPermission([
    ['expenses', 'edit'],
    ['expenses', 'manage'],
    ['accounting', 'edit'],
    ['accounting', 'manage'],
  ]),
  wrap(async (req, res) => {
    const payload = parse(editExpenseSchema, req.body);
    const result = await transaction((tx) => editExpenseEntry(tx, req.user, payload, clientIp(req)));
    res.json(result);
  }),
);

/** Cancel/Reverse an expense: authorized staff only, requires reason, contra journal, audit log */
router.post(
  '/reverse',
  requireAnyPermission([
    ['expenses', 'reverse'],
    ['expenses', 'manage'],
    ['accounting', 'approve'],
    ['accounting', 'manage'],
  ]),
  wrap(async (req, res) => {
    const payload = parse(reverseExpenseSchema, req.body);
    const result = await transaction((tx) => cancelExpenseEntry(tx, req.user, payload, clientIp(req)));
    res.json(result);
  }),
);

export default router;
