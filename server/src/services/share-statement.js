import { query } from '../db.js';
import { parseJson } from '../lib/util.js';

// Corrections already changed the account and journal. Project them once, without posting again.
export async function shareStatement(actor, { memberId, from, to }) {
  const scope = ['m.society_id = ?'];
  const params = [actor.society_id];
  if (actor.branch_id) {
    scope.push('m.branch_id = ?');
    params.push(actor.branch_id);
  }
  if (memberId) {
    scope.push('m.id = ?');
    params.push(memberId);
  }
  const dateFilter = column => (from ? ` AND ${column} >= ?` : '') + (to ? ` AND ${column} <= ?` : '');
  if (from) params.push(from);
  if (to) params.push(to);
  const where = scope.join(' AND ');
  const rows = await query(
    `SELECT st.*, m.member_number, m.full_name FROM share_transactions st
       JOIN members m ON m.id=st.member_id AND m.society_id=st.society_id
      WHERE ${where} AND st.consolidated_into_txn_id IS NULL ${dateFilter('st.txn_date')}`, params);
  const date = 'COALESCE(j.entry_date, DATE(ch.created_at))';
  const adjustments = await query(
    `SELECT ch.id, ch.record_id, ch.member_id, ch.original_values, ch.corrected_values,
            ch.difference_amount, ch.correction_number, ch.created_at, m.member_number, m.full_name,
            j.id AS journal_entry_id, ${date} AS txn_date
       FROM correction_history ch
       JOIN members m ON m.id=ch.member_id AND m.society_id=ch.society_id
       JOIN share_accounts sa ON sa.id=ch.record_id AND sa.member_id=m.id
       LEFT JOIN journal_entries j ON j.society_id=ch.society_id
        AND j.id=COALESCE(ch.adjustment_journal_id, (
          SELECT IF(COUNT(*)=1, MIN(e.id), NULL) FROM journal_entries e
           WHERE e.society_id=ch.society_id AND e.reference_id=ch.correction_number
             AND e.module='share_capital' AND e.is_reversal=0))
      WHERE ${where} AND ch.action_type='share_allocation_adjust' AND ch.status='applied'
        AND NOT EXISTS (SELECT 1 FROM share_transactions st WHERE st.society_id=ch.society_id
          AND st.member_id=m.id AND (st.journal_entry_id=j.id OR st.txn_number=ch.correction_number))
        ${dateFilter(date)}`, params);
  for (const a of adjustments) {
    const before = parseJson(a.original_values);
    const after = parseJson(a.corrected_values);
    rows.push({
      id: a.id, member_id: a.member_id, share_account_id: a.record_id, is_adjustment: true,
      txn_number: a.correction_number, receipt_number: null, journal_entry_id: a.journal_entry_id,
      txn_date: a.txn_date, created_at: a.created_at, payment_mode: '—',
      txn_type: Number(a.difference_amount) < 0 ? 'adjustment_debit' : 'adjustment_credit',
      amount: Math.abs(Number(a.difference_amount)), share_value: Number(after.share_value),
      shares_count: Math.abs(after.shares_count - before.shares_count), balance_shares: Number(after.shares_count),
      member_number: a.member_number, full_name: a.full_name,
    });
  }
  return rows.sort((a, b) => a.txn_date.localeCompare(b.txn_date) || a.created_at - b.created_at || a.id.localeCompare(b.id))
    .map(({ member_number, full_name, ...row }) => ({ ...row, members: { member_number, full_name } }));
}
