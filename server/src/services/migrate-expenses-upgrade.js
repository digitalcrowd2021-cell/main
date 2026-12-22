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

export async function migrateExpensesUpgrade() {
  await ensureColumn(
    'expenses',
    'expense_number',
    'ALTER TABLE expenses ADD COLUMN expense_number VARCHAR(50) NULL AFTER voucher_number',
  );
  await ensureColumn(
    'expenses',
    'expense_category',
    'ALTER TABLE expenses ADD COLUMN expense_category VARCHAR(120) NULL AFTER account_id',
  );
  await ensureColumn(
    'expenses',
    'payment_instrument',
    'ALTER TABLE expenses ADD COLUMN payment_instrument VARCHAR(30) NULL AFTER payment_mode',
  );
  await ensureColumn(
    'expenses',
    'supporting_doc_name',
    'ALTER TABLE expenses ADD COLUMN supporting_doc_name VARCHAR(255) NULL AFTER remarks',
  );
  await ensureColumn(
    'expenses',
    'supporting_doc_data',
    'ALTER TABLE expenses ADD COLUMN supporting_doc_data LONGTEXT NULL AFTER supporting_doc_name',
  );
  await ensureColumn(
    'expenses',
    'status',
    "ALTER TABLE expenses ADD COLUMN status VARCHAR(30) NOT NULL DEFAULT 'posted' AFTER is_reversed",
  );
  await ensureColumn(
    'expenses',
    'updated_by',
    'ALTER TABLE expenses ADD COLUMN updated_by CHAR(36) NULL AFTER created_by',
  );
  await ensureColumn(
    'expenses',
    'reversal_journal_id',
    'ALTER TABLE expenses ADD COLUMN reversal_journal_id CHAR(36) NULL AFTER journal_entry_id',
  );
  await ensureColumn(
    'expenses',
    'idempotency_key',
    'ALTER TABLE expenses ADD COLUMN idempotency_key VARCHAR(120) NULL AFTER remarks',
  );
  await execute('ALTER TABLE expenses ADD UNIQUE KEY uq_expenses_idempotency (society_id, idempotency_key)').catch(() => {});

  await execute(
    `UPDATE expenses SET expense_number = voucher_number WHERE expense_number IS NULL`,
  );
  await execute(
    `UPDATE expenses SET status = 'cancelled' WHERE is_reversed = 1 AND status <> 'cancelled'`,
  );

  await execute(`
    CREATE TABLE IF NOT EXISTS expense_revisions (
      id CHAR(36) NOT NULL,
      society_id CHAR(36) NOT NULL,
      expense_id CHAR(36) NOT NULL,
      revision_no INT NOT NULL DEFAULT 1,
      voucher_number VARCHAR(50) NOT NULL,
      edit_type VARCHAR(30) NOT NULL DEFAULT 'create',
      is_superseded TINYINT(1) NOT NULL DEFAULT 0,
      previous_values_json LONGTEXT NULL,
      new_values_json LONGTEXT NOT NULL,
      edit_reason TEXT NULL,
      original_journal_id CHAR(36) NULL,
      reversal_journal_id CHAR(36) NULL,
      replacement_journal_id CHAR(36) NULL,
      edited_by CHAR(36) NULL,
      edited_by_name VARCHAR(190) NULL,
      created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      PRIMARY KEY (id),
      KEY ix_exp_rev_expense (society_id, expense_id, revision_no),
      CONSTRAINT fk_exp_rev_society FOREIGN KEY (society_id) REFERENCES societies(id) ON DELETE CASCADE,
      CONSTRAINT fk_exp_rev_expense FOREIGN KEY (expense_id) REFERENCES expenses(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // Ensure 'expenses:edit' permission exists and is granted to super_admin
  const existingEditPerm = await queryOne(
    `SELECT id FROM permissions WHERE module = 'expenses' AND action = 'edit' LIMIT 1`,
  );
  const editPermId = existingEditPerm?.id || newId();
  if (!existingEditPerm) {
    await execute(
      `INSERT INTO permissions (id, module, action) VALUES (?, 'expenses', 'edit')`,
      [editPermId],
    );
  }
  const hasSuperGrant = await queryOne(
    `SELECT id FROM role_permissions WHERE role_code = 'super_admin' AND permission_id = ? LIMIT 1`,
    [editPermId],
  );
  if (!hasSuperGrant) {
    await execute(
      `INSERT INTO role_permissions (id, role_code, permission_id) VALUES (?, 'super_admin', ?)`,
      [newId(), editPermId],
    );
  }

  // Seed CPV and BPV numbering series per society
  const societies = await query('SELECT id FROM societies');
  for (const soc of societies) {
    for (const [key, label, prefix] of [
      ['cash_payment_voucher', 'Cash Payment Voucher (CPV)', 'CPV-'],
      ['bank_payment_voucher', 'Bank Payment Voucher (BPV)', 'BPV-'],
    ]) {
      const exists = await queryOne(
        'SELECT id FROM numbering_series WHERE society_id = ? AND series_key = ? LIMIT 1',
        [soc.id, key],
      );
      if (!exists) {
        await execute(
          `INSERT INTO numbering_series (id, society_id, series_key, label, prefix, next_number, padding)
           VALUES (?, ?, ?, ?, ?, 1, 6)`,
          [newId(), soc.id, key, label, prefix],
        );
      }
    }
  }
}
