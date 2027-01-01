# 03 — Isolated Index Validation Report (All 14 Candidates)

> Tested individually on `cooperative_society_phase2_test` (live row counts) **and** on a separate 135,000-row synthetic database `cooperative_society_phase2_scale` (zero real PII).

## Critical Syntax Defect Caught in Phase 1 SQL
Phase 1's `09_PROPOSED_INDEX_MIGRATION.sql` used:
```sql
CREATE INDEX ... ALGORITHM=INPLACE, LOCK=NONE; -- ❌ FAILS in MariaDB 10.11!
```
Isolated testing caught **14/14 syntax failures**. The correct MariaDB 10.11 online DDL syntax is:
```sql
ALTER TABLE `tbl` ADD INDEX `idx_name` (`col1`, `col2`), ALGORITHM=INPLACE, LOCK=NONE; -- ✅ 14/14 PASSED
```

## Final Verdict: **8 APPROVED / 6 REJECTED (or Deferred)**

### Approved Index Candidates (8)
| ID | Table | Index Name | Columns | Small DB Used? | Small DB Med (Before→After) | Scaled Synthetic Benchmark | Decision |
|---|---|---|---|---|---|---|---|
| `IDX01` | `journal_lines` | `ix_jl_entry_account_cover` | `entry_id, account_id, debit, credit` | YES | 9.748→12.022 ms | 1083.469 ms → **336.214 ms** (+69%, rows 5029→5029, +3632 KB) | **APPROVE** |
| `IDX03` | `members` | `ix_members_society_deleted_created` | `society_id, deleted_at, created_at` | YES | 1.362→0.807 ms | 57.905 ms → **1.262 ms** (+97.8%, rows 2483→2483, +464 KB) | **APPROVE** |
| `IDX04` | `members` | `ix_members_society_branch_status` | `society_id, branch_id, status, deleted_at` | YES | 0.406→0.645 ms | 47.937 ms → **6.24 ms** (+87%, rows 4966→2483, +1552 KB) | **APPROVE** |
| `IDX07` | `loan_schedules` | `ix_ls_app_status_due` | `application_id, status, due_date` | YES | 1.235→1.182 ms | 1.635 ms → **0.822 ms** (+49.7%, rows 40→40, +2576 KB) | **APPROVE** |
| `IDX09` | `transaction_notifications` | `ix_tn_member_created` | `member_id, created_at` | no | 0.723→1.045 ms | 1.516 ms → **0.841 ms** (+44.5%, rows 20→20, +2576 KB) | **APPROVE** |
| `IDX10` | `transaction_notifications` | `ix_tn_status_created` | `status, created_at` | YES | 0.399→0.315 ms | 4.462 ms → **1.143 ms** (+74.4%, rows 201→201, +1552 KB) | **APPROVE** |
| `IDX11` | `staff_emi_notifications` | `ix_sen_society_created` | `society_id, created_at` | no | 1.549→1.099 ms | 54.8 ms → **1.297 ms** (+97.6%, rows 2488→2488, +464 KB) | **APPROVE** |
| `IDX12` | `fund_transfers` | `ix_ft_society_status_created` | `society_id, status, created_at` | no | 0.938→0.575 ms | 60.103 ms → **2.142 ms** (+96.4%, rows 1247→286, +496 KB) | **APPROVE** |

### Rejected / Deferred Index Candidates (6)
| ID | Table | Index Name | Columns | Scaled Synthetic Result | Reason for Rejection / Deferral |
|---|---|---|---|---|---|
| `IDX02` | `journal_entries` | `ix_je_society_reversal_date` | `society_id, is_reversal, module, entry_date` | 9.443 ms → **9.397 ms** (+0.5%, rows 374→374, +1552 KB) | **Unused by optimizer** even at 10k rows; `ix_je_society_date` + `ix_je_reversal_of` already serve query. Saves 1.55 MB. |
| `IDX05` | `loan_repayments` | `ix_lr_society_rev_date` | `society_id, is_reversed, txn_date, created_at` | 8.75 ms → **11.023 ms** (-26%, rows 540→528, +1552 KB) | **26% slower** at 10k rows; `ix_lr_date` already filters tightly (540 vs 528 rows). |
| `IDX06` | `loan_repayments` | `ix_lr_app_rev_date` | `application_id, is_reversed, txn_date` | 1.429 ms → **1.655 ms** (-15.8%, rows 20→20, +1552 KB) | **15.8% slower** at 10k rows; `ix_lr_app` already narrows to 20 rows. |
| `IDX08` | `savings_transactions` | `ix_st_society_rev_date_type` | `society_id, is_reversed, txn_date, txn_type, payment_mode` | 2.415 ms → **2.426 ms** (-0.5%, rows 55→55, +2576 KB) | **Unused by optimizer** at 20k rows (`ix_savings_txn_date` already narrows to 55 rows); avoids heavy 5-column write amplification on the highest-write savings table! |
| `IDX13` | `ucs_member_profiles` | `ix_ucs_society_score` | `society_id, current_score` | 56.285 ms → **58.481 ms** (-3.9%, rows 2491→2491, +432 KB) | **3.9% slower** with deterministic tie-breaker; also `match:false` without `id` tie-breaker on small DB. Defer. |
| `IDX14` | `advertisements` | `ix_ads_society_status_priority` | `society_id, status, display_priority` | Small table (5 rows) | Negligible ROI; table stays tiny (<100 rows). Defer. |

## Write Overhead Test (Synthetic DB — 500-row Batch Insert into `savings_transactions`)
- Before adding `IDX08` (5-col composite): **`154.79 ms`**
- After adding `IDX08`: **`506.58 ms`** (`+227.3%` slower under 16 MB buffer pool)
- **Decision reinforced:** Rejecting `IDX08` protects savings deposit write throughput!
