import { execute, query, queryOne } from '../db.js';
import { newId } from '../lib/util.js';

async function ensureColumn(tableName, columnName, alterSql) {
  const row = await queryOne(
    `SELECT COUNT(*) AS c FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [tableName, columnName],
  );
  if (!row || Number(row.c) === 0) {
    await execute(alterSql);
  }
}

export async function migrateEmiRounding() {
  await execute(`
    CREATE TABLE IF NOT EXISTS emi_rounding_settings (
      id CHAR(36) NOT NULL,
      society_id CHAR(36) NOT NULL,
      enabled TINYINT(1) NOT NULL DEFAULT 0,
      rounding_method VARCHAR(30) NOT NULL DEFAULT 'ceil_rupee',
      scope VARCHAR(20) NOT NULL DEFAULT 'global',
      product_ids_json TEXT NULL,
      round_off_account_code VARCHAR(20) NOT NULL DEFAULT '4400',
      effective_date DATE NULL,
      treatment VARCHAR(40) NOT NULL DEFAULT 'adjust_final_installment',
      updated_by CHAR(36) NULL,
      created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
      PRIMARY KEY (id),
      UNIQUE KEY uq_emi_rounding_society (society_id),
      CONSTRAINT fk_emi_rounding_society FOREIGN KEY (society_id) REFERENCES societies(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await ensureColumn(
    'loan_applications',
    'emi_rounding_enabled',
    'ALTER TABLE loan_applications ADD COLUMN emi_rounding_enabled TINYINT(1) NOT NULL DEFAULT 0',
  );
  await ensureColumn(
    'loan_applications',
    'emi_rounding_method',
    'ALTER TABLE loan_applications ADD COLUMN emi_rounding_method VARCHAR(30) NULL',
  );
  await ensureColumn(
    'loan_applications',
    'emi_rounding_treatment',
    'ALTER TABLE loan_applications ADD COLUMN emi_rounding_treatment VARCHAR(40) NULL',
  );
  await ensureColumn(
    'loan_applications',
    'emi_round_off_account_code',
    'ALTER TABLE loan_applications ADD COLUMN emi_round_off_account_code VARCHAR(20) NULL',
  );
  await ensureColumn(
    'loan_applications',
    'emi_rounding_snapshot_json',
    'ALTER TABLE loan_applications ADD COLUMN emi_rounding_snapshot_json TEXT NULL',
  );

  await ensureColumn(
    'loan_schedules',
    'original_total_due',
    'ALTER TABLE loan_schedules ADD COLUMN original_total_due DECIMAL(18,2) NULL AFTER interest',
  );
  await ensureColumn(
    'loan_schedules',
    'round_off_amount',
    'ALTER TABLE loan_schedules ADD COLUMN round_off_amount DECIMAL(18,2) NOT NULL DEFAULT 0.00 AFTER original_total_due',
  );

  await ensureColumn(
    'loan_repayments',
    'round_off_component',
    'ALTER TABLE loan_repayments ADD COLUMN round_off_component DECIMAL(18,2) NOT NULL DEFAULT 0.00 AFTER penalty_component',
  );
  await ensureColumn(
    'loan_repayments',
    'round_off_account_code',
    'ALTER TABLE loan_repayments ADD COLUMN round_off_account_code VARCHAR(20) NULL AFTER round_off_component',
  );
  await ensureColumn(
    'loan_repayments',
    'round_off_treatment',
    'ALTER TABLE loan_repayments ADD COLUMN round_off_treatment VARCHAR(40) NULL AFTER round_off_account_code',
  );

  const societies = await query('SELECT id FROM societies');
  for (const soc of societies) {
    const existingHead = await queryOne(
      `SELECT id, code FROM account_heads
        WHERE society_id = ? AND (code = '4400' OR LOWER(name) = 'round-off gain') LIMIT 1`,
      [soc.id],
    );
    let headCode = existingHead?.code || '4400';
    if (!existingHead) {
      await execute(
        `INSERT INTO account_heads
          (id, society_id, code, name, account_type, parent_id, is_cash, is_bank, is_system, is_active, created_at, updated_at)
         VALUES (?, ?, '4400', 'Round-Off Gain', 'income', NULL, 0, 0, 1, 1, NOW(6), NOW(6))`,
        [newId(), soc.id],
      );
    }

    const existingSettings = await queryOne(
      'SELECT id FROM emi_rounding_settings WHERE society_id = ? LIMIT 1',
      [soc.id],
    );
    if (!existingSettings) {
      await execute(
        `INSERT INTO emi_rounding_settings
          (id, society_id, enabled, rounding_method, scope, round_off_account_code, treatment)
         VALUES (?, ?, 0, 'ceil_rupee', 'global', ?, 'adjust_final_installment')`,
        [newId(), soc.id, headCode],
      );
    }
  }
}
