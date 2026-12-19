import { pool, query, queryOne, transaction } from '../src/db.js';
import { depositLiabilityCode, money, today } from '../src/lib/util.js';
import { postJournal, writeAudit } from '../src/services/core.js';

const apply = process.argv.includes('--apply');

async function run() {
  const txns = await query(`
    SELECT dt.id AS txn_id, dt.txn_number, dt.txn_type, dt.amount, dt.txn_date,
           dt.journal_entry_id, dt.is_reversed,
           da.id AS account_id, da.account_number, da.deposit_type, da.society_id, da.member_id,
           m.member_number, m.full_name,
           je.voucher_number, je.entry_date,
           jl.id AS line_id, jl.debit, jl.credit,
           ah.code AS posted_code, ah.name AS posted_name
      FROM deposit_transactions dt
      JOIN deposit_accounts da ON da.id = dt.deposit_account_id
      JOIN members m ON m.id = da.member_id
      JOIN journal_entries je ON je.id = dt.journal_entry_id
      JOIN journal_lines jl ON jl.entry_id = je.id
      JOIN account_heads ah ON ah.id = jl.account_id
     WHERE ah.code IN ('2100', '2200', '2300')
     ORDER BY dt.txn_date ASC, dt.created_at ASC
  `);

  const mismatches = [];
  for (const row of txns) {
    const expectedCode = depositLiabilityCode(row.deposit_type);
    if (row.posted_code !== expectedCode) {
      const refId = `RECLASS-${row.journal_entry_id}-${row.posted_code}-${expectedCode}`;
      const existing = await queryOne(
        `SELECT id, voucher_number FROM journal_entries WHERE society_id = ? AND reference_id = ? LIMIT 1`,
        [row.society_id, refId],
      );
      mismatches.push({
        ...row,
        expected_code: expectedCode,
        reclass_ref: refId,
        already_reclassified: Boolean(existing),
        reclass_voucher: existing?.voucher_number ?? null,
      });
    }
  }

  console.log(JSON.stringify({
    mode: apply ? 'APPLY' : 'DRY_RUN',
    total_deposit_liability_lines_checked: txns.length,
    mismatches_found: mismatches.length,
    mismatches: mismatches.map((m) => ({
      account_number: m.account_number,
      member_number: m.member_number,
      deposit_type: m.deposit_type,
      txn_number: m.txn_number,
      txn_type: m.txn_type,
      voucher_number: m.voucher_number,
      entry_date: m.entry_date,
      posted_code: m.posted_code,
      posted_name: m.posted_name,
      expected_code: m.expected_code,
      debit: Number(m.debit),
      credit: Number(m.credit),
      already_reclassified: m.already_reclassified,
      reclass_voucher: m.reclass_voucher,
    })),
  }, null, 2));

  if (!apply || mismatches.length === 0) {
    await pool.end();
    return;
  }

  const applied = [];
  for (const m of mismatches) {
    if (m.already_reclassified) continue;
    const netCredit = money(Number(m.credit) - Number(m.debit));
    if (netCredit === 0) continue;

    const lines = netCredit > 0
      ? [
          { code: m.posted_code, debit: netCredit, credit: 0, member_id: m.member_id, narration: `Reclassify ${m.account_number} (${m.txn_number}) from ${m.posted_code} to ${m.expected_code}` },
          { code: m.expected_code, debit: 0, credit: netCredit, member_id: m.member_id, narration: `Reclassify ${m.account_number} (${m.txn_number}) to ${m.expected_code}` },
        ]
      : [
          { code: m.expected_code, debit: Math.abs(netCredit), credit: 0, member_id: m.member_id, narration: `Reclassify ${m.account_number} (${m.txn_number}) to ${m.expected_code}` },
          { code: m.posted_code, debit: 0, credit: Math.abs(netCredit), member_id: m.member_id, narration: `Reclassify ${m.account_number} (${m.txn_number}) from ${m.posted_code} to ${m.expected_code}` },
        ];

    const je = await transaction(async (tx) => {
      const entry = await postJournal(tx, null, {
        societyId: m.society_id,
        entryDate: today(),
        module: 'deposits',
        referenceId: m.reclass_ref,
        narration: `Audit reclassification for ${m.account_number} (${m.txn_number} / ${m.voucher_number})`,
        lines,
      });
      await writeAudit(tx, null, {
        action: 'deposit.reclassify_liability',
        module: 'deposits',
        recordId: entry.id,
        description: `Reclassified ${m.account_number} (${m.txn_number} / ${m.voucher_number}) from ${m.posted_code} to ${m.expected_code}`,
        newValue: {
          original_journal_id: m.journal_entry_id,
          original_voucher: m.voucher_number,
          account_number: m.account_number,
          from_code: m.posted_code,
          to_code: m.expected_code,
          amount: Math.abs(netCredit),
        },
      });
      return entry;
    });
    applied.push({ reclass_ref: m.reclass_ref, voucher_number: je.voucher_number, amount: Math.abs(netCredit) });
  }

  console.log('APPLIED_RECLASSIFICATIONS:', JSON.stringify(applied, null, 2));
  await pool.end();
}

run().catch(async (err) => {
  console.error(err);
  await pool.end();
  process.exit(1);
});
