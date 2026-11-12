import { execute, query } from '../db.js';

export async function migrateExpenses() {
  console.log('[migrate] checking expenses module schema & seeds...');

  await execute(`
    CREATE TABLE IF NOT EXISTS expenses (
      id                    CHAR(36)        NOT NULL,
      society_id            CHAR(36)        NOT NULL,
      voucher_number        VARCHAR(50)     NOT NULL,
      expense_date          DATE            NOT NULL,
      account_id            CHAR(36)        NOT NULL,
      amount                DECIMAL(18,2)   NOT NULL,
      payment_mode          VARCHAR(20)     NOT NULL DEFAULT 'cash',
      paid_to               VARCHAR(255)    DEFAULT NULL,
      reference_no          VARCHAR(100)    DEFAULT NULL,
      remarks               TEXT            DEFAULT NULL,
      journal_entry_id      CHAR(36)        DEFAULT NULL,
      is_reversed           TINYINT(1)      NOT NULL DEFAULT 0,
      reversal_of           CHAR(36)        DEFAULT NULL,
      reversed_by           CHAR(36)        DEFAULT NULL,
      reversed_at           DATETIME(6)     DEFAULT NULL,
      reversal_reason       TEXT            DEFAULT NULL,
      created_by            CHAR(36)        DEFAULT NULL,
      created_at            DATETIME(6)     NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      updated_at            DATETIME(6)     NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
      PRIMARY KEY (id),
      UNIQUE KEY uq_expenses_voucher (voucher_number),
      KEY ix_expenses_society (society_id),
      KEY ix_expenses_date (expense_date),
      KEY ix_expenses_account (account_id),
      KEY ix_expenses_journal (journal_entry_id),
      KEY ix_expenses_is_reversed (is_reversed),
      CONSTRAINT fk_expenses_society FOREIGN KEY (society_id) REFERENCES societies (id) ON DELETE CASCADE,
      CONSTRAINT fk_expenses_account FOREIGN KEY (account_id) REFERENCES account_heads (id),
      CONSTRAINT fk_expenses_journal FOREIGN KEY (journal_entry_id) REFERENCES journal_entries (id) ON DELETE SET NULL,
      CONSTRAINT fk_expenses_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await execute(`
    INSERT INTO numbering_series (id, society_id, series_key, label, prefix, next_number, padding, created_at, updated_at)
    SELECT UUID(), s.id, 'expense', 'Expense Voucher', 'EXP-', 1, 4, NOW(6), NOW(6)
      FROM societies s
     WHERE NOT EXISTS (
       SELECT 1 FROM numbering_series ns WHERE ns.society_id = s.id AND ns.series_key = 'expense'
     )
  `);

  await execute(`
    INSERT INTO account_heads (id, society_id, code, name, account_type, is_cash, is_bank, is_system, is_active, created_at, updated_at)
    SELECT UUID(), s.id, t.code, t.name, t.account_type, 0, 0, 0, 1, NOW(6), NOW(6)
      FROM societies s
     CROSS JOIN (
       SELECT '1500' AS code, 'Fixed Assets' AS name, 'asset' AS account_type UNION ALL
       SELECT '1510' AS code, 'Furniture & Fixtures' AS name, 'asset' AS account_type UNION ALL
       SELECT '1520' AS code, 'Computers & IT Equipment' AS name, 'asset' AS account_type UNION ALL
       SELECT '1530' AS code, 'Office Equipment' AS name, 'asset' AS account_type UNION ALL
       SELECT '5200' AS code, 'Salary' AS name, 'expense' AS account_type UNION ALL
       SELECT '5300' AS code, 'Rent' AS name, 'expense' AS account_type UNION ALL
       SELECT '5400' AS code, 'Electricity' AS name, 'expense' AS account_type UNION ALL
       SELECT '5500' AS code, 'Stationery & Printing' AS name, 'expense' AS account_type UNION ALL
       SELECT '5600' AS code, 'Travel' AS name, 'expense' AS account_type UNION ALL
       SELECT '5700' AS code, 'Audit Fees' AS name, 'expense' AS account_type UNION ALL
       SELECT '5800' AS code, 'Miscellaneous' AS name, 'expense' AS account_type UNION ALL
       SELECT '5900' AS code, 'Fixed Assets & Equipment Maintenance' AS name, 'expense' AS account_type
     ) t
     WHERE NOT EXISTS (
       SELECT 1 FROM account_heads ah WHERE ah.society_id = s.id AND (ah.code = t.code OR ah.name = t.name)
     )
  `);

  for (const act of ['view', 'create', 'manage', 'reverse', 'export', 'print']) {
    await execute(
      `INSERT INTO permissions (id, module, action, created_at)
       SELECT UUID(), 'expenses', ?, NOW(6)
       WHERE NOT EXISTS (SELECT 1 FROM permissions WHERE module = 'expenses' AND action = ?)`,
      [act, act]
    );
  }

  await execute(`
    INSERT INTO role_permissions (id, role_code, permission_id)
    SELECT UUID(), r.role_code, p.id
      FROM permissions p
     CROSS JOIN (
       SELECT 'super_admin' AS role_code UNION ALL
       SELECT 'society_admin' AS role_code UNION ALL
       SELECT 'manager' AS role_code UNION ALL
       SELECT 'accountant' AS role_code
     ) r
     WHERE p.module = 'expenses'
       AND NOT EXISTS (
         SELECT 1 FROM role_permissions rp WHERE rp.role_code = r.role_code AND rp.permission_id = p.id
       )
  `);

  for (const act of ['view', 'manage']) {
    await execute(
      `INSERT INTO permissions (id, module, action, created_at)
       SELECT UUID(), 'backup', ?, NOW(6)
       WHERE NOT EXISTS (SELECT 1 FROM permissions WHERE module = 'backup' AND action = ?)`,
      [act, act]
    );
  }

  await execute(`
    INSERT INTO role_permissions (id, role_code, permission_id)
    SELECT UUID(), r.role_code, p.id
      FROM permissions p
     CROSS JOIN (
       SELECT 'super_admin' AS role_code UNION ALL
       SELECT 'society_admin' AS role_code
     ) r
     WHERE p.module = 'backup'
       AND NOT EXISTS (
         SELECT 1 FROM role_permissions rp WHERE rp.role_code = r.role_code AND rp.permission_id = p.id
       )
  `);

  // Sync numbering_series next_number against any existing records (e.g. from imports)
  const allSeries = await query('SELECT * FROM numbering_series');
  const targetMap = {
    journal: { table: 'journal_entries', col: 'voucher_number', hasSociety: true },
    expense: { table: 'expenses', col: 'voucher_number', hasSociety: true },
    savings_txn: { table: 'savings_transactions', col: 'txn_number', hasSociety: true },
    deposit_txn: { table: 'deposit_transactions', col: 'txn_number', hasSociety: true },
    share_txn: { table: 'share_transactions', col: 'txn_number', hasSociety: true },
    receipt: { table: 'savings_transactions', col: 'receipt_number', hasSociety: true },
    certificate: { table: 'share_certificates', col: 'certificate_number', hasSociety: true },
    member: { table: 'members', col: 'member_number', hasSociety: true },
    loan_app: { table: 'loan_applications', col: 'application_number', hasSociety: true },
    loan_repayment: { table: 'loan_repayments', col: 'txn_number', hasSociety: false },
    collection_batch: { table: 'collection_batches', col: 'batch_number', hasSociety: true },
    savings: { table: 'savings_accounts', col: 'account_number', hasSociety: false },
    deposit: { table: 'deposit_accounts', col: 'account_number', hasSociety: false },
    share: { table: 'share_accounts', col: 'account_number', hasSociety: false },
  };

  for (const s of allSeries) {
    const target = targetMap[s.series_key];
    if (!target) continue;
    let nextNum = Number(s.next_number);
    let healed = 0;
    while (true) {
      const candidate = `${s.prefix}${String(nextNum).padStart(s.padding, '0')}`;
      const sql = target.hasSociety
        ? `SELECT 1 FROM ${target.table} WHERE society_id = ? AND ${target.col} = ? LIMIT 1`
        : `SELECT 1 FROM ${target.table} WHERE ${target.col} = ? LIMIT 1`;
      const params = target.hasSociety ? [s.society_id, candidate] : [candidate];
      const rows = await query(sql, params);
      if (rows.length === 0) break;
      nextNum++;
      healed++;
    }
    if (healed > 0) {
      console.log(`[migrate] synced series ${s.series_key}: ${s.next_number} -> ${nextNum}`);
      await execute('UPDATE numbering_series SET next_number = ? WHERE id = ?', [nextNum, s.id]);
    }
  }

  console.log('[migrate] expenses & backup schema & seeds successfully verified.');
}
