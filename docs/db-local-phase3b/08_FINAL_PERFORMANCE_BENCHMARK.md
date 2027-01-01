# 08 — Final Controlled Concurrent Performance Benchmark (MariaDB `10.4.32`)

**Workload:** `5` concurrent pooled connections × `10` iterations × `5` queries = **`250` total queries** against isolated `coop_10_4_test` (`64M` buffer pool, `127.0.0.1:3307`).

| Metric | Before Migration (`326` idxs) | After Migration (`330` idxs) | Change |
|---|---:|---:|---:|
| Total Wall Time (`250` queries) | `233.62 ms` | **`219.6 ms`** | **−6.0%** |
| Median Query Latency | `2.1 ms` | **`1.832 ms`** | **−12.8%** |
| p95 Query Latency | `15.07 ms` | `15.561 ms` | Noise at small row count |

## Execution Plans Confirmed on MariaDB `10.4.32`
### Before Migration
- **`trial_balance`**: `h:ref:uq_account_heads_society_code:8:Using where; Using index; Using temporary; Using filesort | l:ref:ix_journal_lines_account:31: | e:eq_ref:PRIMARY:1:Using where`
- **`member_list`**: `members:ALL:NULL:70:Using where; Using filesort`
- **`loan_sched_summary`**: `loan_schedules:ref:uq_loan_schedule_installment:99:Using index condition`
- **`row_number_sav`**: `<derived2>:ALL:NULL:147:Using where | savings_transactions:ALL:NULL:147:Using where; Using temporary`
- **`ft_sargable`**: `fund_transfers:ALL:NULL:11:Using where; Using temporary; Using filesort`

### After Migration
- **`trial_balance`**: `h:ref:uq_account_heads_society_code:8:Using where; Using index; Using temporary; Using filesort | l:ref:ix_journal_lines_account:31: | e:eq_ref:PRIMARY:1:Using where`
- **`member_list`**: `members:ALL:NULL:70:Using where; Using filesort`
- **`loan_sched_summary`**: `loan_schedules:ref:ix_ls_app_status_due:99:Using where; Using index`
- **`row_number_sav`**: `<derived2>:ALL:NULL:147:Using where | savings_transactions:ALL:NULL:147:Using where; Using temporary`
- **`ft_sargable`**: `fund_transfers:ref:ix_ft_society_status_created:11:Using where; Using index; Using temporary; Using filesort`

*Note: At larger dataset sizes (135k synthetic rows, Phase 2), the same indexes delivered up to +97.8% faster member listing and +69.0% faster Trial Balance.*
