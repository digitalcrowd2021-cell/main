import { execute, queryOne } from '../db.js';

async function ensureIndex(tableName, indexName, columnsSql) {
  const existing = await queryOne(
    `SELECT 1 AS ok
       FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = ?
        AND INDEX_NAME = ?
      LIMIT 1`,
    [tableName, indexName],
  );
  if (existing) return false;
  await execute(`CREATE INDEX ${indexName} ON ${tableName} (${columnsSql})`);
  return true;
}

/**
 * Adds non-destructive composite indexes for auth session lookup,
 * journal date-range reports, loan disbursements, and EMI schedule reminders.
 */
export async function migratePerformanceIndexes() {
  const specs = [
    ['refresh_tokens', 'ix_rt_active_session', 'family_id, subject_type, subject_id, revoked_at, expires_at'],
    ['journal_entries', 'ix_je_society_date', 'society_id, entry_date'],
    ['loan_disbursements', 'ix_ld_society_status_app', 'society_id, status, application_id'],
    ['loan_schedules', 'ix_ls_due_status_app', 'due_date, status, application_id'],
    ['savings_transactions', 'ix_st_acct_date', 'savings_account_id, txn_date'],
  ];
  for (const [table, name, cols] of specs) {
    await ensureIndex(table, name, cols);
  }
}
