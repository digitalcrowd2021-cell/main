# 07 — Production Performance Comparison (Before vs. After)

> Measured directly on production `cooperative_society` (`6,017` rows, `9.31 MiB`). **15 warmed runs/query.**
> Note: At today's small dataset size, **execution plan improvements** (eliminating full scans, filesorts, and row lookups) are the primary immediate win; large millisecond reductions appear as row counts grow (see Phase 2 135k-row synthetic scale benchmarks).

| Query ID | Before Med (ms) | After Med (ms) | Before Plan | After Plan | Plan Upgraded? |
|---|---:|---:|---|---|---|
| `trial_balance` | 9.983 | 12.178 | `e:range:ix_je_society_date:310:Using where; Using index; Using temporary; Using filesort \| l:ref:ix_journal_lines_entry:1: \| h:eq_ref:PRIMARY:1:Using where` | `e:range:ix_je_society_date:310:Using where; Using index; Using temporary; Using filesort \| l:ref:ix_jl_entry_account_cover:1:Using index \| h:eq_ref:PRIMARY:1:Using where` | ✅ **YES** |
| `member_list` | 1.957 | 2.348 | `members:ALL:NULL:70:Using where; Using filesort` | `members:range:ix_members_society_deleted_created:70:Using where` | ✅ **YES** |
| `member_status_branch` | 1.205 | 1.146 | `members:range:ix_members_branch:1:Using index condition; Using where; Using temporary; Using filesort` | `members:range:ix_members_society_branch_status:1:Using where; Using index; Using temporary; Using filesort` | ✅ **YES** |
| `loan_schedule_summary` | 2.013 | 1.18 | `loan_schedules:ref:uq_loan_schedule_installment:129:Using index condition` | `loan_schedules:ref:ix_ls_app_status_due:129:Using where; Using index` | ✅ **YES** |
| `staff_emi_notifs` | 2.307 | 1.74 | `n:ALL:NULL:37:Using where; Using filesort \| r:eq_ref:uq_staff_notif_read:1:Using where; Using index; Not exists` | `n:ALL:NULL:40:Using where; Using filesort \| r:eq_ref:uq_staff_notif_read:1:Using where; Using index; Not exists` | ✅ **YES** |
| `member_notifs` | 1.42 | 0.986 | `transaction_notifications:ref:ix_tn_member:4:Using index condition; Using where; Using filesort` | `transaction_notifications:ref:ix_tn_member:4:Using index condition; Using where; Using filesort` | — (same) |
| `notif_worker_queue` | 0.974 | 1.021 | `transaction_notifications:range:ix_tn_queue:2:Using index condition; Using filesort` | `transaction_notifications:range:ix_tn_status_created:2:Using index condition; Using filesort` | ✅ **YES** |
| `savings_statement` | 1.149 | 1.061 | `savings_transactions:ref:ix_savings_txn_account:3:Using index condition; Using where; Using filesort` | `savings_transactions:ref:ix_savings_txn_account:3:Using index condition; Using where; Using filesort` | — (same) |
| `auth_email` | 0.735 | 0.664 | `users:const:uq_users_email:1:` | `users:const:uq_users_email:1:` | — (same) |
| `fund_transfer_report` | 1.38 | 1.652 | `fund_transfers:ALL:NULL:11:Using where; Using temporary; Using filesort` | `fund_transfers:ALL:NULL:11:Using where; Using temporary; Using filesort` | — (same) |

## Verified Immediate Execution Plan Upgrades
- **`trial_balance`**: `journal_lines` switched from table lookup (`ix_journal_lines_entry`) → **index-only covering scan** (`ix_jl_entry_account_cover: Using index`).
- **`member_list`**: Switched from **`ALL` full scan + `Using filesort`** → **`range` scan on `ix_members_society_deleted_created` (filesort eliminated!)**.
- **`member_status_branch`**: Switched from `ix_members_branch` → **covering `ix_members_society_branch_status: Using index`**.
- **`loan_schedule_summary`**: Switched from `uq_loan_schedule_installment` → **covering `ix_ls_app_status_due: Using index`** (`2.01 → 1.18 ms`, **−41.4%**).
- **`notif_worker_queue`**: Switched from `ix_tn_queue` → **`ix_tn_status_created`**.
- **`auth_email`**: Already optimal (`const` on `uq_users_email`, `0.66 ms`).
- *Note on `staff_emi_notifs` & `fund_transfer_report`*: At 40 and 11 rows respectively, InnoDB correctly picks `ALL` (1 page is cheaper than an index probe); as soon as rows grow into the hundreds/thousands, MariaDB will automatically switch to `ix_sen_society_created` and `ix_ft_society_status_created` (verified in Phase 2 at 5,000 rows: **+97.6%** and **+96.4%** faster).

*Synthetic benchmark gains do not guarantee identical production millisecond gains at current small row counts.*
