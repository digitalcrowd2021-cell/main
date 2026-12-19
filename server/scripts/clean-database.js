import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { query, pool } from '../src/db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BACKUP_DIR = path.resolve(__dirname, '../backups');

/**
 * Tables that are NEVER cleared (staff/admin users, RBAC, society config, COA, products).
 */
const PRESERVED_TABLES = new Set([
  'users',
  'user_roles',
  'roles',
  'permissions',
  'role_permissions',
  'societies',
  'branches',
  'account_heads',
  'system_settings',
  'fund_transfer_settings',
  'fd_interest_rates',
  'loan_products',
  'deposit_products',
  'financial_period_locks',
  'numbering_series',
]);

/**
 * Transactional / member data tables cleared in child-first order.
 * Tables themselves are NEVER dropped; only rows are removed.
 */
const TABLES_TO_CLEAN = [
  'audit_logs',
  'backup_verification_logs',
  'refresh_tokens',
  'transaction_notifications',
  'transfer_disputes',
  'transfer_security_logs',
  'mpin_transfer_authorizations',
  'fund_transfers',
  'savings_withdrawal_verifications',
  'savings_transactions',
  'savings_accounts',
  'deposit_transactions',
  'deposit_accounts',
  'loan_repayments',
  'loan_schedule_revisions',
  'loan_schedules',
  'loan_disbursements',
  'loan_documents',
  'loan_guarantors',
  'loan_applications',
  'collection_batches',
  'share_transactions',
  'share_certificates',
  'share_accounts',
  'membership_fees',
  'expenses',
  'journal_lines',
  'journal_entries',
  'compliance_documents',
  'member_id_cards',
  'member_beneficiaries',
  'member_consents',
  'member_documents',
  'member_kyc',
  'member_mpin',
  'member_nominees',
  'member_password_resets',
  'member_transfer_limits',
  'members',
];

function escapeSqlValue(val) {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'number' || typeof val === 'bigint') return String(val);
  if (typeof val === 'boolean') return val ? '1' : '0';
  if (val instanceof Date) return `'${val.toISOString().slice(0, 19).replace('T', ' ')}'`;
  if (Buffer.isBuffer(val)) return `X'${val.toString('hex')}'`;
  const str = typeof val === 'object' ? JSON.stringify(val) : String(val);
  return `'${str.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n').replace(/\r/g, '\\r')}'`;
}

async function createPreCleanBackup() {
  await fs.mkdir(BACKUP_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const filePath = path.join(BACKUP_DIR, `pre-clean-${stamp}.sql`);

  const tables = await query(
    `SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = DATABASE() ORDER BY TABLE_NAME`,
  );

  const chunks = [
    `-- Pre-clean backup generated at ${new Date().toISOString()}`,
    `SET FOREIGN_KEY_CHECKS = 0;\n`,
  ];

  for (const { TABLE_NAME: tbl } of tables) {
    const createRows = await query(`SHOW CREATE TABLE \`${tbl}\``);
    const ddl = createRows?.[0]?.['Create Table'];
    if (ddl) {
      chunks.push(`DROP TABLE IF EXISTS \`${tbl}\`;\n${ddl};\n`);
    }
    const rows = await query(`SELECT * FROM \`${tbl}\``);
    if (rows.length > 0) {
      const cols = Object.keys(rows[0]).map((c) => `\`${c}\``).join(', ');
      for (let i = 0; i < rows.length; i += 200) {
        const batch = rows.slice(i, i + 200);
        const values = batch
          .map((r) => `(${Object.values(r).map(escapeSqlValue).join(', ')})`)
          .join(',\n');
        chunks.push(`INSERT INTO \`${tbl}\` (${cols}) VALUES\n${values};\n`);
      }
    }
  }

  chunks.push(`SET FOREIGN_KEY_CHECKS = 1;\n`);
  await fs.writeFile(filePath, chunks.join('\n'), { encoding: 'utf8', mode: 0o600 });
  return filePath;
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const confirmed = args.has('--confirm');
  const keepSeries = args.has('--keep-series');

  const existingRows = await query(
    `SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = DATABASE()`,
  );
  const existingSet = new Set(existingRows.map((r) => r.TABLE_NAME));

  console.log('=== Unity Credit Safe Database Cleanup ===');
  console.log(`Mode: ${confirmed ? 'EXECUTE (--confirm)' : 'DRY RUN (no data will be modified)'}\n`);

  console.log('PRESERVED TABLES (untouched):');
  for (const tbl of PRESERVED_TABLES) {
    if (!existingSet.has(tbl)) continue;
    const [{ cnt }] = await query(`SELECT COUNT(*) AS cnt FROM \`${tbl}\``);
    console.log(`  [KEEP] ${tbl}: ${cnt} row(s)`);
  }

  console.log('\nTABLES TO CLEAN (rows deleted, schema kept):');
  const targets = [];
  for (const tbl of TABLES_TO_CLEAN) {
    if (!existingSet.has(tbl)) continue;
    const [{ cnt }] = await query(`SELECT COUNT(*) AS cnt FROM \`${tbl}\``);
    targets.push({ tbl, cnt });
    console.log(`  [DEL]  ${tbl}: ${cnt} row(s)`);
  }

  if (!confirmed) {
    console.log('\nDry run complete. Nothing was modified.');
    console.log('To take an automatic backup and clean these tables, run:');
    console.log('  node server/scripts/clean-database.js --confirm');
    console.log('Add --keep-series if you do NOT want to reset numbering_series back to 1.');
    return;
  }

  // Preserve correction evidence. Never delete its targets or reset its numbering.
  if (existingSet.has('correction_history')) {
    const [history] = await query('SELECT COUNT(*) AS n FROM correction_history');
    if (Number(history.n)) throw new Error('Cleanup blocked: correction history requires its member and journal records.');
  }

  console.log('\n1. Creating pre-clean SQL backup...');
  const backupFile = await createPreCleanBackup();
  console.log(`   Backup saved: ${backupFile}`);

  console.log('2. Cleaning transactional & member tables...');
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    if (existingSet.has('correction_history')) {
      const [history] = await conn.query('SELECT id FROM correction_history FOR UPDATE');
      if (history.length) throw new Error('Cleanup blocked: correction history changed.');
    }
    await conn.query('SET FOREIGN_KEY_CHECKS = 0');
    for (const { tbl, cnt } of targets) {
      if (cnt === 0) continue;
      await conn.query(`DELETE FROM \`${tbl}\``);
      console.log(`   Cleared ${tbl} (${cnt} row(s) removed)`);
    }
    if (!keepSeries && existingSet.has('numbering_series')) {
      await conn.query('UPDATE numbering_series SET next_number = 1');
      console.log('   Reset numbering_series.next_number = 1');
    }
    await conn.query('SET FOREIGN_KEY_CHECKS = 1');
    await conn.commit();
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    // Discard this connection even after a failed statement with FK checks off.
    conn.destroy();
  }

  const [{ cnt: usersAfter }] = await query('SELECT COUNT(*) AS cnt FROM `users`');
  console.log(`\nCleanup complete. \`users\` table preserved (${usersAfter} user(s) intact).`);
}

try {
  await main();
} finally {
  await pool.end();
}
