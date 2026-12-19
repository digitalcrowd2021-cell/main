import { pool, query, transaction } from '../src/db.js';
import { money } from '../src/lib/util.js';

const apply = process.argv.includes('--apply');

async function run() {
  const corrRows = await query(`
    SELECT dt.*, da.account_number, da.deposit_type
      FROM deposit_transactions dt
      JOIN deposit_accounts da ON da.id = dt.deposit_account_id
     WHERE dt.consolidated_into_txn_id IS NULL
       AND dt.is_reversed = 0
       AND (
         dt.txn_type IN ('principal_correction_credit', 'principal_correction_debit', 'adjustment_credit', 'adjustment_debit')
         OR dt.receipt_number LIKE 'COR-%'
         OR dt.narration LIKE 'Principal correction (%'
       )
     ORDER BY dt.created_at ASC
  `);

  const plan = [];
  const byAccount = new Map();
  for (const r of corrRows) {
    const list = byAccount.get(r.deposit_account_id) ?? [];
    list.push(r);
    byAccount.set(r.deposit_account_id, list);
  }

  for (const [accId, rows] of byAccount.entries()) {
    const orig = await query(
      `SELECT * FROM deposit_transactions
        WHERE deposit_account_id = ? AND is_reversed = 0 AND consolidated_into_txn_id IS NULL
          AND txn_type IN ('opening', 'deposit', 'collection', 'installment')
          AND (receipt_number IS NULL OR receipt_number NOT LIKE 'COR-%')
          AND (narration IS NULL OR narration NOT LIKE 'Principal correction (%')
        ORDER BY txn_date ASC, created_at ASC LIMIT 1`,
      [accId],
    );
    const target = orig[0];
    if (!target) continue;

    let delta = 0;
    let lastCor = target.last_correction_ref;
    for (const c of rows) {
      const isDeb = c.txn_type.endsWith('_debit') || c.txn_type === 'refund';
      delta = money(isDeb ? delta - Number(c.amount) : delta + Number(c.amount));
      if (c.receipt_number?.startsWith('COR-')) lastCor = c.receipt_number;
    }
    plan.push({
      account_number: target.account_number || rows[0].account_number,
      original_txn_id: target.id,
      original_receipt: target.receipt_number,
      original_amount: Number(target.amount),
      consolidated_amount: money(Number(target.amount) + delta),
      rows_to_consolidate: rows.map((r) => ({ id: r.id, txn_number: r.txn_number, receipt_number: r.receipt_number, amount: Number(r.amount) })),
      last_correction_ref: lastCor,
    });
  }

  console.log(JSON.stringify({ mode: apply ? 'APPLY' : 'DRY_RUN', plan }, null, 2));

  if (!apply || plan.length === 0) {
    await pool.end();
    return;
  }

  await transaction(async (tx) => {
    for (const p of plan) {
      for (const c of p.rows_to_consolidate) {
        await tx.execute(
          `UPDATE deposit_transactions SET consolidated_into_txn_id = ? WHERE id = ?`,
          [p.original_txn_id, c.id],
        );
      }
      await tx.execute(
        `UPDATE deposit_transactions
            SET amount = ?, balance_after = ?, is_revised = 1,
                revision_count = revision_count + ?, last_correction_ref = COALESCE(?, last_correction_ref)
          WHERE id = ?`,
        [p.consolidated_amount, p.consolidated_amount, p.rows_to_consolidate.length, p.last_correction_ref, p.original_txn_id],
      );
    }
  });

  console.log('CONSOLIDATED_OK:', plan.length);
  await pool.end();
}

run().catch(async (err) => {
  console.error(err);
  await pool.end();
  process.exit(1);
});
