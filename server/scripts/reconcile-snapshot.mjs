import fs from 'node:fs';
import mysql from 'mysql2/promise';
import { config } from '../src/config.js';

const args = process.argv.slice(2);
const getArg = (flag) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : null;
};

const outFile = getArg('--out');
const compareFile = getArg('--compare');
const withChecksums = args.includes('--with-checksums');
const dbOverride = getArg('--db');
const compareStrict = args.includes('--compare-strict');

const conn = await mysql.createConnection({
  ...config.db,
  database: dbOverride || config.db.database,
  dateStrings: ['DATE'],
  decimalNumbers: true,
});

try {
  await conn.query('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY');

  const [[meta]] = await conn.query('SELECT DATABASE() AS db, @@version AS version, @@hostname AS hostname');
  const [[counts]] = await conn.query(`
    SELECT
      (SELECT COUNT(*) FROM members) AS members,
      (SELECT COUNT(*) FROM savings_accounts) AS savings_accounts,
      (SELECT COUNT(*) FROM savings_transactions) AS savings_transactions,
      (SELECT COUNT(*) FROM deposit_accounts) AS deposit_accounts,
      (SELECT COUNT(*) FROM share_accounts) AS share_accounts,
      (SELECT COUNT(*) FROM loan_applications) AS loan_applications,
      (SELECT COUNT(*) FROM loan_repayments) AS loan_repayments,
      (SELECT COUNT(*) FROM journal_entries) AS journal_entries,
      (SELECT COUNT(*) FROM journal_lines) AS journal_lines,
      (SELECT COUNT(*) FROM expenses) AS expenses,
      (SELECT COUNT(*) FROM membership_fees) AS membership_fees
  `);

  const [[jl]] = await conn.query(`
    SELECT
      ROUND(COALESCE(SUM(debit), 0), 2) AS total_debit,
      ROUND(COALESCE(SUM(credit), 0), 2) AS total_credit,
      ROUND(COALESCE(SUM(debit) - COALESCE(SUM(credit), 0), 0), 2) AS diff
    FROM journal_lines
  `);

  const [[unbal]] = await conn.query(`
    SELECT COUNT(*) AS cnt FROM (
      SELECT entry_id FROM journal_lines GROUP BY entry_id
      HAVING ABS(SUM(debit) - SUM(credit)) > 0.01
    ) t
  `);

  const glByCodeRows = (await conn.query(`
    SELECT ah.code, ROUND(COALESCE(SUM(jl.debit - jl.credit), 0), 2) AS net_dr
      FROM account_heads ah
      LEFT JOIN journal_lines jl ON jl.account_id = ah.id
     WHERE ah.code IN ('1000','1010','1200','2000','2200','2410','3000','4200','5101','5102')
     GROUP BY ah.code
     ORDER BY ah.code
  `))[0];
  const gl = Object.fromEntries(glByCodeRows.map((r) => [r.code, Number(r.net_dr)]));

  const [[savingsBal]] = await conn.query(`SELECT ROUND(COALESCE(SUM(balance), 0), 2) AS val FROM savings_accounts`);
  const [[depositBal]] = await conn.query(`SELECT ROUND(COALESCE(SUM(balance), 0), 2) AS val FROM deposit_accounts`);
  const [[loanOut]] = await conn.query(`
    SELECT ROUND(
      COALESCE((SELECT SUM(disbursed_amount) FROM loan_applications), 0) -
      COALESCE((SELECT SUM(principal_component) FROM loan_repayments WHERE is_reversed = 0), 0), 2
    ) AS val
  `);
  const [[expenseSum]] = await conn.query(`SELECT ROUND(COALESCE(SUM(amount), 0), 2) AS val FROM expenses WHERE is_reversed = 0`);
  const [[feeSum]] = await conn.query(`SELECT ROUND(COALESCE(SUM(fee_amount), 0), 2) AS val FROM membership_fees WHERE payment_status = 'paid'`);
  const [[ucsCount]] = await conn.query(`SELECT COUNT(*) AS val FROM ucs_member_profiles`);

  const [[schema]] = await conn.query(`
    SELECT
      (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME <> 'schema_migrations') AS business_tables,
      (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA = DATABASE() AND CONSTRAINT_TYPE='PRIMARY KEY' AND TABLE_NAME <> 'schema_migrations') AS business_pks,
      (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA = DATABASE() AND CONSTRAINT_TYPE='FOREIGN KEY') AS foreign_keys,
      (SELECT COUNT(DISTINCT TABLE_NAME, INDEX_NAME) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME <> 'schema_migrations') AS business_indexes
  `);

  await conn.query('COMMIT');

  // Optional deterministic per-table business-data checksums (excludes schema_migrations)
  let checksums = null;
  if (withChecksums) {
    const [tblRows] = await conn.query(
      `SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE='BASE TABLE' AND TABLE_NAME <> 'schema_migrations' ORDER BY TABLE_NAME`,
    );
    checksums = {};
    for (const { TABLE_NAME } of tblRows) {
      const [chk] = await conn.query(`CHECKSUM TABLE \`${TABLE_NAME}\` EXTENDED`);
      checksums[TABLE_NAME] = chk?.[0]?.Checksum != null ? String(chk[0].Checksum) : null;
    }
  }

  const snapshot = {
    capturedAt: new Date().toISOString(),
    meta,
    schema,
    counts,
    ...(checksums ? { checksums } : {}),
    balances: {
      total_debit: Number(jl.total_debit),
      total_credit: Number(jl.total_credit),
      debit_credit_diff: Number(jl.diff),
      unbalanced_journals: Number(unbal.cnt),
      savings_accounts_total: Number(savingsBal.val),
      gl_2000_savings: Number((-(gl['2000'] ?? 0)).toFixed(2)),
      deposit_accounts_total: Number(depositBal.val),
      gl_2200_deposits: Number((-(gl['2200'] ?? 0)).toFixed(2)),
      loan_principal_outstanding: Number(loanOut.val),
      gl_1200_loans: Number((gl['1200'] ?? 0).toFixed(2)),
      gl_2410_unearned_interest: Number((-(gl['2410'] ?? 0)).toFixed(2)),
      gl_3000_share_capital: Number((-(gl['3000'] ?? 0)).toFixed(2)),
      gl_4200_membership_fees: Number((-(gl['4200'] ?? 0)).toFixed(2)),
      membership_fees_paid_total: Number(feeSum.val),
      expenses_active_total: Number(expenseSum.val),
      ucs_member_profiles_count: Number(ucsCount.val),
    },
  };

  if (outFile) fs.writeFileSync(outFile, JSON.stringify(snapshot, null, 2));

  if (compareFile) {
    const baseline = JSON.parse(fs.readFileSync(compareFile, 'utf8'));
    const diffs = [];
    for (const [k, v] of Object.entries(baseline.counts)) {
      if (snapshot.counts[k] !== v) diffs.push({ section: 'counts', key: k, before: v, after: snapshot.counts[k] });
    }
    for (const [k, v] of Object.entries(baseline.balances)) {
      if (Math.abs(Number(snapshot.balances[k]) - Number(v)) > 0.005) {
        diffs.push({ section: 'balances', key: k, before: v, after: snapshot.balances[k] });
      }
    }
    if (compareStrict && baseline.schema) {
      for (const [k, v] of Object.entries(baseline.schema)) {
        if (snapshot.schema[k] !== v) diffs.push({ section: 'schema', key: k, before: v, after: snapshot.schema[k] });
      }
    }
    if (compareStrict && baseline.checksums && snapshot.checksums) {
      const allTbls = new Set([...Object.keys(baseline.checksums), ...Object.keys(snapshot.checksums)]);
      for (const t of allTbls) {
        if (baseline.checksums[t] !== snapshot.checksums[t]) {
          diffs.push({ section: 'checksums', table: t, before: baseline.checksums[t], after: snapshot.checksums[t] });
        }
      }
    }
    if (snapshot.balances.debit_credit_diff !== 0) diffs.push({ section: 'integrity', key: 'debit_credit_diff', after: snapshot.balances.debit_credit_diff });
    if (snapshot.balances.unbalanced_journals !== 0) diffs.push({ section: 'integrity', key: 'unbalanced_journals', after: snapshot.balances.unbalanced_journals });
    if (Math.abs(snapshot.balances.savings_accounts_total - snapshot.balances.gl_2000_savings) > 0.01) {
      diffs.push({ section: 'integrity', key: 'savings_vs_gl2000', savings: snapshot.balances.savings_accounts_total, gl2000: snapshot.balances.gl_2000_savings });
    }
    if (Math.abs(snapshot.balances.loan_principal_outstanding - snapshot.balances.gl_1200_loans) > 0.01) {
      diffs.push({ section: 'integrity', key: 'loans_vs_gl1200', loans: snapshot.balances.loan_principal_outstanding, gl1200: snapshot.balances.gl_1200_loans });
    }
    const ok = diffs.length === 0;
    console.log(JSON.stringify({ ok, diffs, snapshot }, null, 2));
    process.exit(ok ? 0 : 4);
  } else {
    console.log(JSON.stringify(snapshot, null, 2));
  }
} finally {
  await conn.end();
}
