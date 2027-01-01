# 03 — Executed Production Index Migration Report

**Executed:** `2026-12-30T13:13:33.547Z` | **Stopped Early:** `false` | **Total DDL Time:** **`429.14 ms` (< 0.5 s)**
**Algorithm:** All 11 statements executed online with `ALGORITHM=INPLACE, LOCK=NONE` on MariaDB `10.11.16`.

| # | Action | Table | Index Name | Verified Columns / Covering Index | Status | Time (ms) |
|---:|---|---|---|---|---|---:|
| 1 | **ADD** | `journal_lines` | `ix_jl_entry_account_cover` | `entry_id, account_id, debit, credit` | ✅ `SUCCESS` | 46.76 |
| 2 | **ADD** | `members` | `ix_members_society_deleted_created` | `society_id, deleted_at, created_at` | ✅ `SUCCESS` | 42.13 |
| 3 | **ADD** | `members` | `ix_members_society_branch_status` | `society_id, branch_id, status, deleted_at` | ✅ `SUCCESS` | 34.6 |
| 4 | **ADD** | `loan_schedules` | `ix_ls_app_status_due` | `application_id, status, due_date` | ✅ `SUCCESS` | 58.94 |
| 5 | **ADD** | `transaction_notifications` | `ix_tn_member_created` | `member_id, created_at` | ✅ `SUCCESS` | 52.51 |
| 6 | **ADD** | `transaction_notifications` | `ix_tn_status_created` | `status, created_at` | ✅ `SUCCESS` | 33.33 |
| 7 | **ADD** | `staff_emi_notifications` | `ix_sen_society_created` | `society_id, created_at` | ✅ `SUCCESS` | 34.63 |
| 8 | **ADD** | `fund_transfers` | `ix_ft_society_status_created` | `society_id, status, created_at` | ✅ `SUCCESS` | 37.68 |
| 9 | **DROP** | `members` | `ix_members_mobile` | Covered by `uq_members_mobile` | ✅ `SUCCESS` | 26.16 |
| 10 | **DROP** | `loan_schedules` | `ix_loan_schedule_due` | Covered by `ix_ls_due_status_app` | ✅ `SUCCESS` | 18.57 |
| 11 | **DROP** | `refresh_tokens` | `ix_rt_family` | Covered by `ix_rt_active_session` | ✅ `SUCCESS` | 43.83 |

## Post-DDL `ANALYZE TABLE`
Executed on: `journal_lines`, `members`, `loan_schedules`, `transaction_notifications`, `staff_emi_notifications`, `fund_transfers`, `refresh_tokens`.

## Verification Against Restrictions
- None of the 6 rejected/deferred indexes (`IDX02`, `IDX05`, `IDX06`, `IDX08`, `IDX13`, `IDX14`) were added.
- None of the 4 FK-linked prefixed indexes were dropped.
- `members.uq_members_mobile` preserved intact.
- `my.ini`, memory settings, binary logging, and replication were NOT touched.
