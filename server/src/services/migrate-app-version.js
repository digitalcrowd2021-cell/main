import { execute, query, queryOne } from '../db.js';
import { newId } from '../lib/util.js';

export async function migrateAppVersion() {
  await execute(`
    CREATE TABLE IF NOT EXISTS app_version_config (
      id CHAR(36) NOT NULL,
      society_id CHAR(36) NOT NULL,
      platform VARCHAR(20) NOT NULL DEFAULT 'android',
      latest_version_name VARCHAR(40) NOT NULL DEFAULT '1.5',
      latest_version_code INT NOT NULL DEFAULT 6,
      min_supported_version_code INT NOT NULL DEFAULT 6,
      update_mode VARCHAR(20) NOT NULL DEFAULT 'optional',
      update_title VARCHAR(190) NOT NULL DEFAULT 'New Update Available',
      update_message TEXT NOT NULL,
      release_notes TEXT NULL,
      play_store_url VARCHAR(500) NOT NULL DEFAULT 'https://play.google.com/store/apps/details?id=com.unitycredit.member',
      reminder_interval_hours INT NOT NULL DEFAULT 24,
      activation_date DATE NULL,
      is_enabled TINYINT(1) NOT NULL DEFAULT 1,
      updated_by CHAR(36) NULL,
      created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
      PRIMARY KEY (id),
      UNIQUE KEY uq_app_ver_society_platform (society_id, platform)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await execute(`
    CREATE TABLE IF NOT EXISTS app_version_history (
      id CHAR(36) NOT NULL,
      society_id CHAR(36) NOT NULL,
      config_id CHAR(36) NOT NULL,
      previous_config LONGTEXT NULL,
      new_config LONGTEXT NOT NULL,
      reason TEXT NULL,
      changed_by CHAR(36) NULL,
      changed_by_name VARCHAR(190) NULL,
      created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      PRIMARY KEY (id),
      KEY ix_app_ver_hist_cfg (society_id, config_id, created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  const societies = await query('SELECT id FROM societies');
  for (const s of societies) {
    const existing = await queryOne(
      `SELECT id FROM app_version_config WHERE society_id = ? AND platform = 'android' LIMIT 1`,
      [s.id],
    );
    if (!existing) {
      await execute(
        `INSERT INTO app_version_config (
           id, society_id, platform, latest_version_name, latest_version_code,
           min_supported_version_code, update_mode, update_title, update_message,
           release_notes, play_store_url, reminder_interval_hours, activation_date, is_enabled
         ) VALUES (?, ?, 'android', '1.5', 6, 6, 'optional', 'New Update Available', ?, ?, ?, 24, CURDATE(), 1)`,
        [
          newId(),
          s.id,
          'A new version of Unity Credit is available. Kindly update your application to enjoy the latest features, improvements and enhanced security.',
          'Stability, security, and performance improvements.',
          'https://play.google.com/store/apps/details?id=com.unitycredit.member',
        ],
      );
    }
  }
}
