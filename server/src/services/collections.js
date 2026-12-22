import { badRequest } from '../lib/http.js';
import { money, newId, orNull, today } from '../lib/util.js';
import { nextSeriesNumber, writeAudit } from './core.js';

/** collection_expected_totals(): expected cash/bank/transfer for a collection date. */
export async function collectionExpectedTotals(db, societyId, date) {
  const rows = await db.query(
    `SELECT payment_mode, amount FROM savings_transactions
       WHERE society_id = ? AND txn_date = ? AND is_reversed = 0 AND consolidated_into_txn_id IS NULL
         AND txn_type IN ('deposit','interest') AND payment_mode <> 'transfer'
     UNION ALL
     SELECT payment_mode, amount FROM deposit_transactions
       WHERE society_id = ? AND txn_date = ? AND is_reversed = 0 AND consolidated_into_txn_id IS NULL
         AND txn_type IN ('opening','collection','installment','deposit')
     UNION ALL
     SELECT payment_mode, amount FROM loan_repayments
       WHERE society_id = ? AND txn_date = ? AND is_reversed = 0 AND consolidated_into_txn_id IS NULL
     UNION ALL
     SELECT payment_mode, amount FROM share_transactions
       WHERE society_id = ? AND txn_date = ? AND is_reversed = 0 AND txn_type = 'purchase' AND payment_mode IN ('cash', 'bank')`,
    [societyId, date, societyId, date, societyId, date, societyId, date],
  );

  const sumBy = (mode) => money(rows.filter((r) => r.payment_mode === mode).reduce((a, r) => a + Number(r.amount), 0));
  const total = money(rows.filter((r) => r.payment_mode !== 'adjustment').reduce((a, r) => a + Number(r.amount), 0));

  return {
    cash: sumBy('cash'),
    bank: sumBy('bank'),
    transfer: sumBy('transfer'),
    adjustment: sumBy('adjustment'),
    total,
    count: rows.length,
  };
}

/** save_collection_reconciliation(): create or update the day's batch with counted vs expected. */
export async function saveCollectionReconciliation(tx, actor, payload, ip) {
  const societyId = payload.society_id;
  const date = payload.collection_date || today();
  const status = payload.status || 'saved';
  if (!['open', 'saved', 'closed'].includes(status)) throw badRequest(`Unknown batch status ${status}`);

  if (payload.collector_id && !await tx.queryOne('SELECT id FROM users WHERE id=? AND society_id=? AND is_active=1',
    [payload.collector_id, societyId])) throw badRequest('Invalid collector');
  const expected = await collectionExpectedTotals(tx, societyId, date);
  const countedCash = money(payload.counted_cash ?? 0);
  const countedBank = money(payload.counted_bank ?? 0);
  const countedTransfer = money(payload.counted_transfer ?? 0);
  const countedTotal = money(countedCash + countedBank + countedTransfer);
  const difference = money(countedTotal - expected.total);

  if (status === 'closed' && difference !== 0 && !payload.remarks?.trim()) {
    throw badRequest('Remarks are required to close a batch with a difference');
  }

  const existing = await tx.queryOne(
    'SELECT * FROM collection_batches WHERE society_id = ? AND collection_date = ? LIMIT 1',
    [societyId, date],
  );

  const fields = {
    collector_id: orNull(payload.collector_id),
    status,
    cash_total: countedCash,
    bank_total: countedBank,
    transfer_total: countedTransfer,
    total_amount: countedTotal,
    remarks: orNull(payload.remarks),
    expected_cash: expected.cash,
    expected_bank: expected.bank,
    expected_transfer: expected.transfer,
    expected_total: expected.total,
    counted_cash: countedCash,
    counted_bank: countedBank,
    counted_transfer: countedTransfer,
    counted_total: countedTotal,
    difference,
    reconciled_by: actor.id,
  };

  let batchId;
  if (existing) {
    if (existing.status === 'closed') throw badRequest('This batch is already closed and cannot be edited');
    batchId = existing.id;
    const keys = Object.keys(fields);
    await tx.execute(
      `UPDATE collection_batches SET ${keys.map((k) => `${k} = ?`).join(', ')},
          reconciled_at = NOW(6), closed_at = ${status === 'closed' ? 'NOW(6)' : 'closed_at'}
        WHERE id = ?`,
      [...keys.map((k) => fields[k]), batchId],
    );
  } else {
    batchId = newId();
    const batchNumber = await nextSeriesNumber(tx, societyId, 'collection_batch');
    const keys = Object.keys(fields);
    await tx.execute(
      `INSERT INTO collection_batches (id, society_id, batch_number, collection_date, created_by, reconciled_at,
          ${status === 'closed' ? 'closed_at,' : ''} ${keys.join(', ')})
       VALUES (?, ?, ?, ?, ?, NOW(6), ${status === 'closed' ? 'NOW(6),' : ''} ${keys.map(() => '?').join(', ')})`,
      [batchId, societyId, batchNumber, date, actor.id, ...keys.map((k) => fields[k])],
    );
  }

  await writeAudit(tx, actor, {
    action: status === 'closed' ? 'close' : 'reconcile',
    module: 'collections',
    recordId: batchId,
    description: `Collection reconciliation for ${date} (difference ${difference})`,
    newValue: { ...fields, collection_date: date },
    ip,
  });

  return { id: batchId, expected, counted_total: countedTotal, difference, status };
}
