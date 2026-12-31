# 09 — Rollback Readiness Report (Phase 3)

## 1. Index Rollback SQL (Verified — Online DDL)
```sql
ALTER TABLE `refresh_tokens` ADD INDEX `ix_rt_family` (`family_id`), ALGORITHM=INPLACE, LOCK=NONE;
ALTER TABLE `loan_schedules` ADD INDEX `ix_loan_schedule_due` (`due_date`), ALGORITHM=INPLACE, LOCK=NONE;
ALTER TABLE `members` ADD INDEX `ix_members_mobile` (`mobile`), ALGORITHM=INPLACE, LOCK=NONE;
ALTER TABLE `fund_transfers` DROP INDEX IF EXISTS `ix_ft_society_status_created`, ALGORITHM=INPLACE, LOCK=NONE;
ALTER TABLE `staff_emi_notifications` DROP INDEX IF EXISTS `ix_sen_society_created`, ALGORITHM=INPLACE, LOCK=NONE;
ALTER TABLE `transaction_notifications` DROP INDEX IF EXISTS `ix_tn_status_created`, ALGORITHM=INPLACE, LOCK=NONE;
ALTER TABLE `transaction_notifications` DROP INDEX IF EXISTS `ix_tn_member_created`, ALGORITHM=INPLACE, LOCK=NONE;
ALTER TABLE `loan_schedules` DROP INDEX IF EXISTS `ix_ls_app_status_due`, ALGORITHM=INPLACE, LOCK=NONE;
ALTER TABLE `members` DROP INDEX IF EXISTS `ix_members_society_branch_status`, ALGORITHM=INPLACE, LOCK=NONE;
ALTER TABLE `members` DROP INDEX IF EXISTS `ix_members_society_deleted_created`, ALGORITHM=INPLACE, LOCK=NONE;
ALTER TABLE `journal_lines` DROP INDEX IF EXISTS `ix_jl_entry_account_cover`, ALGORITHM=INPLACE, LOCK=NONE;
```

## 2. Backend Code Rollback
Exact pre-edit copies of all modified files are saved at:
`C:\Users\Mohammed\.gemini\antigravity\brain\255b5d47-aeed-4e45-a90a-cac8e9f8a8e3\scratch\phase3-code-checkpoint\`
- `loans.routes.js.bak`
- `member-portal.routes.js.bak`
- `admin-transfers.routes.js.bak`
- `savings-reports.routes.js.bak`
- `auth.routes.js.bak` *(unchanged)*

## 3. Full Database Backup (Last Resort Only)
- `d:\Usama\main\server\backups\pre-phase3-prod-20261230-184227.sql`
- SHA-256: `ca5f0069b3f136d71c5f0b15d92827c2e821b1f25d38e63bfece7842ec218f89`
- Never overwrite production with an older backup without explicit approval and a plan for newer transactions.
