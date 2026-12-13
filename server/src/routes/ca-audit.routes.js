import { Router } from 'express';
import { z } from 'zod';
import { query, queryOne, transaction } from '../db.js';
import { requirePermission } from '../lib/auth.js';
import { badRequest, notFound, parse, wrap } from '../lib/http.js';
import { cashOrBankCode, clientIp, money, newId, today } from '../lib/util.js';
import { defaultSocietyId, postJournal, writeAudit } from '../services/core.js';

const router = Router();

function prevYearRange(from, to) {
  const f = new Date(`${from}T00:00:00Z`);
  const t = new Date(`${to}T00:00:00Z`);
  f.setUTCFullYear(f.getUTCFullYear() - 1);
  t.setUTCFullYear(t.getUTCFullYear() - 1);
  return { prevFrom: f.toISOString().slice(0, 10), prevTo: t.toISOString().slice(0, 10) };
}

const ACTIVE_JE_FILTER = `je.is_reversal = 0 AND NOT EXISTS (SELECT 1 FROM journal_entries rev WHERE rev.reversal_of = je.id)`;

/* ----------------------------------------------------- 1. Profit & Loss */
router.post(
  '/profit-loss',
  requirePermission('ca_audit', 'view'),
  wrap(async (req, res) => {
    const data = parse(z.object({ from: z.string(), to: z.string() }), req.body);
    const { prevFrom, prevTo } = prevYearRange(data.from, data.to);

    const [heads, currRows, prevRows, unearnedHead, upfrontDisbs] = await Promise.all([
      query(`SELECT id, code, name, account_type FROM account_heads WHERE account_type IN ('income','expense') ORDER BY code`),
      query(
        `SELECT jl.account_id, COALESCE(SUM(jl.debit),0) AS debit, COALESCE(SUM(jl.credit),0) AS credit
           FROM journal_lines jl
           JOIN journal_entries je ON je.id = jl.entry_id
          WHERE je.entry_date >= ? AND je.entry_date <= ? AND ${ACTIVE_JE_FILTER}
          GROUP BY jl.account_id`,
        [data.from, data.to],
      ),
      query(
        `SELECT jl.account_id, COALESCE(SUM(jl.debit),0) AS debit, COALESCE(SUM(jl.credit),0) AS credit
           FROM journal_lines jl
           JOIN journal_entries je ON je.id = jl.entry_id
          WHERE je.entry_date >= ? AND je.entry_date <= ? AND ${ACTIVE_JE_FILTER}
          GROUP BY jl.account_id`,
        [prevFrom, prevTo],
      ),
      queryOne(`SELECT id, code, name FROM account_heads WHERE code = '2410' LIMIT 1`),
      query(
        `SELECT txn_date, upfront_interest_amount, interest_period_days
           FROM loan_disbursements
          WHERE upfront_interest_enabled = 1
            AND upfront_interest_amount > 0
            AND interest_destination_code = '2410'
            AND status = 'completed'`,
      ),
    ]);

    const currMap = new Map(currRows.map((r) => [r.account_id, r]));
    const prevMap = new Map(prevRows.map((r) => [r.account_id, r]));

    // Unearned Loan Interest (2410) ledger movements & time-proportional eligible recognition
    let unearnedPeriodBalance = 0;
    let prevUnearnedPeriodBalance = 0;
    let unearnedTransferredOut = 0;
    let prevUnearnedTransferredOut = 0;
    if (unearnedHead) {
      const cu = currMap.get(unearnedHead.id);
      const pu = prevMap.get(unearnedHead.id);
      unearnedPeriodBalance = money(Math.max(0, Number(cu?.credit ?? 0) - Number(cu?.debit ?? 0)));
      prevUnearnedPeriodBalance = money(Math.max(0, Number(pu?.credit ?? 0) - Number(pu?.debit ?? 0)));
      unearnedTransferredOut = money(Number(cu?.debit ?? 0));
      prevUnearnedTransferredOut = money(Number(pu?.debit ?? 0));
    }

    const calcEligibleUpfront = (rangeFrom, rangeTo) => {
      const fMs = new Date(`${rangeFrom.slice(0, 10)}T00:00:00Z`).getTime();
      const tMs = new Date(`${rangeTo.slice(0, 10)}T00:00:00Z`).getTime() + 86_400_000;
      let total = 0;
      for (const d of upfrontDisbs) {
        const days = Math.max(1, Number(d.interest_period_days ?? 30));
        const startMs = new Date(`${String(d.txn_date).slice(0, 10)}T00:00:00Z`).getTime();
        const endMs = startMs + days * 86_400_000;
        const overlapMs = Math.max(0, Math.min(tMs, endMs) - Math.max(fMs, startMs));
        if (overlapMs > 0) {
          const overlapDays = overlapMs / 86_400_000;
          total = money(total + money((Number(d.upfront_interest_amount) * overlapDays) / days));
        }
      }
      return total;
    };

    // Cap eligible upfront interest at remaining un-transferred 2410 balance to prevent double-counting
    const eligibleUnearnedInterest = money(
      Math.min(unearnedPeriodBalance, Math.max(0, calcEligibleUpfront(data.from, data.to) - unearnedTransferredOut)),
    );
    const prevEligibleUnearnedInterest = money(
      Math.min(prevUnearnedPeriodBalance, Math.max(0, calcEligibleUpfront(prevFrom, prevTo) - prevUnearnedTransferredOut)),
    );

    const income = [];
    const expenses = [];
    let totalIncome = 0;
    let totalExpenses = 0;
    let prevTotalIncome = 0;
    let prevTotalExpenses = 0;
    let earnedLoanInterest = 0;
    let prevEarnedLoanInterest = 0;

    for (const h of heads) {
      const c = currMap.get(h.id);
      const p = prevMap.get(h.id);
      if (h.account_type === 'income') {
        const amt = money(Number(c?.credit ?? 0) - Number(c?.debit ?? 0));
        const prevAmt = money(Number(p?.credit ?? 0) - Number(p?.debit ?? 0));
        if (h.code === '4000') {
          earnedLoanInterest = money(earnedLoanInterest + amt);
          prevEarnedLoanInterest = money(prevEarnedLoanInterest + prevAmt);
        }
        totalIncome = money(totalIncome + amt);
        prevTotalIncome = money(prevTotalIncome + prevAmt);
        income.push({ code: h.code, name: h.name, current: amt, previous: prevAmt });
      } else {
        const amt = money(Number(c?.debit ?? 0) - Number(c?.credit ?? 0));
        const prevAmt = money(Number(p?.debit ?? 0) - Number(p?.credit ?? 0));
        totalExpenses = money(totalExpenses + amt);
        prevTotalExpenses = money(prevTotalExpenses + prevAmt);
        expenses.push({ code: h.code, name: h.name, current: amt, previous: prevAmt });
      }
    }

    // Add Unearned Loan Interest (2410) as a separate disclosed income line (recognizing eligible period portion)
    income.push({
      code: '2410',
      name: 'Unearned Loan Interest (Eligible Recognized)',
      current: eligibleUnearnedInterest,
      previous: prevEligibleUnearnedInterest,
      ledgerBalance: unearnedPeriodBalance,
      prevLedgerBalance: prevUnearnedPeriodBalance,
    });
    totalIncome = money(totalIncome + eligibleUnearnedInterest);
    prevTotalIncome = money(prevTotalIncome + prevEligibleUnearnedInterest);

    const otherIncome = money(Math.max(0, totalIncome - earnedLoanInterest - eligibleUnearnedInterest));

    res.json({
      from: data.from,
      to: data.to,
      prevFrom,
      prevTo,
      income,
      expenses,
      unearnedInterest: {
        accountCode: '2410',
        accountName: unearnedHead?.name ?? 'Unearned Interest Liability',
        periodLedgerBalance: unearnedPeriodBalance,
        eligibleRecognized: eligibleUnearnedInterest,
        deferredRemaining: money(Math.max(0, unearnedPeriodBalance - eligibleUnearnedInterest)),
        prevPeriodLedgerBalance: prevUnearnedPeriodBalance,
        prevEligibleRecognized: prevEligibleUnearnedInterest,
      },
      totals: {
        earnedLoanInterest,
        eligibleUnearnedInterest,
        unearnedLedgerBalance: unearnedPeriodBalance,
        otherIncome,
        totalIncome,
        totalExpenses,
        netProfit: money(totalIncome - totalExpenses),
        prevTotalIncome,
        prevTotalExpenses,
        prevNetProfit: money(prevTotalIncome - prevTotalExpenses),
      },
    });
  }),
);

/* ----------------------------------------------------- 2. Balance Sheet */
router.post(
  '/balance-sheet',
  requirePermission('ca_audit', 'view'),
  wrap(async (req, res) => {
    const data = parse(z.object({ asOf: z.string().optional() }), req.body ?? {});
    const asOf = data.asOf || today();

    const [heads, rows] = await Promise.all([
      query(`SELECT id, code, name, account_type FROM account_heads ORDER BY code`),
      query(
        `SELECT jl.account_id, COALESCE(SUM(jl.debit),0) AS debit, COALESCE(SUM(jl.credit),0) AS credit
           FROM journal_lines jl
           JOIN journal_entries je ON je.id = jl.entry_id
          WHERE je.entry_date <= ? AND ${ACTIVE_JE_FILTER}
          GROUP BY jl.account_id`,
        [asOf],
      ),
    ]);
    const aggMap = new Map(rows.map((r) => [r.account_id, r]));

    const assets = [];
    const liabilities = [];
    const equity = [];
    let totalAssets = 0;
    let totalLiabilities = 0;
    let totalEquity = 0;
    let currentNetProfit = 0;

    for (const h of heads) {
      const a = aggMap.get(h.id);
      const dr = Number(a?.debit ?? 0);
      const cr = Number(a?.credit ?? 0);
      if (h.account_type === 'asset') {
        const bal = money(dr - cr);
        if (bal !== 0 || ['1000', '1010', '1200', '1500'].includes(h.code)) {
          assets.push({ code: h.code, name: h.name, balance: bal });
          totalAssets = money(totalAssets + bal);
        }
      } else if (h.account_type === 'liability') {
        const bal = money(cr - dr);
        if (bal !== 0 || ['2000', '2100', '2200', '2300', '2400'].includes(h.code)) {
          liabilities.push({ code: h.code, name: h.name, balance: bal });
          totalLiabilities = money(totalLiabilities + bal);
        }
      } else if (h.account_type === 'equity') {
        const bal = money(cr - dr);
        if (bal !== 0 || ['3000', '3100', '3200'].includes(h.code)) {
          equity.push({ code: h.code, name: h.name, balance: bal });
          totalEquity = money(totalEquity + bal);
        }
      } else if (h.account_type === 'income') {
        currentNetProfit = money(currentNetProfit + (cr - dr));
      } else if (h.account_type === 'expense') {
        currentNetProfit = money(currentNetProfit - (dr - cr));
      }
    }

    equity.push({ code: 'PNL', name: 'Current Period Net Profit / (Loss)', balance: currentNetProfit });
    totalEquity = money(totalEquity + currentNetProfit);
    const totalLiabilitiesAndEquity = money(totalLiabilities + totalEquity);

    res.json({
      asOf,
      assets,
      liabilities,
      equity,
      totals: {
        totalAssets,
        totalLiabilities,
        totalEquity,
        totalLiabilitiesAndEquity,
        difference: money(totalAssets - totalLiabilitiesAndEquity),
        isBalanced: Math.abs(totalAssets - totalLiabilitiesAndEquity) < 0.01,
      },
    });
  }),
);

/* ----------------------------------------------------- 3. Full Trial Balance */
router.post(
  '/trial-balance',
  requirePermission('ca_audit', 'view'),
  wrap(async (req, res) => {
    const data = parse(z.object({ from: z.string(), to: z.string() }), req.body);
    const [heads, openingRows, periodRows] = await Promise.all([
      query(`SELECT id, code, name, account_type FROM account_heads ORDER BY code`),
      query(
        `SELECT jl.account_id, COALESCE(SUM(jl.debit),0) AS debit, COALESCE(SUM(jl.credit),0) AS credit
           FROM journal_lines jl
           JOIN journal_entries je ON je.id = jl.entry_id
          WHERE je.entry_date < ? AND ${ACTIVE_JE_FILTER}
          GROUP BY jl.account_id`,
        [data.from],
      ),
      query(
        `SELECT jl.account_id, COALESCE(SUM(jl.debit),0) AS debit, COALESCE(SUM(jl.credit),0) AS credit
           FROM journal_lines jl
           JOIN journal_entries je ON je.id = jl.entry_id
          WHERE je.entry_date >= ? AND je.entry_date <= ? AND ${ACTIVE_JE_FILTER}
          GROUP BY jl.account_id`,
        [data.from, data.to],
      ),
    ]);

    const openMap = new Map(openingRows.map((r) => [r.account_id, r]));
    const perMap = new Map(periodRows.map((r) => [r.account_id, r]));

    const rows = heads
      .map((h) => {
        const o = openMap.get(h.id);
        const p = perMap.get(h.id);
        const openNet = money(Number(o?.debit ?? 0) - Number(o?.credit ?? 0));
        const openDr = openNet > 0 ? openNet : 0;
        const openCr = openNet < 0 ? -openNet : 0;
        const perDr = money(Number(p?.debit ?? 0));
        const perCr = money(Number(p?.credit ?? 0));
        const closeNet = money(openNet + perDr - perCr);
        return {
          id: h.id,
          code: h.code,
          name: h.name,
          account_type: h.account_type,
          opening_debit: openDr,
          opening_credit: openCr,
          period_debit: perDr,
          period_credit: perCr,
          closing_debit: closeNet > 0 ? closeNet : 0,
          closing_credit: closeNet < 0 ? -closeNet : 0,
        };
      })
      .filter((r) => r.opening_debit || r.opening_credit || r.period_debit || r.period_credit || r.closing_debit || r.closing_credit);

    const totals = rows.reduce(
      (a, r) => ({
        opening_debit: money(a.opening_debit + r.opening_debit),
        opening_credit: money(a.opening_credit + r.opening_credit),
        period_debit: money(a.period_debit + r.period_debit),
        period_credit: money(a.period_credit + r.period_credit),
        closing_debit: money(a.closing_debit + r.closing_debit),
        closing_credit: money(a.closing_credit + r.closing_credit),
      }),
      { opening_debit: 0, opening_credit: 0, period_debit: 0, period_credit: 0, closing_debit: 0, closing_credit: 0 },
    );

    res.json({ from: data.from, to: data.to, rows, totals });
  }),
);

/* ----------------------------------------------------- 4. General Ledger + Source Drilldown */
router.post(
  '/general-ledger',
  requirePermission('ca_audit', 'view'),
  wrap(async (req, res) => {
    const data = parse(
      z.object({ accountCode: z.string().default('1000'), from: z.string(), to: z.string() }),
      req.body,
    );
    const head = await queryOne(`SELECT * FROM account_heads WHERE code = ? LIMIT 1`, [data.accountCode]);
    if (!head) throw notFound(`Account head ${data.accountCode} not found`);

    const [openRow, lines] = await Promise.all([
      queryOne(
        `SELECT COALESCE(SUM(jl.debit - jl.credit), 0) AS net
           FROM journal_lines jl
           JOIN journal_entries je ON je.id = jl.entry_id
          WHERE jl.account_id = ? AND je.entry_date < ? AND ${ACTIVE_JE_FILTER}`,
        [head.id, data.from],
      ),
      query(
        `SELECT jl.id, jl.debit, jl.credit, jl.narration, jl.member_id,
                je.id AS entry_id, je.voucher_number, je.entry_date, je.narration AS entry_narration,
                je.module, je.reference_id, m.member_number, m.full_name AS member_name
           FROM journal_lines jl
           JOIN journal_entries je ON je.id = jl.entry_id
           LEFT JOIN members m ON m.id = jl.member_id
          WHERE jl.account_id = ? AND je.entry_date >= ? AND je.entry_date <= ? AND ${ACTIVE_JE_FILTER}
          ORDER BY je.entry_date ASC, je.created_at ASC, jl.id ASC
          LIMIT 2000`,
        [head.id, data.from, data.to],
      ),
    ]);

    let running = money(openRow?.net ?? 0);
    const entries = lines.map((l) => {
      running = money(running + Number(l.debit) - Number(l.credit));
      return {
        id: l.id,
        entry_id: l.entry_id,
        date: l.entry_date,
        voucher_number: l.voucher_number,
        account_name: head.name,
        module: l.module,
        reference_id: l.reference_id,
        member_name: l.member_name,
        member_number: l.member_number,
        debit: money(l.debit),
        credit: money(l.credit),
        running_balance: running,
        description: l.narration || l.entry_narration || '—',
      };
    });

    res.json({
      account: head,
      openingBalance: money(openRow?.net ?? 0),
      closingBalance: running,
      entries,
    });
  }),
);

router.post(
  '/voucher-detail',
  requirePermission('ca_audit', 'view'),
  wrap(async (req, res) => {
    const data = parse(z.object({ entryId: z.string().uuid() }), req.body);
    const entry = await queryOne(
      `SELECT je.*, u.full_name AS created_by_name
         FROM journal_entries je
         LEFT JOIN users u ON u.id = je.created_by
        WHERE je.id = ? LIMIT 1`,
      [data.entryId],
    );
    if (!entry) throw notFound('Journal entry not found');
    const lines = await query(
      `SELECT jl.*, ah.code, ah.name AS account_name, ah.account_type, m.member_number, m.full_name AS member_name
         FROM journal_lines jl
         JOIN account_heads ah ON ah.id = jl.account_id
         LEFT JOIN members m ON m.id = jl.member_id
        WHERE jl.entry_id = ? ORDER BY jl.id ASC`,
      [data.entryId],
    );
    res.json({ entry, lines });
  }),
);

/* ----------------------------------------------------- 5. Cash & Bank Book */
router.post(
  '/cash-bank-book',
  requirePermission('ca_audit', 'view'),
  wrap(async (req, res) => {
    const data = parse(
      z.object({ book: z.enum(['cash', 'bank']).default('cash'), from: z.string(), to: z.string() }),
      req.body,
    );
    const code = data.book === 'bank' ? '1010' : '1000';
    const head = await queryOne(`SELECT * FROM account_heads WHERE code = ? LIMIT 1`, [code]);
    if (!head) return res.json({ head: null, openingBalance: 0, closingBalance: 0, rows: [], totalReceipts: 0, totalPayments: 0 });

    const [openRow, rows] = await Promise.all([
      queryOne(
        `SELECT COALESCE(SUM(jl.debit - jl.credit), 0) AS net
           FROM journal_lines jl
           JOIN journal_entries je ON je.id = jl.entry_id
          WHERE jl.account_id = ? AND je.entry_date < ? AND ${ACTIVE_JE_FILTER}`,
        [head.id, data.from],
      ),
      query(
        `SELECT jl.id, jl.debit, jl.credit, jl.narration, je.id AS entry_id, je.voucher_number, je.entry_date, je.narration AS entry_narration, je.module, je.reference_id
           FROM journal_lines jl
           JOIN journal_entries je ON je.id = jl.entry_id
          WHERE jl.account_id = ? AND je.entry_date >= ? AND je.entry_date <= ? AND ${ACTIVE_JE_FILTER}
          ORDER BY je.entry_date ASC, je.created_at ASC
          LIMIT 2000`,
        [head.id, data.from, data.to],
      ),
    ]);

    let running = money(openRow?.net ?? 0);
    let totalReceipts = 0;
    let totalPayments = 0;
    const items = rows.map((r) => {
      const rec = money(r.debit);
      const pay = money(r.credit);
      totalReceipts = money(totalReceipts + rec);
      totalPayments = money(totalPayments + pay);
      running = money(running + rec - pay);
      return {
        id: r.id,
        entry_id: r.entry_id,
        date: r.entry_date,
        voucher_number: r.voucher_number,
        module: r.module,
        reference_id: r.reference_id,
        narration: r.narration || r.entry_narration || '—',
        receipt: rec,
        payment: pay,
        balance: running,
      };
    });

    res.json({
      head,
      openingBalance: money(openRow?.net ?? 0),
      closingBalance: running,
      totalReceipts,
      totalPayments,
      rows: items,
    });
  }),
);

/* ----------------------------------------------------- 6. CA Financial Audit Reports */
router.post(
  '/audit-reports',
  requirePermission('ca_audit', 'view'),
  wrap(async (req, res) => {
    const data = parse(z.object({ from: z.string(), to: z.string() }), req.body);

    const [
      outstandingLoans,
      savingsLiability,
      fdLiability,
      overdueSchedules,
      voucherRegister,
      unbalancedJournals,
      auditFeeLines,
      gl2000,
    ] = await Promise.all([
      query(
        `SELECT la.id, la.application_number, la.status, la.approved_amount, la.disbursed_amount,
                m.member_number, m.full_name, lp.name AS product_name,
                COALESCE(SUM(ls.principal - ls.paid_amount), 0) AS remaining_principal_est,
                COALESCE(SUM(ls.total_due - ls.paid_amount), 0) AS total_outstanding
           FROM loan_applications la
           JOIN members m ON m.id = la.member_id
           JOIN loan_products lp ON lp.id = la.product_id
           LEFT JOIN loan_schedules ls ON ls.application_id = la.id AND ls.status <> 'paid'
          WHERE la.status IN ('partially_disbursed', 'disbursed', 'active')
          GROUP BY la.id, la.application_number, la.status, la.approved_amount, la.disbursed_amount, m.member_number, m.full_name, lp.name
          ORDER BY la.application_number ASC`,
      ),
      query(
        `SELECT sa.id, sa.account_number, sa.balance, sa.status, m.member_number, m.full_name
           FROM savings_accounts sa
           JOIN members m ON m.id = sa.member_id
          ORDER BY m.member_number ASC`,
      ),
      query(
        `SELECT da.id, da.account_number, da.deposit_type, da.principal_amount, da.balance, da.interest_rate,
                da.opened_date, da.maturity_date, da.maturity_amount, da.status, m.member_number, m.full_name
           FROM deposit_accounts da
           JOIN members m ON m.id = da.member_id
          WHERE da.deposit_type = 'fixed'
          ORDER BY da.opened_date DESC`,
      ),
      query(
        `SELECT ls.id, ls.installment_no, ls.due_date, ls.total_due, ls.paid_amount,
                (ls.total_due - ls.paid_amount) AS overdue_amount,
                la.application_number, m.member_number, m.full_name, m.mobile
           FROM loan_schedules ls
           JOIN loan_applications la ON la.id = ls.application_id
           JOIN members m ON m.id = la.member_id
          WHERE ls.status IN ('pending','partial','overdue') AND ls.due_date < ? AND (ls.total_due - ls.paid_amount) > 0
          ORDER BY ls.due_date ASC LIMIT 500`,
        [today()],
      ),
      query(
        `SELECT je.id, je.voucher_number, je.entry_date, je.module, je.reference_id, je.amount, je.narration, je.is_reversal,
                u.full_name AS created_by_name
           FROM journal_entries je
           LEFT JOIN users u ON u.id = je.created_by
          WHERE je.entry_date >= ? AND je.entry_date <= ?
          ORDER BY je.entry_date DESC, je.created_at DESC LIMIT 500`,
        [data.from, data.to],
      ),
      query(
        `SELECT je.id, je.voucher_number, je.entry_date, je.module,
                COALESCE(SUM(jl.debit), 0) AS total_debit,
                COALESCE(SUM(jl.credit), 0) AS total_credit
           FROM journal_entries je
           LEFT JOIN journal_lines jl ON jl.entry_id = je.id
          GROUP BY je.id, je.voucher_number, je.entry_date, je.module
         HAVING ABS(total_debit - total_credit) > 0.005`,
      ),
      query(
        `SELECT jl.id, jl.debit, jl.credit, jl.narration, ah.code, ah.name AS account_name,
                je.id AS entry_id, je.voucher_number, je.entry_date, je.reference_id
           FROM journal_lines jl
           JOIN journal_entries je ON je.id = jl.entry_id
           JOIN account_heads ah ON ah.id = jl.account_id
          WHERE ah.code IN ('5700', '4210') AND ${ACTIVE_JE_FILTER}
          ORDER BY je.entry_date DESC, je.created_at DESC`,
      ),
      queryOne(
        `SELECT COALESCE(SUM(jl.credit - jl.debit), 0) AS gl_balance
           FROM journal_lines jl
           JOIN journal_entries je ON je.id = jl.entry_id
           JOIN account_heads ah ON ah.id = jl.account_id
          WHERE ah.code = '2000' AND ${ACTIVE_JE_FILTER}`,
      ),
    ]);

    const savingsSubledgerTotal = money(savingsLiability.reduce((s, r) => s + Number(r.balance ?? 0), 0));
    const savingsGlBalance = money(gl2000?.gl_balance ?? 0);

    res.json({
      outstandingLoans,
      savingsLiability: {
        accounts: savingsLiability,
        subledgerTotal: savingsSubledgerTotal,
        glBalance: savingsGlBalance,
        variance: money(savingsSubledgerTotal - savingsGlBalance),
      },
      fdLiability: {
        accounts: fdLiability,
        totalPrincipal: money(fdLiability.reduce((s, r) => s + Number(r.balance ?? 0), 0)),
        totalMaturity: money(fdLiability.reduce((s, r) => s + Number(r.maturity_amount ?? 0), 0)),
      },
      overdueSchedules,
      voucherRegister,
      unbalancedJournals,
      auditFeeLedger: {
        entries: auditFeeLines,
        totalExpense: money(auditFeeLines.filter((r) => r.code === '5700').reduce((s, r) => s + Number(r.debit) - Number(r.credit), 0)),
        totalIncome: money(auditFeeLines.filter((r) => r.code === '4210').reduce((s, r) => s + Number(r.credit) - Number(r.debit), 0)),
      },
    });
  }),
);

/* ----------------------------------------------------- 7. Audit Fee Posting & Period Locks */
router.post(
  '/audit-fee/post',
  requirePermission('accounting', 'manage'),
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        treatment: z.enum(['expense', 'income']).default('expense'),
        amount: z.coerce.number().positive(),
        payment_mode: z.enum(['cash', 'bank']).default('bank'),
        entry_date: z.string().optional(),
        reference_no: z.string().optional(),
        narration: z.string().min(3),
      }),
      req.body,
    );
    const result = await transaction(async (tx) => {
      const societyId = await defaultSocietyId(tx);
      const date = data.entry_date || today();
      const cbCode = cashOrBankCode(data.payment_mode);
      const lines =
        data.treatment === 'expense'
          ? [
              { code: '5700', debit: money(data.amount), credit: 0, narration: data.narration },
              { code: cbCode, debit: 0, credit: money(data.amount), narration: data.narration },
            ]
          : [
              { code: cbCode, debit: money(data.amount), credit: 0, narration: data.narration },
              { code: '4210', debit: 0, credit: money(data.amount), narration: data.narration },
            ];
      const journalId = await postJournal(tx, req.user.id, {
        societyId,
        entryDate: date,
        narration: `Audit Fee (${data.treatment}): ${data.narration}`,
        module: 'audit_fee',
        referenceId: data.reference_no || null,
        lines,
      });
      await writeAudit(tx, req.user, {
        action: 'create',
        module: 'accounting',
        recordId: journalId,
        description: `Posted audit fee ${data.treatment} of ₹${money(data.amount)}`,
        newValue: data,
        ip: clientIp(req),
      });
      return { journal_entry_id: journalId };
    });
    res.json({ ok: true, ...result });
  }),
);

router.get(
  '/period-locks',
  requirePermission('ca_audit', 'view'),
  wrap(async (_req, res) => {
    const rows = await query(
      `SELECT fpl.*, u.full_name AS locked_by_name
         FROM financial_period_locks fpl
         LEFT JOIN users u ON u.id = fpl.locked_by
        ORDER BY fpl.created_at DESC LIMIT 20`,
    );
    res.json(rows);
  }),
);

router.post(
  '/period-locks/save',
  requirePermission('accounting', 'lock'),
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        lock_until_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        reason: z.string().optional(),
        is_active: z.boolean().default(true),
      }),
      req.body,
    );
    await transaction(async (tx) => {
      const societyId = await defaultSocietyId(tx);
      const id = newId();
      await tx.execute(`UPDATE financial_period_locks SET is_active = 0 WHERE society_id = ?`, [societyId]);
      if (data.is_active) {
        await tx.execute(
          `INSERT INTO financial_period_locks (id, society_id, lock_until_date, reason, is_active, locked_by)
           VALUES (?, ?, ?, ?, 1, ?)`,
          [id, societyId, data.lock_until_date, data.reason || 'Financial period locked by administrator', req.user.id],
        );
      }
      await writeAudit(tx, req.user, {
        action: data.is_active ? 'lock' : 'unlock',
        module: 'accounting',
        recordId: id,
        description: data.is_active ? `Locked financial period through ${data.lock_until_date}` : 'Unlocked financial period',
        newValue: data,
        ip: clientIp(req),
      });
    });
    res.json({ ok: true });
  }),
);

router.post(
  '/activity-log',
  requirePermission('ca_audit', 'view'),
  wrap(async (req, res) => {
    const data = parse(z.object({ reportName: z.string(), action: z.enum(['view', 'export']).default('export'), format: z.string().optional() }), req.body);
    await transaction((tx) =>
      writeAudit(tx, req.user, {
        action: data.action,
        module: 'ca_audit',
        description: `CA ${data.action}ed ${data.reportName}${data.format ? ` (${data.format})` : ''}`,
        ip: clientIp(req),
      }),
    );
    res.json({ ok: true });
  }),
);

export default router;
