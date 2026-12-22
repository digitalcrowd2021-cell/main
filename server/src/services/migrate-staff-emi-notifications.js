import { execute, query, queryOne } from '../db.js';
import { newId } from '../lib/util.js';

export async function migrateStaffEmiNotifications() {
  await execute(`
    CREATE TABLE IF NOT EXISTS staff_emi_notification_settings (
      id CHAR(36) NOT NULL,
      society_id CHAR(36) NOT NULL,
      enabled TINYINT(1) NOT NULL DEFAULT 1,
      login_popup_enabled TINYINT(1) NOT NULL DEFAULT 1,
      bell_enabled TINYINT(1) NOT NULL DEFAULT 1,
      upcoming_enabled TINYINT(1) NOT NULL DEFAULT 1,
      upcoming_days_before INT NOT NULL DEFAULT 1,
      morning_reminder_time VARCHAR(5) NOT NULL DEFAULT '08:00',
      evening_pending_time VARCHAR(5) NOT NULL DEFAULT '17:00',
      overdue_frequency_days VARCHAR(40) NOT NULL DEFAULT '1,3,7,30',
      minor_overdue_max_days INT NOT NULL DEFAULT 3,
      moderate_overdue_max_days INT NOT NULL DEFAULT 7,
      serious_overdue_max_days INT NOT NULL DEFAULT 29,
      critical_overdue_min_days INT NOT NULL DEFAULT 30,
      partial_payment_alerts TINYINT(1) NOT NULL DEFAULT 1,
      payment_confirmation_alerts TINYINT(1) NOT NULL DEFAULT 1,
      reversal_alerts TINYINT(1) NOT NULL DEFAULT 1,
      followup_reminders_enabled TINYINT(1) NOT NULL DEFAULT 1,
      default_snooze_minutes INT NOT NULL DEFAULT 30,
      auto_refresh_seconds INT NOT NULL DEFAULT 60,
      popup_frequency VARCHAR(20) NOT NULL DEFAULT 'once_per_day',
      retention_days INT NOT NULL DEFAULT 90,
      staff_visibility VARCHAR(20) NOT NULL DEFAULT 'all_staff',
      updated_by CHAR(36) NULL,
      created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
      PRIMARY KEY (id),
      UNIQUE KEY uq_staff_emi_settings_society (society_id),
      CONSTRAINT fk_staff_emi_settings_society FOREIGN KEY (society_id) REFERENCES societies(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await execute(`
    CREATE TABLE IF NOT EXISTS staff_emi_notifications (
      id CHAR(36) NOT NULL,
      society_id CHAR(36) NOT NULL,
      target_user_id CHAR(36) NULL,
      notification_key VARCHAR(180) NOT NULL,
      event_type VARCHAR(50) NOT NULL,
      severity VARCHAR(20) NOT NULL DEFAULT 'info',
      title VARCHAR(190) NOT NULL,
      description TEXT NOT NULL,
      member_id CHAR(36) NULL,
      loan_id CHAR(36) NULL,
      schedule_id CHAR(36) NULL,
      repayment_id CHAR(36) NULL,
      followup_id CHAR(36) NULL,
      due_date DATE NULL,
      amount DECIMAL(18,2) NOT NULL DEFAULT 0.00,
      overdue_days INT NOT NULL DEFAULT 0,
      action_url VARCHAR(255) NULL,
      created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      PRIMARY KEY (id),
      UNIQUE KEY uq_staff_emi_notif_key (society_id, notification_key),
      KEY ix_staff_emi_notif_soc_dt (society_id, created_at),
      KEY ix_staff_emi_notif_loan (society_id, loan_id),
      KEY ix_staff_emi_notif_event (society_id, event_type),
      KEY ix_staff_emi_notif_target (society_id, target_user_id),
      CONSTRAINT fk_staff_emi_notif_society FOREIGN KEY (society_id) REFERENCES societies(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await execute(`
    CREATE TABLE IF NOT EXISTS staff_emi_notification_reads (
      id CHAR(36) NOT NULL,
      society_id CHAR(36) NOT NULL,
      notification_id CHAR(36) NOT NULL,
      user_id CHAR(36) NOT NULL,
      read_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      PRIMARY KEY (id),
      UNIQUE KEY uq_staff_notif_read (notification_id, user_id),
      KEY ix_staff_notif_read_user (society_id, user_id),
      CONSTRAINT fk_staff_notif_read_notif FOREIGN KEY (notification_id) REFERENCES staff_emi_notifications(id) ON DELETE CASCADE,
      CONSTRAINT fk_staff_notif_read_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await execute(`
    CREATE TABLE IF NOT EXISTS staff_emi_popup_state (
      id CHAR(36) NOT NULL,
      society_id CHAR(36) NOT NULL,
      user_id CHAR(36) NOT NULL,
      last_shown_date DATE NULL,
      dismissed_date DATE NULL,
      snoozed_until DATETIME(6) NULL,
      updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
      PRIMARY KEY (id),
      UNIQUE KEY uq_staff_popup_user (society_id, user_id),
      CONSTRAINT fk_staff_popup_society FOREIGN KEY (society_id) REFERENCES societies(id) ON DELETE CASCADE,
      CONSTRAINT fk_staff_popup_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await execute(`
    CREATE TABLE IF NOT EXISTS loan_collection_followups (
      id CHAR(36) NOT NULL,
      society_id CHAR(36) NOT NULL,
      member_id CHAR(36) NOT NULL,
      loan_id CHAR(36) NOT NULL,
      schedule_id CHAR(36) NULL,
      status VARCHAR(40) NOT NULL,
      remarks TEXT NULL,
      promised_payment_date DATE NULL,
      next_followup_date DATE NULL,
      followup_by CHAR(36) NOT NULL,
      followup_by_name VARCHAR(190) NULL,
      created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      PRIMARY KEY (id),
      KEY ix_loan_followup_loan (society_id, loan_id, created_at),
      KEY ix_loan_followup_next (society_id, next_followup_date),
      KEY ix_loan_followup_member (society_id, member_id),
      CONSTRAINT fk_loan_followup_society FOREIGN KEY (society_id) REFERENCES societies(id) ON DELETE CASCADE,
      CONSTRAINT fk_loan_followup_member FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE,
      CONSTRAINT fk_loan_followup_loan FOREIGN KEY (loan_id) REFERENCES loan_applications(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  const hasAssigned = await queryOne(
    `SELECT COUNT(*) AS c FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'loan_applications' AND COLUMN_NAME = 'assigned_staff_id'`,
  );
  if (!hasAssigned || Number(hasAssigned.c) === 0) {
    await execute(`ALTER TABLE loan_applications ADD COLUMN assigned_staff_id CHAR(36) NULL AFTER disbursed_by`);
    await execute(`ALTER TABLE loan_applications ADD KEY ix_loan_apps_assigned_staff (assigned_staff_id)`).catch(() => {});
  }

  const societies = await query('SELECT id FROM societies');
  for (const soc of societies) {
    const existing = await queryOne(
      'SELECT id FROM staff_emi_notification_settings WHERE society_id = ? LIMIT 1',
      [soc.id],
    );
    if (!existing) {
      await execute(
        `INSERT INTO staff_emi_notification_settings (id, society_id) VALUES (?, ?)`,
        [newId(), soc.id],
      );
    }
  }
}
