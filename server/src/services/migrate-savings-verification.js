import fs from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { query, pool } from '../db.js';

async function columnExists(tableName, columnName) {
  const rows = await query(
    `SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ? LIMIT 1`,
    [tableName, columnName],
  );
  return rows.length > 0;
}

async function indexExists(tableName, indexName) {
  const rows = await query(
    `SELECT 1 FROM INFORMATION_SCHEMA.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ? LIMIT 1`,
    [tableName, indexName],
  );
  return rows.length > 0;
}

/**
 * Additive, backward-compatible migration for:
 * - members specimen signature & photo/signature version metadata
 * - savings_withdrawal_verifications audit table
 * - savings_transactions.idempotency_key
 */
export async function migrateSavingsVerification({ writeSchemaSnapshot = false } = {}) {
  console.log('[migrate] checking savings verification & signature schema...');

  if (writeSchemaSnapshot) {
    const ddl = [];
    for (const name of ['members', 'savings_transactions', 'savings_withdrawal_verifications']) {
      const [table] = await query('SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ?', [name]);
      if (table) ddl.push((await query('SHOW CREATE TABLE ' + name))[0]['Create Table']);
    }
    const backup = 'savings-schema-' + Date.now() + '.sql';
    await fs.writeFile(backup, ddl.join(';\n') + ';\n', { flag: 'wx', mode: 0o600 });
    console.log('Schema saved to', backup);
  }
  const memberCols = [
    ['photo_version', 'INT NOT NULL DEFAULT 0'],
    ['photo_updated_at', 'DATETIME(6) NULL'],
    ['photo_updated_by', 'CHAR(36) NULL'],
    ['signature_url', 'VARCHAR(255) NULL'],
    ['signature_version', 'INT NOT NULL DEFAULT 0'],
    ['signature_uploaded_at', 'DATETIME(6) NULL'],
    ['signature_uploaded_by', 'CHAR(36) NULL'],
    ['signature_updated_at', 'DATETIME(6) NULL'],
    ['signature_updated_by', 'CHAR(36) NULL'],
  ];

  for (const [col, def] of memberCols) {
    if (!(await columnExists('members', col))) {
      await query(`ALTER TABLE members ADD COLUMN ${col} ${def}`);
    }
  }

  if (!(await columnExists('savings_transactions', 'idempotency_key'))) {
    await query(`ALTER TABLE savings_transactions ADD COLUMN idempotency_key VARCHAR(120) NULL`);
  }
  if (!(await indexExists('savings_transactions', 'uq_savings_txn_idempotency'))) {
    await query(`CREATE UNIQUE INDEX uq_savings_txn_idempotency ON savings_transactions (idempotency_key)`);
  }

  await query(`
    CREATE TABLE IF NOT EXISTS savings_withdrawal_verifications (
      id CHAR(36) PRIMARY KEY,
      society_id CHAR(36) NOT NULL,
      savings_transaction_id CHAR(36) NOT NULL,
      member_id CHAR(36) NOT NULL,
      savings_account_id CHAR(36) NOT NULL,
      photo_verified TINYINT(1) NOT NULL DEFAULT 0,
      signature_verified TINYINT(1) NOT NULL DEFAULT 0,
      verified_by CHAR(36) NOT NULL,
      verified_at DATETIME(6) NOT NULL,
      photo_version INT NOT NULL DEFAULT 0,
      signature_version INT NOT NULL DEFAULT 0,
      override_used TINYINT(1) NOT NULL DEFAULT 0,
      override_reason VARCHAR(500) NULL,
      override_approved_by CHAR(36) NULL,
      created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      INDEX idx_swv_txn (savings_transaction_id),
      INDEX idx_swv_member (member_id),
      INDEX idx_swv_account (savings_account_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  console.log('[migrate] savings verification & signature schema verified.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { await migrateSavingsVerification({ writeSchemaSnapshot: true }); } finally { await pool.end(); }
}
