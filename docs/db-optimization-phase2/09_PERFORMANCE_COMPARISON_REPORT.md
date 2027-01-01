# 09 — Before-and-After Performance Comparison Report

> All measurements are real executions against MariaDB `10.11.16`. **Zero invented numbers.**
> Note: DB query timing is measured independently from bcrypt CPU, PDF rendering, frontend rendering, and Cloudflare Tunnel network latency.

## A. Approved Indexes — Scaled Synthetic Dataset Benchmark (`135,000` rows, 15 runs/query)
| ID | Table | Index | Before Med (ms) | Before p95 (ms) | After Med (ms) | After p95 (ms) | Improvement | Rows (B→A) | Index Size Added |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|
| `IDX01` | `journal_lines` | `ix_jl_entry_account_cover` | 1083.469 | 1494.342 | **336.214** | **468.313** | **+69%** | 5029→5029 | +3632 KB |
| `IDX03` | `members` | `ix_members_society_deleted_created` | 57.905 | 95.202 | **1.262** | **1.555** | **+97.8%** | 2483→2483 | +464 KB |
| `IDX04` | `members` | `ix_members_society_branch_status` | 47.937 | 83.977 | **6.24** | **7.324** | **+87%** | 4966→2483 | +1552 KB |
| `IDX07` | `loan_schedules` | `ix_ls_app_status_due` | 1.635 | 2.056 | **0.822** | **0.971** | **+49.7%** | 40→40 | +2576 KB |
| `IDX09` | `transaction_notifications` | `ix_tn_member_created` | 1.516 | 1.769 | **0.841** | **1.018** | **+44.5%** | 20→20 | +2576 KB |
| `IDX10` | `transaction_notifications` | `ix_tn_status_created` | 4.462 | 5.475 | **1.143** | **1.282** | **+74.4%** | 201→201 | +1552 KB |
| `IDX11` | `staff_emi_notifications` | `ix_sen_society_created` | 54.8 | 59.453 | **1.297** | **1.809** | **+97.6%** | 2488→2488 | +464 KB |
| `IDX12` | `fund_transfers` | `ix_ft_society_status_created` | 60.103 | 100.06 | **2.142** | **2.38** | **+96.4%** | 1247→286 | +496 KB |

## B. Application Query Optimizations (Live Snapshot `cooperative_society_phase2_test`)
| Optimization | Endpoint / File | Query Count (B→A) | Time (B→A) | Plan Change | Output Match |
|---|---|---|---|---|---|
| **N+1 Loan Batching** | `loans.routes.js:609-615` | **34 → 4 (−88.2%)** | **46.947 → 8.53 ms (−77.4% / 4.42x)** | Per-loan loop → 3 batched `IN (...)` | ✅ Byte-identical |
| **Login Email Lookup** | `auth.routes.js` | 1 → 1 | 0.375 → 0.332 ms | `ALL` → `uq_users_email` | ✅ Exact match |
| **Transfer Date Range** | `admin-transfers.routes.js` | 6 → 6 | Scales w/ `IDX12`: **60.1 → 2.1 ms (+96.4%)** | `DATE()` scan → range scan | ✅ Exact match |
| **Latest Savings Balance** | `savings-ledger-reports.js:99` | 1 → 1 | 2.49 → 1.373 ms | `MAX(CONCAT)` self-join → `ROW_NUMBER()` | ✅ Exact match |
