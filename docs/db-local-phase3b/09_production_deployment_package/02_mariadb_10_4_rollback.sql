-- ============================================================================
-- UNITY CREDIT — PRODUCTION ROLLBACK SCRIPT (MariaDB 10.4.32 COMPATIBLE)
-- Reverts 01_mariadb_10_4_migration.sql cleanly.
-- ============================================================================

USE `cooperative_society`;

ALTER TABLE `fund_transfers` DROP INDEX IF EXISTS `ix_ft_society_status_created`, ALGORITHM=INPLACE, LOCK=NONE;
ALTER TABLE `transaction_notifications` DROP INDEX IF EXISTS `ix_tn_status_created`, ALGORITHM=INPLACE, LOCK=NONE;
ALTER TABLE `transaction_notifications` DROP INDEX IF EXISTS `ix_tn_member_created`, ALGORITHM=INPLACE, LOCK=NONE;
ALTER TABLE `loan_schedules` DROP INDEX IF EXISTS `ix_ls_app_status_due`, ALGORITHM=INPLACE, LOCK=NONE;
ALTER TABLE `members` DROP INDEX IF EXISTS `ix_members_society_branch_status`, ALGORITHM=INPLACE, LOCK=NONE;
ALTER TABLE `members` DROP INDEX IF EXISTS `ix_members_society_deleted_created`, ALGORITHM=INPLACE, LOCK=NONE;
ALTER TABLE `journal_lines` DROP INDEX IF EXISTS `ix_jl_entry_account_cover`, ALGORITHM=INPLACE, LOCK=NONE;

-- Uncomment ONLY if dropped during migration:
-- ALTER TABLE `members` ADD INDEX `ix_members_mobile` (`mobile`), ALGORITHM=INPLACE, LOCK=NONE;
-- ALTER TABLE `loan_schedules` ADD INDEX `ix_loan_schedule_due` (`due_date`), ALGORITHM=INPLACE, LOCK=NONE;
-- ALTER TABLE `refresh_tokens` ADD INDEX `ix_rt_family` (`family_id`), ALGORITHM=INPLACE, LOCK=NONE;
