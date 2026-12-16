import { pathToFileURL } from 'node:url';
import { query, pool } from '../db.js';
import { newId } from '../lib/util.js';

/**
 * Additive, backward-compatible migration for Wallet <-> Bank Contra Transfers.
 */
export async function migrateWalletTransfers() {
  console.log('[migrate] checking wallet_bank_transfers schema & seeds...');

  await query(`
    CREATE TABLE IF NOT EXISTS wallet_bank_transfers (
      id CHAR(36) PRIMARY KEY,
      society_id CHAR(36) NOT NULL,
      transfer_number VARCHAR(50) NOT NULL,
      contra_voucher_number VARCHAR(50) NOT NULL,
      transfer_type ENUM('wallet_to_bank', 'bank_to_wallet') NOT NULL,
      source_account_id CHAR(36) NOT NULL,
      destination_account_id CHAR(36) NOT NULL,
      amount DECIMAL(14,2) NOT NULL,
      transaction_date DATE NOT NULL,
      bank_reference VARCHAR(120) NULL,
      narration VARCHAR(500) NULL,
      document_path VARCHAR(255) NULL,
      document_name VARCHAR(255) NULL,
      journal_entry_id CHAR(36) NULL,
      reversal_journal_id CHAR(36) NULL,
      status ENUM('posted', 'reversed') NOT NULL DEFAULT 'posted',
      idempotency_key VARCHAR(120) NULL,
      source_balance_before DECIMAL(14,2) NOT NULL DEFAULT 0.00,
      source_balance_after DECIMAL(14,2) NOT NULL DEFAULT 0.00,
      destination_balance_before DECIMAL(14,2) NOT NULL DEFAULT 0.00,
      destination_balance_after DECIMAL(14,2) NOT NULL DEFAULT 0.00,
      created_by CHAR(36) NULL,
      approved_by CHAR(36) NULL,
      reversed_by CHAR(36) NULL,
      reversed_at DATETIME(6) NULL,
      reversal_reason VARCHAR(500) NULL,
      created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
      UNIQUE KEY uq_wbt_transfer_no (transfer_number),
      UNIQUE KEY uq_wbt_contra_no (contra_voucher_number),
      UNIQUE KEY uq_wbt_idempotency (idempotency_key),
      INDEX idx_wbt_society_date (society_id, transaction_date),
      INDEX idx_wbt_status (status),
      INDEX idx_wbt_journal (journal_entry_id),
      CONSTRAINT fk_wbt_source_acct FOREIGN KEY (source_account_id) REFERENCES account_heads(id),
      CONSTRAINT fk_wbt_dest_acct FOREIGN KEY (destination_account_id) REFERENCES account_heads(id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // Seed numbering series for contra_voucher (CV-) and cash_bank_transfer (CBT-)
  const societies = await query('SELECT id FROM societies');
  for (const s of societies) {
    for (const [seriesKey, label, prefix] of [
      ['contra_voucher', 'Contra Voucher', 'CV-'],
      ['cash_bank_transfer', 'Cash & Bank Transfer', 'CBT-'],
    ]) {
      const existing = await query(
        'SELECT id FROM numbering_series WHERE society_id = ? AND series_key = ? LIMIT 1',
        [s.id, seriesKey],
      );
      if (existing.length === 0) {
        await query(
          `INSERT INTO numbering_series (id, society_id, series_key, label, prefix, next_number, padding)
           VALUES (?, ?, ?, ?, ?, 1, 6)`,
          [newId(), s.id, seriesKey, label, prefix],
        );
      }
    }
  }

  console.log('[migrate] wallet_bank_transfers schema & seeds verified.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await migrateWalletTransfers();
  } finally {
    await pool.end();
  }
}
