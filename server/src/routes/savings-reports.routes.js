import { Router } from 'express';
import { z } from 'zod';
import { query, queryOne } from '../db.js';
import { requireAnyPermission } from '../lib/auth.js';
import { parse, wrap } from '../lib/http.js';
import { resolveSociety } from '../lib/society-scope.js';
import { money } from '../lib/util.js';
import {
  ensureCompletedMonthlySavingsReports,
  getSavingsLedgerHistory,
  listMonthlySavingsReports,
} from '../services/savings-ledger-reports.js';

const router = Router();
router.use(resolveSociety);

const CREDIT_TYPES = new Set([
  'deposit',
  'interest',
  'transfer_in',
  'adjustment_credit',
  'principal_correction_credit',
]);

function signedHistoricalAmount(txnType, amount) {
  const n = Number(amount ?? 0);
  return CREDIT_TYPES.has(String(txnType)) ? n : -n;
}

router.post(
  '/summary',
  requireAnyPermission([
    ['savings', 'view'],
    ['ca_audit', 'view'],
    ['reports', 'view'],
  ]),
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        from: z.string().optional(),
        to: z.string().optional(),
        memberId: z.string().uuid().optional().or(z.literal('')),
      }),
      req.body ?? {},
    );
    const from = data.from || '2000-01-01';
    const to = data.to || '2099-12-31';
    const societyId = req.user.society_id;
    const memberFilter = data.memberId ? 'AND sa.member_id = ?' : '';
    const txnMemberFilter = data.memberId ? 'AND st.member_id = ?' : '';

    const [accounts, priorTxns, txns, glRow] = await Promise.all([
      query(
        `SELECT sa.id, sa.account_number, sa.balance, sa.status, sa.opened_date, sa.interest_rate,
                m.id AS member_id, m.member_number, m.full_name, m.mobile
           FROM savings_accounts sa
           JOIN members m ON m.id = sa.member_id
          WHERE m.society_id = ? AND m.deleted_at IS NULL ${memberFilter}
          ORDER BY m.member_number ASC`,
        data.memberId ? [societyId, data.memberId] : [societyId],
      ),
      query(
        `SELECT st.savings_account_id, st.txn_type, st.amount
           FROM savings_transactions st
          WHERE st.society_id = ?
            AND st.consolidated_into_txn_id IS NULL
            AND COALESCE(st.is_reversed, 0) = 0
            AND st.txn_type NOT IN ('reversal_credit', 'reversal_debit')
            AND st.txn_date < ?
            ${txnMemberFilter}`,
        data.memberId ? [societyId, from, data.memberId] : [societyId, from],
      ),
      query(
        `SELECT st.*, m.member_number, m.full_name, sa.account_number, je.voucher_number
           FROM savings_transactions st
           JOIN members m ON m.id = st.member_id
           JOIN savings_accounts sa ON sa.id = st.savings_account_id
           LEFT JOIN journal_entries je ON je.id = st.journal_entry_id
          WHERE st.society_id = ?
            AND st.consolidated_into_txn_id IS NULL
            AND st.txn_date >= ? AND st.txn_date <= ?
            ${txnMemberFilter}
          ORDER BY st.txn_date DESC, st.created_at DESC`,
        data.memberId ? [societyId, from, to, data.memberId] : [societyId, from, to],
      ),
      queryOne(
        `SELECT COALESCE(SUM(jl.credit - jl.debit), 0) AS gl_balance
           FROM journal_lines jl
           JOIN journal_entries je ON je.id = jl.entry_id
           JOIN account_heads ah ON ah.id = jl.account_id
          WHERE ah.society_id = ? AND ah.code = '2000'
            AND je.entry_date <= ?
            AND je.is_reversal = 0
            AND NOT EXISTS (SELECT 1 FROM journal_entries rev WHERE rev.reversal_of = je.id)`,
        [societyId, to],
      ),
    ]);

    const lastBalanceRows = await query(
      `SELECT st.savings_account_id, st.balance_after
         FROM savings_transactions st
         INNER JOIN (
           SELECT savings_account_id, MAX(CONCAT(txn_date, '|', LPAD(UNIX_TIMESTAMP(created_at), 12, '0'), '|', id)) AS max_key
             FROM savings_transactions
            WHERE society_id = ?
              AND consolidated_into_txn_id IS NULL
              AND COALESCE(is_reversed, 0) = 0
              AND txn_type NOT IN ('reversal_credit', 'reversal_debit')
              AND txn_date <= ?
              ${data.memberId ? 'AND member_id = ?' : ''}
            GROUP BY savings_account_id
         ) latest ON latest.savings_account_id = st.savings_account_id
          AND CONCAT(st.txn_date, '|', LPAD(UNIX_TIMESTAMP(st.created_at), 12, '0'), '|', st.id) = latest.max_key`,
      data.memberId ? [societyId, to, data.memberId] : [societyId, to],
    );
    const recordedAsOfByAcct = new Map(lastBalanceRows.map((r) => [r.savings_account_id, money(r.balance_after)]));

    const openingByAcct = new Map();
    for (const p of priorTxns) {
      const prev = openingByAcct.get(p.savings_account_id) || 0;
      openingByAcct.set(p.savings_account_id, money(prev + signedHistoricalAmount(p.txn_type, p.amount)));
    }

    const byAcct = new Map();
    for (const t of txns) {
      if (t.is_reversed || ['reversal_credit', 'reversal_debit'].includes(t.txn_type)) continue;
      const cur = byAcct.get(t.savings_account_id) || {
        deposits: 0,
        withdrawals: 0,
        transfer_in: 0,
        transfer_out: 0,
        credit_adjustments: 0,
        debit_adjustments: 0,
        interest: 0,
        charges: 0,
      };
      const amt = Number(t.amount ?? 0);
      if (t.txn_type === 'deposit') {
        cur.deposits = money(cur.deposits + amt);
      } else if (t.txn_type === 'withdrawal') {
        cur.withdrawals = money(cur.withdrawals + amt);
      } else if (t.txn_type === 'transfer_in') {
        cur.transfer_in = money(cur.transfer_in + amt);
      } else if (t.txn_type === 'transfer_out') {
        cur.transfer_out = money(cur.transfer_out + amt);
      } else if (t.txn_type === 'adjustment_credit' || t.txn_type === 'principal_correction_credit') {
        cur.credit_adjustments = money(cur.credit_adjustments + amt);
      } else if (t.txn_type === 'adjustment_debit' || t.txn_type === 'principal_correction_debit') {
        cur.debit_adjustments = money(cur.debit_adjustments + amt);
      } else if (t.txn_type === 'interest') {
        cur.interest = money(cur.interest + amt);
      } else if (t.txn_type === 'charge') {
        cur.charges = money(cur.charges + amt);
      }
      byAcct.set(t.savings_account_id, cur);
    }

    const memberStatements = accounts.map((a) => {
      const s = byAcct.get(a.id) || {
        deposits: 0,
        withdrawals: 0,
        transfer_in: 0,
        transfer_out: 0,
        credit_adjustments: 0,
        debit_adjustments: 0,
        interest: 0,
        charges: 0,
      };
      const opening = money(openingByAcct.get(a.id) ?? 0);
      const closing = money(
        opening +
          s.deposits +
          s.transfer_in +
          s.credit_adjustments +
          s.interest -
          s.withdrawals -
          s.transfer_out -
          s.debit_adjustments -
          s.charges,
      );
      const recordedAsOf = recordedAsOfByAcct.has(a.id) ? recordedAsOfByAcct.get(a.id) : opening;
      const reconciliationDiff = money(recordedAsOf - closing);
      return {
        ...a,
        opening_balance: opening,
        total_deposits: s.deposits,
        total_withdrawals: s.withdrawals,
        transfer_in: s.transfer_in,
        transfer_out: s.transfer_out,
        credit_adjustments: s.credit_adjustments,
        debit_adjustments: money(s.debit_adjustments + s.charges),
        interest_credited: s.interest,
        charges: s.charges,
        closing_balance: closing,
        recorded_balance_as_of: recordedAsOf,
        reconciliation_diff: reconciliationDiff,
        reconciliation_status: Math.abs(reconciliationDiff) < 0.01 ? 'matched' : 'mismatch',
        available_balance: closing,
      };
    });

    const dormantAccounts = memberStatements.filter((a) => a.status === 'dormant' || a.status === 'inactive');
    const zeroBalanceAccounts = memberStatements.filter((a) => Number(a.closing_balance) <= 0);
    const totalSubledger = money(memberStatements.reduce((s, a) => s + Number(a.closing_balance), 0));
    const totalGl = money(glRow?.gl_balance ?? 0);
    const memberMismatches = memberStatements.filter((a) => a.reconciliation_status === 'mismatch');

    res.json({
      from,
      to,
      cutoffDate: to,
      memberStatements,
      transactions: txns.slice(0, 2000),
      dormantAccounts,
      zeroBalanceAccounts,
      summary: {
        accountCount: memberStatements.length,
        totalOpeningBalance: money(memberStatements.reduce((s, a) => s + a.opening_balance, 0)),
        totalDeposits: money(memberStatements.reduce((s, a) => s + a.total_deposits, 0)),
        totalWithdrawals: money(memberStatements.reduce((s, a) => s + a.total_withdrawals, 0)),
        totalTransferIn: money(memberStatements.reduce((s, a) => s + a.transfer_in, 0)),
        totalTransferOut: money(memberStatements.reduce((s, a) => s + a.transfer_out, 0)),
        totalCreditAdjustments: money(memberStatements.reduce((s, a) => s + a.credit_adjustments, 0)),
        totalDebitAdjustments: money(memberStatements.reduce((s, a) => s + a.debit_adjustments, 0)),
        totalInterestCredited: money(memberStatements.reduce((s, a) => s + a.interest_credited, 0)),
        totalCharges: money(memberStatements.reduce((s, a) => s + a.charges, 0)),
        totalSubledgerBalance: totalSubledger,
        glSavingsLiability: totalGl,
        reconciliationVariance: money(totalSubledger - totalGl),
        memberMismatchCount: memberMismatches.length,
      },
    });
  }),
);

router.post(
  '/ledger',
  requireAnyPermission([
    ['deposits', 'view'],
    ['savings', 'view'],
    ['reports', 'view'],
  ]),
  wrap(async (req, res) => {
    const filters = parse(
      z.object({
        periodMode: z.enum(['today', 'daily', 'monthly', 'yearly', 'custom', 'all']).default('today'),
        date: z.string().optional(),
        month: z.coerce.number().int().min(1).max(12).optional(),
        year: z.coerce.number().int().min(2000).max(2100).optional(),
        from: z.string().optional(),
        to: z.string().optional(),
        memberName: z.string().optional(),
        memberNumber: z.string().optional(),
        accountNumber: z.string().optional(),
        collectorId: z.string().optional(),
        paymentMode: z.string().optional(),
        txnType: z.string().optional(),
        tabScope: z.enum(['overview', 'deposits', 'withdrawals']).optional(),
        page: z.coerce.number().int().min(1).default(1),
        pageSize: z.coerce.number().int().min(5).max(500).default(25),
      }),
      req.body ?? {},
    );
    const data = await getSavingsLedgerHistory(req.user, filters);
    res.json(data);
  }),
);

router.post(
  '/monthly/list',
  requireAnyPermission([
    ['deposits', 'view'],
    ['savings', 'view'],
    ['reports', 'view'],
  ]),
  wrap(async (req, res) => {
    const data = await listMonthlySavingsReports(req.user);
    res.json(data);
  }),
);

router.post(
  '/monthly/recover',
  requireAnyPermission([
    ['reports', 'create'],
    ['deposits', 'approve'],
    ['savings', 'approve'],
  ]),
  wrap(async (req, res) => {
    const result = await ensureCompletedMonthlySavingsReports(req.user.id ?? null);
    res.json({ ok: true, ...result });
  }),
);

export default router;
