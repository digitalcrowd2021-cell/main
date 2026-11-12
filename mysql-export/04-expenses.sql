-- =============================================================================
--  Co-operative Society MS — upgrade 04
--  Expense Entry Module (Staff Portal)
--
--  Creates the expenses table, an 'expense' numbering series (EXP-0001...),
--  default expense account heads (Salary, Rent, Electricity, etc.),
--  and assigns 'expenses' view and manage permissions to admin and accountant.
--
--  Run this once, after 01-schema.sql, 02-data.sql and 03-upgrade-member-portal.sql.
-- =============================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 1;

-- ------------------------------------------------------------- expenses table ---
CREATE TABLE IF NOT EXISTS `expenses` (
  `id`                    CHAR(36)        NOT NULL,
  `society_id`            CHAR(36)        NOT NULL,
  `voucher_number`        VARCHAR(50)     NOT NULL,
  `expense_date`          DATE            NOT NULL,
  `account_id`            CHAR(36)        NOT NULL,
  `amount`                DECIMAL(18,2)   NOT NULL,
  `payment_mode`          VARCHAR(20)     NOT NULL DEFAULT 'cash', -- 'cash' | 'bank'
  `paid_to`               VARCHAR(255)    DEFAULT NULL,
  `reference_no`          VARCHAR(100)    DEFAULT NULL,
  `remarks`               TEXT            DEFAULT NULL,
  `journal_entry_id`      CHAR(36)        DEFAULT NULL,
  `is_reversed`           TINYINT(1)      NOT NULL DEFAULT 0,
  `reversal_of`           CHAR(36)        DEFAULT NULL,
  `reversed_by`           CHAR(36)        DEFAULT NULL,
  `reversed_at`           DATETIME(6)     DEFAULT NULL,
  `reversal_reason`       TEXT            DEFAULT NULL,
  `created_by`            CHAR(36)        DEFAULT NULL,
  `created_at`            DATETIME(6)     NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at`            DATETIME(6)     NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_expenses_voucher` (`voucher_number`),
  KEY `ix_expenses_society` (`society_id`),
  KEY `ix_expenses_date` (`expense_date`),
  KEY `ix_expenses_account` (`account_id`),
  KEY `ix_expenses_journal` (`journal_entry_id`),
  KEY `ix_expenses_is_reversed` (`is_reversed`),
  CONSTRAINT `fk_expenses_society` FOREIGN KEY (`society_id`) REFERENCES `societies` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_expenses_account` FOREIGN KEY (`account_id`) REFERENCES `account_heads` (`id`),
  CONSTRAINT `fk_expenses_journal` FOREIGN KEY (`journal_entry_id`) REFERENCES `journal_entries` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_expenses_created_by` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------- numbering series ---
INSERT INTO `numbering_series` (`id`, `society_id`, `series_key`, `label`, `prefix`, `next_number`, `padding`, `created_at`, `updated_at`)
SELECT UUID(), s.id, 'expense', 'Expense Voucher', 'EXP-', 1, 4, NOW(6), NOW(6)
  FROM `societies` s
 WHERE NOT EXISTS (
   SELECT 1 FROM `numbering_series` ns WHERE ns.society_id = s.id AND ns.series_key = 'expense'
 );

-- Resynchronize journal series if behind existing vouchers in journal_entries
UPDATE `numbering_series` ns
   SET `next_number` = (
     SELECT COALESCE(MAX(CAST(SUBSTRING(je.voucher_number, LENGTH(ns.prefix) + 1) AS UNSIGNED)), 0) + 1
       FROM `journal_entries` je
      WHERE je.society_id = ns.society_id AND je.voucher_number LIKE CONCAT(ns.prefix, '%')
   )
 WHERE ns.series_key = 'journal'
   AND ns.next_number <= (
     SELECT COALESCE(MAX(CAST(SUBSTRING(je.voucher_number, LENGTH(ns.prefix) + 1) AS UNSIGNED)), 0)
       FROM `journal_entries` je
      WHERE je.society_id = ns.society_id AND je.voucher_number LIKE CONCAT(ns.prefix, '%')
   );

-- ------------------------------------------------------ default account heads ---
-- Ready-made expense accounts: Salary, Rent, Electricity, Stationery & Printing,
-- Travel, Audit Fees, Miscellaneous.
INSERT INTO `account_heads` (`id`, `society_id`, `code`, `name`, `account_type`, `is_cash`, `is_bank`, `is_system`, `is_active`, `created_at`, `updated_at`)
SELECT UUID(), s.id, t.code, t.name, 'expense', 0, 0, 0, 1, NOW(6), NOW(6)
  FROM `societies` s
 CROSS JOIN (
   SELECT '5200' AS code, 'Salary' AS name UNION ALL
   SELECT '5300' AS code, 'Rent' AS name UNION ALL
   SELECT '5400' AS code, 'Electricity' AS name UNION ALL
   SELECT '5500' AS code, 'Stationery & Printing' AS name UNION ALL
   SELECT '5600' AS code, 'Travel' AS name UNION ALL
   SELECT '5700' AS code, 'Audit Fees' AS name UNION ALL
   SELECT '5800' AS code, 'Miscellaneous' AS name
 ) t
 WHERE NOT EXISTS (
   SELECT 1 FROM `account_heads` ah WHERE ah.society_id = s.id AND (ah.code = t.code OR ah.name = t.name)
 );

-- --------------------------------------------------------- new permissions ---
INSERT INTO `permissions` (`id`, `module`, `action`, `created_at`)
SELECT UUID(), 'expenses', 'view', NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `permissions` WHERE `module` = 'expenses' AND `action` = 'view');

INSERT INTO `permissions` (`id`, `module`, `action`, `created_at`)
SELECT UUID(), 'expenses', 'create', NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `permissions` WHERE `module` = 'expenses' AND `action` = 'create');

INSERT INTO `permissions` (`id`, `module`, `action`, `created_at`)
SELECT UUID(), 'expenses', 'manage', NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `permissions` WHERE `module` = 'expenses' AND `action` = 'manage');

INSERT INTO `permissions` (`id`, `module`, `action`, `created_at`)
SELECT UUID(), 'expenses', 'reverse', NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `permissions` WHERE `module` = 'expenses' AND `action` = 'reverse');

INSERT INTO `permissions` (`id`, `module`, `action`, `created_at`)
SELECT UUID(), 'expenses', 'export', NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `permissions` WHERE `module` = 'expenses' AND `action` = 'export');

INSERT INTO `permissions` (`id`, `module`, `action`, `created_at`)
SELECT UUID(), 'expenses', 'print', NOW(6)
WHERE NOT EXISTS (SELECT 1 FROM `permissions` WHERE `module` = 'expenses' AND `action` = 'print');

-- Grant permissions to admin, manager and accountant roles
INSERT INTO `role_permissions` (`id`, `role_code`, `permission_id`)
SELECT UUID(), r.role_code, p.id
  FROM `permissions` p
 CROSS JOIN (
   SELECT 'super_admin' AS role_code UNION ALL
   SELECT 'society_admin' AS role_code UNION ALL
   SELECT 'manager' AS role_code UNION ALL
   SELECT 'accountant' AS role_code
 ) r
 WHERE p.module = 'expenses'
   AND NOT EXISTS (
     SELECT 1 FROM `role_permissions` rp WHERE rp.role_code = r.role_code AND rp.permission_id = p.id
   );
