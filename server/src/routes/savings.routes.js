import { Router } from 'express';
import { z } from 'zod';
import { query, queryOne, transaction } from '../db.js';
import { wrap, parse, notFound } from '../lib/http.js';
import { requirePermission } from '../lib/auth.js';
import { clientIp } from '../lib/util.js';
import { openSavingsAccount, postSavingsTransaction, reverseSavingsTransaction } from '../services/savings.js';

const router = Router();

/** Transaction types that increase the savings balance (reversal contras included). */
export const CREDIT_TYPES = ['deposit', 'interest', 'transfer_in', 'reversal_credit'];

function signed(t) {
  return CREDIT_TYPES.includes(t.txn_type) ? Number(t.amount) : -Number(t.amount);
}

const openSavingsSchema = z.object({
  member_id: z.string().uuid(),
  interest_rate: z.coerce.number().min(0).max(30).default(4),
  opened_date: z.string().optional().or(z.literal('')),
  opening_amount: z.coerce.number().min(0).default(0),
  payment_mode: z.enum(['cash', 'bank']).default('cash'),
});

const savingsTxnSchema = z.object({
  savings_account_id: z.string().uuid(),
  txn_type: z.enum(['deposit', 'withdrawal', 'transfer_out', 'interest', 'charge']),
  amount: z.coerce.number().min(0.01),
  payment_mode: z.enum(['cash', 'bank', 'transfer', 'adjustment']).default('cash'),
  counterparty_account_id: z.string().uuid().optional().or(z.literal('')),
  txn_date: z.string().optional().or(z.literal('')),
  narration: z.string().optional().or(z.literal('')),
});

const reversalSchema = z.object({
  transaction_id: z.string().uuid(),
  reason: z.string().min(5, 'Give a clear reason (at least 5 characters)'),
  txn_date: z.string().optional().or(z.literal('')),
});

/** listSavingsAccounts */
router.post(
  '/list',
  requirePermission('savings', 'view'),
  wrap(async (req, res) => {
    const { search, status, member_id } = parse(
      z.object({
        search: z.string().optional(),
        status: z.string().optional(),
        member_id: z.string().uuid().optional(),
      }),
      req.body ?? {},
    );

    const where = member_id ? 'WHERE sa.member_id = ?' : '';
    const params = member_id ? [member_id] : [];
    const rows = await query(
      `SELECT sa.*,
              JSON_OBJECT('id', m.id, 'member_number', m.member_number, 'full_name', m.full_name,
                          'mobile', m.mobile, 'status', m.status) AS members
         FROM savings_accounts sa
         JOIN members m ON m.id = sa.member_id
         ${where}
        ORDER BY sa.created_at DESC
        LIMIT 500`,
      params,
    );

    const term = search?.trim().toLowerCase();
    const items = rows
      .map((r) => ({ ...r, members: typeof r.members === 'string' ? JSON.parse(r.members) : r.members }))
      .filter((r) => {
        const m = r.members;
        const matches =
          !term ||
          m.full_name.toLowerCase().includes(term) ||
          m.member_number.toLowerCase().includes(term) ||
          String(m.mobile || '').toLowerCase().includes(term) ||
          r.account_number.toLowerCase().includes(term);
        const statusOk = !status || status === 'all' || r.status === status;
        return matches && statusOk;
      });

    const totalBalance = items.reduce((sum, r) => sum + Number(r.balance ?? 0), 0);
    res.json({ items, totalBalance });
  }),
);

/** getSavingsStatement */
router.post(
  '/statement',
  requirePermission('savings', 'view'),
  wrap(async (req, res) => {
    const { accountId, from, to } = parse(
      z.object({ accountId: z.string().uuid(), from: z.string().optional(), to: z.string().optional() }),
      req.body,
    );

    const accountRow = await queryOne(
      `SELECT sa.*,
              JSON_OBJECT('id', m.id, 'member_number', m.member_number, 'full_name', m.full_name,
                          'guardian_name', m.guardian_name, 'mobile', m.mobile, 'address', m.address,
                          'city', m.city, 'state', m.state, 'pincode', m.pincode) AS members
         FROM savings_accounts sa
         JOIN members m ON m.id = sa.member_id
        WHERE sa.id = ?`,
      [accountId],
    );
    if (!accountRow) throw notFound('Savings account not found');
    const account = { ...accountRow, members: typeof accountRow.members === 'string' ? JSON.parse(accountRow.members) : accountRow.members };

    const clauses = ['savings_account_id = ?'];
    const params = [accountId];
    if (from) {
      clauses.push('txn_date >= ?');
      params.push(from);
    }
    if (to) {
      clauses.push('txn_date <= ?');
      params.push(to);
    }

    const rows = await query(
      `SELECT * FROM savings_transactions WHERE ${clauses.join(' AND ')} ORDER BY txn_date ASC, created_at ASC`,
      params,
    );

    const credits = rows.filter((t) => CREDIT_TYPES.includes(t.txn_type)).reduce((s, t) => s + Number(t.amount), 0);
    const debits = rows.filter((t) => !CREDIT_TYPES.includes(t.txn_type)).reduce((s, t) => s + Number(t.amount), 0);
    const opening = rows.length > 0 ? Number(rows[0].balance_after) - signed(rows[0]) : Number(account.balance);

    res.json({
      account,
      transactions: rows,
      summary: { opening, credits, debits, closing: Number(account.balance) },
    });
  }),
);

/** openSavingsAccount */
router.post(
  '/open',
  requirePermission('savings', 'create'),
  wrap(async (req, res) => {
    const payload = parse(openSavingsSchema, req.body);
    const result = await transaction((tx) => openSavingsAccount(tx, req.user, payload, clientIp(req)));
    res.json(result);
  }),
);

/** postSavingsTransaction */
router.post(
  '/transaction',
  requirePermission('savings', 'create'),
  wrap(async (req, res) => {
    const payload = parse(savingsTxnSchema, req.body);
    const result = await transaction((tx) => postSavingsTransaction(tx, req.user, payload, clientIp(req)));
    res.json(result);
  }),
);

/** reverseSavingsTransaction */
router.post(
  '/reverse',
  requirePermission('savings', 'approve'),
  wrap(async (req, res) => {
    const payload = parse(reversalSchema, req.body);
    const result = await transaction((tx) => reverseSavingsTransaction(tx, req.user, payload, clientIp(req)));
    res.json(result);
  }),
);

/** reverseShareTransaction (exposed here too is not needed — lives on shares router) */

/** listCorrections: every correction across savings, share capital, deposits and loan repayments */
router.post(
  '/corrections-register',
  requirePermission('savings', 'view'),
  wrap(async (req, res) => {
    const { from, to } = parse(z.object({ from: z.string().optional(), to: z.string().optional() }), req.body ?? {});

    const dateClause = (alias) => {
      const clauses = [`${alias}.reversal_of IS NOT NULL`];
      const params = [];
      if (from) {
        clauses.push(`${alias}.txn_date >= ?`);
        params.push(from);
      }
      if (to) {
        clauses.push(`${alias}.txn_date <= ?`);
        params.push(to);
      }
      return { where: clauses.join(' AND '), params };
    };

    const savingsQ = dateClause('st');
    const sharesQ = dateClause('sh');
    const depositsQ = dateClause('dt');
    const loansQ = dateClause('lr');

    const [savingsRows, sharesRows, depositsRows, loansRows] = await Promise.all([
      query(
        `SELECT st.id, st.txn_number, st.receipt_number, st.txn_type, st.amount, st.balance_after, st.txn_date,
                st.narration, st.reversal_reason, st.reversal_of, st.created_at,
                JSON_OBJECT('member_number', m.member_number, 'full_name', m.full_name) AS members
           FROM savings_transactions st
           JOIN members m ON m.id = st.member_id
          WHERE ${savingsQ.where}
          ORDER BY st.created_at DESC
          LIMIT 300`,
        savingsQ.params,
      ),
      query(
        `SELECT sh.id, sh.txn_number, sh.receipt_number, sh.txn_type, sh.shares_count, sh.amount, sh.balance_shares,
                sh.txn_date, sh.remarks, sh.reversal_reason, sh.reversal_of, sh.created_at,
                JSON_OBJECT('member_number', m.member_number, 'full_name', m.full_name) AS members
           FROM share_transactions sh
           JOIN members m ON m.id = sh.member_id
          WHERE ${sharesQ.where}
          ORDER BY sh.created_at DESC
          LIMIT 300`,
        sharesQ.params,
      ),
      query(
        `SELECT dt.id, dt.txn_number, dt.receipt_number, dt.txn_type, dt.amount, dt.balance_after, dt.txn_date,
                dt.narration, dt.reversal_reason, dt.reversal_of, dt.created_at,
                JSON_OBJECT('member_number', m.member_number, 'full_name', m.full_name) AS members
           FROM deposit_transactions dt
           JOIN members m ON m.id = dt.member_id
          WHERE ${depositsQ.where}
          ORDER BY dt.created_at DESC
          LIMIT 300`,
        depositsQ.params,
      ),
      query(
        `SELECT lr.id, lr.txn_number, lr.receipt_number, lr.txn_date, lr.amount, lr.narration,
                lr.reversal_reason, lr.reversal_of, lr.created_at,
                JSON_OBJECT('member_number', m.member_number, 'full_name', m.full_name) AS members
           FROM loan_repayments lr
           JOIN members m ON m.id = lr.member_id
          WHERE ${loansQ.where}
          ORDER BY lr.created_at DESC
          LIMIT 300`,
        loansQ.params,
      ),
    ]);

    let expensesRows = [];
    try {
      const expensesClauses = ['ex.is_reversed = 1'];
      const expParams = [];
      if (from) {
        expensesClauses.push('ex.expense_date >= ?');
        expParams.push(from);
      }
      if (to) {
        expensesClauses.push('ex.expense_date <= ?');
        expParams.push(to);
      }
      expensesRows = await query(
        `SELECT ex.id, ex.voucher_number AS txn_number, ex.reference_no AS receipt_number,
                'Expense' AS txn_type, ex.amount, ex.expense_date AS txn_date,
                ex.reversal_reason, ex.created_at, ex.paid_to, ah.name AS account_name
           FROM expenses ex
           JOIN account_heads ah ON ah.id = ex.account_id
          WHERE ${expensesClauses.join(' AND ')}
          ORDER BY ex.created_at DESC
          LIMIT 300`,
        expParams,
      );
    } catch {
      // expenses table might not exist yet before migration
    }

    const withMembers = (rows) =>
      rows.map((r) => ({ ...r, members: typeof r.members === 'string' ? JSON.parse(r.members) : r.members }));

    const rows = [
      ...withMembers(savingsRows).map((r) => ({
        id: r.id,
        module: 'Savings',
        txn_number: r.txn_number,
        receipt_number: r.receipt_number,
        txn_type: r.txn_type,
        amount: Number(r.amount),
        txn_date: r.txn_date,
        reason: r.reversal_reason,
        created_at: r.created_at,
        member: r.members,
      })),
      ...withMembers(sharesRows).map((r) => ({
        id: r.id,
        module: 'Share Capital',
        txn_number: r.txn_number,
        receipt_number: r.receipt_number,
        txn_type: r.txn_type,
        amount: Number(r.amount),
        txn_date: r.txn_date,
        reason: r.reversal_reason,
        created_at: r.created_at,
        member: r.members,
      })),
      ...withMembers(depositsRows).map((r) => ({
        id: r.id,
        module: 'Deposits',
        txn_number: r.txn_number,
        receipt_number: r.receipt_number,
        txn_type: r.txn_type,
        amount: Number(r.amount),
        txn_date: r.txn_date,
        reason: r.reversal_reason,
        created_at: r.created_at,
        member: r.members,
      })),
      ...withMembers(loansRows).map((r) => ({
        id: r.id,
        module: 'Loans',
        txn_number: r.txn_number,
        receipt_number: r.receipt_number,
        txn_type: 'reversal',
        amount: Number(r.amount),
        txn_date: r.txn_date,
        reason: r.reversal_reason,
        created_at: r.created_at,
        member: r.members,
      })),
      ...expensesRows.map((r) => ({
        id: r.id,
        module: 'Expenses',
        txn_number: r.txn_number,
        receipt_number: r.receipt_number,
        txn_type: r.account_name || 'Expense',
        amount: Number(r.amount),
        txn_date: r.txn_date,
        reason: r.reversal_reason,
        created_at: r.created_at,
        member: r.paid_to ? { member_number: '—', full_name: r.paid_to } : null,
      })),
    ].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));

    res.json(rows);
  }),
);

export default router;
