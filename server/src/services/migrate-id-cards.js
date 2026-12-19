import { pathToFileURL } from 'node:url';
import { query, pool } from '../db.js';

/**
 * Additive, backward-compatible migration for member_id_cards table.
 * Enforces one active ID card per member via generated virtual column + unique index.
 */
export async function migrateIdCards() {
  console.log('[migrate] checking member_id_cards schema...');

  await query(`
    CREATE TABLE IF NOT EXISTS member_id_cards (
      id CHAR(36) PRIMARY KEY,
      society_id CHAR(36) NOT NULL,
      member_id CHAR(36) NOT NULL,
      card_number VARCHAR(50) NOT NULL,
      qr_token VARCHAR(128) NOT NULL,
      status ENUM('active', 'revoked') NOT NULL DEFAULT 'active',
      card_version INT NOT NULL DEFAULT 1,
      generated_by CHAR(36) NULL,
      generated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      updated_by CHAR(36) NULL,
      updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
      revoked_by CHAR(36) NULL,
      revoked_at DATETIME(6) NULL,
      revoked_reason VARCHAR(500) NULL,
      active_member_lock VARCHAR(36) GENERATED ALWAYS AS (CASE WHEN status = 'active' THEN RTRIM(member_id) ELSE NULL END) VIRTUAL,
      UNIQUE KEY uq_id_cards_qr_token (qr_token),
      UNIQUE KEY uq_id_cards_active_member (active_member_lock),
      INDEX idx_id_cards_member (member_id),
      INDEX idx_id_cards_society (society_id),
      INDEX idx_id_cards_card_number (card_number),
      CONSTRAINT fk_id_cards_member FOREIGN KEY (member_id) REFERENCES members(id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  console.log('[migrate] member_id_cards schema verified.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await migrateIdCards();
  } finally {
    await pool.end();
  }
}
