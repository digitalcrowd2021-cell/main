import { addMonths, parseJson } from '../lib/util.js';

// Use the same criteria for progress and reminders, independent of statement paging.
export const installmentCount = `(
  SELECT COUNT(*) FROM deposit_transactions dt
   WHERE dt.deposit_account_id=da.id AND dt.member_id=da.member_id AND dt.society_id=da.society_id
     AND dt.txn_type='installment' AND dt.amount>0 AND dt.is_reversed=0
     AND dt.reversal_of IS NULL AND dt.consolidated_into_txn_id IS NULL
)`;

export function depositProgress(account, asOf) {
  const { payment_count, ...details } = account;
  const result = { ...details, installments_paid: null, installments_total: null, next_installment_date: null };
  if (account.deposit_type !== 'recurring') return result;
  const paid = Number(payment_count || 0);
  result.installments_paid = paid;
  const opened = account.opened_date;
  const end = account.maturity_date;
  const frequency = account.installment_frequency || 'monthly';
  let due;
  if (frequency === 'monthly') {
    result.installments_total = Number(account.tenure_months) || null;
    due = addMonths(opened, paid + 1);
  } else if (frequency === 'daily' || frequency === 'weekly') {
    const step = (frequency === 'weekly' ? 7 : 1) * 86400000;
    const start = Date.parse(opened);
    if (end) result.installments_total = Math.max(0, Math.floor((Date.parse(end) - start) / step));
    due = new Date(start + step * (paid + 1)).toISOString().slice(0, 10);
  }
  if (account.status === 'active' && due && (!end || (due <= end && asOf <= end))
      && (result.installments_total === null || paid < result.installments_total)) {
    result.next_installment_date = due;
  }
  return result;
}

export function isCollectionDay(day, settings) {
  const working = parseJson(settings.working_days) ?? [];
  const holidays = parseJson(settings.holidays) ?? [];
  const weekday = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][new Date(day).getUTCDay()];
  return (!working.length || working.includes(weekday))
    && !holidays.some(h => (typeof h === 'string' ? h : h?.date) === day);
}
