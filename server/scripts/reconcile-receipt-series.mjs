import { pool, query, transaction } from '../src/db.js';
import { formatSeriesNumber } from '../src/services/core.js';

const apply = process.argv.includes('--apply');

const RECEIPT_TABLES = [
  'savings_transactions',
  'deposit_transactions',
  'loan_repayments',
  'share_transactions',
  'membership_fees',
];

async function run() {
  const rows = await query(`SELECT * FROM numbering_series WHERE series_key = 'receipt'`);
  const report = [];

  for (const row of rows) {
    const prefix = String(row.prefix || 'RCP-');
    let maxIssued = 0;
    const issuedSamples = [];

    for (const tbl of RECEIPT_TABLES) {
      const list = await query(
        `SELECT receipt_number FROM ${tbl} WHERE society_id = ? AND receipt_number LIKE ?`,
        [row.society_id, `${prefix}%`],
      );
      for (const r of list) {
        const suffix = String(r.receipt_number).slice(prefix.length);
        if (/^\d+$/.test(suffix)) {
          const n = Number(suffix);
          if (n > maxIssued) maxIssued = n;
        }
        issuedSamples.push({ table: tbl, receipt_number: r.receipt_number });
      }
    }

    const recommendedNext = Math.max(Number(row.next_number), maxIssued + 1);
    report.push({
      society_id: row.society_id,
      prefix: row.prefix,
      padding: Number(row.padding),
      current_next_number: Number(row.next_number),
      max_issued_sequence: maxIssued,
      recommended_next_number: recommendedNext,
      needs_sync: recommendedNext > Number(row.next_number),
      preview: formatSeriesNumber(row.prefix, recommendedNext, row.padding),
      total_issued_found: issuedSamples.length,
    });

    if (apply && recommendedNext > Number(row.next_number)) {
      await transaction(async (tx) => {
        await tx.execute(`UPDATE numbering_series SET next_number = ? WHERE id = ?`, [recommendedNext, row.id]);
      });
    }
  }

  console.log(JSON.stringify({ mode: apply ? 'APPLY' : 'DRY_RUN', report }, null, 2));
  await pool.end();
}

run().catch(async (err) => {
  console.error(err);
  await pool.end();
  process.exit(1);
});
