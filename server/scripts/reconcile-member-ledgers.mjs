// Aggregate only by default. --vouchers is for local, restricted finance review.
import mysql from 'mysql2/promise';
import { config } from '../src/config.js';

const details = process.argv.includes('--vouchers');
const conn = await mysql.createConnection({ ...config.db, dateStrings: true, multipleStatements: false });
try {
  await conn.query('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY');
  for (const [code, family, amount] of [['2000', 'savings', 'balance'], ['3000', 'share', 'total_amount']]) {
    // Keep both sides even when either the GL or an account is missing.
    const positions = `WITH balances AS (
      SELECT society_id, member_id, SUM(accounts) accounts, SUM(subledger) subledger, SUM(gl) gl
      FROM (
        SELECT m.society_id, a.member_id, 1 accounts, a.${amount} subledger, 0 gl
        FROM ${family}_accounts a JOIN members m ON m.id=a.member_id
        UNION ALL
        SELECT je.society_id, jl.member_id, 0, 0, jl.credit-jl.debit
        FROM journal_lines jl JOIN journal_entries je ON je.id=jl.entry_id
        JOIN account_heads h ON h.id=jl.account_id WHERE h.code=?
      ) movements GROUP BY society_id, member_id
    )`;
    const [summary] = await conn.execute(`${positions}
      SELECT COUNT(*) AS member_groups, SUM(subledger) AS subledger, SUM(gl) AS gl,
        SUM(gl-subledger) AS excess, SUM(ABS(gl-subledger)) AS absolute_gap,
        SUM(gl<>subledger) AS differences, SUM(accounts=0 AND gl<>0) AS missing_accounts
      FROM balances GROUP BY society_id ORDER BY society_id`, [code]);
    console.log(code, family, summary);
    if (summary.some(row => Number(row.differences))) process.exitCode = 2;
    if (details) {
      const [rows] = await conn.execute(`${positions}
        SELECT b.society_id, b.member_id, b.accounts, b.subledger, b.gl,
          je.voucher_number, je.entry_date, je.reference_id, l.debit, l.credit,
          EXISTS(SELECT 1 FROM ${family}_transactions t
            WHERE t.journal_entry_id=je.id AND t.member_id=b.member_id
              AND t.society_id=b.society_id) AS linked_by_journal,
          EXISTS(SELECT 1 FROM ${family}_transactions t
            WHERE t.society_id=b.society_id AND t.txn_number=je.reference_id
              AND NOT (t.journal_entry_id <=> je.id)) AS reference_used_elsewhere
        FROM balances b LEFT JOIN (
          journal_lines l JOIN journal_entries je ON je.id=l.entry_id
          JOIN account_heads h ON h.id=l.account_id AND h.code=?
        ) ON je.society_id=b.society_id AND l.member_id <=> b.member_id
        WHERE b.gl<>b.subledger ORDER BY b.society_id,b.member_id,je.entry_date,je.voucher_number`, [code, code]);
      for (const row of rows) console.log(JSON.stringify(row));
    }
  }
} finally {
  await conn.end();
}
