-- =============================================================================
--  Co-operative Society MS — upgrade 03
--  Member portal login (mobile + password, NO OTP), mandatory Aadhaar,
--  and loan disbursement separated from loan approval.
--
--  Run this once, after 01-schema.sql and 02-data.sql.
-- =============================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 1;

-- ---------------------------------------------------------------- members ---
ALTER TABLE `members`
  ADD COLUMN `password_hash`          VARCHAR(255) DEFAULT NULL AFTER `photo_url`,
  ADD COLUMN `must_change_password`   TINYINT(1)   NOT NULL DEFAULT 0 AFTER `password_hash`,
  ADD COLUMN `portal_failed_attempts` INT          NOT NULL DEFAULT 0 AFTER `must_change_password`,
  ADD COLUMN `portal_locked_until`    DATETIME(6)  DEFAULT NULL AFTER `portal_failed_attempts`,
  ADD COLUMN `last_portal_login_at`   DATETIME(6)  DEFAULT NULL AFTER `portal_locked_until`;

-- Mobile is the member login ID, so it has to be unique.
ALTER TABLE `members`
  ADD UNIQUE KEY `uq_members_mobile` (`mobile`);

-- ------------------------------------------------------------ member KYC ---
-- Aadhaar is mandatory for every member from now on.
UPDATE `member_kyc` SET `aadhaar_number` = NULL WHERE `aadhaar_number` = '';
ALTER TABLE `member_kyc`
  MODIFY COLUMN `aadhaar_number` VARCHAR(20) NOT NULL,
  ADD UNIQUE KEY `uq_member_kyc_aadhaar` (`aadhaar_number`);

-- ------------------------------------------ member password reset requests ---
CREATE TABLE IF NOT EXISTS `member_password_resets` (
  `id`            CHAR(36)    NOT NULL,
  `member_id`     CHAR(36)    NOT NULL,
  `status`        VARCHAR(20) NOT NULL DEFAULT 'pending', -- pending | completed | rejected
  `note`          TEXT,
  `handled_by`    CHAR(36)    DEFAULT NULL,
  `handled_at`    DATETIME(6) DEFAULT NULL,
  `created_at`    DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  KEY `ix_mpr_member` (`member_id`),
  KEY `ix_mpr_status` (`status`),
  CONSTRAINT `fk_mpr_member` FOREIGN KEY (`member_id`) REFERENCES `members` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------- loan disbursement ---
ALTER TABLE `loan_applications`
  ADD COLUMN `disbursed_amount`        DECIMAL(18,2) DEFAULT NULL,
  ADD COLUMN `disbursed_date`          DATE          DEFAULT NULL,
  ADD COLUMN `disbursement_mode`       VARCHAR(20)   DEFAULT NULL,
  ADD COLUMN `disbursement_journal_id` CHAR(36)      DEFAULT NULL,
  ADD COLUMN `disbursed_by`            CHAR(36)      DEFAULT NULL,
  ADD COLUMN `disbursed_at`            DATETIME(6)   DEFAULT NULL,
  ADD COLUMN `disbursement_remarks`    TEXT;

-- --------------------------------------------------------- new permissions ---
INSERT INTO `permissions` (`id`, `module`, `action`)
SELECT UUID(), 'loans', 'disburse'
WHERE NOT EXISTS (SELECT 1 FROM `permissions` WHERE `module` = 'loans' AND `action` = 'disburse');

INSERT INTO `permissions` (`id`, `module`, `action`)
SELECT UUID(), 'members', 'reset_password'
WHERE NOT EXISTS (SELECT 1 FROM `permissions` WHERE `module` = 'members' AND `action` = 'reset_password');

-- Roles that may already approve loans also get disbursement rights;
-- roles that may edit members also get member password resets.
INSERT INTO `role_permissions` (`id`, `role_code`, `permission_id`)
SELECT UUID(), rp.role_code, p.id
  FROM `role_permissions` rp
  JOIN `permissions` src ON src.id = rp.permission_id AND src.module = 'loans' AND src.action = 'approve'
  JOIN `permissions` p ON p.module = 'loans' AND p.action = 'disburse'
 WHERE NOT EXISTS (
   SELECT 1 FROM `role_permissions` x WHERE x.role_code = rp.role_code AND x.permission_id = p.id
 );

INSERT INTO `role_permissions` (`id`, `role_code`, `permission_id`)
SELECT UUID(), rp.role_code, p.id
  FROM `role_permissions` rp
  JOIN `permissions` src ON src.id = rp.permission_id AND src.module = 'members' AND src.action = 'edit'
  JOIN `permissions` p ON p.module = 'members' AND p.action = 'reset_password'
 WHERE NOT EXISTS (
   SELECT 1 FROM `role_permissions` x WHERE x.role_code = rp.role_code AND x.permission_id = p.id
 );
