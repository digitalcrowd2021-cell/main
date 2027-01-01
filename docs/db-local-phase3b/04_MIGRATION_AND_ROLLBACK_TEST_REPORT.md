# 04 — Migration, Idempotency & Rollback Test Report (MariaDB `10.4.32`)

| Step | Tables | PKs | FKs | Indexes | Dr = Cr (₹) | Status |
|---|---:|---:|---:|---:|---|---|
| Pre-Migration Baseline | 81 | 81 | 124 | **326** | 611561.00 / 611561.00 (diff 0.00) | ✅ |
| After Migration Run #1 (+7 / −3) | 81 | 81 | 124 | **330** | 611561.00 / 611561.00 (diff 0.00) | ✅ |
| Migration Run #2 (Idempotency) | — | — | — | **330** | All 10 ops skipped safely | ✅ |
| After Rollback (−7 / +3) | 81 | 81 | 124 | **326** | 611561.00 / 611561.00 (diff 0.00) | ✅ |
| After Re-Apply (+7 / −3) | 81 | 81 | 124 | **330** | 611561.00 / 611561.00 (diff 0.00) | ✅ |
| Exact Duplicate Indexes Post-Migration | — | — | — | **0** | — | ✅ |

## Migration Run #1 Individual Operation Timings (`10.4.32`)
| Action | Table | Index | Status | Time (ms) |
|---|---|---|---|---:|
| ADD | `journal_lines` | `ix_jl_entry_account_cover` | ✅ SUCCESS | 19.79 |
| ADD | `members` | `ix_members_society_deleted_created` | ✅ SUCCESS | 10.64 |
| ADD | `members` | `ix_members_society_branch_status` | ✅ SUCCESS | 9.14 |
| ADD | `loan_schedules` | `ix_ls_app_status_due` | ✅ SUCCESS | 20.73 |
| ADD | `transaction_notifications` | `ix_tn_member_created` | ✅ SUCCESS | 34.97 |
| ADD | `transaction_notifications` | `ix_tn_status_created` | ✅ SUCCESS | 26.9 |
| ADD | `fund_transfers` | `ix_ft_society_status_created` | ✅ SUCCESS | 27.35 |
| DROP | `members` | `ix_members_mobile` | ✅ SUCCESS | 19.77 |
| DROP | `loan_schedules` | `ix_loan_schedule_due` | ✅ SUCCESS | 17.82 |
| DROP | `refresh_tokens` | `ix_rt_family` | ✅ SUCCESS | 12.61 |
