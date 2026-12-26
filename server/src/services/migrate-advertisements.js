import { execute, queryOne } from '../db.js';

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

export async function migrateAdvertisements() {
  await execute(`
    CREATE TABLE IF NOT EXISTS advertisements (
      id CHAR(36) NOT NULL PRIMARY KEY,
      society_id CHAR(36) NOT NULL,
      title VARCHAR(180) NOT NULL,
      description TEXT NULL,
      redirect_url VARCHAR(500) NULL,
      offer_label VARCHAR(80) NULL,
      price_amount DECIMAL(14,2) NULL,
      emi_amount DECIMAL(14,2) NULL,
      emi_frequency ENUM('daily', 'weekly', 'monthly') NULL,
      image_file VARCHAR(180) NOT NULL,
      thumb_file VARCHAR(180) NOT NULL,
      placement ENUM('top_banner', 'featured_offers') NOT NULL DEFAULT 'featured_offers',
      display_priority INT NOT NULL DEFAULT 1,
      start_at DATETIME NOT NULL,
      expiry_at DATETIME NULL,
      status ENUM('draft', 'scheduled', 'active', 'inactive', 'expired', 'archived') NOT NULL DEFAULT 'draft',
      published_at DATETIME NULL,
      published_by CHAR(36) NULL,
      notification_status ENUM('not_sent', 'pending', 'processing', 'sent_to_push_service', 'partially_failed', 'failed') NOT NULL DEFAULT 'not_sent',
      notification_dispatched_at DATETIME NULL,
      notification_job_id CHAR(36) NULL,
      notification_total_members INT NOT NULL DEFAULT 0,
      notification_push_queued INT NOT NULL DEFAULT 0,
      notification_push_sent INT NOT NULL DEFAULT 0,
      notification_push_failed INT NOT NULL DEFAULT 0,
      notification_last_error TEXT NULL,
      created_by CHAR(36) NULL,
      updated_by CHAR(36) NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      archived_at DATETIME NULL,
      UNIQUE KEY uniq_ad_notif_job (notification_job_id),
      KEY idx_ads_society_placement (society_id, placement, status, start_at, expiry_at, display_priority),
      KEY idx_ads_sched (status, start_at, expiry_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await ensureColumn('advertisements', 'redirect_url', 'VARCHAR(500) NULL AFTER description');
  await ensureColumn('advertisements', 'offer_label', 'VARCHAR(80) NULL AFTER redirect_url');
  await ensureColumn('advertisements', 'price_amount', 'DECIMAL(14,2) NULL AFTER offer_label');
  await ensureColumn('advertisements', 'emi_amount', 'DECIMAL(14,2) NULL AFTER price_amount');
  await ensureColumn('advertisements', 'emi_frequency', "ENUM('daily', 'weekly', 'monthly') NULL AFTER emi_amount");
}
