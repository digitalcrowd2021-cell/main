import { execute, query } from '../db.js';

export async function migrateFundTransfers() {
  console.log('[migrate] checking fund transfer schema & seeds...');

  await execute(`
    CREATE TABLE IF NOT EXISTS member_mpin (
      id                    CHAR(36)      NOT NULL,
      member_id             CHAR(36)      NOT NULL,
      mpin_hash             VARCHAR(255)  NOT NULL,
      failed_attempts       INT           NOT NULL DEFAULT 0,
      locked_until          DATETIME(6)   DEFAULT NULL,
      is_transfer_suspended TINYINT(1)    NOT NULL DEFAULT 0,
      suspension_reason     TEXT          DEFAULT NULL,
      last_verified_at      DATETIME(6)   DEFAULT NULL,
      created_at            DATETIME(6)   NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      updated_at            DATETIME(6)   NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
      PRIMARY KEY (id),
      UNIQUE KEY uq_member_mpin_member (member_id),
      CONSTRAINT fk_mpin_member FOREIGN KEY (member_id) REFERENCES members (id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await execute(`
    CREATE TABLE IF NOT EXISTS mpin_transfer_authorizations (
      id                  CHAR(36)       NOT NULL,
      token_hash          VARCHAR(128)   NOT NULL,
      sender_member_id    CHAR(36)       NOT NULL,
      sender_account_id   CHAR(36)       NOT NULL,
      receiver_member_id  CHAR(36)       NOT NULL,
      receiver_account_id CHAR(36)       NOT NULL,
      amount              DECIMAL(19,2)  NOT NULL,
      expires_at          DATETIME(6)    NOT NULL,
      used_at             DATETIME(6)    DEFAULT NULL,
      created_at          DATETIME(6)    NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      PRIMARY KEY (id),
      UNIQUE KEY uq_mpin_auth_token (token_hash),
      KEY ix_mpin_auth_sender (sender_member_id),
      CONSTRAINT fk_mpin_auth_sender FOREIGN KEY (sender_member_id) REFERENCES members (id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await execute(`
    CREATE TABLE IF NOT EXISTS fund_transfer_settings (
      id                          CHAR(36)       NOT NULL,
      society_id                  CHAR(36)       NOT NULL,
      is_enabled                  TINYINT(1)     NOT NULL DEFAULT 1,
      min_amount                  DECIMAL(19,2)  NOT NULL DEFAULT 1.00,
      max_amount                  DECIMAL(19,2)  NOT NULL DEFAULT 50000.00,
      daily_limit                 DECIMAL(19,2)  NOT NULL DEFAULT 100000.00,
      monthly_limit               DECIMAL(19,2)  NOT NULL DEFAULT 500000.00,
      daily_txn_limit             INT            NOT NULL DEFAULT 10,
      monthly_txn_limit           INT            NOT NULL DEFAULT 100,
      charge_type                 VARCHAR(20)    NOT NULL DEFAULT 'flat',
      charge_value                DECIMAL(19,2)  NOT NULL DEFAULT 0.00,
      require_mpin                TINYINT(1)     NOT NULL DEFAULT 1,
      beneficiary_cooling_minutes INT            NOT NULL DEFAULT 0,
      high_risk_threshold         DECIMAL(19,2)  NOT NULL DEFAULT 25000.00,
      min_balance_lock_enabled    TINYINT(1)     NOT NULL DEFAULT 1,
      min_balance_lock_amount     DECIMAL(19,2)  NOT NULL DEFAULT 500.00,
      updated_by                  CHAR(36)       DEFAULT NULL,
      created_at                  DATETIME(6)    NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      updated_at                  DATETIME(6)    NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
      PRIMARY KEY (id),
      UNIQUE KEY uq_ft_settings_society (society_id),
      CONSTRAINT fk_ft_settings_society FOREIGN KEY (society_id) REFERENCES societies (id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await execute(`
    CREATE TABLE IF NOT EXISTS member_transfer_limits (
      id                CHAR(36)       NOT NULL,
      member_id         CHAR(36)       NOT NULL,
      daily_limit       DECIMAL(19,2)  DEFAULT NULL,
      monthly_limit     DECIMAL(19,2)  DEFAULT NULL,
      daily_txn_limit   INT            DEFAULT NULL,
      monthly_txn_limit INT            DEFAULT NULL,
      is_suspended      TINYINT(1)     NOT NULL DEFAULT 0,
      suspension_reason TEXT           DEFAULT NULL,
      updated_by        CHAR(36)       DEFAULT NULL,
      created_at        DATETIME(6)    NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      updated_at        DATETIME(6)    NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
      PRIMARY KEY (id),
      UNIQUE KEY uq_member_limits_member (member_id),
      CONSTRAINT fk_member_limits_member FOREIGN KEY (member_id) REFERENCES members (id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await execute(`
    CREATE TABLE IF NOT EXISTS member_beneficiaries (
      id                     CHAR(36)     NOT NULL,
      member_id              CHAR(36)     NOT NULL,
      beneficiary_member_id  CHAR(36)     NOT NULL,
      beneficiary_account_id CHAR(36)     NOT NULL,
      nickname               VARCHAR(100) DEFAULT NULL,
      cooling_until          DATETIME(6)  DEFAULT NULL,
      is_active              TINYINT(1)   NOT NULL DEFAULT 1,
      created_at             DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      updated_at             DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
      PRIMARY KEY (id),
      UNIQUE KEY uq_member_beneficiary (member_id, beneficiary_account_id),
      KEY ix_ben_member (member_id),
      CONSTRAINT fk_ben_member FOREIGN KEY (member_id) REFERENCES members (id) ON DELETE CASCADE,
      CONSTRAINT fk_ben_target_member FOREIGN KEY (beneficiary_member_id) REFERENCES members (id) ON DELETE CASCADE,
      CONSTRAINT fk_ben_target_account FOREIGN KEY (beneficiary_account_id) REFERENCES savings_accounts (id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await execute(`
    CREATE TABLE IF NOT EXISTS fund_transfers (
      id                  CHAR(36)       NOT NULL,
      society_id          CHAR(36)       NOT NULL,
      reference_number    VARCHAR(50)    NOT NULL,
      idempotency_key     VARCHAR(120)   NOT NULL,
      sender_member_id    CHAR(36)       NOT NULL,
      sender_account_id   CHAR(36)       NOT NULL,
      receiver_member_id  CHAR(36)       NOT NULL,
      receiver_account_id CHAR(36)       NOT NULL,
      amount              DECIMAL(19,2)  NOT NULL,
      fee_amount          DECIMAL(19,2)  NOT NULL DEFAULT 0.00,
      total_debit         DECIMAL(19,2)  NOT NULL,
      status              VARCHAR(20)    NOT NULL DEFAULT 'INITIATED',
      description         TEXT           DEFAULT NULL,
      failure_reason      TEXT           DEFAULT NULL,
      authorization_id    CHAR(36)       DEFAULT NULL,
      sender_txn_id       CHAR(36)       DEFAULT NULL,
      receiver_txn_id     CHAR(36)       DEFAULT NULL,
      journal_entry_id    CHAR(36)       DEFAULT NULL,
      reversal_journal_id CHAR(36)       DEFAULT NULL,
      reversed_by         CHAR(36)       DEFAULT NULL,
      reversed_at         DATETIME(6)    DEFAULT NULL,
      reversal_reason     TEXT           DEFAULT NULL,
      reviewed_by         CHAR(36)       DEFAULT NULL,
      reviewed_at         DATETIME(6)    DEFAULT NULL,
      review_notes        TEXT           DEFAULT NULL,
      ip_address          VARCHAR(60)    DEFAULT NULL,
      created_at          DATETIME(6)    NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      updated_at          DATETIME(6)    NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
      PRIMARY KEY (id),
      UNIQUE KEY uq_ft_reference (society_id, reference_number),
      UNIQUE KEY uq_ft_idempotency (sender_member_id, idempotency_key),
      KEY ix_ft_sender (sender_member_id, created_at),
      KEY ix_ft_receiver (receiver_member_id, created_at),
      KEY ix_ft_status (status),
      KEY ix_ft_created (created_at),
      CONSTRAINT fk_ft_society FOREIGN KEY (society_id) REFERENCES societies (id) ON DELETE CASCADE,
      CONSTRAINT fk_ft_sender_member FOREIGN KEY (sender_member_id) REFERENCES members (id),
      CONSTRAINT fk_ft_sender_acct FOREIGN KEY (sender_account_id) REFERENCES savings_accounts (id),
      CONSTRAINT fk_ft_receiver_member FOREIGN KEY (receiver_member_id) REFERENCES members (id),
      CONSTRAINT fk_ft_receiver_acct FOREIGN KEY (receiver_account_id) REFERENCES savings_accounts (id),
      CONSTRAINT fk_ft_journal FOREIGN KEY (journal_entry_id) REFERENCES journal_entries (id) ON DELETE SET NULL,
      CONSTRAINT fk_ft_rev_journal FOREIGN KEY (reversal_journal_id) REFERENCES journal_entries (id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await execute(`
    CREATE TABLE IF NOT EXISTS transfer_security_logs (
      id          CHAR(36)    NOT NULL,
      member_id   CHAR(36)    DEFAULT NULL,
      event_type  VARCHAR(60) NOT NULL,
      severity    VARCHAR(20) NOT NULL DEFAULT 'info',
      description TEXT        NOT NULL,
      metadata    JSON        DEFAULT NULL,
      ip_address  VARCHAR(60) DEFAULT NULL,
      created_at  DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      PRIMARY KEY (id),
      KEY ix_tsl_member (member_id, created_at),
      KEY ix_tsl_severity (severity, created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await execute(`
    CREATE TABLE IF NOT EXISTS transfer_disputes (
      id                   CHAR(36)    NOT NULL,
      transfer_id          CHAR(36)    NOT NULL,
      raised_by_member_id  CHAR(36)    NOT NULL,
      reason               TEXT        NOT NULL,
      status               VARCHAR(20) NOT NULL DEFAULT 'open',
      resolution_notes     TEXT        DEFAULT NULL,
      first_approved_by    CHAR(36)    DEFAULT NULL,
      first_approved_at    DATETIME(6) DEFAULT NULL,
      second_approved_by   CHAR(36)    DEFAULT NULL,
      second_approved_at   DATETIME(6) DEFAULT NULL,
      resolved_by          CHAR(36)    DEFAULT NULL,
      resolved_at          DATETIME(6) DEFAULT NULL,
      created_at           DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      updated_at           DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
      PRIMARY KEY (id),
      KEY ix_td_transfer (transfer_id),
      KEY ix_td_status (status),
      CONSTRAINT fk_td_transfer FOREIGN KEY (transfer_id) REFERENCES fund_transfers (id) ON DELETE CASCADE,
      CONSTRAINT fk_td_member FOREIGN KEY (raised_by_member_id) REFERENCES members (id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await execute(`
    CREATE TABLE IF NOT EXISTS transaction_notifications (
      id            CHAR(36)     NOT NULL,
      member_id     CHAR(36)     NOT NULL,
      transfer_id   CHAR(36)     DEFAULT NULL,
      channel       VARCHAR(20)  NOT NULL DEFAULT 'in_app',
      title         VARCHAR(190) NOT NULL,
      message       TEXT         NOT NULL,
      status        VARCHAR(20)  NOT NULL DEFAULT 'sent',
      is_read       TINYINT(1)   NOT NULL DEFAULT 0,
      read_at       DATETIME(6)  DEFAULT NULL,
      error_message TEXT         DEFAULT NULL,
      created_at    DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      PRIMARY KEY (id),
      KEY ix_tn_member (member_id, is_read, created_at),
      CONSTRAINT fk_tn_member FOREIGN KEY (member_id) REFERENCES members (id) ON DELETE CASCADE,
      CONSTRAINT fk_tn_transfer FOREIGN KEY (transfer_id) REFERENCES fund_transfers (id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // Default transfer settings per society
  // Additive columns for minimum balance lock on existing installations
  const lockCols = [
    ['min_balance_lock_enabled', 'TINYINT(1) NOT NULL DEFAULT 1 AFTER high_risk_threshold'],
    ['min_balance_lock_amount', 'DECIMAL(19,2) NOT NULL DEFAULT 500.00 AFTER min_balance_lock_enabled'],
  ];
  for (const [colName, colDef] of lockCols) {
    const existingCol = await query(
      `SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'fund_transfer_settings' AND COLUMN_NAME = ?`,
      [colName],
    );
    if (existingCol.length === 0) {
      await execute(`ALTER TABLE fund_transfer_settings ADD COLUMN \`${colName}\` ${colDef}`);
    }
  }

  await execute(`
    INSERT INTO fund_transfer_settings (id, society_id, is_enabled, min_amount, max_amount, daily_limit, monthly_limit, daily_txn_limit, monthly_txn_limit, charge_type, charge_value, require_mpin, beneficiary_cooling_minutes, high_risk_threshold, min_balance_lock_enabled, min_balance_lock_amount)
    SELECT UUID(), s.id, 1, 1.00, 50000.00, 100000.00, 500000.00, 10, 100, 'flat', 0.00, 1, 0, 25000.00, 1, 500.00
      FROM societies s
     WHERE NOT EXISTS (SELECT 1 FROM fund_transfer_settings fts WHERE fts.society_id = s.id)
  `);

  // Numbering series for fund transfers
  await execute(`
    INSERT INTO numbering_series (id, society_id, series_key, label, prefix, next_number, padding, created_at, updated_at)
    SELECT UUID(), s.id, 'fund_transfer', 'Fund Transfer Reference', 'FT-', 1, 6, NOW(6), NOW(6)
      FROM societies s
     WHERE NOT EXISTS (SELECT 1 FROM numbering_series ns WHERE ns.society_id = s.id AND ns.series_key = 'fund_transfer')
  `);

  // Seed RBAC permissions for fund_transfer module
  const actions = ['view', 'manage', 'settings', 'security', 'reverse', 'approve_reversal', 'export'];
  for (const act of actions) {
    await execute(
      `INSERT INTO permissions (id, module, action, created_at)
       SELECT UUID(), 'fund_transfer', ?, NOW(6)
       WHERE NOT EXISTS (SELECT 1 FROM permissions WHERE module = 'fund_transfer' AND action = ?)`,
      [act, act],
    );
  }

  const roleGrants = {
    society_admin: ['view', 'manage', 'settings', 'security', 'reverse', 'approve_reversal', 'export'],
    manager: ['view', 'manage', 'security', 'reverse', 'export'],
    accountant: ['view', 'reverse', 'approve_reversal', 'export'],
    cashier: ['view'],
    staff: ['view'],
  };

  const permRows = await query(`SELECT id, action FROM permissions WHERE module = 'fund_transfer'`);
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

  console.log('[migrate] fund transfer schema & seeds verified.');
}
