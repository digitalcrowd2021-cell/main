import { query, transaction } from '../db.js';
import { money } from '../lib/util.js';
import { badRequest } from '../lib/http.js';

function checkRange(from, to) {
  if (from > to || [from, to].some(value => {
    const date = new Date(value + 'T00:00:00Z');
    return !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value;
  })) throw badRequest('Select a valid reporting period');
}

// Original and reversing entries each affect their own posting date.
export async function trialBalance(societyId, { from, to }) {
  checkRange(from, to);
  const heads = await query(
    `SELECT h.id, h.code, h.name, h.account_type,
            SUM(IF(e.entry_date < ?, l.debit-l.credit, 0)) AS opening,
            SUM(IF(e.entry_date >= ?, l.debit, 0)) AS debit,
            SUM(IF(e.entry_date >= ?, l.credit, 0)) AS credit
       FROM account_heads h
       JOIN journal_lines l ON l.account_id=h.id
       JOIN journal_entries e ON e.id=l.entry_id AND e.society_id=h.society_id
      WHERE h.society_id=? AND e.entry_date <= ?
      GROUP BY h.id, h.code, h.name, h.account_type ORDER BY h.code`,
    [from, from, from, societyId, to],
  );
  const totals = { opening_debit: 0, opening_credit: 0, period_debit: 0, period_credit: 0, closing_debit: 0, closing_credit: 0 };
  const rows = [];
  for (const { opening, debit, credit, ...head } of heads) {
    const net = money(opening);
    const dr = money(debit);
    const cr = money(credit);
    if (!net && !dr && !cr) continue;
    const close = money(net + dr - cr);
    const row = {
      ...head, opening_debit: Math.max(net, 0), opening_credit: Math.max(-net, 0),
      period_debit: dr, period_credit: cr, closing_debit: Math.max(close, 0), closing_credit: Math.max(-close, 0),
    };
    for (const key of Object.keys(totals)) totals[key] = money(totals[key] + row[key]);
    rows.push(row);
  }
  return { from, to, rows, totals };
}

export async function cashBankBook(societyId, { book, from, to, accountId }) {
  checkRange(from, to);
  const cash = book === 'cash';
  const { heads, lines, openingBalance = 0 } = await transaction(async tx => {
    const heads = await tx.query(
      `SELECT id, code, name FROM account_heads
        WHERE society_id = ? AND (${cash ? 'is_cash' : 'is_bank'} = 1 OR code = ?) ORDER BY code`,
      [societyId, cash ? '1000' : '1010'],
    );
    if (!heads.length) return { heads, lines: [] };
    const ids = heads.filter(h => !accountId || h.id === accountId).map(h => h.id);
    if (!ids.length) throw badRequest('Select an account in this book.');
    const scope = 'e.society_id = ? AND l.account_id IN (' + ids.map(() => '?').join(',') + ')';
    const opening = await tx.queryOne(
      `SELECT COALESCE(SUM(l.debit-l.credit),0) AS net FROM journal_lines l
         JOIN journal_entries e ON e.id=l.entry_id WHERE ${scope} AND e.entry_date < ?`,
      [societyId, ...ids, from],
    );
    const lines = await tx.query(
      `SELECT l.id, l.account_id, l.entry_id, l.debit, l.credit, COALESCE(NULLIF(l.narration,''), e.narration) AS narration,
              e.voucher_number, e.entry_date, e.module, e.reference_id
         FROM journal_lines l JOIN journal_entries e ON e.id=l.entry_id
        WHERE ${scope} AND e.entry_date BETWEEN ? AND ?
        ORDER BY e.entry_date, e.created_at, e.id, l.id`,
      [societyId, ...ids, from, to],
    );
    return { heads, lines, openingBalance: money(opening.net) };
  });
  const byId = new Map(heads.map(h => [h.id, h]));
  let totalReceipts = 0;
  let totalPayments = 0;
  let balance = openingBalance;
  const rows = lines.map(l => {
    const receipt = money(l.debit);
    const payment = money(l.credit);
    totalReceipts = money(totalReceipts + receipt);
    totalPayments = money(totalPayments + payment);
    balance = money(balance + receipt - payment);
    return {
      id: l.id, entry_id: l.entry_id, account: byId.get(l.account_id), date: l.entry_date,
      voucher_number: l.voucher_number, module: l.module, reference_id: l.reference_id,
      narration: l.narration, receipt, payment, balance,
    };
  });
  return { heads, head: accountId ? byId.get(accountId) : heads.length === 1 ? heads[0] : null, openingBalance, closingBalance: balance, totalReceipts, totalPayments, rows };
}
