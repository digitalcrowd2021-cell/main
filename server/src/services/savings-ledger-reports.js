import { execute, query, queryOne } from '../db.js';
import { money, newId, nowUtc, today } from '../lib/util.js';

const DEPOSIT_TYPES = new Set(['deposit']);
const WITHDRAWAL_TYPES = new Set(['withdrawal']);
const CREDIT_TYPES = new Set([
  'deposit',
  'interest',
  'transfer_in',
  'reversal_credit',
  'adjustment_credit',
  'principal_correction_credit',
]);
const REVERSAL_CONTRA_TYPES = new Set(['reversal_credit', 'reversal_debit']);

function signedAmount(txnType, amount) {
  const n = Number(amount ?? 0);
  return CREDIT_TYPES.has(String(txnType)) ? n : -n;
}

export function resolvePeriodRange(filters = {}) {
  const istToday = today();
  const [curYearStr, curMonthStr] = istToday.split('-');
  const curYear = Number(curYearStr);
  const curMonth = Number(curMonthStr);
  const mode = filters.periodMode || 'today';

  if (mode === 'today') {
    return { periodStart: istToday, periodEnd: istToday, label: `Today (${istToday})` };
  }
  if (mode === 'daily') {
    const d = filters.date && /^\d{4}-\d{2}-\d{2}$/.test(filters.date) ? filters.date : istToday;
    return { periodStart: d, periodEnd: d, label: `Date: ${d}` };
  }
  if (mode === 'monthly') {
    const y = Number(filters.year) || curYear;
    const m = Math.min(Math.max(Number(filters.month) || curMonth, 1), 12);
    const start = `${y}-${String(m).padStart(2, '0')}-01`;
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const end = `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
    const monthName = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' }).format(
      new Date(Date.UTC(y, m - 1, 1)),
    );
    return { periodStart: start, periodEnd: end, label: monthName };
  }
  if (mode === 'yearly') {
    const y = Number(filters.year) || curYear;
    return { periodStart: `${y}-01-01`, periodEnd: `${y}-12-31`, label: `Year ${y}` };
  }
  if (mode === 'all') {
    return { periodStart: '2000-01-01', periodEnd: '2099-12-31', label: 'All Time' };
  }
  const from = filters.from && /^\d{4}-\d{2}-\d{2}$/.test(filters.from) ? filters.from : istToday;
  const to = filters.to && /^\d{4}-\d{2}-\d{2}$/.test(filters.to) ? filters.to : from;
  return { periodStart: from, periodEnd: to, label: `${from} to ${to}` };
}

function buildFilterSql(societyId, branchId, filters = {}) {
  const { periodStart, periodEnd, label } = resolvePeriodRange(filters);
  const where = ['st.society_id = ?', 'st.consolidated_into_txn_id IS NULL', 'st.txn_date >= ?', 'st.txn_date <= ?'];
  const params = [societyId, periodStart, periodEnd];

  if (branchId) {
    where.push('m.branch_id = ?');
    params.push(branchId);
  }
  if (filters.memberName?.trim()) {
    where.push('m.full_name LIKE ?');
    params.push(`%${filters.memberName.trim()}%`);
  }
  if (filters.memberNumber?.trim()) {
    where.push('m.member_number LIKE ?');
    params.push(`%${filters.memberNumber.trim()}%`);
  }
  if (filters.accountNumber?.trim()) {
    where.push('sa.account_number LIKE ?');
    params.push(`%${filters.accountNumber.trim()}%`);
  }
  if (filters.collectorId && filters.collectorId !== 'all') {
    where.push('st.created_by = ?');
    params.push(filters.collectorId);
  }
  if (filters.paymentMode && filters.paymentMode !== 'all') {
    where.push('st.payment_mode = ?');
    params.push(filters.paymentMode);
  }

  const effectiveTxnType =
    filters.txnType && filters.txnType !== 'all'
      ? filters.txnType
      : filters.tabScope === 'deposits'
        ? 'deposit'
        : filters.tabScope === 'withdrawals'
          ? 'withdrawal'
          : 'all';

  if (effectiveTxnType !== 'all') {
    where.push('st.txn_type = ?');
    params.push(effectiveTxnType);
  }

  return { whereSql: where.join(' AND '), params, periodStart, periodEnd, periodLabel: label };
}

export async function getSavingsLedgerHistory(actor, filters = {}) {
  const page = Math.max(Number(filters.page) || 1, 1);
  const pageSize = Math.min(Math.max(Number(filters.pageSize) || 25, 5), 500);
  const offset = (page - 1) * pageSize;

  const { whereSql, params, periodStart, periodEnd, periodLabel } = buildFilterSql(
    actor.society_id,
    actor.branch_id ?? null,
    filters,
  );

  const [countRow, allFilteredRows, pagedRows, collectors] = await Promise.all([
    queryOne(
      `SELECT COUNT(*) AS total
         FROM savings_transactions st
         JOIN members m ON m.id = st.member_id
         JOIN savings_accounts sa ON sa.id = st.savings_account_id
        WHERE ${whereSql}`,
      params,
    ),
    query(
      `SELECT st.id, st.txn_type, st.amount, st.payment_mode, st.txn_date, st.is_reversed,
              st.member_id, m.member_number, m.full_name AS member_name,
              st.savings_account_id, sa.account_number,
              st.created_by, COALESCE(u.full_name, u.email, 'System') AS collector_name
         FROM savings_transactions st
         JOIN members m ON m.id = st.member_id
         JOIN savings_accounts sa ON sa.id = st.savings_account_id
         LEFT JOIN users u ON u.id = st.created_by
        WHERE ${whereSql}
        ORDER BY st.txn_date ASC, st.created_at ASC`,
      params,
    ),
    query(
      `SELECT st.*,
              m.member_number, m.full_name AS member_name,
              sa.account_number,
              je.voucher_number,
              COALESCE(u.full_name, u.email, 'System') AS collector_name
         FROM savings_transactions st
         JOIN members m ON m.id = st.member_id
         JOIN savings_accounts sa ON sa.id = st.savings_account_id
         LEFT JOIN journal_entries je ON je.id = st.journal_entry_id
         LEFT JOIN users u ON u.id = st.created_by
        WHERE ${whereSql}
        ORDER BY st.txn_date DESC, st.created_at DESC, st.id DESC
        LIMIT ? OFFSET ?`,
      [...params, pageSize, offset],
    ),
    query(
      `SELECT id, COALESCE(NULLIF(TRIM(full_name), ''), email) AS name
         FROM users
        WHERE society_id = ?
          AND (
            is_active = 1
            OR id IN (
              SELECT DISTINCT created_by
                FROM savings_transactions
               WHERE society_id = ? AND created_by IS NOT NULL
            )
          )
        ORDER BY name ASC`,
      [actor.society_id, actor.society_id],
    ),
  ]);

  let totalDeposits = 0;
  let totalWithdrawals = 0;
  let depositCount = 0;
  let withdrawalCount = 0;
  let activeCount = 0;

  const memberMap = new Map();
  const staffMap = new Map();
  const modeMap = new Map();
  const dateMap = new Map();

  for (const r of allFilteredRows) {
    if (r.is_reversed || REVERSAL_CONTRA_TYPES.has(r.txn_type)) continue;
    activeCount += 1;
    const amt = Number(r.amount ?? 0);
    const isDep = DEPOSIT_TYPES.has(r.txn_type);
    const isWdr = WITHDRAWAL_TYPES.has(r.txn_type);

    if (isDep) {
      totalDeposits = money(totalDeposits + amt);
      depositCount += 1;
    } else if (isWdr) {
      totalWithdrawals = money(totalWithdrawals + amt);
      withdrawalCount += 1;
    }

    const mKey = r.member_id;
    const mCur = memberMap.get(mKey) || {
      member_id: r.member_id,
      member_number: r.member_number,
      member_name: r.member_name,
      account_number: r.account_number,
      deposits: 0,
      withdrawals: 0,
      net_deposits: 0,
      deposit_count: 0,
      withdrawal_count: 0,
    };
    if (isDep) {
      mCur.deposits = money(mCur.deposits + amt);
      mCur.deposit_count += 1;
    } else if (isWdr) {
      mCur.withdrawals = money(mCur.withdrawals + amt);
      mCur.withdrawal_count += 1;
    }
    mCur.net_deposits = money(mCur.deposits - mCur.withdrawals);
    memberMap.set(mKey, mCur);

    const sKey = r.created_by || 'system';
    const sCur = staffMap.get(sKey) || {
      staff_id: sKey,
      staff_name: r.collector_name || 'System',
      deposits: 0,
      withdrawals: 0,
      net_deposits: 0,
      txn_count: 0,
    };
    if (isDep) sCur.deposits = money(sCur.deposits + amt);
    else if (isWdr) sCur.withdrawals = money(sCur.withdrawals + amt);
    sCur.net_deposits = money(sCur.deposits - sCur.withdrawals);
    sCur.txn_count += 1;
    staffMap.set(sKey, sCur);

    const pKey = String(r.payment_mode || 'cash').toLowerCase();
    const pCur = modeMap.get(pKey) || {
      payment_mode: pKey,
      deposits: 0,
      withdrawals: 0,
      net_deposits: 0,
      txn_count: 0,
    };
    if (isDep) pCur.deposits = money(pCur.deposits + amt);
    else if (isWdr) pCur.withdrawals = money(pCur.withdrawals + amt);
    pCur.net_deposits = money(pCur.deposits - pCur.withdrawals);
    pCur.txn_count += 1;
    modeMap.set(pKey, pCur);

    const dKey = String(r.txn_date).slice(0, 10);
    const dCur = dateMap.get(dKey) || {
      date: dKey,
      deposits: 0,
      withdrawals: 0,
      net_deposits: 0,
      txn_count: 0,
    };
    if (isDep) dCur.deposits = money(dCur.deposits + amt);
    else if (isWdr) dCur.withdrawals = money(dCur.withdrawals + amt);
    dCur.net_deposits = money(dCur.deposits - dCur.withdrawals);
    dCur.txn_count += 1;
    dateMap.set(dKey, dCur);
  }

  return {
    periodStart,
    periodEnd,
    periodLabel,
    page,
    pageSize,
    total: Number(countRow?.total ?? 0),
    items: pagedRows,
    collectors,
    summary: {
      totalDeposits,
      totalWithdrawals,
      netDeposits: money(totalDeposits - totalWithdrawals),
      depositCount,
      withdrawalCount,
      totalTransactions: activeCount,
    },
    breakdowns: {
      memberSummary: Array.from(memberMap.values()).sort((a, b) => a.member_number.localeCompare(b.member_number)),
      staffSummary: Array.from(staffMap.values()).sort((a, b) => b.deposits - a.deposits),
      paymentMethodSummary: Array.from(modeMap.values()).sort((a, b) => b.deposits - a.deposits),
      dateSummary: Array.from(dateMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
    },
  };
}

export async function computeMonthlySavingsReportData(societyId, year, month, branchId = null) {
  const periodStart = `${year}-${String(month).padStart(2, '0')}-01`;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const periodEnd = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

  const branchClause = branchId ? 'AND m.branch_id = ?' : '';
  const branchParams = branchId ? [branchId] : [];

  const [priorRows, monthRows, glRow, subledgerRow] = await Promise.all([
    query(
      `SELECT st.txn_type, st.amount
         FROM savings_transactions st
         JOIN members m ON m.id = st.member_id
        WHERE st.society_id = ? ${branchClause}
          AND st.consolidated_into_txn_id IS NULL
          AND st.is_reversed = 0
          AND st.txn_type NOT IN ('reversal_credit', 'reversal_debit')
          AND st.txn_date < ?`,
      [societyId, ...branchParams, periodStart],
    ),
    query(
      `SELECT st.id, st.txn_type, st.amount, st.payment_mode, st.txn_date,
              st.member_id, m.member_number, m.full_name AS member_name,
              sa.account_number,
              st.created_by, COALESCE(u.full_name, u.email, 'System') AS staff_name
         FROM savings_transactions st
         JOIN members m ON m.id = st.member_id
         JOIN savings_accounts sa ON sa.id = st.savings_account_id
         LEFT JOIN users u ON u.id = st.created_by
        WHERE st.society_id = ? ${branchClause}
          AND st.consolidated_into_txn_id IS NULL
          AND st.is_reversed = 0
          AND st.txn_type NOT IN ('reversal_credit', 'reversal_debit')
          AND st.txn_date >= ? AND st.txn_date <= ?
        ORDER BY st.txn_date ASC, st.created_at ASC`,
      [societyId, ...branchParams, periodStart, periodEnd],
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
      [societyId, periodEnd],
    ),
    queryOne(
      `SELECT COALESCE(SUM(sa.balance), 0) AS subledger_balance
         FROM savings_accounts sa
         JOIN members m ON m.id = sa.member_id
        WHERE m.society_id = ? ${branchClause} AND m.deleted_at IS NULL`,
      [societyId, ...branchParams],
    ),
  ]);

  let openingBalance = 0;
  for (const p of priorRows) {
    openingBalance = money(openingBalance + signedAmount(p.txn_type, p.amount));
  }

  let totalDeposits = 0;
  let totalWithdrawals = 0;
  let otherAdjustments = 0;
  let depositCount = 0;
  let withdrawalCount = 0;

  const memberMap = new Map();
  const staffMap = new Map();
  const modeMap = new Map();
  const dateMap = new Map();

  for (const r of monthRows) {
    const amt = Number(r.amount ?? 0);
    const isDep = DEPOSIT_TYPES.has(r.txn_type);
    const isWdr = WITHDRAWAL_TYPES.has(r.txn_type);

    if (isDep) {
      totalDeposits = money(totalDeposits + amt);
      depositCount += 1;
    } else if (isWdr) {
      totalWithdrawals = money(totalWithdrawals + amt);
      withdrawalCount += 1;
    } else {
      otherAdjustments = money(otherAdjustments + signedAmount(r.txn_type, amt));
    }

    const mCur = memberMap.get(r.member_id) || {
      member_id: r.member_id,
      member_number: r.member_number,
      member_name: r.member_name,
      account_number: r.account_number,
      deposits: 0,
      withdrawals: 0,
      other_adjustments: 0,
      net_deposits: 0,
      deposit_count: 0,
      withdrawal_count: 0,
    };
    if (isDep) {
      mCur.deposits = money(mCur.deposits + amt);
      mCur.deposit_count += 1;
    } else if (isWdr) {
      mCur.withdrawals = money(mCur.withdrawals + amt);
      mCur.withdrawal_count += 1;
    } else {
      mCur.other_adjustments = money(mCur.other_adjustments + signedAmount(r.txn_type, amt));
    }
    mCur.net_deposits = money(mCur.deposits - mCur.withdrawals);
    memberMap.set(r.member_id, mCur);

    const sKey = r.created_by || 'system';
    const sCur = staffMap.get(sKey) || {
      staff_id: sKey,
      staff_name: r.staff_name || 'System',
      deposits: 0,
      withdrawals: 0,
      net_deposits: 0,
      txn_count: 0,
    };
    if (isDep) sCur.deposits = money(sCur.deposits + amt);
    else if (isWdr) sCur.withdrawals = money(sCur.withdrawals + amt);
    sCur.net_deposits = money(sCur.deposits - sCur.withdrawals);
    sCur.txn_count += 1;
    staffMap.set(sKey, sCur);

    const pKey = String(r.payment_mode || 'cash').toLowerCase();
    const pCur = modeMap.get(pKey) || {
      payment_mode: pKey,
      deposits: 0,
      withdrawals: 0,
      net_deposits: 0,
      txn_count: 0,
    };
    if (isDep) pCur.deposits = money(pCur.deposits + amt);
    else if (isWdr) pCur.withdrawals = money(pCur.withdrawals + amt);
    pCur.net_deposits = money(pCur.deposits - pCur.withdrawals);
    pCur.txn_count += 1;
    modeMap.set(pKey, pCur);

    const dKey = String(r.txn_date).slice(0, 10);
    const dCur = dateMap.get(dKey) || {
      date: dKey,
      deposits: 0,
      withdrawals: 0,
      other_adjustments: 0,
      net_deposits: 0,
      txn_count: 0,
    };
    if (isDep) dCur.deposits = money(dCur.deposits + amt);
    else if (isWdr) dCur.withdrawals = money(dCur.withdrawals + amt);
    else dCur.other_adjustments = money(dCur.other_adjustments + signedAmount(r.txn_type, amt));
    dCur.net_deposits = money(dCur.deposits - dCur.withdrawals);
    dCur.txn_count += 1;
    dateMap.set(dKey, dCur);
  }

  const netDeposits = money(totalDeposits - totalWithdrawals);
  const closingBalance = money(openingBalance + netDeposits + otherAdjustments);
  const glBalance = money(glRow?.gl_balance ?? 0);

  return {
    report_year: year,
    report_month: month,
    period_start: periodStart,
    period_end: periodEnd,
    opening_balance: openingBalance,
    total_deposits: totalDeposits,
    total_withdrawals: totalWithdrawals,
    net_deposits: netDeposits,
    other_adjustments: otherAdjustments,
    closing_balance: closingBalance,
    deposit_count: depositCount,
    withdrawal_count: withdrawalCount,
    payload: {
      glSavingsLiability: glBalance,
      currentSubledgerBalance: money(subledgerRow?.subledger_balance ?? 0),
      reconciliationVariance: money(closingBalance - glBalance),
      memberSummary: Array.from(memberMap.values()).sort((a, b) => a.member_number.localeCompare(b.member_number)),
      staffSummary: Array.from(staffMap.values()).sort((a, b) => b.deposits - a.deposits),
      paymentMethodSummary: Array.from(modeMap.values()).sort((a, b) => b.deposits - a.deposits),
      dateSummary: Array.from(dateMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
    },
  };
}

/**
 * Idempotently generates finalized monthly reports for all completed calendar months
 * from the earliest transaction month up to the previous month (Asia/Kolkata).
 * Safe to run on startup, on the 1st of every month, or manually for recovery.
 */
export async function ensureCompletedMonthlySavingsReports(actorId = null) {
  const istToday = today();
  const [curYearStr, curMonthStr] = istToday.split('-');
  const curYear = Number(curYearStr);
  const curMonth = Number(curMonthStr);

  const societies = await query('SELECT id FROM societies');
  let createdCount = 0;

  for (const soc of societies) {
    const earliest = await queryOne(
      `SELECT MIN(txn_date) AS min_date FROM savings_transactions WHERE society_id = ?`,
      [soc.id],
    );
    if (!earliest?.min_date) continue;

    const minStr = String(earliest.min_date).slice(0, 10);
    const [startY, startM] = minStr.split('-').map(Number);
    if (!startY || !startM) continue;

    const existingRows = await query(
      'SELECT report_year, report_month FROM savings_monthly_reports WHERE society_id = ?',
      [soc.id],
    );
    const existingSet = new Set(existingRows.map((r) => `${r.report_year}-${r.report_month}`));

    let y = startY;
    let m = startM;
    while (y < curYear || (y === curYear && m < curMonth)) {
      const key = `${y}-${m}`;
      if (!existingSet.has(key)) {
        const computed = await computeMonthlySavingsReportData(soc.id, y, m, null);
        const res = await execute(
          `INSERT IGNORE INTO savings_monthly_reports
            (id, society_id, report_year, report_month, period_start, period_end,
             opening_balance, total_deposits, total_withdrawals, net_deposits,
             other_adjustments, closing_balance, deposit_count, withdrawal_count,
             report_payload, status, generated_by, generated_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'finalized',?,?)`,
          [
            newId(),
            soc.id,
            y,
            m,
            computed.period_start,
            computed.period_end,
            computed.opening_balance,
            computed.total_deposits,
            computed.total_withdrawals,
            computed.net_deposits,
            computed.other_adjustments,
            computed.closing_balance,
            computed.deposit_count,
            computed.withdrawal_count,
            JSON.stringify(computed.payload),
            actorId,
            nowUtc(),
          ],
        );
        if (res.affectedRows > 0) createdCount += 1;
      }
      m += 1;
      if (m > 12) {
        m = 1;
        y += 1;
      }
    }
  }

  return { createdCount };
}

export async function listMonthlySavingsReports(actor) {
  await ensureCompletedMonthlySavingsReports(actor.id ?? null);

  const istToday = today();
  const [curYearStr, curMonthStr] = istToday.split('-');
  const curYear = Number(curYearStr);
  const curMonth = Number(curMonthStr);

  const [finalizedRows, ongoingComputed] = await Promise.all([
    query(
      `SELECT smr.*, COALESCE(u.full_name, u.email, 'System Scheduler') AS generated_by_name
         FROM savings_monthly_reports smr
         LEFT JOIN users u ON u.id = smr.generated_by
        WHERE smr.society_id = ?
        ORDER BY smr.report_year DESC, smr.report_month DESC`,
      [actor.society_id],
    ),
    computeMonthlySavingsReportData(actor.society_id, curYear, curMonth, actor.branch_id ?? null),
  ]);

  const ongoingReport = {
    id: `ongoing-${curYear}-${curMonth}`,
    society_id: actor.society_id,
    report_year: curYear,
    report_month: curMonth,
    period_start: ongoingComputed.period_start,
    period_end: istToday,
    opening_balance: ongoingComputed.opening_balance,
    total_deposits: ongoingComputed.total_deposits,
    total_withdrawals: ongoingComputed.total_withdrawals,
    net_deposits: ongoingComputed.net_deposits,
    other_adjustments: ongoingComputed.other_adjustments,
    closing_balance: ongoingComputed.closing_balance,
    deposit_count: ongoingComputed.deposit_count,
    withdrawal_count: ongoingComputed.withdrawal_count,
    payload: ongoingComputed.payload,
    status: 'ongoing',
    generated_by_name: 'Live (Ongoing Month)',
    generated_at: new Date().toISOString(),
  };

  const finalized = finalizedRows.map((r) => ({
    ...r,
    opening_balance: Number(r.opening_balance),
    total_deposits: Number(r.total_deposits),
    total_withdrawals: Number(r.total_withdrawals),
    net_deposits: Number(r.net_deposits),
    other_adjustments: Number(r.other_adjustments),
    closing_balance: Number(r.closing_balance),
    deposit_count: Number(r.deposit_count),
    withdrawal_count: Number(r.withdrawal_count),
    payload: typeof r.report_payload === 'string' ? JSON.parse(r.report_payload) : r.report_payload,
  }));

  return {
    ongoing: ongoingReport,
    history: finalized,
  };
}

let monthlyTimer = null;

export function startSavingsMonthlyReportScheduler() {
  if (monthlyTimer) clearInterval(monthlyTimer);
  ensureCompletedMonthlySavingsReports(null).catch((err) => {
    console.error('[savings-monthly-reports] Initial sync failed:', err.message);
  });
  // Check hourly; on the 1st of every new month (Asia/Kolkata) it automatically finalizes the previous month.
  monthlyTimer = setInterval(() => {
    ensureCompletedMonthlySavingsReports(null).catch((err) => {
      console.error('[savings-monthly-reports] Scheduled sync failed:', err.message);
    });
  }, 60 * 60 * 1000);
}
