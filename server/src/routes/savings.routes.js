import { Router } from 'express';
import { z } from 'zod';
import { query, queryOne, transaction } from '../db.js';
import { wrap, parse, notFound, badRequest, forbidden } from '../lib/http.js';
import { requirePermission } from '../lib/auth.js';
import { writeAudit } from '../services/core.js';
import { requireSocietyBooks, resolveSociety } from '../lib/society-scope.js';
import { getWithdrawalVerificationSettings, issueVerification, verifyRequest } from '../services/withdrawal-verification.js';
import { clientIp } from '../lib/util.js';
import { readMemberPhoto, readMemberSignature } from '../lib/member-photos.js';
import { openSavingsAccount, postSavingsTransaction, reverseSavingsTransaction } from '../services/savings.js';

const router = Router();
router.use(resolveSociety);

/** Transaction types that increase the savings balance (reversal contras included). */
export const CREDIT_TYPES = ['deposit', 'interest', 'transfer_in', 'reversal_credit', 'adjustment_credit', 'principal_correction_credit'];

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
  amount: z.coerce.number().finite().min(0.01).refine(
    n => Number.isSafeInteger(Math.round(n * 100)) && Math.round(n * 100) / 100 === n,
    'Enter a valid amount with up to two decimal places',
  ),
  payment_mode: z.enum(['cash', 'bank', 'transfer', 'adjustment']).default('cash'),
  counterparty_account_id: z.string().uuid().optional().or(z.literal('')),
  txn_date: z.string().optional().or(z.literal('')),
  narration: z.string().optional().or(z.literal('')),
  idempotency_key: z.string().max(120).optional().or(z.literal('')),
  photo_verified: z.boolean().optional(),
  signature_verified: z.boolean().optional(),
  override_approved: z.boolean().optional(),
  verification_token: z.string().max(2048).optional(),
  override_reason: z.string().max(500).optional().or(z.literal('')),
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
    const { search, status, member_id, page, pageSize } = parse(
      z.object({
        search: z.string().optional(),
        status: z.string().optional(),
        member_id: z.string().uuid().optional(),
        page: z.number().int().min(1).default(1),
        pageSize: z.number().int().min(5).max(500).default(500),
      }),
      req.body ?? {},
    );

    const conditions = ['m.society_id = ?', 'm.deleted_at IS NULL'];
    const params = [req.user.society_id];
    if (req.user.branch_id) { conditions.push('m.branch_id=?'); params.push(req.user.branch_id); }
    if (member_id) { conditions.push('sa.member_id = ?'); params.push(member_id); }
    if (status && status !== 'all') { conditions.push('sa.status = ?'); params.push(status); }
    if (search?.trim()) {
      conditions.push('(m.full_name LIKE ? OR m.member_number LIKE ? OR m.mobile LIKE ? OR sa.account_number LIKE ?)');
      params.push(...Array(4).fill('%' + search.trim() + '%'));
    }
    const where = 'WHERE ' + conditions.join(' AND ');
    const offset = (page - 1) * pageSize;

    const [aggRow, rows] = await Promise.all([
      queryOne(
        `SELECT COUNT(*) AS total, COALESCE(SUM(sa.balance), 0) AS totalBalance
           FROM savings_accounts sa
           JOIN members m ON m.id = sa.member_id
           ${where}`,
        params,
      ),
      query(
        `SELECT sa.*,
                JSON_OBJECT('id', m.id, 'member_number', m.member_number, 'full_name', m.full_name,
                            'mobile', m.mobile, 'status', m.status) AS members
           FROM savings_accounts sa
           JOIN members m ON m.id = sa.member_id
           ${where}
          ORDER BY sa.created_at DESC
          LIMIT ? OFFSET ?`,
        [...params, pageSize, offset],
      ),
    ]);

    const items = rows.map(r => ({ ...r, members: typeof r.members === 'string' ? JSON.parse(r.members) : r.members }));
    res.json({
      items,
      total: Number(aggRow?.total ?? items.length),
      totalBalance: Number(aggRow?.totalBalance ?? 0),
      page,
      pageSize,
    });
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
        WHERE sa.id = ? AND m.society_id = ? AND (? IS NULL OR m.branch_id=?)`,
      [accountId, req.user.society_id, req.user.branch_id ?? null, req.user.branch_id ?? null],
    );
    if (!accountRow) throw notFound('Savings account not found');
    const account = { ...accountRow, members: typeof accountRow.members === 'string' ? JSON.parse(accountRow.members) : accountRow.members };

    const clauses = ['savings_account_id = ?', 'consolidated_into_txn_id IS NULL'];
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

/** withdrawalContext: latest balance + private member photo & specimen signature for manual verification */
router.post(
  '/withdrawal-context',
  requirePermission('savings', 'create'),
  wrap(async (req, res) => {
    const { savings_account_id, purpose } = parse(z.object({
      savings_account_id: z.string().uuid(),
      purpose: z.enum(['withdrawal', 'deposit']).default('withdrawal'),
    }), req.body);
    const row = await queryOne(
      `SELECT sa.id, sa.account_number, sa.balance, sa.interest_rate, sa.status, sa.opened_date,
              m.id AS member_id, m.member_number, m.full_name, m.mobile, m.status AS member_status,
              m.photo_url, m.signature_url, m.photo_version, m.signature_version
         FROM savings_accounts sa
         JOIN members m ON m.id = sa.member_id
        WHERE sa.id = ? AND m.deleted_at IS NULL AND m.society_id = ? AND (? IS NULL OR m.branch_id=?)
        LIMIT 1`,
      [savings_account_id, req.user.society_id, req.user.branch_id ?? null, req.user.branch_id ?? null],
    );
    if (!row) throw notFound('Savings account not found');

    const [photoDataUrl, signatureDataUrl] = purpose === 'deposit' ? [null, null] : await Promise.all([
      readMemberPhoto(row.photo_url),
      readMemberSignature(row.signature_url),
    ]);

    if (photoDataUrl || signatureDataUrl) await transaction(tx => writeAudit(tx, req.user, {
      action: 'view_withdrawal_identity', module: 'savings', recordId: row.id, ip: clientIp(req),
      description: 'Requested withdrawal verification for ' + row.account_number,
    }));
    const currentBalance = Number(row.balance ?? 0);
    const minimumBalance = 0; // Cash/savings withdrawals do not apply the ₹500 fund-transfer lock
    const availableBalance = Math.max(0, currentBalance - minimumBalance);

    const verificationSettings = await getWithdrawalVerificationSettings({ queryOne }, req.user.society_id);
    const reqPhoto = verificationSettings.require_photo_verification !== false;
    const reqSig = verificationSettings.require_signature_verification !== false;
    const canIssue = (!reqPhoto || Boolean(photoDataUrl)) && (!reqSig || Boolean(signatureDataUrl));

    res.json({
      account: {
        id: row.id,
        account_number: row.account_number,
        balance: currentBalance,
        interest_rate: Number(row.interest_rate ?? 0),
        status: row.status,
        opened_date: row.opened_date,
        minimum_balance: minimumBalance,
        available_withdrawal_balance: availableBalance,
      },
      member: {
        id: row.member_id,
        member_number: row.member_number,
        full_name: row.full_name,
        mobile: row.mobile,
        status: row.member_status,
        photo_version: Number(row.photo_version ?? 0),
        signature_version: Number(row.signature_version ?? 0),
      },
      photo_data_url: photoDataUrl,
      signature_data_url: signatureDataUrl,
      verification_settings: {
        require_photo_verification: reqPhoto,
        require_signature_verification: reqSig,
      },
      ...(canIssue ? issueVerification(req, row, photoDataUrl, signatureDataUrl, verificationSettings) : {}),
    });
  }),
);

/** postSavingsTransaction */
router.post(
  '/transaction',
  requirePermission('savings', 'create'),
  wrap(async (req, res) => {
    const payload = parse(savingsTxnSchema, req.body);
    if (['withdrawal', 'deposit'].includes(payload.txn_type) && payload.payment_mode === 'transfer') {
      throw badRequest('Choose cash, bank or adjustment');
    }
    const verificationSettings =
      payload.txn_type === 'withdrawal'
        ? await getWithdrawalVerificationSettings({ queryOne }, req.user.society_id)
        : null;
    const verification = payload.txn_type === 'withdrawal' ? verifyRequest(req, payload, verificationSettings) : null;
    const result = await transaction((tx) =>
      postSavingsTransaction(
        tx,
        req.user,
        { ...payload, verification, verificationSettings },
        clientIp(req),
      ),
    );
    res.json(result);
  }),
);

/** reverseSavingsTransaction */
router.post(
  '/reverse',
  requireSocietyBooks,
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
  requireSocietyBooks,
  wrap(async (req, res) => {
    if (!req.access?.roles?.includes('super_admin')) throw forbidden('Super Admin required');
    const { from, to } = parse(z.object({ from: z.string().optional(), to: z.string().optional() }), req.body ?? {});

    const dateClause = (alias) => {
      const clauses = [`${alias}.reversal_of IS NOT NULL`, `${alias}.society_id=?`, `m.society_id=${alias}.society_id`];
      const params = [req.user.society_id];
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
      const expensesClauses = ['ex.is_reversed = 1', 'ex.society_id=?', 'ah.society_id=ex.society_id'];
      const expParams = [req.user.society_id];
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
