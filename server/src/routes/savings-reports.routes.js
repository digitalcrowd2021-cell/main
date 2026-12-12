import { Router } from 'express';
import { z } from 'zod';
import { query, queryOne } from '../db.js';
import { requireAnyPermission } from '../lib/auth.js';
import { parse, wrap } from '../lib/http.js';
import { money } from '../lib/util.js';

const router = Router();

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

    const whereAcct = data.memberId ? 'WHERE sa.member_id = ?' : '';
    const acctParams = data.memberId ? [data.memberId] : [];

    const [accounts, txns, glRow] = await Promise.all([
      query(
        `SELECT sa.id, sa.account_number, sa.balance, sa.status, sa.opened_date, sa.interest_rate,
                m.id AS member_id, m.member_number, m.full_name, m.mobile
           FROM savings_accounts sa
           JOIN members m ON m.id = sa.member_id
           ${whereAcct}
          ORDER BY m.member_number ASC`,
        acctParams,
      ),
      query(
        `SELECT st.*, m.member_number, m.full_name, sa.account_number, je.voucher_number
           FROM savings_transactions st
           JOIN members m ON m.id = st.member_id
           JOIN savings_accounts sa ON sa.id = st.savings_account_id
           LEFT JOIN journal_entries je ON je.id = st.journal_entry_id
          WHERE st.txn_date >= ? AND st.txn_date <= ?
            ${data.memberId ? 'AND st.member_id = ?' : ''}
          ORDER BY st.txn_date DESC, st.created_at DESC
          LIMIT 2000`,
        data.memberId ? [from, to, data.memberId] : [from, to],
      ),
      queryOne(
        `SELECT COALESCE(SUM(jl.credit - jl.debit), 0) AS gl_balance
           FROM journal_lines jl
           JOIN journal_entries je ON je.id = jl.entry_id
           JOIN account_heads ah ON ah.id = jl.account_id
          WHERE ah.code = '2000'
            AND je.is_reversal = 0
            AND NOT EXISTS (SELECT 1 FROM journal_entries rev WHERE rev.reversal_of = je.id)`,
      ),
    ]);

    const byAcct = new Map();
    for (const t of txns) {
      if (t.is_reversed) continue;
      const cur = byAcct.get(t.savings_account_id) || { deposits: 0, withdrawals: 0, interest: 0, charges: 0 };
      const amt = Number(t.amount ?? 0);
      if (t.txn_type === 'deposit') cur.deposits = money(cur.deposits + amt);
      else if (t.txn_type === 'withdrawal') cur.withdrawals = money(cur.withdrawals + amt);
      else if (t.txn_type === 'interest') cur.interest = money(cur.interest + amt);
      else if (t.txn_type === 'charge') cur.charges = money(cur.charges + amt);
      byAcct.set(t.savings_account_id, cur);
    }

    const memberStatements = accounts.map((a) => {
      const s = byAcct.get(a.id) || { deposits: 0, withdrawals: 0, interest: 0, charges: 0 };
      const closing = money(a.balance);
      const opening = money(closing - s.deposits - s.interest + s.withdrawals + s.charges);
      return {
        ...a,
        opening_balance: opening,
        total_deposits: s.deposits,
        total_withdrawals: s.withdrawals,
        interest_credited: s.interest,
        charges: s.charges,
        closing_balance: closing,
        available_balance: closing,
      };
    });

    const dormantAccounts = memberStatements.filter((a) => a.status === 'dormant' || a.status === 'inactive');
    const zeroBalanceAccounts = memberStatements.filter((a) => Number(a.closing_balance) <= 0);
    const totalSubledger = money(memberStatements.reduce((s, a) => s + Number(a.closing_balance), 0));
    const totalGl = money(glRow?.gl_balance ?? 0);

    res.json({
      from,
      to,
      memberStatements,
      transactions: txns,
      dormantAccounts,
      zeroBalanceAccounts,
      summary: {
        accountCount: memberStatements.length,
        totalDeposits: money(memberStatements.reduce((s, a) => s + a.total_deposits, 0)),
        totalWithdrawals: money(memberStatements.reduce((s, a) => s + a.total_withdrawals, 0)),
        totalInterestCredited: money(memberStatements.reduce((s, a) => s + a.interest_credited, 0)),
        totalSubledgerBalance: totalSubledger,
        glSavingsLiability: totalGl,
        reconciliationVariance: money(totalSubledger - totalGl),
      },
    });
  }),
);

export default router;
