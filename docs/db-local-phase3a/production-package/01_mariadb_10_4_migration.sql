-- ============================================================================
-- UNITY CREDIT — PRODUCTION MIGRATION PACKAGE (MariaDB 10.4.32 COMPATIBLE)
-- STATUS: REVIEW ONLY — DO NOT RUN WITHOUT FRESH VERIFIED PRODUCTION BACKUP!
--
-- IMPORTANT:
--   - Applies 7 UNIQUE high-ROI indexes (excludes staff_emi_notifications.
--     ix_sen_society_created because ix_staff_emi_notif_soc_dt already exists).
--   - Drops 3 duplicate/redundant non-FK indexes (check SHOW INDEX first!).
--   - Check existing indexes on DESKTOP-MO77NK8 BEFORE running each line.
--   - Test on an isolated MariaDB 10.4.32 copy FIRST.
-- ============================================================================

USE `cooperative_society`;

-- 1. ADD 7 UNIQUE VALIDATED INDEXES (online InnoDB DDL)
ALTER TABLE `journal_lines`
  ADD INDEX `ix_jl_entry_account_cover` (`entry_id`, `account_id`, `debit`, `credit`),
  ALGORITHM=INPLACE, LOCK=NONE;

ALTER TABLE `members`
  ADD INDEX `ix_members_society_deleted_created` (`society_id`, `deleted_at`, `created_at`),
  ALGORITHM=INPLACE, LOCK=NONE;

ALTER TABLE `members`
  ADD INDEX `ix_members_society_branch_status` (`society_id`, `branch_id`, `status`, `deleted_at`),
  ALGORITHM=INPLACE, LOCK=NONE;

ALTER TABLE `loan_schedules`
  ADD INDEX `ix_ls_app_status_due` (`application_id`, `status`, `due_date`),
  ALGORITHM=INPLACE, LOCK=NONE;

ALTER TABLE `transaction_notifications`
  ADD INDEX `ix_tn_member_created` (`member_id`, `created_at`),
  ALGORITHM=INPLACE, LOCK=NONE;

ALTER TABLE `transaction_notifications`
  ADD INDEX `ix_tn_status_created` (`status`, `created_at`),
  ALGORITHM=INPLACE, LOCK=NONE;

ALTER TABLE `fund_transfers`
  ADD INDEX `ix_ft_society_status_created` (`society_id`, `status`, `created_at`),
  ALGORITHM=INPLACE, LOCK=NONE;

-- 2. OPTIONAL: DROP 3 VERIFIED DUPLICATE / NON-FK REDUNDANT INDEXES
--    (ONLY after confirming uq_members_mobile, ix_ls_due_status_app, and ix_rt_active_session exist!)
-- ALTER TABLE `members` DROP INDEX `ix_members_mobile`, ALGORITHM=INPLACE, LOCK=NONE;
-- ALTER TABLE `loan_schedules` DROP INDEX `ix_loan_schedule_due`, ALGORITHM=INPLACE, LOCK=NONE;
-- ALTER TABLE `refresh_tokens` DROP INDEX `ix_rt_family`, ALGORITHM=INPLACE, LOCK=NONE;

-- 3. REFRESH OPTIMIZER STATISTICS
ANALYZE TABLE
  `journal_lines`, `members`, `loan_schedules`,
  `transaction_notifications`, `fund_transfers`, `refresh_tokens`;
