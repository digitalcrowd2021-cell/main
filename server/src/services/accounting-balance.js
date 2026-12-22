import { badRequest } from '../lib/http.js';
import { money } from '../lib/util.js';
import { query, queryOne } from '../db.js';

/**
 * Centralized Accounting Balance Service
 *
 * Single source of truth for Cash in Hand (1000) and Bank Account (1010)
 * ledger balances across Expense Management, Accounting Wallet, Cash/Bank Books,
 * and Dashboards.
 *
 * All balances are computed as SUM(debit) - SUM(credit) from posted journal_lines
 * for the society's Cash / Bank account heads. Reversals are posted as balanced
 * contra entries (is_reversal = 1) so net ledger balances remain exact.
 */

export async function getLiquidAccountHeads(db, societyId, { lock = false } = {}) {
  const execOne = db?.queryOne ? db.queryOne.bind(db) : queryOne;
  const lockClause = lock ? ' FOR UPDATE' : '';

  const cashHead = await execOne(
    `SELECT id, code, name
       FROM account_heads
      WHERE society_id = ? AND (code = '1000' OR is_cash = 1) AND is_active = 1
      ORDER BY (code = '1000') DESC, created_at ASC
      LIMIT 1${lockClause}`,
    [societyId],
  );

  const bankHead = await execOne(
    `SELECT id, code, name
       FROM account_heads
      WHERE society_id = ? AND (code = '1010' OR is_bank = 1) AND is_active = 1
      ORDER BY (code = '1010') DESC, created_at ASC
      LIMIT 1${lockClause}`,
    [societyId],
  );

  return { cashHead, bankHead };
}

export async function getLiquidBalances(db, societyId, { lock = false } = {}) {
  const exec = db?.query ? db.query.bind(db) : query;
  const { cashHead, bankHead } = await getLiquidAccountHeads(db, societyId, { lock });

  const sumForType = async (isCashFlag, canonicalCode) => {
    const rows = await exec(
      `SELECT COALESCE(SUM(CASE WHEN je.id IS NOT NULL THEN (jl.debit - jl.credit) ELSE 0 END), 0) AS balance
         FROM account_heads ah
         LEFT JOIN journal_lines jl ON jl.account_id = ah.id
         LEFT JOIN journal_entries je ON je.id = jl.entry_id
               AND je.society_id = ah.society_id
               AND je.is_reversal = 0
               AND je.module <> 'fund_transfer'
               AND NOT EXISTS (SELECT 1 FROM journal_entries rev WHERE rev.reversal_of = je.id)
        WHERE ah.society_id = ?
          AND (ah.code = ? OR ${isCashFlag} = 1)`,
      [societyId, canonicalCode],
    );
    return money(rows?.[0]?.balance ?? 0);
  };

  const [cash, bank] = await Promise.all([
    sumForType('ah.is_cash', '1000'),
    sumForType('ah.is_bank', '1010'),
  ]);

  return {
    cash,
    bank,
    total: money(cash + bank),
    cashHead,
    bankHead,
  };
}

/**
 * Atomically locks the selected liquid account head row (FOR UPDATE) inside a
 * database transaction and verifies sufficient available ledger balance before
 * allowing an outflow (e.g., expense or withdrawal).
 */
export async function assertSufficientLiquidBalance(tx, societyId, paymentMode, requiredAmount) {
  const amount = money(requiredAmount);
  const mode = paymentMode === 'bank' ? 'bank' : 'cash';
  const { cash, bank, cashHead, bankHead } = await getLiquidBalances(tx, societyId, { lock: true });

  if (mode === 'cash') {
    if (!cashHead) throw badRequest('Cash in Hand account head (1000) not configured');
    if (cash < amount) {
      throw badRequest(
        `Insufficient cash in hand. Available ₹${cash.toFixed(2)}, required ₹${amount.toFixed(2)}. Entry blocked.`,
      );
    }
    return { head: cashHead, available: cash };
  }

  if (!bankHead) throw badRequest('Bank Account head (1010) not configured');
  if (bank < amount) {
    throw badRequest(
      `Insufficient bank balance. Available ₹${bank.toFixed(2)}, required ₹${amount.toFixed(2)}. Entry blocked.`,
    );
  }
  return { head: bankHead, available: bank };
}
