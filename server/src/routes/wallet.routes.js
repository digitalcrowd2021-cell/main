import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { parse, wrap } from '../lib/http.js';
import { requirePermission } from '../lib/auth.js';

const router = Router();

/**
 * POST /wallet/summary
 * Body: { date?: string } (defaults to YYYY-MM-DD today)
 * Permissions: accounting:view
 *
 * Computes:
 * 1. Life-to-date balances for Cash in Hand (1000) and Bank Account (1010):
 *    balance = sum(debit - credit) all-time for non-reversed posted entries.
 * 2. Today's Credit (inflow = debits on selected date) split by cash and bank.
 * 3. Today's Expenditure (outflow = credits on selected date) split by cash and bank.
 * 4. Net for the day = today credit - today expenditure.
 * 5. Transactions list on the selected date affecting cash or bank.
 */
router.post(
  '/summary',
  requirePermission('accounting', 'view'),
  wrap(async (req, res) => {
    const todayStr = new Date().toISOString().slice(0, 10);
    const data = parse(
      z.object({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format').optional(),
      }),
      req.body ?? {},
    );
    const selectedDate = data.date || todayStr;

    // 1. Life-to-date balance on accounts 1000 (Cash) and 1010 (Bank)
    const balancesRaw = await query(
      `SELECT ah.code, ah.name,
              COALESCE(SUM(CASE WHEN je.id IS NOT NULL THEN jl.debit ELSE 0 END), 0) AS total_debit,
              COALESCE(SUM(CASE WHEN je.id IS NOT NULL THEN jl.credit ELSE 0 END), 0) AS total_credit,
              COALESCE(SUM(CASE WHEN je.id IS NOT NULL THEN (jl.debit - jl.credit) ELSE 0 END), 0) AS balance
         FROM account_heads ah
         LEFT JOIN journal_lines jl ON jl.account_id = ah.id
         LEFT JOIN journal_entries je ON je.id = jl.entry_id
               AND je.is_reversal = 0
               AND je.module <> 'fund_transfer'
               AND NOT EXISTS (SELECT 1 FROM journal_entries rev WHERE rev.reversal_of = je.id)
        WHERE ah.code IN ('1000', '1010')
        GROUP BY ah.id, ah.code, ah.name`,
    );

    let cashAvailable = 0;
    let bankAvailable = 0;
    for (const row of balancesRaw) {
      const net = Number(row.balance || 0);
      if (row.code === '1000') cashAvailable = net;
      if (row.code === '1010') bankAvailable = net;
    }
    const totalAvailable = cashAvailable + bankAvailable;

    // 2. Selected date inflow (debits) and outflow (credits)
    const todayBreakdownRaw = await query(
      `SELECT ah.code,
              COALESCE(SUM(jl.debit), 0) AS day_debit,
              COALESCE(SUM(jl.credit), 0) AS day_credit
         FROM account_heads ah
         JOIN journal_lines jl ON jl.account_id = ah.id
         JOIN journal_entries je ON je.id = jl.entry_id
        WHERE ah.code IN ('1000', '1010')
          AND je.entry_date = ?
          AND je.is_reversal = 0
          AND je.module <> 'fund_transfer'
          AND NOT EXISTS (SELECT 1 FROM journal_entries rev WHERE rev.reversal_of = je.id)
        GROUP BY ah.code`,
      [selectedDate],
    );

    let todayCashCredit = 0;
    let todayCashExpenditure = 0;
    let todayBankCredit = 0;
    let todayBankExpenditure = 0;

    for (const row of todayBreakdownRaw) {
      const debit = Number(row.day_debit || 0);
      const credit = Number(row.day_credit || 0);
      if (row.code === '1000') {
        todayCashCredit = debit;
        todayCashExpenditure = credit;
      } else if (row.code === '1010') {
        todayBankCredit = debit;
        todayBankExpenditure = credit;
      }
    }

    const todayTotalCredit = todayCashCredit + todayBankCredit;
    const todayTotalExpenditure = todayCashExpenditure + todayBankExpenditure;
    const todayNet = todayTotalCredit - todayTotalExpenditure;

    // 3. Transactions on selected date for Cash & Bank accounts
    const transactionsRaw = await query(
      `SELECT jl.id,
              jl.debit,
              jl.credit,
              jl.narration AS line_narration,
              je.voucher_number,
              je.entry_date,
              je.narration AS entry_narration,
              je.module,
              je.created_at,
              ah.code AS account_code,
              ah.name AS account_name
         FROM journal_lines jl
         JOIN journal_entries je ON je.id = jl.entry_id
         JOIN account_heads ah ON ah.id = jl.account_id
        WHERE ah.code IN ('1000', '1010')
          AND je.entry_date = ?
          AND je.is_reversal = 0
          AND je.module <> 'fund_transfer'
          AND NOT EXISTS (SELECT 1 FROM journal_entries rev WHERE rev.reversal_of = je.id)
        ORDER BY je.created_at DESC, jl.id DESC`,
      [selectedDate],
    );

    const transactions = transactionsRaw.map((t) => ({
      id: t.id,
      voucher_number: t.voucher_number,
      entry_date: t.entry_date,
      account_code: t.account_code,
      account_name: t.account_name,
      module: t.module,
      narration: t.line_narration || t.entry_narration || '—',
      in_amount: Number(t.debit || 0),
      out_amount: Number(t.credit || 0),
      created_at: t.created_at,
    }));

    res.json({
      date: selectedDate,
      balances: {
        cash_available: cashAvailable,
        bank_available: bankAvailable,
        total_available: totalAvailable,
      },
      today: {
        credit: {
          total: todayTotalCredit,
          cash: todayCashCredit,
          bank: todayBankCredit,
        },
        expenditure: {
          total: todayTotalExpenditure,
          cash: todayCashExpenditure,
          bank: todayBankExpenditure,
        },
        net: todayNet,
      },
      transactions,
    });
  }),
);

export default router;
