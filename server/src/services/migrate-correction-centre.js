import { execute, query, queryOne } from '../db.js';
import { newId } from '../lib/util.js';

async function ensureColumn(table, column, definition) {
  const existing = await queryOne(
    `SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ? LIMIT 1`,
    [table, column],
  );
  if (!existing) {
    await execute(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
  }
}

export async function migrateCorrectionCentre() {
  await execute(`
    CREATE TABLE IF NOT EXISTS correction_history (
      id CHAR(36) NOT NULL,
      society_id CHAR(36) NOT NULL,
      correction_number VARCHAR(40) NOT NULL,
      idempotency_key VARCHAR(120) NULL,
      module VARCHAR(40) NOT NULL,
      action_type VARCHAR(60) NOT NULL,
      record_id CHAR(36) NOT NULL,
      record_ref VARCHAR(120) NULL,
      member_id CHAR(36) NULL,
      account_number VARCHAR(60) NULL,
      original_values LONGTEXT NULL,
      corrected_values LONGTEXT NULL,
      difference_amount DECIMAL(18,2) NOT NULL DEFAULT 0.00,
      financial_impact LONGTEXT NULL,
      reason TEXT NOT NULL,
      supporting_document LONGTEXT NULL,
      original_journal_id CHAR(36) NULL,
      adjustment_journal_id CHAR(36) NULL,
      super_admin_id CHAR(36) NOT NULL,
      super_admin_name VARCHAR(190) NULL,
      ip_address VARCHAR(64) NULL,
      status VARCHAR(20) NOT NULL DEFAULT 'applied',
      created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      PRIMARY KEY (id),
      UNIQUE KEY uq_correction_number (society_id, correction_number),
      UNIQUE KEY uq_correction_idempotency (idempotency_key),
      KEY ix_correction_module (society_id, module, created_at),
      KEY ix_correction_record (record_id),
      KEY ix_correction_member (member_id),
      KEY ix_correction_admin (super_admin_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await execute(`
    CREATE TABLE IF NOT EXISTS configuration_versions (
      id CHAR(36) NOT NULL,
      society_id CHAR(36) NOT NULL,
      module VARCHAR(40) NOT NULL,
      entity_id CHAR(36) NOT NULL,
      entity_code VARCHAR(60) NULL,
      version_number INT NOT NULL DEFAULT 1,
      effective_date DATE NOT NULL,
      previous_config LONGTEXT NULL,
      new_config LONGTEXT NOT NULL,
      reason TEXT NOT NULL,
      changed_by CHAR(36) NOT NULL,
      created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      PRIMARY KEY (id),
      KEY ix_cfg_ver_entity (society_id, module, entity_id, version_number)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  const privilegedPerms = [
    ['correction_centre', 'edit_master'],
    ['correction_centre', 'correct_transactions'],
    ['correction_centre', 'reverse_transactions'],
    ['correction_centre', 'configure_accounts'],
    ['correction_centre', 'modify_products'],
    ['correction_centre', 'adjust_financials'],
    ['correction_centre', 'view_history'],
    ['correction_centre', 'manage_adjustments'],
  ];

  for (const [mod, act] of privilegedPerms) {
    await execute(
      `INSERT INTO permissions (id, module, action)
       SELECT ?, ?, ? FROM DUAL
        WHERE NOT EXISTS (SELECT 1 FROM permissions WHERE module = ? AND action = ?)`,
      [newId(), mod, act, mod, act],
    );
  }

  const societies = await query('SELECT id FROM societies');
  for (const s of societies) {
    await execute(
      `INSERT INTO numbering_series (id, society_id, series_key, label, prefix, next_number, padding)
       SELECT ?, ?, 'correction', 'Correction Reference', 'COR-', 1, 6 FROM DUAL
        WHERE NOT EXISTS (SELECT 1 FROM numbering_series WHERE society_id = ? AND series_key = 'correction')`,
      [newId(), s.id, s.id],
    );
  }

  const txnTables = [
    'deposit_transactions',
    'savings_transactions',
    'share_transactions',
    'loan_repayments',
    'membership_fees',
    'expenses',
  ];
  for (const tbl of txnTables) {
    await ensureColumn(tbl, 'is_revised', 'TINYINT(1) NOT NULL DEFAULT 0');
    await ensureColumn(tbl, 'revision_count', 'INT NOT NULL DEFAULT 0');
    await ensureColumn(tbl, 'last_correction_ref', 'VARCHAR(40) NULL');
    await ensureColumn(tbl, 'consolidated_into_txn_id', 'CHAR(36) NULL');
  }
}
