import { execute, queryOne } from '../db.js';
import { newId } from '../lib/util.js';

async function hasColumn(table, col) {
  const row = await queryOne(
    `SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ? LIMIT 1`,
    [table, col],
  );
  return !!row;
}

/**
 * Non-destructive schema migration for:
 * - QR Code Fund Transfer (member_qr_codes + fund_transfer_settings/fund_transfers columns)
 * - FCM Push Notifications & Device Tokens (member_device_tokens)
 * - Notification Settings, Templates & Scheduled Reminders
 */
export async function migrateNotificationsAndQr() {
  console.log('[migrate] checking QR fund transfer & push notification schema...');

  await execute(`
    CREATE TABLE IF NOT EXISTS member_qr_codes (
      id                 CHAR(36)     NOT NULL,
      society_id         CHAR(36)     NOT NULL,
      member_id          CHAR(36)     NOT NULL,
      savings_account_id CHAR(36)     NOT NULL,
      qr_token           VARCHAR(96)  NOT NULL,
      is_active          TINYINT(1)   NOT NULL DEFAULT 1,
      revoked_at         DATETIME(6)  DEFAULT NULL,
      created_at         DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      updated_at         DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
      PRIMARY KEY (id),
      UNIQUE KEY uq_member_qr_token (qr_token),
      KEY ix_member_qr_account (savings_account_id, is_active),
      KEY ix_member_qr_member (member_id, is_active),
      CONSTRAINT fk_qr_member FOREIGN KEY (member_id) REFERENCES members (id) ON DELETE CASCADE,
      CONSTRAINT fk_qr_account FOREIGN KEY (savings_account_id) REFERENCES savings_accounts (id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  if (!(await hasColumn('fund_transfer_settings', 'qr_transfer_enabled'))) {
    await execute(`ALTER TABLE fund_transfer_settings ADD COLUMN qr_transfer_enabled TINYINT(1) NOT NULL DEFAULT 1`);
  }
  if (!(await hasColumn('fund_transfer_settings', 'qr_generation_enabled'))) {
    await execute(`ALTER TABLE fund_transfer_settings ADD COLUMN qr_generation_enabled TINYINT(1) NOT NULL DEFAULT 1`);
  }
  if (!(await hasColumn('fund_transfer_settings', 'qr_gallery_scan_enabled'))) {
    await execute(`ALTER TABLE fund_transfer_settings ADD COLUMN qr_gallery_scan_enabled TINYINT(1) NOT NULL DEFAULT 1`);
  }
  if (!(await hasColumn('fund_transfers', 'transfer_source'))) {
    await execute(`ALTER TABLE fund_transfers ADD COLUMN transfer_source VARCHAR(20) NOT NULL DEFAULT 'mobile'`);
  }
  if (!(await hasColumn('fund_transfers', 'qr_token_id'))) {
    await execute(`ALTER TABLE fund_transfers ADD COLUMN qr_token_id CHAR(36) DEFAULT NULL`);
  }

  await execute(`
    CREATE TABLE IF NOT EXISTS member_device_tokens (
      id           CHAR(36)     NOT NULL,
      member_id    CHAR(36)     NOT NULL,
      fcm_token    VARCHAR(512) NOT NULL,
      platform     VARCHAR(24)  NOT NULL DEFAULT 'android',
      device_name  VARCHAR(120) DEFAULT NULL,
      app_version  VARCHAR(40)  DEFAULT NULL,
      is_active    TINYINT(1)   NOT NULL DEFAULT 1,
      last_seen_at DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      disabled_at  DATETIME(6)  DEFAULT NULL,
      created_at   DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      updated_at   DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
      PRIMARY KEY (id),
      UNIQUE KEY uq_device_fcm_token (fcm_token),
      KEY ix_device_member_active (member_id, is_active),
      CONSTRAINT fk_device_member FOREIGN KEY (member_id) REFERENCES members (id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await execute(`
    CREATE TABLE IF NOT EXISTS notification_settings (
      id                          CHAR(36)     NOT NULL,
      society_id                  CHAR(36)     NOT NULL,
      push_enabled                TINYINT(1)   NOT NULL DEFAULT 1,
      emi_reminders_enabled       TINYINT(1)   NOT NULL DEFAULT 1,
      fd_reminders_enabled        TINYINT(1)   NOT NULL DEFAULT 1,
      rd_reminders_enabled        TINYINT(1)   NOT NULL DEFAULT 1,
      reminder_time_ist           VARCHAR(5)   NOT NULL DEFAULT '09:00',
      emi_days_before             VARCHAR(32)  NOT NULL DEFAULT '3,1,0',
      emi_overdue_days            VARCHAR(32)  NOT NULL DEFAULT '1',
      fd_days_before              VARCHAR(32)  NOT NULL DEFAULT '7,1,0',
      rd_days_before              VARCHAR(32)  NOT NULL DEFAULT '3,1,0',
      disabled_events_json        TEXT         DEFAULT NULL,
      updated_by                  CHAR(36)     DEFAULT NULL,
      created_at                  DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      updated_at                  DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
      PRIMARY KEY (id),
      UNIQUE KEY uq_notif_settings_society (society_id),
      CONSTRAINT fk_notif_settings_society FOREIGN KEY (society_id) REFERENCES societies (id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await execute(`
    CREATE TABLE IF NOT EXISTS notification_templates (
      id         CHAR(36)     NOT NULL,
      event_key  VARCHAR(64)  NOT NULL,
      category   VARCHAR(32)  NOT NULL DEFAULT 'transaction',
      channel_id VARCHAR(48)  NOT NULL DEFAULT 'transaction_alerts',
      title_tpl  VARCHAR(190) NOT NULL,
      body_tpl   TEXT         NOT NULL,
      is_enabled TINYINT(1)   NOT NULL DEFAULT 1,
      updated_at DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
      PRIMARY KEY (id),
      UNIQUE KEY uq_notif_tpl_event (event_key)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await execute(`
    CREATE TABLE IF NOT EXISTS scheduled_reminders (
      id              CHAR(36)     NOT NULL,
      reminder_key    VARCHAR(180) NOT NULL,
      member_id       CHAR(36)     NOT NULL,
      entity_type     VARCHAR(40)  NOT NULL,
      entity_id       CHAR(36)     NOT NULL,
      event_type      VARCHAR(64)  NOT NULL,
      due_date        DATE         NOT NULL,
      reminder_offset INT          NOT NULL DEFAULT 0,
      sent_at         DATETIME(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      PRIMARY KEY (id),
      UNIQUE KEY uq_sched_reminder_key (reminder_key),
      KEY ix_sched_member (member_id),
      CONSTRAINT fk_sched_member FOREIGN KEY (member_id) REFERENCES members (id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  if (!(await hasColumn('transaction_notifications', 'category'))) {
    await execute(`ALTER TABLE transaction_notifications ADD COLUMN category VARCHAR(32) NOT NULL DEFAULT 'transaction'`);
  }
  if (!(await hasColumn('transaction_notifications', 'deep_link'))) {
    await execute(`ALTER TABLE transaction_notifications ADD COLUMN deep_link VARCHAR(190) DEFAULT NULL`);
  }
  if (!(await hasColumn('transaction_notifications', 'channel_id'))) {
    await execute(`ALTER TABLE transaction_notifications ADD COLUMN channel_id VARCHAR(48) DEFAULT 'transaction_alerts'`);
  }

  // Link delivery attempts to one member-visible item. Never copy FCM tokens into the outbox.
  if (!(await hasColumn('transaction_notifications', 'in_app_id'))) {
    await execute('ALTER TABLE transaction_notifications ADD COLUMN in_app_id CHAR(36) NULL');
  }
  if (!(await hasColumn('member_device_tokens', 'session_family_id'))) {
    await execute('ALTER TABLE member_device_tokens ADD COLUMN session_family_id CHAR(36) NULL, ADD INDEX ix_device_session (session_family_id)');
  }
  // FCM registration tokens are opaque and case sensitive.
  const tokenColumn = await queryOne(`SELECT COLLATION_NAME AS collation_name FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'member_device_tokens' AND COLUMN_NAME = 'fcm_token'`);
  if (tokenColumn?.collation_name !== 'utf8mb4_bin') {
    await execute('ALTER TABLE member_device_tokens MODIFY fcm_token VARCHAR(512) COLLATE utf8mb4_bin NOT NULL');
  }

  // Ensure default notification_settings row for existing societies
  await execute(`
    INSERT IGNORE INTO notification_settings (id, society_id)
    SELECT UUID(), id FROM societies
  `);

  // Seed default templates for all 27 events if missing
  const DEFAULT_TEMPLATES = [
    ['savings_deposit', 'transaction', 'transaction_alerts', 'Cash Deposit Successful', '₹{amount} deposited to your Savings Account {account}. Updated balance: ₹{balance}.'],
    ['savings_withdrawal', 'transaction', 'transaction_alerts', 'Cash Withdrawal Successful', '₹{amount} withdrawn from your Savings Account {account}. Updated balance: ₹{balance}.'],
    ['savings_reversed', 'transaction', 'transaction_alerts', 'Savings Transaction Reversed', 'Savings transaction {reference} for ₹{amount} has been reversed.'],
    ['transfer_sent', 'transaction', 'transaction_alerts', 'Money Sent Successfully', '₹{amount} sent to {party} ({account}). Ref: {reference}.'],
    ['transfer_received', 'transaction', 'transaction_alerts', 'Money Received Successfully', '₹{amount} received from {party} ({account}). Ref: {reference}.'],
    ['qr_transfer_sent', 'transaction', 'transaction_alerts', 'QR Transfer Successful', '₹{amount} paid via QR to {party} ({account}). Ref: {reference}.'],
    ['transfer_reversed', 'transaction', 'transaction_alerts', 'Transfer Reversed', 'Fund transfer {reference} of ₹{amount} has been reversed.'],
    ['loan_approved', 'loan', 'loan_emi_reminders', 'Loan Application Approved', 'Your loan application {account} for ₹{amount} has been approved.'],
    ['loan_rejected', 'loan', 'loan_emi_reminders', 'Loan Application Rejected', 'Your loan application {account} was not approved. Please contact the society office.'],
    ['loan_disbursed', 'loan', 'loan_emi_reminders', 'Loan Disbursement Successful', '₹{amount} has been disbursed for Loan {account}. Ref: {reference}.'],
    ['emi_paid', 'loan', 'loan_emi_reminders', 'EMI Payment Successful', 'EMI payment of ₹{amount} received for Loan {account}. Receipt: {reference}.'],
    ['emi_reminder', 'loan', 'loan_emi_reminders', 'EMI Payment Reminder', 'Your EMI of ₹{amount} for Loan {account} is due on {due_date}.'],
    ['emi_overdue', 'loan', 'loan_emi_reminders', 'EMI Overdue Reminder', 'Your EMI of ₹{amount} for Loan {account} was due on {due_date}. Please pay at the earliest.'],
    ['loan_fully_repaid', 'loan', 'loan_emi_reminders', 'Loan Fully Repaid', 'Congratulations! Your Loan {account} has been fully repaid.'],
    ['loan_closed', 'loan', 'loan_emi_reminders', 'Loan Account Closed', 'Your Loan account {account} is now closed.'],
    ['fd_created', 'deposit', 'deposit_reminders', 'Fixed Deposit Created', 'Fixed Deposit {account} created for ₹{amount}.'],
    ['fd_maturity_reminder', 'deposit', 'deposit_reminders', 'Fixed Deposit Maturity Reminder', 'Your Fixed Deposit {account} (₹{amount}) matures on {due_date}.'],
    ['fd_matured', 'deposit', 'deposit_reminders', 'Fixed Deposit Matured', 'Your Fixed Deposit {account} has reached maturity on {due_date}.'],
    ['fd_closed', 'deposit', 'deposit_reminders', 'Fixed Deposit Closed', 'Your Fixed Deposit {account} has been closed.'],
    ['daily_deposit_reminder', 'deposit', 'deposit_reminders', 'Daily Deposit Reminder', 'No collection has been recorded today for daily deposit {account}.'],
    ['daily_deposit_created', 'deposit', 'deposit_reminders', 'Daily Deposit Created', 'Daily deposit {account} opened.'],
    ['daily_deposit_closed', 'deposit', 'deposit_reminders', 'Daily Deposit Closed', 'Daily deposit {account} closed.'],
    ['rd_created', 'deposit', 'deposit_reminders', 'RD Account Created', 'Recurring Deposit {account} opened with instalment ₹{amount}.'],
    ['rd_instalment_reminder', 'deposit', 'deposit_reminders', 'RD Instalment Reminder', 'Your RD instalment of ₹{amount} for {account} is due on {due_date}.'],
    ['rd_instalment_paid', 'deposit', 'deposit_reminders', 'RD Instalment Payment Successful', 'RD instalment of ₹{amount} received for {account}. Receipt: {reference}.'],
    ['rd_instalment_overdue', 'deposit', 'deposit_reminders', 'RD Instalment Overdue', 'Your RD instalment of ₹{amount} for {account} is overdue since {due_date}.'],
    ['rd_matured', 'deposit', 'deposit_reminders', 'RD Account Matured', 'Your Recurring Deposit {account} has reached maturity.'],
    ['membership_approved', 'general', 'general_announcements', 'Membership Approved', 'Welcome to Unity Credit! Your membership ({account}) is now active.'],
    ['membership_fee_paid', 'transaction', 'transaction_alerts', 'Membership Fee Payment Successful', 'Membership fee of ₹{amount} received. Receipt: {reference}.'],
    ['share_purchased', 'transaction', 'transaction_alerts', 'Share Purchase Successful', 'Share purchase of ₹{amount} credited to {account}. Receipt: {reference}.'],
  ];

  for (const [eventKey, category, channelId, titleTpl, bodyTpl] of DEFAULT_TEMPLATES) {
    await execute(
      `INSERT IGNORE INTO notification_templates (id, event_key, category, channel_id, title_tpl, body_tpl)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [newId(), eventKey, category, channelId, titleTpl, bodyTpl],
    );
  }

  console.log('[migrate] QR & push notification schema verified.');
}
