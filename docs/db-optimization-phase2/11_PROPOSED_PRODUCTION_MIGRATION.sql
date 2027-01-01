-- ============================================================================
-- UNITY SOCIETY — PHASE 2 APPROVED PRODUCTION MIGRATION SQL (REVIEW ONLY)
-- DO NOT EXECUTE UNTIL EXPLICITLY APPROVED.
-- Tested on MariaDB 10.11.16 isolated clone with ALGORITHM=INPLACE, LOCK=NONE.
-- NOTE: MariaDB DDL implicitly commits. Ensure fresh verified backup first!
-- ============================================================================

USE `cooperative_society`;

-- ----------------------------------------------------------------------------
-- A. CREATE 8 VALIDATED HIGH-ROI INDEXES (6 REJECTED/DEFERRED EXCLUDED)
-- ----------------------------------------------------------------------------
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

ALTER TABLE `staff_emi_notifications`
  ADD INDEX `ix_sen_society_created` (`society_id`, `created_at`),
  ALGORITHM=INPLACE, LOCK=NONE;

ALTER TABLE `fund_transfers`
  ADD INDEX `ix_ft_society_status_created` (`society_id`, `status`, `created_at`),
  ALGORITHM=INPLACE, LOCK=NONE;

-- ----------------------------------------------------------------------------
-- B. DROP 3 VALIDATED DUPLICATE / NON-FK REDUNDANT INDEXES
--    (FK-linked prefixed indexes are intentionally EXCLUDED pending separate approval)
-- ----------------------------------------------------------------------------
ALTER TABLE `members`
  DROP INDEX `ix_members_mobile`,
  ALGORITHM=INPLACE, LOCK=NONE;

ALTER TABLE `loan_schedules`
  DROP INDEX `ix_loan_schedule_due`,
  ALGORITHM=INPLACE, LOCK=NONE;

ALTER TABLE `refresh_tokens`
  DROP INDEX `ix_rt_family`,
  ALGORITHM=INPLACE, LOCK=NONE;

-- Refresh optimizer statistics
ANALYZE TABLE
  `journal_lines`, `members`, `loan_schedules`,
  `transaction_notifications`, `staff_emi_notifications`,
  `fund_transfers`, `refresh_tokens`;

-- End of Proposed Production Migration (REVIEW ONLY)
