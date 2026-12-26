import { execute } from '../db.js';

export async function migrateSavingsMonthlyReports() {
  await execute(`
    CREATE TABLE IF NOT EXISTS savings_monthly_reports (
      id VARCHAR(36) PRIMARY KEY,
      society_id VARCHAR(36) NOT NULL,
      report_year INT NOT NULL,
      report_month INT NOT NULL,
      period_start DATE NOT NULL,
      period_end DATE NOT NULL,
      opening_balance DECIMAL(15,2) NOT NULL DEFAULT 0.00,
      total_deposits DECIMAL(15,2) NOT NULL DEFAULT 0.00,
      total_withdrawals DECIMAL(15,2) NOT NULL DEFAULT 0.00,
      net_deposits DECIMAL(15,2) NOT NULL DEFAULT 0.00,
      other_adjustments DECIMAL(15,2) NOT NULL DEFAULT 0.00,
      closing_balance DECIMAL(15,2) NOT NULL DEFAULT 0.00,
      deposit_count INT NOT NULL DEFAULT 0,
      withdrawal_count INT NOT NULL DEFAULT 0,
      report_payload LONGTEXT NOT NULL,
      status VARCHAR(20) NOT NULL DEFAULT 'finalized',
      generated_by VARCHAR(36) NULL,
      generated_at DATETIME NOT NULL,
      UNIQUE KEY uniq_society_month (society_id, report_year, report_month),
      KEY idx_smr_society_period (society_id, period_start, period_end)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
}
