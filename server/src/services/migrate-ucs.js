import { execute, query } from '../db.js';
import { newId } from '../lib/util.js';

const UCS_PERMISSIONS = [
  ['ucs', 'view', 'View Unity Credit Score profiles, assessments, and reports'],
  ['ucs', 'manage', 'Enrol members and run UCS assessment cycles'],
  ['ucs', 'adjust', 'Confirm loan defaults and apply manual UCS adjustments or waivers'],
  ['ucs', 'approve_eligibility', 'Approve, hold, reject, or revoke UCS loan eligibility and notifications'],
  ['ucs', 'configure', 'Configure UCS rules, feature flag, and eligibility tiers'],
];

/**
 * Additive, idempotent migration for the 6-table Unity Credit Score (UCS) module.
 * Never drops, truncates, or alters existing operational tables.
 */
export async function migrateUcs() {
  await execute(`
    CREATE TABLE IF NOT EXISTS ucs_settings (
      id CHAR(36) NOT NULL PRIMARY KEY,
      society_id CHAR(36) NOT NULL,
      enabled TINYINT(1) NOT NULL DEFAULT 0,
      initial_score INT NOT NULL DEFAULT 900,
      max_score INT NOT NULL DEFAULT 900,
      min_score INT NOT NULL DEFAULT -100,
      first_assessment_days INT NOT NULL DEFAULT 90,
      cycle_days INT NOT NULL DEFAULT 30,
      daily_deposit_leaves INT NOT NULL DEFAULT 10,
      missed_deposit_penalty INT NOT NULL DEFAULT 1,
      missed_emi_penalty INT NOT NULL DEFAULT 10,
      loan_default_penalty INT NOT NULL DEFAULT 1000,
      emi_grace_days INT NOT NULL DEFAULT 0,
      historical_enrolment_policy ENUM('fresh_observation','manual_review') NOT NULL DEFAULT 'fresh_observation',
      auto_notify_eligibility TINYINT(1) NOT NULL DEFAULT 0,
      updated_by CHAR(36) NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uq_ucs_settings_society (society_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await execute(`
    CREATE TABLE IF NOT EXISTS ucs_eligibility_tiers (
      id CHAR(36) NOT NULL PRIMARY KEY,
      society_id CHAR(36) NOT NULL,
      tier_name VARCHAR(80) NOT NULL,
      min_score INT NOT NULL DEFAULT 750,
      max_score INT NOT NULL DEFAULT 900,
      min_membership_days INT NOT NULL DEFAULT 90,
      min_savings_balance DECIMAL(14,2) NOT NULL DEFAULT 0.00,
      min_share_capital DECIMAL(14,2) NOT NULL DEFAULT 0.00,
      max_missed_deposit_days INT NOT NULL DEFAULT 10,
      max_missed_emis INT NOT NULL DEFAULT 0,
      max_active_loans INT NOT NULL DEFAULT 1,
      allow_confirmed_default TINYINT(1) NOT NULL DEFAULT 0,
      require_kyc_verified TINYINT(1) NOT NULL DEFAULT 1,
      max_loan_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
      eligible_product_ids_json JSON NULL,
      requires_super_admin_approval TINYINT(1) NOT NULL DEFAULT 1,
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      created_by CHAR(36) NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uq_ucs_tier_name (society_id, tier_name)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await execute(`
    CREATE TABLE IF NOT EXISTS ucs_member_profiles (
      id CHAR(36) NOT NULL PRIMARY KEY,
      society_id CHAR(36) NOT NULL,
      member_id CHAR(36) NOT NULL,
      enrolment_date DATE NOT NULL,
      observation_start_date DATE NOT NULL,
      initial_score INT NOT NULL DEFAULT 900,
      current_score INT NOT NULL DEFAULT 900,
      previous_score INT NULL,
      first_assessment_date DATE NOT NULL,
      last_assessment_date DATE NULL,
      next_assessment_date DATE NOT NULL,
      total_deducted_points INT NOT NULL DEFAULT 0,
      assessment_status ENUM('observation','assessed','frozen') NOT NULL DEFAULT 'observation',
      eligibility_status ENUM('not_eligible','pending_review','approved','hold','rejected','revoked') NOT NULL DEFAULT 'not_eligible',
      matched_tier_id CHAR(36) NULL,
      approved_limit DECIMAL(14,2) NULL,
      eligibility_remarks TEXT NULL,
      approved_by CHAR(36) NULL,
      approved_at DATETIME NULL,
      notification_authorized TINYINT(1) NOT NULL DEFAULT 0,
      notification_sent_at DATETIME NULL,
      notification_id CHAR(36) NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uq_ucs_member (society_id, member_id),
      KEY idx_ucs_next_assessment (society_id, assessment_status, next_assessment_date),
      KEY idx_ucs_eligibility (society_id, eligibility_status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await execute(`
    CREATE TABLE IF NOT EXISTS ucs_assessments (
      id CHAR(36) NOT NULL PRIMARY KEY,
      society_id CHAR(36) NOT NULL,
      member_id CHAR(36) NOT NULL,
      profile_id CHAR(36) NOT NULL,
      cycle_key VARCHAR(64) NOT NULL,
      cycle_type ENUM('initial_90d','recurring_30d') NOT NULL,
      period_start DATE NOT NULL,
      period_end DATE NOT NULL,
      opening_score INT NOT NULL,
      working_days_count INT NOT NULL DEFAULT 0,
      deposited_days_count INT NOT NULL DEFAULT 0,
      leaves_used INT NOT NULL DEFAULT 0,
      missed_deposit_days INT NOT NULL DEFAULT 0,
      missed_emis_count INT NOT NULL DEFAULT 0,
      defaults_count INT NOT NULL DEFAULT 0,
      deposit_penalty INT NOT NULL DEFAULT 0,
      emi_penalty INT NOT NULL DEFAULT 0,
      default_penalty INT NOT NULL DEFAULT 0,
      manual_delta INT NOT NULL DEFAULT 0,
      closing_score INT NOT NULL,
      period_breakdown_json JSON NULL,
      rule_snapshot_json JSON NOT NULL,
      created_by CHAR(36) NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_ucs_assessment_cycle (society_id, member_id, cycle_key),
      UNIQUE KEY uq_ucs_assessment_period (society_id, member_id, period_start, period_end),
      KEY idx_ucs_assessment_member (society_id, member_id, created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // Additive columns/enum support for manual & provisional assessments
  await execute(`
    ALTER TABLE ucs_assessments
      MODIFY COLUMN cycle_type ENUM('initial_90d','recurring_30d','manual_provisional','manual_assessed') NOT NULL,
      ADD COLUMN IF NOT EXISTS is_provisional TINYINT(1) NOT NULL DEFAULT 0 AFTER cycle_type,
      ADD COLUMN IF NOT EXISTS assessment_reason VARCHAR(500) NULL AFTER rule_snapshot_json,
      DROP INDEX IF EXISTS uq_ucs_assessment_period
  `);

  await execute(`
    CREATE TABLE IF NOT EXISTS ucs_score_events (
      id CHAR(36) NOT NULL PRIMARY KEY,
      society_id CHAR(36) NOT NULL,
      member_id CHAR(36) NOT NULL,
      assessment_id CHAR(36) NULL,
      event_type ENUM('missed_deposit','missed_emi','loan_default','manual_adjustment','waiver') NOT NULL,
      source_type VARCHAR(48) NOT NULL,
      source_id VARCHAR(120) NOT NULL,
      event_date DATE NOT NULL,
      points_delta INT NOT NULL,
      reason VARCHAR(500) NOT NULL,
      status ENUM('applied','pending_confirmation','waived','rejected') NOT NULL DEFAULT 'applied',
      idempotency_key VARCHAR(160) NOT NULL,
      created_by CHAR(36) NULL,
      confirmed_by CHAR(36) NULL,
      confirmed_at DATETIME NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_ucs_source_dedup (society_id, member_id, event_type, source_type, source_id),
      UNIQUE KEY uq_ucs_event_idempotency (idempotency_key),
      KEY idx_ucs_events_member (society_id, member_id, event_date)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await execute(`
    CREATE TABLE IF NOT EXISTS ucs_job_runs (
      id CHAR(36) NOT NULL PRIMARY KEY,
      society_id CHAR(36) NOT NULL,
      job_type VARCHAR(64) NOT NULL,
      run_key VARCHAR(80) NOT NULL,
      status ENUM('running','completed','failed') NOT NULL DEFAULT 'running',
      members_processed INT NOT NULL DEFAULT 0,
      assessments_created INT NOT NULL DEFAULT 0,
      error_message TEXT NULL,
      started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      completed_at DATETIME NULL,
      UNIQUE KEY uq_ucs_job_run (society_id, job_type, run_key)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // Seed default disabled ucs_settings per society (idempotent)
  const societies = await query('SELECT id FROM societies');
  for (const s of societies) {
    await execute(
      `INSERT IGNORE INTO ucs_settings (id, society_id, enabled) VALUES (?, ?, 0)`,
      [newId(), s.id],
    );
  }

  // Seed Super Admin-only UCS permissions (idempotent)
  for (const [mod, action] of UCS_PERMISSIONS) {
    await execute(
      `INSERT IGNORE INTO permissions (id, module, action) VALUES (?, ?, ?)`,
      [newId(), mod, action],
    );
    const permRows = await query('SELECT id FROM permissions WHERE module = ? AND action = ?', [mod, action]);
    if (permRows[0]) {
      await execute(
        `INSERT IGNORE INTO role_permissions (id, role_code, permission_id) VALUES (?, 'super_admin', ?)`,
        [newId(), permRows[0].id],
      );
    }
  }
}
