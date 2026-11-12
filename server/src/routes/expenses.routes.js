import { Router } from 'express';
import { z } from 'zod';
import { query, queryOne, transaction } from '../db.js';
import { parse, wrap, badRequest, notFound } from '../lib/http.js';
import { requireAnyPermission } from '../lib/auth.js';
import { clientIp, newId, money, today, cashOrBankCode } from '../lib/util.js';
import { defaultSocietyId, nextSeriesNumber, postJournal, reverseJournal, writeAudit } from '../services/core.js';

const router = Router();

const createExpenseSchema = z.object({
  expense_date: z.string().min(1, 'Date is required'),
  account_id: z.string().uuid('Please select an expense account'),
  amount: z.coerce.number().positive('Amount must be greater than zero'),
  payment_mode: z.enum(['cash', 'bank']),
  paid_to: z.string().optional().or(z.literal('')),
  reference_no: z.string().optional().or(z.literal('')),
  remarks: z.string().optional().or(z.literal('')),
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
  wrap(async (_req, res) => {
    const rows = await query(
      `SELECT id, code, name, account_type, is_active
         FROM account_heads
        WHERE (account_type = 'expense' OR code LIKE '15%' OR name LIKE '%Fixed Asset%')
          AND is_active = 1
        ORDER BY code ASC`,
    );
    res.json(rows);
  }),
);

/** Get current Cash in Hand and Bank balances */
router.get(
  '/cash-balance',
  requireAnyPermission([
    ['expenses', 'view'],
    ['accounting', 'view'],
  ]),
  wrap(async (_req, res) => {
    const cashRow = await queryOne(
      `SELECT COALESCE(SUM(jl.debit) - SUM(jl.credit), 0) AS balance
         FROM journal_lines jl
         JOIN account_heads ah ON ah.id = jl.account_id
        WHERE ah.code = '1000' OR ah.is_cash = 1`,
    );
    const bankRow = await queryOne(
      `SELECT COALESCE(SUM(jl.debit) - SUM(jl.credit), 0) AS balance
         FROM journal_lines jl
         JOIN account_heads ah ON ah.id = jl.account_id
        WHERE ah.code = '1010' OR ah.is_bank = 1`,
    );
    res.json({
      cash: money(cashRow?.balance ?? 0),
      bank: money(bankRow?.balance ?? 0),
    });
  }),
);

/** List expenses with filters, search, and totals */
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
        payment_mode: z.string().optional(),
      }),
      req.body ?? {},
    );

    const where = [];
    const params = [];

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
    if (data.payment_mode && data.payment_mode !== 'all') {
      where.push('e.payment_mode = ?');
      params.push(data.payment_mode);
    }

    const term = data.search?.trim();
    if (term) {
      where.push('(e.voucher_number LIKE ? OR e.paid_to LIKE ? OR e.reference_no LIKE ? OR e.remarks LIKE ? OR ah.name LIKE ?)');
      params.push(`%${term}%`, `%${term}%`, `%${term}%`, `%${term}%`, `%${term}%`);
    }

    const rows = await query(
      `SELECT e.*,
              ah.code AS account_code,
              ah.name AS account_name,
              u.full_name AS created_by_name,
              ru.full_name AS reversed_by_name
         FROM expenses e
         JOIN account_heads ah ON ah.id = e.account_id
         LEFT JOIN users u ON u.id = e.created_by
         LEFT JOIN users ru ON ru.id = e.reversed_by
        ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
        ORDER BY e.expense_date DESC, e.created_at DESC
        LIMIT 500`,
      params,
    );

    let totalAmount = 0;
    let reversedAmount = 0;
    let cashTotal = 0;
    let bankTotal = 0;

    for (const r of rows) {
      const amt = Number(r.amount);
      if (r.is_reversed) {
        reversedAmount += amt;
      } else {
        totalAmount += amt;
        if (r.payment_mode === 'cash') cashTotal += amt;
        else if (r.payment_mode === 'bank') bankTotal += amt;
      }
    }

    // Current cash in hand
    const cashRow = await queryOne(
      `SELECT COALESCE(SUM(jl.debit) - SUM(jl.credit), 0) AS balance
         FROM journal_lines jl
         JOIN account_heads ah ON ah.id = jl.account_id
        WHERE ah.code = '1000' OR ah.is_cash = 1`,
    );

    res.json({
      items: rows.map((r) => ({
        ...r,
        amount: Number(r.amount),
        is_reversed: !!r.is_reversed,
      })),
      totals: {
        totalAmount: money(totalAmount),
        reversedAmount: money(reversedAmount),
        cashTotal: money(cashTotal),
        bankTotal: money(bankTotal),
        count: rows.length,
        availableCash: money(cashRow?.balance ?? 0),
      },
    });
  }),
);

/** Create an expense: series voucher, cash check, double-entry journal, audit log */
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
    const amount = money(payload.amount);
    const date = payload.expense_date || today();

    const result = await transaction(async (tx) => {
      const societyId = await defaultSocietyId(tx);

      // Verify the selected expense account head
      const expenseHead = await tx.queryOne(
        `SELECT id, code, name, account_type, is_active
           FROM account_heads
          WHERE id = ? AND society_id = ?`,
        [payload.account_id, societyId],
      );
      if (!expenseHead) throw notFound('Expense account head not found');
      if (!expenseHead.is_active) throw badRequest('Selected expense account head is deactivated');

      // Cash in hand balance check
      if (payload.payment_mode === 'cash') {
        const cashHead = await tx.queryOne(
          `SELECT id, code, name
             FROM account_heads
            WHERE society_id = ? AND (code = '1000' OR is_cash = 1)
            LIMIT 1`,
          [societyId],
        );
        if (!cashHead) throw badRequest('Cash in Hand account head (1000) not configured');

        const balanceRow = await tx.queryOne(
          `SELECT COALESCE(SUM(jl.debit) - SUM(jl.credit), 0) AS balance
             FROM journal_lines jl
            WHERE jl.account_id = ?`,
          [cashHead.id],
        );
        const availableCash = money(balanceRow?.balance ?? 0);
        if (availableCash < amount) {
          throw badRequest(
            `Insufficient cash in hand. Available ₹${availableCash.toFixed(2)}, required ₹${amount.toFixed(2)}. Entry blocked.`,
          );
        }
      }

      // Generate voucher number from 'expense' series
      const voucherNumber = await nextSeriesNumber(tx, societyId, 'expense');
      const expenseId = newId();

      // Bill / Reference number: auto-generate as REF-<voucherNumber> if omitted or blank
      const refNo = payload.reference_no?.trim() ? payload.reference_no.trim() : `REF-${voucherNumber}`;

      // Double-entry journal: Expense account is debited, Cash or Bank is credited.
      const paymentCode = cashOrBankCode(payload.payment_mode);
      const narration = payload.remarks?.trim()
        ? `${payload.remarks} (${payload.paid_to ? `Paid to: ${payload.paid_to}` : `Voucher: ${voucherNumber}`})`
        : `Expense: ${expenseHead.name} (${voucherNumber}${payload.paid_to ? ` - Paid to: ${payload.paid_to}` : ''})`;

      const journalId = await postJournal(tx, req.user?.id, {
        societyId,
        entryDate: date,
        narration,
        module: 'expense',
        referenceId: voucherNumber,
        lines: [
          {
            code: expenseHead.code,
            debit: amount,
            credit: 0,
            narration: payload.remarks || `Expense: ${expenseHead.name}`,
          },
          {
            code: paymentCode,
            debit: 0,
            credit: amount,
            narration: payload.paid_to ? `Paid to: ${payload.paid_to}` : `Paid via ${payload.payment_mode}`,
          },
        ],
      });

      // Insert record into expenses table
      await tx.execute(
        `INSERT INTO expenses (
            id, society_id, voucher_number, expense_date, account_id,
            amount, payment_mode, paid_to, reference_no, remarks,
            journal_entry_id, is_reversed, created_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
        [
          expenseId,
          societyId,
          voucherNumber,
          date,
          expenseHead.id,
          amount,
          payload.payment_mode,
          payload.paid_to || null,
          refNo,
          payload.remarks || null,
          journalId,
          req.user?.id || null,
        ],
      );

      // Audit log
      await writeAudit(tx, req.user, {
        action: 'create',
        module: 'expenses',
        recordId: expenseId,
        description: `Recorded expense voucher ${voucherNumber} for ₹${amount} under ${expenseHead.name} (${payload.payment_mode.toUpperCase()})`,
        newValue: {
          voucher_number: voucherNumber,
          account: expenseHead.name,
          account_code: expenseHead.code,
          amount,
          payment_mode: payload.payment_mode,
          paid_to: payload.paid_to,
          reference_no: refNo,
          expense_date: date,
        },
        ip: clientIp(req),
      });

      return {
        id: expenseId,
        voucher_number: voucherNumber,
        reference_no: refNo,
        amount,
        expense_date: date,
        account_name: expenseHead.name,
      };
    });

    res.json(result);
  }),
);

/** Reverse an expense: authorized staff only, requires reason, contra journal, audit log */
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
    const reason = payload.reason.trim();
    const date = payload.txn_date || today();

    const result = await transaction(async (tx) => {
      const expense = await tx.queryOne(
        `SELECT e.*, ah.name AS account_name
           FROM expenses e
           JOIN account_heads ah ON ah.id = e.account_id
          WHERE e.id = ? FOR UPDATE`,
        [payload.expense_id],
      );

      if (!expense) throw notFound('Expense record not found');
      if (expense.is_reversed) throw badRequest(`Expense ${expense.voucher_number} is already reversed`);

      const narration = `Reversal of expense ${expense.voucher_number} — ${reason}`;

      let reversalJournalId = null;
      if (expense.journal_entry_id) {
        reversalJournalId = await reverseJournal(tx, req.user?.id, expense.journal_entry_id, date, narration);
      }

      await tx.execute(
        `UPDATE expenses
            SET is_reversed = 1,
                reversed_by = ?,
                reversed_at = NOW(6),
                reversal_reason = ?
          WHERE id = ?`,
        [req.user?.id || null, reason, expense.id],
      );

      await writeAudit(tx, req.user, {
        action: 'reverse',
        module: 'expenses',
        recordId: expense.id,
        description: `Reversed expense voucher ${expense.voucher_number} (₹${expense.amount}): ${reason}`,
        oldValue: {
          voucher_number: expense.voucher_number,
          amount: expense.amount,
          account_name: expense.account_name,
        },
        newValue: {
          reversal_reason: reason,
          reversed_at: new Date().toISOString(),
          reversal_journal_id: reversalJournalId,
        },
        ip: clientIp(req),
      });

      return {
        id: expense.id,
        voucher_number: expense.voucher_number,
        is_reversed: true,
      };
    });

    res.json(result);
  }),
);

export default router;
