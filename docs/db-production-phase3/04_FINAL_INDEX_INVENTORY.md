# 04 — Final Production Index Inventory (Post-Phase 3)

| Metric | Before Phase 3 | After Phase 3 | Change | Expected |
|---|---:|---:|---:|---:|
| Base Tables | 81 | **81** | 0 | 81 |
| Primary Keys | 81 | **81** | 0 | 81 |
| Foreign Keys | 124 | **124** | 0 | 124 |
| Total Indexes | 326 | **331** | **+5** (+8 / −3) | **331** ✅ |

## Indexes Added (8)
- `journal_lines.ix_jl_entry_account_cover` (`entry_id, account_id, debit, credit`)
- `members.ix_members_society_deleted_created` (`society_id, deleted_at, created_at`)
- `members.ix_members_society_branch_status` (`society_id, branch_id, status, deleted_at`)
- `loan_schedules.ix_ls_app_status_due` (`application_id, status, due_date`)
- `transaction_notifications.ix_tn_member_created` (`member_id, created_at`)
- `transaction_notifications.ix_tn_status_created` (`status, created_at`)
- `staff_emi_notifications.ix_sen_society_created` (`society_id, created_at`)
- `fund_transfers.ix_ft_society_status_created` (`society_id, status, created_at`)

## Redundant Indexes Removed (3)
- `members.ix_members_mobile` *(covered by `uq_members_mobile`)*
- `loan_schedules.ix_loan_schedule_due` *(covered by `ix_ls_due_status_app`)*
- `refresh_tokens.ix_rt_family` *(covered by `ix_rt_active_session`)*
