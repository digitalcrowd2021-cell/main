import { execute, query, queryOne, transaction } from '../db.js';
import { newId, today } from '../lib/util.js';
import { recognizeUpfrontInterestForLoan } from './loans.js';

async function ensureColumn(table, column, definition) {
  const exists = await queryOne(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column],
  );
  if (!exists) {
    await execute(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
  }
}

export async function migrateCaUpgrade() {
  console.log('[migrate] checking CA audit, loan frequency, FD rates & period lock schema...');

  // 1. Loan products & applications additive columns
  await ensureColumn('loan_products', 'repayment_frequency', "VARCHAR(20) NOT NULL DEFAULT 'monthly'");
  await ensureColumn('loan_products', 'interest_period', "VARCHAR(20) NOT NULL DEFAULT 'annual'");
  await ensureColumn('loan_products', 'processing_fee_rate', 'DECIMAL(6,2) NOT NULL DEFAULT 0.00');
  await ensureColumn('loan_products', 'late_penalty_rate', 'DECIMAL(6,2) NOT NULL DEFAULT 0.00');
  await ensureColumn('loan_products', 'interest_collection_policy', "VARCHAR(40) NOT NULL DEFAULT 'periodic'");
  await ensureColumn('loan_products', 'tenure_months', 'INT NULL DEFAULT NULL');
  await ensureColumn('loan_products', 'tenure_days', 'INT NOT NULL DEFAULT 0');
  await ensureColumn('loan_products', 'max_tenure_days', 'INT NULL DEFAULT NULL');

  await ensureColumn('loan_applications', 'repayment_frequency', "VARCHAR(20) NOT NULL DEFAULT 'monthly'");
  await ensureColumn('loan_applications', 'interest_period', "VARCHAR(20) NOT NULL DEFAULT 'annual'");
  await ensureColumn('loan_applications', 'repayment_weekday', 'TINYINT NULL');
  await ensureColumn('loan_applications', 'repayment_day_of_month', 'TINYINT NULL');
  await ensureColumn('loan_applications', 'processing_fee_amount', 'DECIMAL(18,2) NOT NULL DEFAULT 0.00');
  await ensureColumn('loan_applications', 'late_penalty_rate', 'DECIMAL(6,2) NOT NULL DEFAULT 0.00');
  await ensureColumn('loan_applications', 'terms_confirmed_at', 'DATETIME(6) NULL');
  await ensureColumn('loan_applications', 'terms_confirmed_by', 'CHAR(36) NULL');
  await ensureColumn('loan_applications', 'day_count_convention', "VARCHAR(20) NOT NULL DEFAULT 'actual_365'");
  await ensureColumn('loan_applications', 'interest_collection_policy', "VARCHAR(40) NOT NULL DEFAULT 'periodic'");
  await ensureColumn('loan_applications', 'tenure_days', 'INT NOT NULL DEFAULT 0');
  await ensureColumn('loan_applications', 'maturity_date', 'DATE NULL');

  await ensureColumn('loan_disbursements', 'gross_amount', 'DECIMAL(18,2) NOT NULL DEFAULT 0.00');
  await ensureColumn('loan_disbursements', 'upfront_interest_enabled', 'TINYINT(1) NOT NULL DEFAULT 0');
  await ensureColumn('loan_disbursements', 'upfront_interest_amount', 'DECIMAL(18,2) NOT NULL DEFAULT 0.00');
  await ensureColumn('loan_disbursements', 'net_disbursement_amount', 'DECIMAL(18,2) NOT NULL DEFAULT 0.00');
  await ensureColumn('loan_disbursements', 'interest_period_days', 'INT NULL');
  await ensureColumn('loan_disbursements', 'interest_destination_code', "VARCHAR(20) NOT NULL DEFAULT '2410'");
  await ensureColumn('loan_disbursements', 'upfront_interest_ref', 'VARCHAR(60) NULL');

  await ensureColumn('loan_schedules', 'opening_principal', 'DECIMAL(18,2) NOT NULL DEFAULT 0.00');
  await ensureColumn('loan_schedules', 'actual_days', 'INT NOT NULL DEFAULT 0');

  await ensureColumn('loan_repayments', 'idempotency_key', 'VARCHAR(120) NULL');
  await ensureColumn('loan_repayments', 'reference_no', 'VARCHAR(120) NULL');

  await execute(`
    CREATE TABLE IF NOT EXISTS loan_schedule_revisions (
      id CHAR(36) NOT NULL,
      application_id CHAR(36) NOT NULL,
      revision_no INT NOT NULL DEFAULT 1,
      reason VARCHAR(190) NOT NULL,
      previous_terms_json JSON NULL,
      previous_schedule_json JSON NOT NULL,
      created_by CHAR(36) NULL,
      created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      PRIMARY KEY (id),
      KEY ix_sched_rev_app (application_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // 2. FD Interest Rates table (tenure & category wise with effective dates)
  await execute(`
    CREATE TABLE IF NOT EXISTS fd_interest_rates (
      id CHAR(36) NOT NULL,
      society_id CHAR(36) NOT NULL,
      product_id CHAR(36) NULL,
      min_tenure_months INT NOT NULL DEFAULT 1,
      max_tenure_months INT NOT NULL DEFAULT 120,
      member_category VARCHAR(40) NOT NULL DEFAULT 'all',
      interest_rate DECIMAL(6,2) NOT NULL,
      effective_from DATE NOT NULL,
      effective_to DATE NULL,
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      created_by CHAR(36) NULL,
      updated_by CHAR(36) NULL,
      created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
      PRIMARY KEY (id),
      KEY ix_fd_rates_society (society_id, is_active, effective_from),
      CONSTRAINT fk_fd_rates_society FOREIGN KEY (society_id) REFERENCES societies (id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // 3. Financial Period Locks table
  await execute(`
    CREATE TABLE IF NOT EXISTS financial_period_locks (
      id CHAR(36) NOT NULL,
      society_id CHAR(36) NOT NULL,
      lock_until_date DATE NOT NULL,
      reason TEXT NULL,
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      locked_by CHAR(36) NULL,
      created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
      PRIMARY KEY (id),
      KEY ix_fin_locks_society (society_id, is_active)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // 4. Chart of Accounts additions & deposit liability alignment (without duplicating existing codes)
  await execute(
    `UPDATE account_heads
        SET name = 'Daily Deposits'
      WHERE code = '2300' AND name = 'Recurring Deposit Liability'`,
  );

  const extraHeads = [
    { code: '2000', name: 'Member Savings Deposits', account_type: 'liability' },
    { code: '2100', name: 'Fixed Deposits', account_type: 'liability' },
    { code: '2200', name: 'Recurring Deposits', account_type: 'liability' },
    { code: '2300', name: 'Daily Deposits', account_type: 'liability' },
    { code: '2400', name: 'Interest Payable', account_type: 'liability' },
    { code: '2410', name: 'Unearned Loan Interest', account_type: 'liability' },
    { code: '3200', name: 'Retained Earnings', account_type: 'equity' },
    { code: '4210', name: 'Audit Fee Income', account_type: 'income' },
    { code: '4300', name: 'Penalty & Late Fee Income', account_type: 'income' },
    { code: '5000', name: 'Interest Expense on Deposits', account_type: 'expense' },
    { code: '5101', name: 'Registration Challans / Fees', account_type: 'expense' },
    { code: '5700', name: 'Audit Fees', account_type: 'expense' },
  ];
  const societies = await query('SELECT id FROM societies');
  for (const s of societies) {
    for (const h of extraHeads) {
      await execute(
        `INSERT INTO account_heads (id, society_id, code, name, account_type, is_cash, is_bank, is_system, is_active)
         SELECT ?, ?, ?, ?, ?, 0, 0, 1, 1 FROM DUAL
          WHERE NOT EXISTS (SELECT 1 FROM account_heads WHERE society_id = ? AND code = ?)`,
        [newId(), s.id, h.code, h.name, h.account_type, s.id, h.code],
      );
    }
  }

  // 5. CA / Auditor Role & Permissions
  await execute(
    `INSERT INTO roles (code, name, description, is_system, sort_order)
     SELECT 'ca_auditor', 'CA / Auditor', 'Read-only Chartered Accountant & Statutory Auditor access across all financial reports and ledgers', 1, 80
     FROM DUAL
     WHERE NOT EXISTS (SELECT 1 FROM roles WHERE code = 'ca_auditor')`,
  );

  const newPerms = [
    ['ca_audit', 'view'],
    ['ca_audit', 'export'],
    ['accounting', 'lock'],
  ];
  for (const [mod, act] of newPerms) {
    await execute(
      `INSERT INTO permissions (id, module, action)
       SELECT ?, ?, ? FROM DUAL
       WHERE NOT EXISTS (SELECT 1 FROM permissions WHERE module = ? AND action = ?)`,
      [newId(), mod, act, mod, act],
    );
  }

  // Grant read-only permissions to ca_auditor
  const caPerms = [
    ['dashboard', 'view'],
    ['society', 'view'],
    ['members', 'view'],
    ['share_capital', 'view'],
    ['savings', 'view'],
    ['deposits', 'view'],
    ['loans', 'view'],
    ['collections', 'view'],
    ['accounting', 'view'],
    ['expenses', 'view'],
    ['reports', 'view'],
    ['audit', 'view'],
    ['fund_transfer', 'view'],
    ['membership_fee', 'view'],
    ['ca_audit', 'view'],
    ['ca_audit', 'export'],
  ];
  for (const [mod, act] of caPerms) {
    await execute(
      `INSERT INTO role_permissions (id, role_code, permission_id)
       SELECT ?, 'ca_auditor', p.id FROM permissions p
        WHERE p.module = ? AND p.action = ?
          AND NOT EXISTS (
            SELECT 1 FROM role_permissions rp WHERE rp.role_code = 'ca_auditor' AND rp.permission_id = p.id
          )`,
      [newId(), mod, act],
    );
  }

  // Also grant ca_audit:view & export to society_admin and accountant
  for (const roleCode of ['society_admin', 'accountant']) {
    for (const [mod, act] of [
      ['ca_audit', 'view'],
      ['ca_audit', 'export'],
    ]) {
      await execute(
        `INSERT INTO role_permissions (id, role_code, permission_id)
         SELECT ?, ?, p.id FROM permissions p
          WHERE p.module = ? AND p.action = ?
            AND NOT EXISTS (
              SELECT 1 FROM role_permissions rp WHERE rp.role_code = ? AND rp.permission_id = p.id
            )`,
        [newId(), roleCode, mod, act, roleCode],
      );
    }
  }

  // 6. Standardize Financial Year start to April 1 (Indian statutory FY) when left at operations start date or NULL
  await execute(
    `UPDATE societies
        SET financial_year_start = '2026-04-01'
      WHERE financial_year_start IS NULL OR financial_year_start = '2026-09-21'`,
  );

  // 7. Idempotent backfill: recognize earned upfront interest (2410 -> 4000) for already-closed upfront loans
  const closedUpfrontLoans = await query(
    `SELECT la.id, la.society_id, la.member_id, la.application_number,
            COALESCE(MAX(lr.txn_date), DATE(la.updated_at)) AS close_date
       FROM loan_applications la
       JOIN loan_disbursements ld ON ld.application_id = la.id
       LEFT JOIN loan_repayments lr ON lr.application_id = la.id AND lr.is_reversed = 0
      WHERE la.status = 'closed'
        AND ld.status = 'completed'
        AND ld.upfront_interest_enabled = 1
        AND ld.upfront_interest_amount > 0
        AND ld.interest_destination_code = '2410'
      GROUP BY la.id, la.society_id, la.member_id, la.application_number, la.updated_at`,
  );
  for (const app of closedUpfrontLoans) {
    await transaction(async (tx) => {
      await recognizeUpfrontInterestForLoan(tx, null, app, app.close_date || today(), null);
    });
  }

  console.log('[migrate] CA audit, loan frequency, FD rates & period lock schema verified.');
}
