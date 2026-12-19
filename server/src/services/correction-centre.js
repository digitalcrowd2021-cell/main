import { query, queryOne } from '../db.js';
import { badRequest, forbidden, notFound, unauthorized } from '../lib/http.js';
import { verifyPassword } from '../lib/auth.js';
import { addMonths, cashOrBankCode, dateOnly, depositLiabilityCode, money, newId, today, toJson, parseJson } from '../lib/util.js';
import { reverseFundTransfer } from './fund-transfers.js';
import { assertPeriodUnlocked, nextSeriesNumber, postJournal, reverseJournal, writeAudit } from './core.js';
import { assertSufficientLiquidBalance } from './accounting-balance.js';

export const CORRECTION_MODULES = [
  'members',
  'membership_fee',
  'share_capital',
  'savings',
  'savings_txn',
  'fixed_deposit',
  'recurring_deposit',
  'daily_deposit',
  'deposit_txn',
  'loans',
  'fund_transfer',
  'accounting',
  'cash_bank',
  'products',
  'settings',
];

const FINANCIAL_SENSITIVE_ACTIONS = new Set([
  'membership_fee_adjust',
  'membership_fee_reverse',
  'share_allocation_adjust',
  'share_revalue',
  'share_reverse',
  'savings_balance_adjust',
  'savings_txn_reverse',
  'deposit_txn_adjust',
  'deposit_txn_reverse',
  'deposit_principal_adjust',
  'deposit_terms_adjust',
  'txn_edit',
  'loan_terms_adjust',
  'loan_repayment_reverse',
  'fund_transfer_reverse',
  'journal_adjustment',
  'journal_reverse',
  'period_reopen',
  'account_head_edit',
]);

const DEPOSIT_CREDIT_TYPES = new Set(['opening', 'collection', 'installment', 'deposit', 'interest', 'reversal_credit', 'adjustment_credit', 'principal_correction_credit']);
const SAVINGS_CREDIT_TYPES = new Set(['deposit', 'interest', 'transfer_in', 'reversal_credit', 'adjustment_credit', 'principal_correction_credit']);

// Positive amounts increase the liquid asset, negative amounts reduce it.
// If the source changes, remove its entire original amount and book the new one.
function receiptAdjustment(oldAmt, newAmt, oldCode, newCode, liability, isCredit, memberId) {
  const sign = isCredit ? 1 : -1;
  const lines = [];
  const add = (code, change, member_id) => {
    const value = money(change);
    if (value) lines.push({ code, debit: Math.max(value, 0), credit: Math.max(-value, 0), member_id });
  };
  if (oldCode === newCode) add(newCode, sign * (newAmt - oldAmt));
  else {
    add(oldCode, -sign * oldAmt);
    add(newCode, sign * newAmt);
  }
  add(liability, sign * (oldAmt - newAmt), memberId);
  return lines;
}

async function recalculateAccountPassbook(tx, kind, accountId) {
  const isDep = kind === 'deposit';
  const table = isDep ? 'deposit_transactions' : 'savings_transactions';
  const fk = isDep ? 'deposit_account_id' : 'savings_account_id';
  const creditSet = isDep ? DEPOSIT_CREDIT_TYPES : SAVINGS_CREDIT_TYPES;
  const rows = await tx.query(
    `SELECT id, txn_type, amount, is_reversed FROM ${table}
      WHERE ${fk} = ? AND consolidated_into_txn_id IS NULL
      ORDER BY txn_date ASC, created_at ASC, id ASC FOR UPDATE`,
    [accountId],
  );
  let running = 0;
  for (const r of rows) {
    // Reversals have their own signed rows. Include the original movement too.
    running = money(creditSet.has(r.txn_type) ? running + Number(r.amount) : running - Number(r.amount));
    if (running < 0) throw badRequest('Correction would produce a negative running balance.');
    await tx.execute(`UPDATE ${table} SET balance_after = ? WHERE id = ?`, [running, r.id]);
  }
  return running;
}

function computeDepositMaturity({ depositType, principal, installmentAmount, rate, tenureMonths }) {
  const p = money(principal || 0);
  const inst = money(installmentAmount || 0);
  const r = Number(rate || 0);
  const t = Number(tenureMonths || 0);
  if (depositType === 'fixed') {
    return money(p + (p * r * t) / 100 / 12);
  }
  if (depositType === 'recurring') {
    const mInst = inst > 0 ? inst : p;
    return money(mInst * t + (mInst * t * (t + 1) * r) / 2 / 100 / 12);
  }
  return money(p + (p * r * t) / 100 / 12);
}

async function resolveAccountHeadNames(societyId, codes) {
  if (!codes.length) return new Map();
  const placeholders = codes.map(() => '?').join(',');
  const rows = await query(
    `SELECT code, name, account_type FROM account_heads WHERE society_id = ? AND code IN (${placeholders})`,
    [societyId, ...codes],
  );
  return new Map(rows.map((r) => [r.code, r]));
}

export async function searchCorrectionRecords(societyId, searchTerm = '', moduleFilter = 'all') {
  const q = String(searchTerm || '').trim();
  const like = `%${q}%`;
  const results = [];

  const want = (m) => moduleFilter === 'all' || moduleFilter === m;

  if (want('members')) {
    const rows = await query(
      `SELECT id, member_number, full_name, mobile, status, joined_date, district, state
         FROM members
        WHERE society_id = ? AND deleted_at IS NULL
          AND (? = '' OR full_name LIKE ? OR member_number LIKE ? OR mobile LIKE ?)
        ORDER BY created_at DESC LIMIT 20`,
      [societyId, q, like, like, like],
    );
    for (const r of rows) {
      results.push({
        module: 'members',
        record_id: r.id,
        record_ref: r.member_number,
        account_number: r.member_number,
        member_id: r.id,
        member_name: r.full_name,
        mobile: r.mobile,
        title: `${r.full_name} (${r.member_number})`,
        subtitle: `Joined ${dateOnly(r.joined_date)} • ${r.status}`,
        amount: null,
        date: dateOnly(r.joined_date),
      });
    }
  }

  if (want('membership_fee')) {
    const rows = await query(
      `SELECT mf.id, mf.fee_amount, mf.payment_mode, mf.payment_status, mf.receipt_number, mf.collection_date,
              m.id AS member_id, m.member_number, m.full_name, m.mobile
         FROM membership_fees mf
         JOIN members m ON m.id = mf.member_id
        WHERE mf.society_id = ?
          AND (? = '' OR m.full_name LIKE ? OR m.member_number LIKE ? OR m.mobile LIKE ? OR mf.receipt_number LIKE ?)
        ORDER BY mf.created_at DESC LIMIT 20`,
      [societyId, q, like, like, like, like],
    );
    for (const r of rows) {
      results.push({
        module: 'membership_fee',
        record_id: r.id,
        record_ref: r.receipt_number || r.id.slice(0, 8),
        account_number: r.member_number,
        member_id: r.member_id,
        member_name: r.full_name,
        mobile: r.mobile,
        title: `Membership Fee • ${r.full_name} (${r.member_number})`,
        subtitle: `${r.payment_status} • ${r.payment_mode} • Receipt ${r.receipt_number || '—'}`,
        amount: Number(r.fee_amount),
        date: dateOnly(r.collection_date),
      });
    }
  }

  if (want('share_capital')) {
    const rows = await query(
      `SELECT sa.id, sa.account_number, sa.shares_count, sa.share_value, sa.total_amount, sa.status, sa.opened_date,
              m.id AS member_id, m.member_number, m.full_name, m.mobile
         FROM share_accounts sa
         JOIN members m ON m.id = sa.member_id
        WHERE m.society_id = ?
          AND (? = '' OR sa.account_number LIKE ? OR m.full_name LIKE ? OR m.member_number LIKE ? OR m.mobile LIKE ?)
        ORDER BY sa.created_at DESC LIMIT 20`,
      [societyId, q, like, like, like, like],
    );
    for (const r of rows) {
      results.push({
        module: 'share_capital',
        record_id: r.id,
        record_ref: r.account_number,
        account_number: r.account_number,
        member_id: r.member_id,
        member_name: r.full_name,
        mobile: r.mobile,
        title: `Share Account ${r.account_number} • ${r.full_name}`,
        subtitle: `${r.shares_count} shares @ ₹${r.share_value} • ${r.status}`,
        amount: Number(r.total_amount),
        date: dateOnly(r.opened_date),
      });
    }
  }

  if (want('savings')) {
    const rows = await query(
      `SELECT sa.id, sa.account_number, sa.balance, sa.interest_rate, sa.status, sa.opened_date,
              m.id AS member_id, m.member_number, m.full_name, m.mobile
         FROM savings_accounts sa
         JOIN members m ON m.id = sa.member_id
        WHERE m.society_id = ?
          AND (? = '' OR sa.account_number LIKE ? OR m.full_name LIKE ? OR m.member_number LIKE ? OR m.mobile LIKE ?)
        ORDER BY sa.created_at DESC LIMIT 20`,
      [societyId, q, like, like, like, like],
    );
    for (const r of rows) {
      results.push({
        module: 'savings',
        record_id: r.id,
        record_ref: r.account_number,
        account_number: r.account_number,
        member_id: r.member_id,
        member_name: r.full_name,
        mobile: r.mobile,
        title: `Savings ${r.account_number} • ${r.full_name}`,
        subtitle: `Balance ₹${Number(r.balance).toFixed(2)} • ${r.status}`,
        amount: Number(r.balance),
        date: dateOnly(r.opened_date),
      });
    }
  }

  if (want('fixed_deposit') || want('recurring_deposit') || want('daily_deposit')) {
    const depTypes = [];
    if (want('fixed_deposit')) depTypes.push('fixed');
    if (want('recurring_deposit')) depTypes.push('recurring');
    if (want('daily_deposit')) depTypes.push('daily');
    const ph = depTypes.map(() => '?').join(',');
    const rows = await query(
      `SELECT da.id, da.account_number, da.deposit_type, da.principal_amount, da.balance, da.interest_rate,
              da.tenure_months, da.opened_date, da.maturity_date, da.status,
              m.id AS member_id, m.member_number, m.full_name, m.mobile
         FROM deposit_accounts da
         JOIN members m ON m.id = da.member_id
        WHERE da.society_id = ? AND da.deposit_type IN (${ph})
          AND (? = '' OR da.account_number LIKE ? OR m.full_name LIKE ? OR m.member_number LIKE ? OR m.mobile LIKE ?)
        ORDER BY da.created_at DESC LIMIT 30`,
      [societyId, ...depTypes, q, like, like, like, like],
    );
    for (const r of rows) {
      const mod = r.deposit_type === 'fixed' ? 'fixed_deposit' : r.deposit_type === 'recurring' ? 'recurring_deposit' : 'daily_deposit';
      results.push({
        module: mod,
        record_id: r.id,
        record_ref: r.account_number,
        account_number: r.account_number,
        member_id: r.member_id,
        member_name: r.full_name,
        mobile: r.mobile,
        title: `${r.deposit_type.toUpperCase()} ${r.account_number} • ${r.full_name}`,
        subtitle: `Balance ₹${Number(r.balance).toFixed(2)} • ${r.interest_rate}% • ${r.status}`,
        amount: Number(r.balance),
        date: dateOnly(r.opened_date),
      });
    }
  }

  if (want('loans')) {
    const rows = await query(
      `SELECT la.id, la.application_number, la.requested_amount, la.approved_amount, la.disbursed_amount,
              la.interest_rate, la.interest_method, la.repayment_frequency, la.status, la.applied_date,
              m.id AS member_id, m.member_number, m.full_name, m.mobile
         FROM loan_applications la
         JOIN members m ON m.id = la.member_id
        WHERE la.society_id = ?
          AND (? = '' OR la.application_number LIKE ? OR m.full_name LIKE ? OR m.member_number LIKE ? OR m.mobile LIKE ?)
        ORDER BY la.created_at DESC LIMIT 20`,
      [societyId, q, like, like, like, like],
    );
    for (const r of rows) {
      results.push({
        module: 'loans',
        record_id: r.id,
        record_ref: r.application_number,
        account_number: r.application_number,
        member_id: r.member_id,
        member_name: r.full_name,
        mobile: r.mobile,
        title: `Loan ${r.application_number} • ${r.full_name}`,
        subtitle: `${r.interest_method} • ${r.interest_rate}% • ${r.repayment_frequency} • ${r.status}`,
        amount: Number(r.disbursed_amount ?? r.approved_amount ?? r.requested_amount),
        date: dateOnly(r.applied_date),
      });
    }
  }

  if (want('fund_transfer')) {
    const rows = await query(
      `SELECT ft.id, ft.reference_number, ft.amount, ft.fee_amount, ft.status, ft.transfer_source, ft.created_at,
              sm.id AS member_id, sm.member_number, sm.full_name, sm.mobile, rm.full_name AS receiver_name
         FROM fund_transfers ft
         JOIN members sm ON sm.id = ft.sender_member_id
         JOIN members rm ON rm.id = ft.receiver_member_id
        WHERE ft.society_id = ?
          AND (? = '' OR ft.reference_number LIKE ? OR sm.full_name LIKE ? OR rm.full_name LIKE ? OR sm.member_number LIKE ?)
        ORDER BY ft.created_at DESC LIMIT 20`,
      [societyId, q, like, like, like, like],
    );
    for (const r of rows) {
      results.push({
        module: 'fund_transfer',
        record_id: r.id,
        record_ref: r.reference_number,
        account_number: r.reference_number,
        member_id: r.member_id,
        member_name: r.full_name,
        mobile: r.mobile,
        title: `Transfer ${r.reference_number} • ${r.full_name} → ${r.receiver_name}`,
        subtitle: `₹${Number(r.amount).toFixed(2)} • ${r.transfer_source} • ${r.status}`,
        amount: Number(r.amount),
        date: dateOnly(r.created_at),
      });
    }
  }

  if (want('accounting') || want('cash_bank')) {
    const rows = await query(
      `SELECT je.id, je.voucher_number, je.entry_date, je.module, je.narration, je.amount, je.is_reversal
         FROM journal_entries je
        WHERE je.society_id = ?
          AND (? = '' OR je.voucher_number LIKE ? OR je.narration LIKE ? OR je.reference_id LIKE ?)
        ORDER BY je.created_at DESC LIMIT 20`,
      [societyId, q, like, like, like],
    );
    for (const r of rows) {
      results.push({
        module: 'accounting',
        record_id: r.id,
        record_ref: r.voucher_number,
        account_number: r.voucher_number,
        member_id: null,
        member_name: null,
        mobile: null,
        title: `Voucher ${r.voucher_number} (${r.module})`,
        subtitle: `${r.narration || 'Journal entry'} • ${dateOnly(r.entry_date)}${r.is_reversal ? ' • REVERSAL' : ''}`,
        amount: Number(r.amount),
        date: dateOnly(r.entry_date),
      });
    }
  }

  if (want('products')) {
    const [loanProds, depProds] = await Promise.all([
      query(
        `SELECT id, code, name, interest_rate, interest_method, is_active FROM loan_products
          WHERE society_id = ? AND (? = '' OR code LIKE ? OR name LIKE ?) ORDER BY code LIMIT 15`,
        [societyId, q, like, like],
      ),
      query(
        `SELECT id, product_type, code, name, interest_rate, is_active FROM deposit_products
          WHERE society_id = ? AND (? = '' OR code LIKE ? OR name LIKE ?) ORDER BY product_type, code LIMIT 15`,
        [societyId, q, like, like],
      ),
    ]);
    for (const p of loanProds) {
      results.push({
        module: 'products',
        record_id: p.id,
        record_ref: `LOAN:${p.code}`,
        account_number: p.code,
        member_id: null,
        member_name: null,
        mobile: null,
        title: `Loan Product ${p.code} — ${p.name}`,
        subtitle: `${p.interest_method} • ${p.interest_rate}% • ${p.is_active ? 'Active' : 'Inactive'}`,
        amount: Number(p.interest_rate),
        date: null,
      });
    }
    for (const p of depProds) {
      results.push({
        module: 'products',
        record_id: p.id,
        record_ref: `DEP:${p.code}`,
        account_number: p.code,
        member_id: null,
        member_name: null,
        mobile: null,
        title: `${p.product_type.toUpperCase()} Product ${p.code} — ${p.name}`,
        subtitle: `${p.interest_rate}% • ${p.is_active ? 'Active' : 'Inactive'}`,
        amount: Number(p.interest_rate),
        date: null,
      });
    }
  }

  return results;
}

export async function getCorrectionRecordDetail(societyId, module, recordId) {
  switch (module) {
    case 'members': {
      const member = await queryOne(`SELECT * FROM members WHERE id = ? AND society_id = ? AND deleted_at IS NULL`, [recordId, societyId]);
      if (!member) throw notFound('Member not found');
      const [nominees, kyc] = await Promise.all([
        query(`SELECT * FROM member_nominees WHERE member_id = ? ORDER BY created_at DESC`, [recordId]).catch(() => []),
        query(`SELECT * FROM member_kyc WHERE member_id = ? ORDER BY created_at DESC`, [recordId]).catch(() => []),
      ]);
      return { module, record: member, nominees, kyc };
    }
    case 'membership_fee': {
      const fee = await queryOne(
        `SELECT mf.*, m.member_number, m.full_name FROM membership_fees mf JOIN members m ON m.id = mf.member_id WHERE mf.id = ? AND mf.society_id = ?`,
        [recordId, societyId],
      );
      if (!fee) throw notFound('Membership fee record not found');
      return { module, record: fee };
    }
    case 'share_capital': {
      const acc = await queryOne(
        `SELECT sa.*, m.member_number, m.full_name FROM share_accounts sa JOIN members m ON m.id = sa.member_id WHERE sa.id = ? AND m.society_id = ?`,
        [recordId, societyId],
      );
      if (!acc) throw notFound('Share account not found');
      const txns = await query(`SELECT * FROM share_transactions WHERE share_account_id = ? AND consolidated_into_txn_id IS NULL ORDER BY txn_date DESC, created_at DESC LIMIT 50`, [recordId]);
      return { module, record: acc, transactions: txns };
    }
    case 'savings': {
      const acc = await queryOne(
        `SELECT sa.*, m.member_number, m.full_name FROM savings_accounts sa JOIN members m ON m.id = sa.member_id WHERE sa.id = ? AND m.society_id = ?`,
        [recordId, societyId],
      );
      if (!acc) throw notFound('Savings account not found');
      const txns = await query(`SELECT * FROM savings_transactions WHERE savings_account_id = ? AND consolidated_into_txn_id IS NULL ORDER BY txn_date DESC, created_at DESC LIMIT 50`, [recordId]);
      return { module, record: acc, transactions: txns };
    }
    case 'fixed_deposit':
    case 'recurring_deposit':
    case 'daily_deposit': {
      const acc = await queryOne(
        `SELECT da.*, m.member_number, m.full_name, dp.code AS product_code, dp.name AS product_name
           FROM deposit_accounts da
           JOIN members m ON m.id = da.member_id
           JOIN deposit_products dp ON dp.id = da.product_id
          WHERE da.id = ? AND da.society_id = ?`,
        [recordId, societyId],
      );
      if (!acc) throw notFound('Deposit account not found');
      const txns = await query(`SELECT * FROM deposit_transactions WHERE deposit_account_id = ? AND consolidated_into_txn_id IS NULL ORDER BY txn_date DESC, created_at DESC LIMIT 50`, [recordId]);
      return { module, record: acc, transactions: txns };
    }
    case 'loans': {
      const loan = await queryOne(
        `SELECT la.*, m.member_number, m.full_name, lp.code AS product_code, lp.name AS product_name
           FROM loan_applications la
           JOIN members m ON m.id = la.member_id
           JOIN loan_products lp ON lp.id = la.product_id
          WHERE la.id = ? AND la.society_id = ?`,
        [recordId, societyId],
      );
      if (!loan) throw notFound('Loan application/account not found');
      const [schedules, repayments] = await Promise.all([
        query(`SELECT * FROM loan_schedules WHERE application_id = ? ORDER BY installment_no ASC`, [recordId]),
        query(`SELECT * FROM loan_repayments WHERE application_id = ? AND consolidated_into_txn_id IS NULL ORDER BY txn_date DESC, created_at DESC LIMIT 50`, [recordId]),
      ]);
      return { module, record: loan, schedules, repayments };
    }
    case 'fund_transfer': {
      const ft = await queryOne(
        `SELECT ft.*, sm.member_number AS sender_member_number, sm.full_name AS sender_name,
                rm.member_number AS receiver_member_number, rm.full_name AS receiver_name
           FROM fund_transfers ft
           JOIN members sm ON sm.id = ft.sender_member_id
           JOIN members rm ON rm.id = ft.receiver_member_id
          WHERE ft.id = ? AND ft.society_id = ?`,
        [recordId, societyId],
      );
      if (!ft) throw notFound('Fund transfer not found');
      return { module, record: ft };
    }
    case 'accounting':
    case 'cash_bank': {
      const je = await queryOne(`SELECT * FROM journal_entries WHERE id = ? AND society_id = ?`, [recordId, societyId]);
      if (!je) throw notFound('Journal entry not found');
      const lines = await query(
        `SELECT jl.*, ah.code, ah.name, ah.account_type FROM journal_lines jl JOIN account_heads ah ON ah.id = jl.account_id WHERE jl.entry_id = ?`,
        [recordId],
      );
      return { module, record: je, lines };
    }
    case 'deposit_txn': {
      const txn = await queryOne(
        `SELECT dt.*, da.account_number, da.deposit_type, da.balance AS account_balance, m.member_number, m.full_name
           FROM deposit_transactions dt
           JOIN deposit_accounts da ON da.id = dt.deposit_account_id
           JOIN members m ON m.id = dt.member_id
          WHERE dt.id = ? AND dt.society_id = ?`,
        [recordId, societyId],
      );
      if (!txn) throw notFound('Deposit transaction not found');
      return { module, record: txn };
    }
    case 'savings_txn': {
      const txn = await queryOne(
        `SELECT st.*, sa.account_number, sa.balance AS account_balance, m.member_number, m.full_name
           FROM savings_transactions st
           JOIN savings_accounts sa ON sa.id = st.savings_account_id
           JOIN members m ON m.id = st.member_id
          WHERE st.id = ? AND st.society_id = ?`,
        [recordId, societyId],
      );
      if (!txn) throw notFound('Savings transaction not found');
      return { module, record: txn };
    }
    case 'products': {
      const lp = await queryOne(`SELECT *, 'loan' AS kind FROM loan_products WHERE id = ? AND society_id = ?`, [recordId, societyId]);
      if (lp) return { module, record: lp };
      const dp = await queryOne(`SELECT *, 'deposit' AS kind FROM deposit_products WHERE id = ? AND society_id = ?`, [recordId, societyId]);
      if (!dp) throw notFound('Product not found');
      return { module, record: dp };
    }
    case 'settings': {
      const society = await queryOne(`SELECT * FROM societies WHERE id = ?`, [societyId]);
      const heads = await query(`SELECT * FROM account_heads WHERE society_id = ? ORDER BY code`, [societyId]);
      const locks = await query(`SELECT * FROM financial_period_locks WHERE society_id = ? ORDER BY lock_until_date DESC`, [societyId]).catch(() => []);
      return { module, record: society, account_heads: heads, period_locks: locks };
    }
    default:
      throw badRequest(`Unsupported module: ${module}`);
  }
}

const depositActions = ['deposit_principal_adjust', 'deposit_terms_adjust', 'deposit_txn_adjust'];
const journalActions = ['journal_reverse', 'journal_adjustment'];
const actionsByModule = new Map(Object.entries({
  members: ['member_master_edit'], membership_fee: ['membership_fee_adjust'],
  share_capital: ['share_allocation_adjust'], savings: ['savings_balance_adjust'],
  savings_txn: ['txn_edit'], deposit_txn: ['txn_edit'], loans: ['loan_terms_adjust'],
  fixed_deposit: depositActions, recurring_deposit: depositActions, daily_deposit: depositActions,
  fund_transfer: ['fund_transfer_reverse'], accounting: journalActions, cash_bank: journalActions,
  products: ['product_config_edit'], settings: ['account_head_edit', 'period_reopen'],
}));

function checkAction(module, action) {
  if (!actionsByModule.get(module)?.includes(action)) throw badRequest('Invalid correction for this module.');
}

export async function previewCorrection(societyId, payload) {
  const { module, action_type, record_id, changes = {}, effective_date } = payload;
  checkAction(module, action_type);
  const detail = await getCorrectionRecordDetail(societyId, module, record_id);
  const rec = detail.record;
  const proposedLines = [];
  const warnings = [];
  let differenceAmount = 0;
  let originalValues = {};
  let correctedValues = { ...changes };
  let revisedBalance = null;

  if (effective_date) {
    const lock = await queryOne(
      `SELECT lock_until_date, reason FROM financial_period_locks WHERE society_id = ? AND is_active = 1 AND lock_until_date >= ? ORDER BY lock_until_date DESC LIMIT 1`,
      [societyId, dateOnly(effective_date)],
    ).catch(() => null);
    if (lock && action_type !== 'period_reopen') {
      warnings.push(`Target date ${effective_date} falls inside locked period (through ${lock.lock_until_date}).`);
    }
  }

  if (action_type === 'savings_balance_adjust') {
    const adjAmount = money(Math.abs(Number(changes.adjustment_amount || 0)));
    const direction = changes.direction === 'debit' ? 'debit' : 'credit';
    const modeCode = cashOrBankCode(changes.payment_mode || 'cash');
    differenceAmount = direction === 'credit' ? adjAmount : -adjAmount;
    originalValues = { balance: Number(rec.balance) };
    revisedBalance = money(Number(rec.balance) + differenceAmount);
    correctedValues = { ...changes, revised_balance: revisedBalance };
    if (revisedBalance < 0) warnings.push('Revised savings balance cannot be negative.');
    if (direction === 'credit') {
      proposedLines.push({ code: modeCode, debit: adjAmount, credit: 0 });
      proposedLines.push({ code: '2000', debit: 0, credit: adjAmount });
    } else {
      proposedLines.push({ code: '2000', debit: adjAmount, credit: 0 });
      proposedLines.push({ code: modeCode, debit: 0, credit: adjAmount });
    }
  } else if (action_type === 'share_allocation_adjust') {
    const newCount = Number(changes.shares_count ?? rec.shares_count);
    const newShareVal = money(Number(changes.share_value ?? rec.share_value));
    const newTotal = money(newCount * newShareVal);
    const oldTotal = money(rec.total_amount);
    differenceAmount = money(newTotal - oldTotal);
    const modeCode = cashOrBankCode(changes.payment_mode || 'cash');
    originalValues = { shares_count: rec.shares_count, share_value: Number(rec.share_value), total_amount: oldTotal };
    revisedBalance = newTotal;
    correctedValues = { shares_count: newCount, share_value: newShareVal, total_amount: newTotal };
    if (differenceAmount > 0) {
      proposedLines.push({ code: modeCode, debit: differenceAmount, credit: 0 });
      proposedLines.push({ code: '3000', debit: 0, credit: differenceAmount });
    } else if (differenceAmount < 0) {
      proposedLines.push({ code: '3000', debit: Math.abs(differenceAmount), credit: 0 });
      proposedLines.push({ code: modeCode, debit: 0, credit: Math.abs(differenceAmount) });
    }
  } else if (action_type === 'txn_edit') {
    const oldAmt = money(rec.amount);
    const newAmt = money(changes.amount ?? oldAmt);
    const isDep = module === 'deposit_txn';
    const isCred = isDep ? DEPOSIT_CREDIT_TYPES.has(rec.txn_type) : SAVINGS_CREDIT_TYPES.has(rec.txn_type);
    const liabilityCode = isDep ? depositLiabilityCode(rec.deposit_type) : '2000';
    const oldModeCode = cashOrBankCode(rec.payment_mode || 'cash');
    const newModeCode = cashOrBankCode(changes.payment_mode || rec.payment_mode || 'cash');
    const delta = money(newAmt - oldAmt);
    differenceAmount = isCred ? delta : -delta;
    revisedBalance = money(Number(rec.account_balance ?? 0) + differenceAmount);
    originalValues = {
      receipt_number: rec.receipt_number,
      amount: oldAmt,
      txn_date: dateOnly(rec.txn_date),
      payment_mode: rec.payment_mode,
      narration: rec.narration,
    };
    correctedValues = {
      receipt_number: rec.receipt_number,
      amount: newAmt,
      txn_date: changes.txn_date ? dateOnly(changes.txn_date) : dateOnly(rec.txn_date),
      payment_mode: changes.payment_mode || rec.payment_mode,
      narration: changes.narration ?? rec.narration,
    };
    if (newAmt <= 0) warnings.push('Transaction amount must be greater than zero.');
    if (revisedBalance < 0) warnings.push('Revised account balance cannot be negative.');
    proposedLines.push(...receiptAdjustment(oldAmt, newAmt, oldModeCode, newModeCode, liabilityCode, isCred, rec.member_id));
  } else if (action_type === 'deposit_principal_adjust') {
    const currentPrincipal = money(rec.balance);
    const correctedPrincipal = money(changes.corrected_principal ?? currentPrincipal);
    const nextRate = Number(changes.interest_rate ?? rec.interest_rate);
    const nextTenure = Number(changes.tenure_months ?? rec.tenure_months ?? 12);
    const liabilityCode = depositLiabilityCode(rec.deposit_type);
    const modeCode = cashOrBankCode(changes.payment_mode || 'cash');
    differenceAmount = money(correctedPrincipal - currentPrincipal);
    const originalMaturity = money(rec.maturity_amount ?? 0);
    const recalculatedMaturity = computeDepositMaturity({
      depositType: rec.deposit_type,
      principal: correctedPrincipal,
      installmentAmount: rec.installment_amount,
      rate: nextRate,
      tenureMonths: nextTenure,
    });
    originalValues = {
      principal_amount: Number(rec.principal_amount),
      balance: currentPrincipal,
      interest_rate: Number(rec.interest_rate),
      tenure_months: rec.tenure_months,
      maturity_amount: originalMaturity,
    };
    revisedBalance = correctedPrincipal;
    correctedValues = {
      principal_amount: correctedPrincipal,
      balance: correctedPrincipal,
      interest_rate: nextRate,
      tenure_months: nextTenure,
      maturity_amount: recalculatedMaturity,
      payment_mode: changes.payment_mode || 'cash',
    };
    if (correctedPrincipal < 0) warnings.push('Corrected principal cannot be negative.');
    if (differenceAmount === 0 && nextRate === Number(rec.interest_rate) && nextTenure === Number(rec.tenure_months)) {
      warnings.push('No change detected. Enter a different principal amount.');
    }
    if (differenceAmount > 0) {
      proposedLines.push({ code: modeCode, debit: differenceAmount, credit: 0 });
      proposedLines.push({ code: liabilityCode, debit: 0, credit: differenceAmount });
    } else if (differenceAmount < 0) {
      proposedLines.push({ code: liabilityCode, debit: Math.abs(differenceAmount), credit: 0 });
      proposedLines.push({ code: modeCode, debit: 0, credit: Math.abs(differenceAmount) });
    }
  } else if (action_type === 'deposit_terms_adjust') {
    const validPrincipal = money(rec.balance);
    const nextInst = money(changes.installment_amount ?? rec.installment_amount ?? 0);
    const nextRate = Number(changes.interest_rate ?? rec.interest_rate);
    const nextTenure = Number(changes.tenure_months ?? rec.tenure_months ?? 12);
    const recalculatedMaturity = computeDepositMaturity({
      depositType: rec.deposit_type,
      principal: validPrincipal,
      installmentAmount: nextInst,
      rate: nextRate,
      tenureMonths: nextTenure,
    });
    originalValues = {
      interest_rate: Number(rec.interest_rate),
      tenure_months: rec.tenure_months,
      opened_date: dateOnly(rec.opened_date),
      maturity_date: dateOnly(rec.maturity_date),
      maturity_amount: Number(rec.maturity_amount),
      nominee_name: rec.nominee_name,
    };
    correctedValues = {
      ...changes,
      principal_amount: validPrincipal,
      maturity_amount: recalculatedMaturity,
    };
    revisedBalance = validPrincipal;
  } else if (action_type === 'deposit_txn_adjust') {
    const adjAmount = money(Math.abs(Number(changes.adjustment_amount || 0)));
    const direction = changes.direction === 'debit' ? 'debit' : 'credit';
    const liabilityCode = depositLiabilityCode(rec.deposit_type);
    const modeCode = cashOrBankCode(changes.payment_mode || 'cash');
    differenceAmount = direction === 'credit' ? adjAmount : -adjAmount;
    originalValues = { balance: Number(rec.balance), deposit_type: rec.deposit_type };
    revisedBalance = money(Number(rec.balance) + differenceAmount);
    correctedValues = { ...changes, revised_balance: revisedBalance };
    if (revisedBalance < 0) warnings.push('Revised deposit balance cannot be negative.');
    if (direction === 'credit') {
      proposedLines.push({ code: modeCode, debit: adjAmount, credit: 0 });
      proposedLines.push({ code: liabilityCode, debit: 0, credit: adjAmount });
    } else {
      proposedLines.push({ code: liabilityCode, debit: adjAmount, credit: 0 });
      proposedLines.push({ code: modeCode, debit: 0, credit: adjAmount });
    }
  } else if (action_type === 'fund_transfer_reverse') {
    const amt = money(rec.amount);
    const fee = money(rec.fee_amount || 0);
    differenceAmount = money(amt + fee);
    originalValues = { status: rec.status, amount: amt, fee_amount: fee };
    correctedValues = { status: 'REVERSED' };
    if (!['SUCCESS', 'UNDER_REVIEW'].includes(rec.status)) warnings.push('Only successful or under-review transfers can be reversed.');
    proposedLines.push({ code: '2000', debit: amt, credit: 0 });
    if (fee > 0) proposedLines.push({ code: '4100', debit: fee, credit: 0 });
    proposedLines.push({ code: '2000', debit: 0, credit: money(amt + fee) });
  } else if (action_type === 'journal_adjustment') {
    const drCode = String(changes.debit_code || '1000');
    const crCode = String(changes.credit_code || '5800');
    const amt = money(Math.abs(Number(changes.amount || 0)));
    differenceAmount = amt;
    originalValues = { voucher_number: rec.voucher_number, amount: Number(rec.amount) };
    proposedLines.push({ code: drCode, debit: amt, credit: 0 });
    proposedLines.push({ code: crCode, debit: 0, credit: amt });
  } else {
    for (const k of Object.keys(changes)) {
      if (Object.prototype.hasOwnProperty.call(rec, k)) {
        originalValues[k] = rec[k];
      }
    }
  }

  const headMap = await resolveAccountHeadNames(societyId, [...new Set(proposedLines.map((l) => l.code))]);
  const enrichedLines = proposedLines.map((l) => ({
    ...l,
    name: headMap.get(l.code)?.name || l.code,
    account_type: headMap.get(l.code)?.account_type || 'unknown',
  }));

  return {
    module,
    action_type,
    record_id,
    record_ref: rec.account_number || rec.application_number || rec.member_number || rec.voucher_number || rec.reference_number || rec.code || rec.id,
    original_values: originalValues,
    corrected_values: correctedValues,
    difference_amount: differenceAmount,
    revised_balance: revisedBalance,
    proposed_journal_lines: enrichedLines,
    affected_accounts: enrichedLines.map((l) => `${l.code} – ${l.name}`),
    warnings,
    requires_password_reauth: FINANCIAL_SENSITIVE_ACTIONS.has(action_type),
  };
}

export async function applyCorrection(tx, actor, payload, ip) {
  const {
    module,
    action_type,
    record_id,
    changes = {},
    reason,
    supporting_document = null,
    password,
    idempotency_key = null,
    effective_date = today(),
  } = payload;

  checkAction(module, action_type);
  if (!reason || String(reason).trim().length < 5) {
    throw badRequest('A clear correction reason (at least 5 characters) is mandatory.');
  }

  // Serialize retries before the first consistent read in this transaction.
  if (idempotency_key) {
    await tx.queryOne('SELECT id FROM users WHERE id = ? FOR UPDATE', [actor.id]);
    const existing = await tx.queryOne(
      `SELECT id, correction_number, status FROM correction_history WHERE idempotency_key = ? AND society_id = ? AND module = ? AND action_type = ? AND record_id = ? LIMIT 1`,
      [idempotency_key, actor.society_id, module, action_type, record_id],
    );
    if (existing) return { idempotent: true, ...existing };
  }

  if (FINANCIAL_SENSITIVE_ACTIONS.has(action_type)) {
    if (!password) throw badRequest('Super Admin password re-authentication is required for financial corrections.');
    const adminRow = await tx.queryOne(`SELECT password_hash FROM users WHERE id = ?`, [actor.id]);
    const ok = await verifyPassword(password, adminRow?.password_hash);
    if (!ok) throw unauthorized('Super Admin password verification failed.');
  }

  if (action_type !== 'period_reopen' && FINANCIAL_SENSITIVE_ACTIONS.has(action_type)) {
    await assertPeriodUnlocked(tx, actor.society_id, effective_date);
  }

  const correctionNumber = await nextSeriesNumber(tx, actor.society_id, 'correction');
  const correctionId = newId();
  let originalValues = {};
  let correctedValues = { ...changes };
  let differenceAmount = 0;
  let originalJournalId = null;
  let adjustmentJournalId = null;
  let memberId = null;
  let accountNumber = null;
  let recordRef = record_id;
  let financialImpact = {};

  switch (action_type) {
    case 'txn_edit': {
      const isDep = module === 'deposit_txn';
      const table = isDep ? 'deposit_transactions' : 'savings_transactions';
      const accTable = isDep ? 'deposit_accounts' : 'savings_accounts';
      const fk = isDep ? 'deposit_account_id' : 'savings_account_id';
      const txn = await tx.queryOne(`SELECT * FROM ${table} WHERE id = ? AND society_id = ? FOR UPDATE`, [record_id, actor.society_id]);
      if (!txn) throw notFound('Transaction not found');
      if (!isDep && ['transfer_in', 'transfer_out'].includes(txn.txn_type)) {
        throw badRequest('A transfer cannot be edited one account at a time.');
      }
      if (txn.consolidated_into_txn_id || txn.reversal_of) throw badRequest('Select the original visible receipt.');
      if (txn.is_reversed) throw badRequest('Reversed transactions cannot be edited.');
      const acc = await tx.queryOne(`SELECT * FROM ${accTable} WHERE id = ? FOR UPDATE`, [txn[fk]]);
      if (!acc) throw notFound('Linked account not found');

      memberId = txn.member_id;
      accountNumber = acc.account_number;
      recordRef = txn.receipt_number || txn.txn_number;
      originalJournalId = txn.journal_entry_id;

      const oldAmt = money(txn.amount);
      const newAmt = money(changes.amount ?? oldAmt);
      if (!Number.isFinite(newAmt) || newAmt <= 0) throw badRequest('Transaction amount must be greater than zero.');
      const oldDate = dateOnly(txn.txn_date);
      const newDate = changes.txn_date ? dateOnly(changes.txn_date) : oldDate;
      await assertPeriodUnlocked(tx, actor.society_id, oldDate);
      if (newDate !== oldDate) {
        await assertPeriodUnlocked(tx, actor.society_id, newDate);
        if (txn.journal_entry_id) throw badRequest('Posted receipt dates require a linked journal correction.');
      }
      const oldMode = txn.payment_mode || 'cash';
      const newMode = changes.payment_mode || oldMode;
      const newNarration = changes.narration !== undefined ? changes.narration : txn.narration;

      const isCred = isDep ? DEPOSIT_CREDIT_TYPES.has(txn.txn_type) : SAVINGS_CREDIT_TYPES.has(txn.txn_type);
      const delta = money(newAmt - oldAmt);
      const oldModeCode = cashOrBankCode(oldMode);
      const newModeCode = cashOrBankCode(newMode);
      const liabilityCode = isDep ? depositLiabilityCode(acc.deposit_type) : '2000';

      if (delta === 0 && newDate === oldDate && newMode === oldMode && newNarration === txn.narration) {
        throw badRequest('No changes detected on transaction.');
      }

      if (delta !== 0 || oldModeCode !== newModeCode) {
        if (!txn.journal_entry_id) throw badRequest('Cannot adjust an amount without its original journal.');
        if (!['deposit', 'withdrawal', 'opening', 'collection', 'installment'].includes(txn.txn_type)) {
          throw badRequest('This receipt requires its product-specific correction.');
        }
        const lines = receiptAdjustment(oldAmt, newAmt, oldModeCode, newModeCode, liabilityCode, isCred, memberId);
        for (const line of lines) {
          if (line.credit && ['1000', '1010'].includes(line.code)) {
            await assertSufficientLiquidBalance(tx, actor.society_id, line.code === '1000' ? 'cash' : 'bank', line.credit);
          }
        }
        if (lines.length) {
          const jeId = await postJournal(tx, actor.id, {
            societyId: actor.society_id,
            entryDate: effective_date,
            module: isDep ? 'deposits' : 'savings',
            referenceId: correctionNumber,
            narration: `Internal adjustment for ${recordRef} (${acc.account_number} / ${correctionNumber}): ${reason}`,
            lines,
          });
          adjustmentJournalId = jeId;
          financialImpact = { lines };
        }
      }

      await tx.execute(
        `UPDATE ${table}
            SET amount = ?, txn_date = ?, payment_mode = ?, narration = ?,
                is_revised = 1, revision_count = revision_count + 1, last_correction_ref = ?
          WHERE id = ?`,
        [newAmt, newDate, newMode, newNarration, correctionNumber, txn.id],
      );

      const newAccBal = await recalculateAccountPassbook(tx, isDep ? 'deposit' : 'savings', acc.id);
      if (newAccBal !== money(Number(acc.balance) + (isCred ? delta : -delta))) {
        throw badRequest('Existing passbook and account balance differ. Reconcile before correcting.');
      }
      if (newAccBal < 0) throw badRequest('Account balance cannot become negative.');

      if (isDep) {
        const newMat = computeDepositMaturity({
          depositType: acc.deposit_type,
          principal: newAccBal,
          installmentAmount: acc.installment_amount,
          rate: acc.interest_rate,
          tenureMonths: acc.tenure_months,
        });
        await tx.execute(
          `UPDATE deposit_accounts SET principal_amount = ?, balance = ?, maturity_amount = ? WHERE id = ?`,
          [newAccBal, newAccBal, newMat, acc.id],
        );
        financialImpact.recalculated_maturity_amount = newMat;
      } else {
        await tx.execute(`UPDATE savings_accounts SET balance = ? WHERE id = ?`, [newAccBal, acc.id]);
      }

      differenceAmount = isCred ? delta : -delta;
      originalValues = { receipt_number: txn.receipt_number, amount: oldAmt, txn_date: oldDate, payment_mode: oldMode, narration: txn.narration };
      correctedValues = { receipt_number: txn.receipt_number, amount: newAmt, txn_date: newDate, payment_mode: newMode, narration: newNarration, revised_balance: newAccBal };
      financialImpact.revised_balance = newAccBal;
      break;
    }

    case 'member_master_edit': {
      const m = await tx.queryOne(`SELECT * FROM members WHERE id = ? AND society_id = ? FOR UPDATE`, [record_id, actor.society_id]);
      if (!m) throw notFound('Member not found');
      memberId = m.id;
      accountNumber = m.member_number;
      recordRef = m.member_number;
      const allowed = ['full_name', 'guardian_name', 'mobile', 'email', 'address', 'city', 'district', 'state', 'pincode', 'occupation', 'status', 'joined_date', 'remarks'];
      const sets = [];
      const vals = [];
      for (const f of allowed) {
        if (changes[f] !== undefined) {
          originalValues[f] = m[f];
          sets.push(`${f} = ?`);
          vals.push(changes[f] === '' ? null : changes[f]);
        }
      }
      if (!sets.length) throw badRequest('No editable member fields supplied.');
      await tx.execute(`UPDATE members SET ${sets.join(', ')} WHERE id = ?`, [...vals, m.id]);
      break;
    }

    case 'membership_fee_adjust': {
      const mf = await tx.queryOne(`SELECT * FROM membership_fees WHERE id = ? AND society_id = ? FOR UPDATE`, [record_id, actor.society_id]);
      if (!mf) throw notFound('Membership fee not found');
      memberId = mf.member_id;
      recordRef = mf.receipt_number || mf.id;
      originalJournalId = mf.journal_entry_id;
      if (!['pending', 'paid'].includes(mf.payment_status)) throw badRequest('This membership fee is no longer active.');
      const newAmount = money(changes.fee_amount ?? mf.fee_amount);
      if (!Number.isFinite(newAmount) || newAmount <= 0) throw badRequest('Enter a positive membership fee.');
      const nextDate = changes.collection_date || mf.collection_date;
      if (mf.collection_date) await assertPeriodUnlocked(tx, actor.society_id, dateOnly(mf.collection_date));
      if (nextDate) await assertPeriodUnlocked(tx, actor.society_id, dateOnly(nextDate));
      if (mf.journal_entry_id && dateOnly(nextDate) !== dateOnly(mf.collection_date)) {
        throw badRequest('Posted collection dates require a linked journal correction.');
      }
      const oldAmount = money(mf.fee_amount);
      differenceAmount = money(newAmount - oldAmount);
      originalValues = { fee_amount: oldAmount, payment_mode: mf.payment_mode, collection_date: mf.collection_date, remarks: mf.remarks };
      const modeCode = cashOrBankCode(changes.payment_mode || mf.payment_mode);
      const oldModeCode = cashOrBankCode(mf.payment_mode);
      if ((differenceAmount !== 0 || modeCode !== oldModeCode) && mf.payment_status === 'paid') {
        const posted = await tx.query(
          `SELECT h.code, l.debit, l.credit FROM journal_lines l JOIN account_heads h ON h.id=l.account_id
            WHERE l.entry_id=? AND h.society_id=?`, [mf.journal_entry_id, actor.society_id]);
        const feeCode = posted.find(l => Number(l.credit) > 0)?.code;
        const source = posted.find(l => Number(l.debit) > 0)?.code;
        if (posted.length !== 2 || !feeCode || !['1000', '1010'].includes(source)) {
          throw badRequest('Review the original fee journal before adjusting this receipt.');
        }
        const lines = receiptAdjustment(oldAmount, newAmount, oldModeCode, modeCode, feeCode, true, mf.member_id);
        const outgoing = lines.find(l => l.code === oldModeCode && l.credit);
        if (outgoing) await assertSufficientLiquidBalance(tx, actor.society_id, oldModeCode === '1000' ? 'cash' : 'bank', outgoing.credit);
        const jeId = await postJournal(tx, actor.id, {
          societyId: actor.society_id,
          entryDate: effective_date,
          module: 'membership_fee',
          referenceId: correctionNumber,
          narration: `Membership fee adjustment (${correctionNumber}): ${reason}`,
          lines,
        });
        adjustmentJournalId = jeId;
        financialImpact = { lines, revised_fee_amount: newAmount };
      }
      await tx.execute(
        `UPDATE membership_fees SET fee_amount = ?, payment_mode = ?, collection_date = ?, remarks = ? WHERE id = ?`,
        [newAmount, changes.payment_mode || mf.payment_mode, changes.collection_date || mf.collection_date, changes.remarks ?? mf.remarks, mf.id],
      );
      break;
    }

    case 'share_allocation_adjust': {
      const sa = await tx.queryOne(
        `SELECT sa.* FROM share_accounts sa JOIN members m ON m.id = sa.member_id WHERE sa.id = ? AND m.society_id = ? FOR UPDATE`,
        [record_id, actor.society_id],
      );
      if (!sa) throw notFound('Share account not found');
      memberId = sa.member_id;
      accountNumber = sa.account_number;
      recordRef = sa.account_number;
      const newCount = Number(changes.shares_count ?? sa.shares_count);
      const newVal = money(changes.share_value ?? sa.share_value);
      if (!Number.isSafeInteger(newCount) || newCount < 0 || !Number.isFinite(newVal) || newVal <= 0) throw badRequest('Invalid share quantity or face value.');
      const newTotal = money(newCount * newVal);
      const oldTotal = money(sa.total_amount);
      if (newCount === Number(sa.shares_count) && newVal === money(sa.share_value) && (!changes.status || changes.status === sa.status)) {
        throw badRequest('No change to share allocation.');
      }
      differenceAmount = money(newTotal - oldTotal);
      originalValues = { shares_count: sa.shares_count, share_value: Number(sa.share_value), total_amount: oldTotal };
      correctedValues = { shares_count: newCount, share_value: newVal, total_amount: newTotal };

      if (differenceAmount !== 0) {
        const mode = changes.payment_mode || 'cash';
        const modeCode = cashOrBankCode(mode);
        if (differenceAmount < 0) {
          await assertSufficientLiquidBalance(tx, actor.society_id, mode, Math.abs(differenceAmount));
        }
        const lines = differenceAmount > 0
          ? [{ code: modeCode, debit: differenceAmount, credit: 0 }, { code: '3000', debit: 0, credit: differenceAmount, member_id: sa.member_id }]
          : [{ code: '3000', debit: Math.abs(differenceAmount), credit: 0, member_id: sa.member_id }, { code: modeCode, debit: 0, credit: Math.abs(differenceAmount) }];
        const jeId = await postJournal(tx, actor.id, {
          societyId: actor.society_id,
          entryDate: effective_date,
          module: 'share_capital',
          referenceId: correctionNumber,
          narration: `Share capital correction ${sa.account_number} (${correctionNumber}): ${reason}`,
          lines,
        });
        adjustmentJournalId = jeId;
        financialImpact = { lines, revised_total: newTotal, effective_date };
      }
      await tx.execute(
        `UPDATE share_accounts SET shares_count = ?, share_value = ?, total_amount = ?, status = ? WHERE id = ?`,
        [newCount, newVal, newTotal, changes.status || sa.status, sa.id],
      );
      break;
    }

    case 'savings_balance_adjust': {
      const sa = await tx.queryOne(
        `SELECT sa.* FROM savings_accounts sa JOIN members m ON m.id = sa.member_id WHERE sa.id = ? AND m.society_id = ? FOR UPDATE`,
        [record_id, actor.society_id],
      );
      if (!sa) throw notFound('Savings account not found');
      memberId = sa.member_id;
      accountNumber = sa.account_number;
      recordRef = sa.account_number;
      const adjAmount = money(Math.abs(Number(changes.adjustment_amount || 0)));
      if (adjAmount <= 0) throw badRequest('Adjustment amount must be greater than zero.');
      const isCredit = changes.direction !== 'debit';
      const oldBal = money(sa.balance);
      const newBal = money(isCredit ? oldBal + adjAmount : oldBal - adjAmount);
      if (newBal < 0) throw badRequest('Insufficient savings balance for debit adjustment.');
      const mode = changes.payment_mode || 'cash';
      if (!isCredit && (mode === 'cash' || mode === 'bank')) {
        await assertSufficientLiquidBalance(tx, actor.society_id, mode, adjAmount);
      }
      const modeCode = cashOrBankCode(mode);
      const lines = isCredit
        ? [{ code: modeCode, debit: adjAmount, credit: 0 }, { code: '2000', debit: 0, credit: adjAmount, member_id: sa.member_id }]
        : [{ code: '2000', debit: adjAmount, credit: 0, member_id: sa.member_id }, { code: modeCode, debit: 0, credit: adjAmount }];
      const jeId = await postJournal(tx, actor.id, {
        societyId: actor.society_id,
        entryDate: effective_date,
        module: 'savings',
        referenceId: correctionNumber,
        narration: `Savings adjustment ${sa.account_number} (${correctionNumber}): ${reason}`,
        lines,
      });
      adjustmentJournalId = jeId;
      const txnNum = await nextSeriesNumber(tx, actor.society_id, 'savings_txn');
      await tx.execute(
        `INSERT INTO savings_transactions (id, society_id, savings_account_id, member_id, txn_number, receipt_number, txn_type, amount, balance_after, payment_mode, txn_date, narration, journal_entry_id, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [newId(), actor.society_id, sa.id, sa.member_id, txnNum, correctionNumber, isCredit ? 'adjustment_credit' : 'adjustment_debit', adjAmount, newBal, mode, effective_date, `Accounting Adjustment (${correctionNumber}): ${reason}`, jeId, actor.id],
      );
      await tx.execute(`UPDATE savings_accounts SET balance = ? WHERE id = ?`, [newBal, sa.id]);
      differenceAmount = isCredit ? adjAmount : -adjAmount;
      originalValues = { balance: oldBal };
      correctedValues = { balance: newBal, direction: isCredit ? 'credit' : 'debit', adjustment_amount: adjAmount };
      financialImpact = { lines, revised_balance: newBal };
      break;
    }

    case 'deposit_principal_adjust':
    case 'deposit_terms_adjust':
    case 'deposit_txn_adjust': {
      const da = await tx.queryOne(`SELECT * FROM deposit_accounts WHERE id = ? AND society_id = ? FOR UPDATE`, [record_id, actor.society_id]);
      if (!da) throw notFound('Deposit account not found');
      memberId = da.member_id;
      accountNumber = da.account_number;
      recordRef = da.account_number;

      if (action_type === 'deposit_principal_adjust') {
        const currentPrincipal = money(da.balance);
        const correctedPrincipal = money(changes.corrected_principal ?? currentPrincipal);
        if (!Number.isFinite(correctedPrincipal) || correctedPrincipal < 0) throw badRequest('Corrected principal cannot be negative.');
        const nextRate = Number(changes.interest_rate ?? da.interest_rate);
        const nextTenure = Number(changes.tenure_months ?? da.tenure_months ?? 12);
        const diff = money(correctedPrincipal - currentPrincipal);
        if (diff === 0 && nextRate === Number(da.interest_rate) && nextTenure === Number(da.tenure_months)) {
          throw badRequest('No change detected. Enter a different principal amount.');
        }
        const origMaturity = money(da.maturity_amount ?? 0);
        const newMaturity = computeDepositMaturity({
          depositType: da.deposit_type,
          principal: correctedPrincipal,
          installmentAmount: da.installment_amount,
          rate: nextRate,
          tenureMonths: nextTenure,
        });
        const mode = changes.payment_mode || 'cash';
        const liabilityCode = depositLiabilityCode(da.deposit_type);
        const modeCode = cashOrBankCode(mode);
        let lines = [];
        const openings = await tx.query(
          `SELECT * FROM deposit_transactions
            WHERE deposit_account_id = ? AND is_reversed = 0 AND consolidated_into_txn_id IS NULL
              AND txn_type = 'opening' AND society_id = ? AND member_id = ?
            LIMIT 2 FOR UPDATE`,
          [da.id, actor.society_id, da.member_id],
        );
        const origTxn = openings[0];
        if (diff !== 0) {
          if (openings.length !== 1 || !origTxn.journal_entry_id || money(Number(origTxn.amount) + diff) <= 0) {
            throw badRequest('Select a specific posted receipt. A unique positive opening is required.');
          }
          if (cashOrBankCode(origTxn.payment_mode) !== modeCode) {
            throw badRequest('Change the payment account through the original receipt edit.');
          }
          await assertPeriodUnlocked(tx, actor.society_id, dateOnly(origTxn.txn_date));
        }
        if (origTxn) {
          originalJournalId = origTxn.journal_entry_id;
          recordRef = origTxn.receipt_number || da.account_number;
        }
        if (diff !== 0) {
          if (diff < 0 && (mode === 'cash' || mode === 'bank')) {
            await assertSufficientLiquidBalance(tx, actor.society_id, mode, Math.abs(diff));
          }
          lines = diff > 0
            ? [{ code: modeCode, debit: diff, credit: 0 }, { code: liabilityCode, debit: 0, credit: diff, member_id: da.member_id }]
            : [{ code: liabilityCode, debit: Math.abs(diff), credit: 0, member_id: da.member_id }, { code: modeCode, debit: 0, credit: Math.abs(diff) }];
          const jeId = await postJournal(tx, actor.id, {
            societyId: actor.society_id,
            entryDate: effective_date,
            module: 'deposits',
            referenceId: correctionNumber,
            narration: `Internal principal adjustment for ${da.account_number} (${origTxn?.receipt_number || da.account_number} / ${correctionNumber}): ${reason}`,
            lines,
          });
          adjustmentJournalId = jeId;
          if (origTxn) {
            const newTxnAmount = money(Number(origTxn.amount) + diff);
            await tx.execute(
              `UPDATE deposit_transactions
                  SET amount = ?, is_revised = 1, revision_count = revision_count + 1, last_correction_ref = ?
                WHERE id = ?`,
              [newTxnAmount, correctionNumber, origTxn.id],
            );
            const recalculated = await recalculateAccountPassbook(tx, 'deposit', da.id);
            if (recalculated !== correctedPrincipal) throw badRequest('Deposit balance does not match the passbook.');
          }
        }
        const nextMaturityDate = addMonths(dateOnly(da.opened_date), nextTenure);
        await tx.execute(
          `UPDATE deposit_accounts SET principal_amount = ?, balance = ?, interest_rate = ?, tenure_months = ?, maturity_date = ?, maturity_amount = ? WHERE id = ?`,
          [correctedPrincipal, correctedPrincipal, nextRate, nextTenure, nextMaturityDate, newMaturity, da.id],
        );
        differenceAmount = diff;
        originalValues = {
          receipt: origTxn ? { id: origTxn.id, number: origTxn.receipt_number, amount: origTxn.amount, txn_number: origTxn.txn_number, txn_date: origTxn.txn_date, payment_mode: origTxn.payment_mode } : null,
          principal_amount: Number(da.principal_amount),
          balance: currentPrincipal,
          interest_rate: Number(da.interest_rate),
          tenure_months: da.tenure_months,
          maturity_amount: origMaturity,
        };
        correctedValues = {
          receipt: origTxn ? { ...originalValues.receipt, amount: money(Number(origTxn.amount) + diff) } : null,
          principal_amount: correctedPrincipal,
          balance: correctedPrincipal,
          interest_rate: nextRate,
          tenure_months: nextTenure,
          maturity_amount: newMaturity,
          payment_mode: mode,
        };
        financialImpact = {
          lines,
          original_maturity_amount: origMaturity,
          recalculated_maturity_amount: newMaturity,
          revised_balance: correctedPrincipal,
        };
      } else if (action_type === 'deposit_terms_adjust') {
        const validPrincipal = money(da.balance);
        const nextInst = money(changes.installment_amount ?? da.installment_amount ?? 0);
        const nextRate = Number(changes.interest_rate ?? da.interest_rate);
        const nextTenure = Number(changes.tenure_months ?? da.tenure_months ?? 12);
        const nextOpened = changes.opened_date ? dateOnly(changes.opened_date) : dateOnly(da.opened_date);
        if (nextOpened !== dateOnly(da.opened_date)) {
          await assertPeriodUnlocked(tx, actor.society_id, dateOnly(da.opened_date));
          await assertPeriodUnlocked(tx, actor.society_id, nextOpened);
        }
        const nextMaturity = changes.maturity_date ? dateOnly(changes.maturity_date) : addMonths(nextOpened, nextTenure);
        const nextMatAmount = computeDepositMaturity({
          depositType: da.deposit_type,
          principal: validPrincipal,
          installmentAmount: nextInst,
          rate: nextRate,
          tenureMonths: nextTenure,
        });
        originalValues = {
          interest_rate: Number(da.interest_rate),
          tenure_months: da.tenure_months,
          opened_date: dateOnly(da.opened_date),
          maturity_date: dateOnly(da.maturity_date),
          maturity_amount: Number(da.maturity_amount),
          nominee_name: da.nominee_name,
        };
        correctedValues = {
          principal_amount: validPrincipal,
          interest_rate: nextRate,
          tenure_months: nextTenure,
          opened_date: nextOpened,
          maturity_date: nextMaturity,
          maturity_amount: nextMatAmount,
          nominee_name: changes.nominee_name ?? da.nominee_name,
        };
        await tx.execute(
          `UPDATE deposit_accounts SET principal_amount = ?, interest_rate = ?, tenure_months = ?, opened_date = ?, maturity_date = ?, maturity_amount = ?, nominee_name = ? WHERE id = ?`,
          [validPrincipal, nextRate, nextTenure, nextOpened, nextMaturity, nextMatAmount, correctedValues.nominee_name ?? null, da.id],
        );
      } else {
        const adjAmount = money(Math.abs(Number(changes.adjustment_amount || 0)));
        if (adjAmount <= 0) throw badRequest('Adjustment amount must be greater than zero.');
        const isCredit = changes.direction !== 'debit';
        const oldBal = money(da.balance);
        const newBal = money(isCredit ? oldBal + adjAmount : oldBal - adjAmount);
        if (newBal < 0) throw badRequest('Insufficient deposit balance for debit adjustment.');
        const mode = changes.payment_mode || 'cash';
        if (!isCredit && (mode === 'cash' || mode === 'bank')) {
          await assertSufficientLiquidBalance(tx, actor.society_id, mode, adjAmount);
        }
        const liabilityCode = depositLiabilityCode(da.deposit_type);
        const modeCode = cashOrBankCode(mode);
        const lines = isCredit
          ? [{ code: modeCode, debit: adjAmount, credit: 0 }, { code: liabilityCode, debit: 0, credit: adjAmount, member_id: da.member_id }]
          : [{ code: liabilityCode, debit: adjAmount, credit: 0, member_id: da.member_id }, { code: modeCode, debit: 0, credit: adjAmount }];
        const jeId = await postJournal(tx, actor.id, {
          societyId: actor.society_id,
          entryDate: effective_date,
          module: 'deposits',
          referenceId: correctionNumber,
          narration: `Deposit adjustment ${da.account_number} (${correctionNumber}): ${reason}`,
          lines,
        });
        adjustmentJournalId = jeId;
        const txnNum = await nextSeriesNumber(tx, actor.society_id, 'deposit_txn');
        await tx.execute(
          `INSERT INTO deposit_transactions (id, society_id, deposit_account_id, member_id, txn_number, receipt_number, txn_type, amount, balance_after, payment_mode, txn_date, narration, journal_entry_id, created_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [newId(), actor.society_id, da.id, da.member_id, txnNum, correctionNumber, isCredit ? 'adjustment_credit' : 'adjustment_debit', adjAmount, newBal, mode, effective_date, `Accounting Adjustment (${correctionNumber}): ${reason}`, jeId, actor.id],
        );
        const newMat = computeDepositMaturity({
          depositType: da.deposit_type,
          principal: newBal,
          installmentAmount: da.installment_amount,
          rate: da.interest_rate,
          tenureMonths: da.tenure_months,
        });
        await tx.execute(`UPDATE deposit_accounts SET principal_amount = ?, balance = ?, maturity_amount = ? WHERE id = ?`, [newBal, newBal, newMat, da.id]);
        differenceAmount = isCredit ? adjAmount : -adjAmount;
        originalValues = { balance: oldBal };
        correctedValues = { balance: newBal, adjustment_amount: adjAmount, direction: isCredit ? 'credit' : 'debit', maturity_amount: newMat };
        financialImpact = { lines, revised_balance: newBal, recalculated_maturity_amount: newMat };
      }
      break;
    }

    case 'loan_terms_adjust': {
      const la = await tx.queryOne(`SELECT * FROM loan_applications WHERE id = ? AND society_id = ? FOR UPDATE`, [record_id, actor.society_id]);
      if (!la) throw notFound('Loan not found');
      memberId = la.member_id;
      accountNumber = la.application_number;
      recordRef = la.application_number;
      const allowed = ['interest_rate', 'interest_method', 'repayment_frequency', 'tenure_months', 'tenure_days', 'first_due_date', 'maturity_date', 'processing_fee_amount', 'late_penalty_rate'];
      const sets = [];
      const vals = [];
      for (const f of allowed) {
        if (changes[f] !== undefined) {
          originalValues[f] = la[f];
          sets.push(`${f} = ?`);
          vals.push(changes[f] === '' ? null : changes[f]);
        }
      }
      if (!sets.length) throw badRequest('No editable loan parameters supplied.');
      await tx.execute(`UPDATE loan_applications SET ${sets.join(', ')} WHERE id = ?`, [...vals, la.id]);
      break;
    }

    case 'fund_transfer_reverse': {
      if (module !== 'fund_transfer') throw badRequest('Expected a fund transfer record');
      const ft = await tx.queryOne(
        'SELECT * FROM fund_transfers WHERE id = ? AND society_id = ? FOR UPDATE',
        [record_id, actor.society_id],
      );
      if (!ft) throw notFound('Fund transfer not found');
      const reversed = await reverseFundTransfer(tx, actor, {
        transferId: ft.id, reason, ip, date: effective_date,
      });
      memberId = ft.sender_member_id;
      accountNumber = ft.reference_number;
      recordRef = ft.reference_number;
      originalJournalId = ft.journal_entry_id;
      adjustmentJournalId = reversed.reversal_journal_id;
      differenceAmount = money(ft.total_debit);
      originalValues = { status: ft.status, amount: money(ft.amount), fee_amount: money(ft.fee_amount) };
      correctedValues = { status: reversed.status };
      const lines = await tx.query(
        'SELECT h.code, l.debit, l.credit, l.member_id FROM journal_lines l JOIN account_heads h ON h.id = l.account_id WHERE l.entry_id = ?',
        [adjustmentJournalId],
      );
      financialImpact = { lines, refunded_to_sender: differenceAmount, debited_from_receiver: money(ft.amount) };
      break;
    }

    case 'journal_adjustment': {
      const original = await tx.queryOne(
        'SELECT id, voucher_number FROM journal_entries WHERE id=? AND society_id=? FOR UPDATE',
        [record_id, actor.society_id],
      );
      if (!original) throw notFound('Journal entry not found');
      originalJournalId = original.id;
      const drCode = String(changes.debit_code || '');
      const crCode = String(changes.credit_code || '');
      const amt = money(Math.abs(Number(changes.amount || 0)));
      if (!drCode || !crCode || amt <= 0) throw badRequest('Debit code, credit code, and positive amount are required.');
      recordRef = original.voucher_number;
      const lines = [
        { code: drCode, debit: amt, credit: 0, narration: reason },
        { code: crCode, debit: 0, credit: amt, narration: reason },
      ];
      const jeId = await postJournal(tx, actor.id, {
        societyId: actor.society_id,
        entryDate: effective_date,
        module: 'accounting',
        referenceId: correctionNumber,
        narration: `Super Admin adjustment (${correctionNumber}): ${reason}`,
        lines,
      });
      adjustmentJournalId = jeId;
      differenceAmount = amt;
      financialImpact = { lines, journal_id: jeId };
      break;
    }

    case 'journal_reverse': {
      const je = await tx.queryOne(`SELECT * FROM journal_entries WHERE id = ? AND society_id = ? FOR UPDATE`, [record_id, actor.society_id]);
      if (!je) throw notFound('Journal entry not found');
      if (!['manual', 'accounting'].includes(je.module)) {
        throw badRequest('Use the original transaction to reverse a product journal and its member records together.');
      }
      originalJournalId = je.id;
      recordRef = je.voucher_number;
      const revId = await reverseJournal(tx, actor, je.id, effective_date, reason);
      adjustmentJournalId = revId;
      differenceAmount = money(je.amount);
      originalValues = { voucher_number: je.voucher_number, amount: Number(je.amount) };
      correctedValues = { reversal_journal_id: revId };
      break;
    }

    case 'product_config_edit': {
      const kind = changes.kind === 'deposit' ? 'deposit' : 'loan';
      const table = kind === 'deposit' ? 'deposit_products' : 'loan_products';
      const prod = await tx.queryOne(`SELECT * FROM ${table} WHERE id = ? AND society_id = ? FOR UPDATE`, [record_id, actor.society_id]);
      if (!prod) throw notFound('Product not found');
      recordRef = prod.code;
      const allowed = kind === 'deposit'
        ? ['name', 'interest_rate', 'min_amount', 'max_amount', 'min_tenure_months', 'max_tenure_months', 'premature_penalty_rate', 'is_active']
        : ['name', 'interest_rate', 'interest_method', 'max_amount', 'max_tenure_months', 'repayment_frequency', 'processing_fee_rate', 'late_penalty_rate', 'is_active'];
      const sets = [];
      const vals = [];
      for (const f of allowed) {
        if (changes[f] !== undefined) {
          originalValues[f] = prod[f];
          sets.push(`${f} = ?`);
          vals.push(changes[f] === '' ? null : changes[f]);
        }
      }
      if (!sets.length) throw badRequest('No product fields supplied.');
      await tx.execute(`UPDATE ${table} SET ${sets.join(', ')} WHERE id = ?`, [...vals, prod.id]);
      const verRow = await tx.queryOne(`SELECT COALESCE(MAX(version_number), 0) AS max_ver FROM configuration_versions WHERE society_id = ? AND entity_id = ?`, [actor.society_id, prod.id]);
      await tx.execute(
        `INSERT INTO configuration_versions (id, society_id, module, entity_id, entity_code, version_number, effective_date, previous_config, new_config, reason, changed_by)
         VALUES (?, ?, 'products', ?, ?, ?, ?, ?, ?, ?, ?)`,
        [newId(), actor.society_id, prod.id, prod.code, Number(verRow?.max_ver ?? 0) + 1, effective_date, toJson(originalValues), toJson(correctedValues), reason, actor.id],
      );
      break;
    }

    case 'account_head_edit': {
      const head = await tx.queryOne(`SELECT * FROM account_heads WHERE id = ? AND society_id = ? FOR UPDATE`, [record_id, actor.society_id]);
      if (!head) throw notFound('Account head not found');
      recordRef = head.code;
      if (head.is_system && changes.account_type && changes.account_type !== head.account_type) {
        throw badRequest('System account head classification cannot be changed.');
      }
      originalValues = { name: head.name, is_active: head.is_active };
      await tx.execute(
        `UPDATE account_heads SET name = ?, is_active = ? WHERE id = ?`,
        [changes.name || head.name, changes.is_active !== undefined ? (changes.is_active ? 1 : 0) : head.is_active, head.id],
      );
      break;
    }

    case 'period_reopen': {
      const lock = await tx.queryOne(`SELECT * FROM financial_period_locks WHERE id = ? AND society_id = ? FOR UPDATE`, [record_id, actor.society_id]);
      if (!lock) throw notFound('Period lock not found');
      recordRef = lock.lock_until_date;
      originalValues = { is_active: lock.is_active, lock_until_date: lock.lock_until_date };
      correctedValues = { is_active: 0 };
      await tx.execute(`UPDATE financial_period_locks SET is_active = 0 WHERE id = ?`, [lock.id]);
      break;
    }

    default:
      throw badRequest(`Unsupported correction action_type: ${action_type}`);
  }

  await tx.execute(
    `INSERT INTO correction_history (
       id, society_id, correction_number, idempotency_key, module, action_type, record_id, record_ref,
       member_id, account_number, original_values, corrected_values, difference_amount, financial_impact,
       reason, supporting_document, original_journal_id, adjustment_journal_id, super_admin_id, super_admin_name, ip_address, status
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'applied')`,
    [
      correctionId,
      actor.society_id,
      correctionNumber,
      idempotency_key,
      module,
      action_type,
      record_id,
      recordRef,
      memberId,
      accountNumber,
      toJson(originalValues),
      toJson(correctedValues),
      differenceAmount,
      toJson(financialImpact),
      reason,
      supporting_document ? toJson(supporting_document) : null,
      originalJournalId,
      adjustmentJournalId,
      actor.id,
      actor.full_name || actor.email || 'Super Admin',
      ip,
    ],
  );

  await writeAudit(tx, actor, {
    // audit_logs.action is VARCHAR(40). Keep full action names and existing short keys.
    action: action_type.length > 22 ? `correction.${action_type}` : `correction_centre.${action_type}`,
    module,
    recordId: correctionId,
    description: `${correctionNumber}: ${reason}`,
    oldValue: originalValues,
    newValue: correctedValues,
    ip,
  });

  return {
    id: correctionId,
    correction_number: correctionNumber,
    module,
    action_type,
    record_id,
    record_ref: recordRef,
    difference_amount: differenceAmount,
    original_journal_id: originalJournalId,
    adjustment_journal_id: adjustmentJournalId,
    status: 'applied',
  };
}

export async function listCorrectionHistory(societyId, filters = {}) {
  const where = ['ch.society_id = ?'];
  const params = [societyId];
  if (filters.module && filters.module !== 'all') {
    where.push('ch.module = ?');
    params.push(filters.module);
  }
  if (filters.action_type && filters.action_type !== 'all') {
    where.push('ch.action_type = ?');
    params.push(filters.action_type);
  }
  if (filters.status && filters.status !== 'all') {
    where.push('ch.status = ?');
    params.push(filters.status);
  }
  if (filters.from) {
    where.push('DATE(ch.created_at) >= ?');
    params.push(filters.from);
  }
  if (filters.to) {
    where.push('DATE(ch.created_at) <= ?');
    params.push(filters.to);
  }
  if (filters.search) {
    const like = `%${String(filters.search).trim()}%`;
    where.push(`(
      ch.correction_number LIKE ?
      OR ch.record_ref LIKE ?
      OR ch.account_number LIKE ?
      OR ch.reason LIKE ?
      OR ch.super_admin_name LIKE ?
      OR m.full_name LIKE ?
      OR m.member_number LIKE ?
    )`);
    params.push(like, like, like, like, like, like, like);
  }
  const rows = await query(
    `SELECT ch.*, m.full_name AS member_name, m.member_number,
            oje.voucher_number AS original_voucher,
            aje.voucher_number AS adjustment_voucher
       FROM correction_history ch
       LEFT JOIN members m ON m.id = ch.member_id AND m.society_id = ch.society_id
       LEFT JOIN journal_entries oje ON oje.id = ch.original_journal_id AND oje.society_id = ch.society_id
       LEFT JOIN journal_entries aje ON aje.id = ch.adjustment_journal_id AND aje.society_id = ch.society_id
      WHERE ${where.join(' AND ')}
      ORDER BY ch.created_at DESC, ch.id DESC`,
    params,
  );
  return rows.map((r) => ({
    ...r,
    original_values: parseJson(r.original_values),
    corrected_values: parseJson(r.corrected_values),
    financial_impact: parseJson(r.financial_impact),
  }));
}
