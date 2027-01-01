-- ============================================================================
-- UNITY SOCIETY — PHASE 2 PROPOSED INDEX MIGRATION (REVIEW ONLY)
-- DO NOT EXECUTE DURING PHASE 1. REQUIRES EXPLICIT APPROVAL.
-- Target: cooperative_society (MariaDB 10.11.16-MariaDB)
-- NOTE: All CREATE INDEX statements use InnoDB online DDL where supported.
--       Test on an isolated staging copy before running on production.
-- ============================================================================

USE `cooperative_society`;

-- ----------------------------------------------------------------------------
-- 1. ADD RECOMMENDED COMPOSITE & COVERING INDEXES (14)
-- ----------------------------------------------------------------------------
-- [1] Priority: High | Risk: Low | GET /api/accounting/trial-balance, GET /api/accounting/cash-book, GET /api/wallet/summary, GET /api/reports/*
CREATE INDEX `ix_jl_entry_account_cover`
  ON `journal_lines` (`entry_id`, `account_id`, `debit`, `credit`)
  ALGORITHM=INPLACE, LOCK=NONE;

-- [2] Priority: High | Risk: Low | GET /api/wallet/summary, POST /api/expenses (balance guard), GET /api/dashboard
CREATE INDEX `ix_je_society_reversal_date`
  ON `journal_entries` (`society_id`, `is_reversal`, `module`, `entry_date`)
  ALGORITHM=INPLACE, LOCK=NONE;

-- [3] Priority: High | Risk: Low | GET /api/members, GET /api/dashboard
CREATE INDEX `ix_members_society_deleted_created`
  ON `members` (`society_id`, `deleted_at`, `created_at`)
  ALGORITHM=INPLACE, LOCK=NONE;

-- [4] Priority: Medium | Risk: Low | GET /api/dashboard, GET /api/members?status=...
CREATE INDEX `ix_members_society_branch_status`
  ON `members` (`society_id`, `branch_id`, `status`, `deleted_at`)
  ALGORITHM=INPLACE, LOCK=NONE;

-- [5] Priority: High | Risk: Low | GET /api/loans/collections, GET /api/reports/daily-collection
CREATE INDEX `ix_lr_society_rev_date`
  ON `loan_repayments` (`society_id`, `is_reversed`, `txn_date`, `created_at`)
  ALGORITHM=INPLACE, LOCK=NONE;

-- [6] Priority: High | Risk: Low | GET /api/loans/:id/repayments, GET /api/loans/diagnostics, GET /api/member/loans
CREATE INDEX `ix_lr_app_rev_date`
  ON `loan_repayments` (`application_id`, `is_reversed`, `txn_date`)
  ALGORITHM=INPLACE, LOCK=NONE;

-- [7] Priority: Medium | Risk: Low | GET /api/member/loans, GET /api/loans/:id, GET /api/loans/overdue
CREATE INDEX `ix_ls_app_status_due`
  ON `loan_schedules` (`application_id`, `status`, `due_date`)
  ALGORITHM=INPLACE, LOCK=NONE;

-- [8] Priority: High | Risk: Low | GET /api/reports/daily-collection, GET /api/savings-reports/history, GET /api/savings-reports/monthly
CREATE INDEX `ix_st_society_rev_date_type`
  ON `savings_transactions` (`society_id`, `is_reversed`, `txn_date`, `txn_type`, `payment_mode`)
  ALGORITHM=INPLACE, LOCK=NONE;

-- [9] Priority: Medium | Risk: Low | GET /api/member/notifications
CREATE INDEX `ix_tn_member_created`
  ON `transaction_notifications` (`member_id`, `created_at`)
  ALGORITHM=INPLACE, LOCK=NONE;

-- [10] Priority: Medium | Risk: Low | Background Notification Worker (services/notifications.js)
CREATE INDEX `ix_tn_status_created`
  ON `transaction_notifications` (`status`, `created_at`)
  ALGORITHM=INPLACE, LOCK=NONE;

-- [11] Priority: Medium | Risk: Low | GET /api/staff-emi/notifications
CREATE INDEX `ix_sen_society_created`
  ON `staff_emi_notifications` (`society_id`, `created_at`)
  ALGORITHM=INPLACE, LOCK=NONE;

-- [12] Priority: Low | Risk: Low | GET /api/admin/transfers/reports/*
CREATE INDEX `ix_ft_society_status_created`
  ON `fund_transfers` (`society_id`, `status`, `created_at`)
  ALGORITHM=INPLACE, LOCK=NONE;

-- [13] Priority: Low | Risk: Low | GET /api/ucs/members
CREATE INDEX `ix_ucs_society_score`
  ON `ucs_member_profiles` (`society_id`, `current_score`)
  ALGORITHM=INPLACE, LOCK=NONE;

-- [14] Priority: Low | Risk: Low | GET /api/public/advertisements
CREATE INDEX `ix_ads_society_status_priority`
  ON `advertisements` (`society_id`, `status`, `display_priority`)
  ALGORITHM=INPLACE, LOCK=NONE;


-- ----------------------------------------------------------------------------
-- 2. OPTIONAL: DROP CONFIRMED DUPLICATE / NON-FK REDUNDANT INDEXES (3)
--    Uncomment ONLY after explicit approval and staging verification.
-- ----------------------------------------------------------------------------
-- Exact duplicate of uq_members_mobile(mobile):
-- ALTER TABLE `members` DROP INDEX `ix_members_mobile`, ALGORITHM=INPLACE, LOCK=NONE;

-- Prefixed by ix_ls_due_status_app(due_date, status, application_id):
-- ALTER TABLE `loan_schedules` DROP INDEX `ix_loan_schedule_due`, ALGORITHM=INPLACE, LOCK=NONE;

-- Prefixed by ix_rt_active_session(family_id, subject_type, subject_id, revoked_at, expires_at):
-- ALTER TABLE `refresh_tokens` DROP INDEX `ix_rt_family`, ALGORITHM=INPLACE, LOCK=NONE;

-- End of Proposed Phase 2 Migration (REVIEW ONLY)
