import { execute, query, queryOne } from '../db.js';

async function ensureColumn(table, column, definition) {
  const row = await queryOne(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column],
  );
  if (!row) {
    await execute(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

async function ensureIndex(table, indexName, sql) {
  const row = await queryOne(
    `SELECT INDEX_NAME FROM INFORMATION_SCHEMA.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?`,
    [table, indexName],
  );
  if (!row) {
    await execute(sql);
  }
}

export async function migrateProductionModules() {
  console.log('[migrate] checking notifications, compliance, and DR schema...');

  // 1. Enhance transaction_notifications for external async delivery + outbox retries
  await ensureColumn('transaction_notifications', 'event_type', 'VARCHAR(60) DEFAULT NULL AFTER channel');
  await ensureColumn('transaction_notifications', 'recipient_address', 'VARCHAR(190) DEFAULT NULL AFTER event_type');
  await ensureColumn('transaction_notifications', 'idempotency_key', 'VARCHAR(160) DEFAULT NULL AFTER recipient_address');
  await ensureColumn('transaction_notifications', 'provider_name', 'VARCHAR(60) DEFAULT NULL AFTER status');
  await ensureColumn('transaction_notifications', 'provider_ref', 'VARCHAR(190) DEFAULT NULL AFTER provider_name');
  await ensureColumn('transaction_notifications', 'attempt_count', 'INT NOT NULL DEFAULT 0 AFTER provider_ref');
  await ensureColumn('transaction_notifications', 'max_attempts', 'INT NOT NULL DEFAULT 5 AFTER attempt_count');
  await ensureColumn('transaction_notifications', 'next_retry_at', 'DATETIME(6) DEFAULT NULL AFTER max_attempts');
  await ensureColumn('transaction_notifications', 'sent_at', 'DATETIME(6) DEFAULT NULL AFTER next_retry_at');
  await ensureColumn('transaction_notifications', 'delivered_at', 'DATETIME(6) DEFAULT NULL AFTER sent_at');

  await ensureIndex(
    'transaction_notifications',
    'uq_tn_idempotency',
    'ALTER TABLE transaction_notifications ADD UNIQUE KEY uq_tn_idempotency (idempotency_key)',
  );
  await ensureIndex(
    'transaction_notifications',
    'ix_tn_queue',
    'ALTER TABLE transaction_notifications ADD KEY ix_tn_queue (status, next_retry_at)',
  );

  // 2. Legal & Regulatory Compliance Deliverables & Approvals
  await execute(`
    CREATE TABLE IF NOT EXISTS compliance_documents (
      id                 CHAR(36)     NOT NULL,
      society_id         CHAR(36)     NOT NULL,
      doc_key            VARCHAR(80)  NOT NULL,
      title              VARCHAR(190) NOT NULL,
      category           VARCHAR(60)  NOT NULL,
      version            VARCHAR(30)  NOT NULL DEFAULT '1.0',
      summary            TEXT         DEFAULT NULL,
      document_path      VARCHAR(255) DEFAULT NULL,
      status             VARCHAR(30)  NOT NULL DEFAULT 'pending_review',
      submitted_by       CHAR(36)     DEFAULT NULL,
      submitted_at       DATETIME(6)  DEFAULT NULL,
      reviewed_by        CHAR(36)     DEFAULT NULL,
      reviewed_at        DATETIME(6)  DEFAULT NULL,
      approved_by_name   VARCHAR(190) DEFAULT NULL,
      approval_reference VARCHAR(120) DEFAULT NULL,
      expires_at         DATE         DEFAULT NULL,
      review_notes       TEXT         DEFAULT NULL,
      created_at         DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      updated_at         DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
      PRIMARY KEY (id),
      UNIQUE KEY uq_compliance_doc_key (society_id, doc_key),
      KEY ix_compliance_status (status),
      CONSTRAINT fk_cd_society FOREIGN KEY (society_id) REFERENCES societies (id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  const complianceSeeds = [
    ['legal_review_checklist', 'Legal & Regulatory Review Checklist', 'Legal Assessment', 'docs/compliance/LEGAL_COMPLIANCE_PACK.md'],
    ['bylaws_authority_review', 'Society Registration, Cooperative Law & Bylaws Authority', 'Legal Assessment', 'docs/compliance/LEGAL_COMPLIANCE_PACK.md'],
    ['rbi_regulatory_assessment', 'RBI & Payment System Regulatory Assessment', 'Regulatory', 'docs/compliance/LEGAL_COMPLIANCE_PACK.md'],
    ['data_protection_review', 'Data Protection & Privacy Compliance Review', 'Privacy', 'docs/compliance/LEGAL_COMPLIANCE_PACK.md'],
    ['society_operating_policy', 'Society Operating Policy (Internal Transfers)', 'Policy', 'docs/compliance/LEGAL_COMPLIANCE_PACK.md'],
    ['internal_transfer_policy', 'Internal Fund Transfer Limits & Fee Policy', 'Policy', 'docs/compliance/LEGAL_COMPLIANCE_PACK.md'],
    ['member_terms_conditions', 'Member Terms & Conditions for Fund Transfers', 'Member Disclosure', 'docs/compliance/LEGAL_COMPLIANCE_PACK.md'],
    ['privacy_disclosure', 'Member Privacy & Data Disclosure Notice', 'Member Disclosure', 'docs/compliance/LEGAL_COMPLIANCE_PACK.md'],
    ['dispute_policy', 'Transaction Dispute & Investigation Policy', 'Operations', 'docs/compliance/LEGAL_COMPLIANCE_PACK.md'],
    ['reversal_refund_policy', 'Reversal & Refund Procedure Policy', 'Operations', 'docs/compliance/LEGAL_COMPLIANCE_PACK.md'],
  ];

  for (const [docKey, title, category, docPath] of complianceSeeds) {
    await execute(
      `INSERT INTO compliance_documents (id, society_id, doc_key, title, category, document_path, status)
       SELECT UUID(), s.id, ?, ?, ?, ?, 'pending_review'
         FROM societies s
        WHERE NOT EXISTS (
          SELECT 1 FROM compliance_documents cd WHERE cd.society_id = s.id AND cd.doc_key = ?
        )`,
      [docKey, title, category, docPath, docKey],
    );
  }

  // 3. Member Consent Tracking
  await execute(`
    CREATE TABLE IF NOT EXISTS member_consents (
      id           CHAR(36)     NOT NULL,
      member_id    CHAR(36)     NOT NULL,
      consent_type VARCHAR(60)  NOT NULL,
      version      VARCHAR(30)  NOT NULL DEFAULT '1.0',
      accepted_at  DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      ip_address   VARCHAR(60)  DEFAULT NULL,
      user_agent   VARCHAR(255) DEFAULT NULL,
      PRIMARY KEY (id),
      UNIQUE KEY uq_member_consent (member_id, consent_type, version),
      CONSTRAINT fk_mc_member FOREIGN KEY (member_id) REFERENCES members (id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // 4. Backup & DR Verification Logs
  await execute(`
    CREATE TABLE IF NOT EXISTS backup_verification_logs (
      id                     CHAR(36)     NOT NULL,
      filename               VARCHAR(190) NOT NULL,
      sha256_checksum        VARCHAR(128) NOT NULL,
      size_bytes             BIGINT       NOT NULL,
      encrypted_copy_path    VARCHAR(255) DEFAULT NULL,
      is_verified            TINYINT(1)   NOT NULL DEFAULT 1,
      pitr_binlog_enabled    TINYINT(1)   NOT NULL DEFAULT 0,
      binlog_file            VARCHAR(120) DEFAULT NULL,
      binlog_pos             BIGINT       DEFAULT NULL,
      reconciliation_passed  TINYINT(1)   DEFAULT NULL,
      reconciliation_summary JSON         DEFAULT NULL,
      verified_by            CHAR(36)     DEFAULT NULL,
      created_at             DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      PRIMARY KEY (id),
      KEY ix_bvl_filename (filename, created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // 4b. Refresh Tokens (SHA-256 hashed, rotation + replay protection)
  await migrateMemberSessions();

  // 5. RBAC Permissions for notifications & compliance
  const permDefs = [
    ['notifications', ['view', 'manage', 'retry']],
    ['compliance', ['view', 'submit', 'approve', 'manage']],
  ];
  for (const [mod, actions] of permDefs) {
    for (const act of actions) {
      await execute(
        `INSERT INTO permissions (id, module, action, created_at)
         SELECT UUID(), ?, ?, NOW(6)
         WHERE NOT EXISTS (SELECT 1 FROM permissions WHERE module = ? AND action = ?)`,
        [mod, act, mod, act],
      );
    }
  }

  const roleGrants = {
    society_admin: [
      ['notifications', 'view'],
      ['notifications', 'manage'],
      ['notifications', 'retry'],
      ['compliance', 'view'],
      ['compliance', 'submit'],
      ['compliance', 'approve'],
      ['compliance', 'manage'],
    ],
    manager: [
      ['notifications', 'view'],
      ['notifications', 'retry'],
      ['compliance', 'view'],
      ['compliance', 'submit'],
    ],
  };

  for (const [roleCode, pairs] of Object.entries(roleGrants)) {
    const roleExists = await query(`SELECT code FROM roles WHERE code = ? LIMIT 1`, [roleCode]);
    if (!roleExists.length) continue;
    for (const [mod, act] of pairs) {
      const p = await queryOne(`SELECT id FROM permissions WHERE module = ? AND action = ? LIMIT 1`, [mod, act]);
      if (!p) continue;
      await execute(
        `INSERT INTO role_permissions (id, role_code, permission_id, created_at)
         SELECT UUID(), ?, ?, NOW(6)
         WHERE NOT EXISTS (SELECT 1 FROM role_permissions WHERE role_code = ? AND permission_id = ?)`,
        [roleCode, p.id, roleCode, p.id],
      );
    }
  }

  console.log('[migrate] notifications, compliance, and DR schema verified.');
}

export async function migrateMemberSessions() {
  await execute(`
    CREATE TABLE IF NOT EXISTS refresh_tokens (
      id               CHAR(36)     NOT NULL,
      token_hash       VARCHAR(128) NOT NULL,
      family_id        CHAR(36)     NOT NULL,
      subject_type     VARCHAR(20)  NOT NULL,
      subject_id       CHAR(36)     NOT NULL,
      expires_at       DATETIME(6)  NOT NULL,
      revoked_at       DATETIME(6)  DEFAULT NULL,
      replaced_by_hash VARCHAR(128) DEFAULT NULL,
      ip_address       VARCHAR(60)  DEFAULT NULL,
      user_agent       VARCHAR(255) DEFAULT NULL,
      created_at       DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      PRIMARY KEY (id),
      UNIQUE KEY uq_rt_token_hash (token_hash),
      KEY ix_rt_subject (subject_type, subject_id),
      KEY ix_rt_active_session (family_id, subject_type, subject_id, revoked_at, expires_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // NULL identifies pre-upgrade sessions and staff rows.
  await ensureColumn('refresh_tokens', 'device_public_key', 'VARCHAR(256) DEFAULT NULL');
  await ensureColumn('refresh_tokens', 'session_started_at', 'DATETIME(6) DEFAULT NULL');
  await ensureColumn('refresh_tokens', 'last_activity_at', 'DATETIME(6) DEFAULT NULL');
}
