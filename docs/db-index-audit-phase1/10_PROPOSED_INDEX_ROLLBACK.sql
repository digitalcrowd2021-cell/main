-- ============================================================================
-- UNITY SOCIETY — PHASE 2 PROPOSED INDEX ROLLBACK (REVIEW ONLY)
-- Reverts every statement in 09_PROPOSED_INDEX_MIGRATION.sql.
-- DO NOT EXECUTE DURING PHASE 1.
-- ============================================================================

USE `cooperative_society`;

-- ----------------------------------------------------------------------------
-- 1. DROP PROPOSED NEW INDEXES (14)
-- ----------------------------------------------------------------------------
DROP INDEX IF EXISTS `ix_ads_society_status_priority` ON `advertisements`;
DROP INDEX IF EXISTS `ix_ucs_society_score` ON `ucs_member_profiles`;
DROP INDEX IF EXISTS `ix_ft_society_status_created` ON `fund_transfers`;
DROP INDEX IF EXISTS `ix_sen_society_created` ON `staff_emi_notifications`;
DROP INDEX IF EXISTS `ix_tn_status_created` ON `transaction_notifications`;
DROP INDEX IF EXISTS `ix_tn_member_created` ON `transaction_notifications`;
DROP INDEX IF EXISTS `ix_st_society_rev_date_type` ON `savings_transactions`;
DROP INDEX IF EXISTS `ix_ls_app_status_due` ON `loan_schedules`;
DROP INDEX IF EXISTS `ix_lr_app_rev_date` ON `loan_repayments`;
DROP INDEX IF EXISTS `ix_lr_society_rev_date` ON `loan_repayments`;
DROP INDEX IF EXISTS `ix_members_society_branch_status` ON `members`;
DROP INDEX IF EXISTS `ix_members_society_deleted_created` ON `members`;
DROP INDEX IF EXISTS `ix_je_society_reversal_date` ON `journal_entries`;
DROP INDEX IF EXISTS `ix_jl_entry_account_cover` ON `journal_lines`;

-- ----------------------------------------------------------------------------
-- 2. RESTORE OPTIONAL DROPPED INDEXES (if they were dropped in Phase 2)
-- ----------------------------------------------------------------------------
-- CREATE INDEX `ix_members_mobile` ON `members` (`mobile`);
-- CREATE INDEX `ix_loan_schedule_due` ON `loan_schedules` (`due_date`);
-- CREATE INDEX `ix_rt_family` ON `refresh_tokens` (`family_id`);

-- End of Proposed Rollback (REVIEW ONLY)
