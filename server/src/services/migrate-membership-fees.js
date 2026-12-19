import { execute, query, queryOne } from '../db.js';

export async function migrateMembershipFees() {
  console.log('[migrate] checking membership fees schema & seeds...');

  await execute(`
    CREATE TABLE IF NOT EXISTS membership_fees (
      id                    CHAR(36)        NOT NULL,
      society_id            CHAR(36)        NOT NULL,
      member_id             CHAR(36)        NOT NULL,
      fee_amount            DECIMAL(18,2)   NOT NULL DEFAULT 100.00,
      payment_mode          VARCHAR(20)     NOT NULL DEFAULT 'cash',
      payment_status        VARCHAR(20)     NOT NULL DEFAULT 'pending',
      active_member_id      CHAR(36)        GENERATED ALWAYS AS (IF(payment_status IN ('pending', 'paid'), RTRIM(member_id), NULL)) VIRTUAL,
      receipt_number        VARCHAR(50)     DEFAULT NULL,
      payment_reference     VARCHAR(120)    DEFAULT NULL,
      idempotency_key       VARCHAR(120)    DEFAULT NULL,
      collected_by          CHAR(36)        DEFAULT NULL,
      collected_at          DATETIME(6)     DEFAULT NULL,
      collection_date       DATE            DEFAULT NULL,
      journal_entry_id      CHAR(36)        DEFAULT NULL,
      reversal_journal_id   CHAR(36)        DEFAULT NULL,
      reversed_by           CHAR(36)        DEFAULT NULL,
      reversed_at           DATETIME(6)     DEFAULT NULL,
      reversal_reason       TEXT            DEFAULT NULL,
      cancelled_by          CHAR(36)        DEFAULT NULL,
      cancelled_at          DATETIME(6)     DEFAULT NULL,
      cancellation_reason   TEXT            DEFAULT NULL,
      remarks               TEXT            DEFAULT NULL,
      created_by            CHAR(36)        DEFAULT NULL,
      created_at            DATETIME(6)     NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      updated_at            DATETIME(6)     NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
      PRIMARY KEY (id),
      UNIQUE KEY uq_membership_fees_active_member (active_member_id),
      UNIQUE KEY uq_membership_fees_receipt (society_id, receipt_number),
      UNIQUE KEY uq_membership_fees_reference (society_id, payment_reference),
      UNIQUE KEY uq_membership_fees_idempotency (idempotency_key),
      KEY ix_membership_fees_society (society_id),
      KEY ix_membership_fees_member (member_id),
      KEY ix_membership_fees_status (payment_status),
      KEY ix_membership_fees_date (collection_date),
      KEY ix_membership_fees_collected_by (collected_by),
      KEY ix_membership_fees_journal (journal_entry_id),
      CONSTRAINT fk_mf_society FOREIGN KEY (society_id) REFERENCES societies (id) ON DELETE CASCADE,
      CONSTRAINT fk_mf_member FOREIGN KEY (member_id) REFERENCES members (id) ON DELETE CASCADE,
      CONSTRAINT fk_mf_collected_by FOREIGN KEY (collected_by) REFERENCES users (id) ON DELETE SET NULL,
      CONSTRAINT fk_mf_journal FOREIGN KEY (journal_entry_id) REFERENCES journal_entries (id) ON DELETE SET NULL,
      CONSTRAINT fk_mf_rev_journal FOREIGN KEY (reversal_journal_id) REFERENCES journal_entries (id) ON DELETE SET NULL,
      CONSTRAINT fk_mf_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // Add payment_reference column & unique index if upgrading from an earlier schema
  const refCol = await queryOne(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'membership_fees' AND COLUMN_NAME = 'payment_reference'`,
  );
  if (!refCol) {
    await execute(
      `ALTER TABLE membership_fees ADD COLUMN payment_reference VARCHAR(120) DEFAULT NULL AFTER receipt_number`,
    );
  }
  const refIdx = await queryOne(
    `SELECT INDEX_NAME FROM INFORMATION_SCHEMA.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'membership_fees' AND INDEX_NAME = 'uq_membership_fees_reference'`,
  );
  if (!refIdx) {
    await execute(
      `ALTER TABLE membership_fees ADD UNIQUE KEY uq_membership_fees_reference (society_id, payment_reference)`,
    );
  }

  // Ensure "Membership Fee" income account head exists without creating duplicates
  await execute(`
    INSERT INTO account_heads (id, society_id, code, name, account_type, is_cash, is_bank, is_system, is_active, created_at, updated_at)
    SELECT UUID(), s.id, '4200', 'Membership Fee', 'income', 0, 0, 1, 1, NOW(6), NOW(6)
      FROM societies s
     WHERE NOT EXISTS (
       SELECT 1 FROM account_heads ah
        WHERE ah.society_id = s.id AND (LOWER(ah.name) = 'membership fee' OR ah.code = '4200')
     )
  `);

  // Seed RBAC permissions for membership_fee module
  const actions = ['view', 'create', 'collect', 'reverse', 'manage', 'print', 'export'];
  for (const act of actions) {
    await execute(
      `INSERT INTO permissions (id, module, action, created_at)
       SELECT UUID(), 'membership_fee', ?, NOW(6)
       WHERE NOT EXISTS (SELECT 1 FROM permissions WHERE module = 'membership_fee' AND action = ?)`,
      [act, act],
    );
  }

  // Grant baseline permissions to existing staff/admin roles (if not already assigned)
  const roleGrants = {
    society_admin: ['view', 'create', 'collect', 'reverse', 'manage', 'print', 'export'],
    manager: ['view', 'create', 'collect', 'reverse', 'manage', 'print', 'export'],
    accountant: ['view', 'create', 'collect', 'reverse', 'print', 'export'],
    cashier: ['view', 'create', 'collect', 'print'],
    staff: ['view', 'create', 'collect', 'print'],
  };

  const permRows = await query(`SELECT id, action FROM permissions WHERE module = 'membership_fee'`);
  const permMap = new Map(permRows.map((p) => [p.action, p.id]));

  for (const [roleCode, grantedActions] of Object.entries(roleGrants)) {
    const roleExists = await query(`SELECT code FROM roles WHERE code = ? LIMIT 1`, [roleCode]);
    if (roleExists.length === 0) continue;

    for (const act of grantedActions) {
      const permId = permMap.get(act);
      if (!permId) continue;
      await execute(
        `INSERT INTO role_permissions (id, role_code, permission_id, created_at)
         SELECT UUID(), ?, ?, NOW(6)
         WHERE NOT EXISTS (
           SELECT 1 FROM role_permissions WHERE role_code = ? AND permission_id = ?
         )`,
        [roleCode, permId, roleCode, permId],
      );
    }
  }

  console.log('[migrate] membership fees schema & seeds verified.');
}
