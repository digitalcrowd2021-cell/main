-- ============================================================================
-- UNITY SOCIETY — PHASE 2 PROPOSED PRODUCTION ROLLBACK SQL (REVIEW ONLY)
-- Reverts every statement in 11_PROPOSED_PRODUCTION_MIGRATION.sql.
-- ============================================================================

USE `cooperative_society`;

-- 1. DROP 8 ADDED INDEXES
ALTER TABLE `fund_transfers` DROP INDEX IF EXISTS `ix_ft_society_status_created`, ALGORITHM=INPLACE, LOCK=NONE;
ALTER TABLE `staff_emi_notifications` DROP INDEX IF EXISTS `ix_sen_society_created`, ALGORITHM=INPLACE, LOCK=NONE;
ALTER TABLE `transaction_notifications` DROP INDEX IF EXISTS `ix_tn_status_created`, ALGORITHM=INPLACE, LOCK=NONE;
ALTER TABLE `transaction_notifications` DROP INDEX IF EXISTS `ix_tn_member_created`, ALGORITHM=INPLACE, LOCK=NONE;
ALTER TABLE `loan_schedules` DROP INDEX IF EXISTS `ix_ls_app_status_due`, ALGORITHM=INPLACE, LOCK=NONE;
ALTER TABLE `members` DROP INDEX IF EXISTS `ix_members_society_branch_status`, ALGORITHM=INPLACE, LOCK=NONE;
ALTER TABLE `members` DROP INDEX IF EXISTS `ix_members_society_deleted_created`, ALGORITHM=INPLACE, LOCK=NONE;
ALTER TABLE `journal_lines` DROP INDEX IF EXISTS `ix_jl_entry_account_cover`, ALGORITHM=INPLACE, LOCK=NONE;

-- 2. RESTORE 3 DROPPED INDEXES
ALTER TABLE `members`
  ADD INDEX `ix_members_mobile` (`mobile`),
  ALGORITHM=INPLACE, LOCK=NONE;

ALTER TABLE `loan_schedules`
  ADD INDEX `ix_loan_schedule_due` (`due_date`),
  ALGORITHM=INPLACE, LOCK=NONE;

ALTER TABLE `refresh_tokens`
  ADD INDEX `ix_rt_family` (`family_id`),
  ALGORITHM=INPLACE, LOCK=NONE;

-- End of Proposed Production Rollback (REVIEW ONLY)
