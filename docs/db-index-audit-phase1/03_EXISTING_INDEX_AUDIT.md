# 03 — Existing Index Audit

## Summary Counts
| Category | Count |
|---|---:|
| Total Indexes | 326 |
| Primary Key Indexes (`PRIMARY`) | 81 |
| Unique Indexes (`non_unique=0`, non-PK) | 75 |
| Normal Indexes (`non_unique=1`) | 170 |
| Full-Text Indexes | 0 |
| Composite Indexes (2+ columns) | 82 |
| Foreign Keys Total | 124 |
| Unindexed Foreign Keys | 0 |
| Exact Duplicate Index Groups | 1 |
| Redundant Leftmost-Prefix Candidates | 7 |
| Low-Selectivity Index Candidates (≥50 rows) | 9 |

## Index Usage Statistics Availability
- `performance_schema`: **OFF**
- `userstat`: **OFF**
- Index usage stats collected: **No (unavailable)**

> **Important Compliance Note:** Because `performance_schema` and `userstat` are currently `OFF`, **no index is classified as "unused"** in this audit. Enable `userstat = ON` or `performance_schema = ON` only if approved in a future maintenance window.

## Unindexed Foreign Keys
None — all 124 foreign keys are supported by a leftmost-prefix index.

## Low-Selectivity Index Candidates (Tables with ≥ 50 rows, leading cardinality ≤ 5, ratio < 10%)
Note: Low selectivity on boolean/status/single-society columns is common at small row counts (67–770 rows) and does **not** automatically warrant dropping an index — especially when leading `society_id` supports multi-society partitioning or FK checks.

| Table | Index | Columns | Leading Cardinality | Table Rows | Selectivity |
|---|---|---|---:|---:|---:|
| `members` | `ix_members_status` | `status` | 2 | 70 | 2.86% |
| `membership_fees` | `ix_membership_fees_status` | `payment_status` | 2 | 70 | 2.86% |
| `member_id_cards` | `idx_id_cards_society` | `society_id` | 2 | 70 | 2.86% |
| `member_kyc` | `ix_member_kyc_status` | `kyc_status` | 4 | 70 | 5.71% |
| `refresh_tokens` | `ix_rt_subject` | `subject_type,subject_id` | 4 | 770 | 0.52% |
| `staff_emi_notification_reads` | `ix_staff_notif_read_user` | `society_id,user_id` | 2 | 79 | 2.53% |
| `transaction_notifications` | `ix_tn_queue` | `status,next_retry_at` | 4 | 272 | 1.47% |
| `ucs_member_profiles` | `idx_ucs_eligibility` | `society_id,eligibility_status` | 2 | 67 | 2.99% |
| `ucs_member_profiles` | `idx_ucs_next_assessment` | `society_id,assessment_status,next_assessment_date` | 2 | 67 | 2.99% |

## Composite Column Ordering Notes
- `refresh_tokens.ix_rt_active_session (family_id, subject_type, subject_id, revoked_at, expires_at)`: Good equality-first order (`family_id`, `subject_type`, `subject_id`), followed by `revoked_at` and range `expires_at`.
- `loan_schedules.ix_ls_due_status_app (due_date, status, application_id)`: Range column `due_date` leads before equality `status`; effective for date-range overdue scans across the society, less optimal for `status = ? AND due_date <= ?`.
- `savings_transactions.ix_st_acct_date (savings_account_id, txn_date)`: Optimal equality-then-range order for member passbook/statement queries.
- `journal_entries.ix_je_society_date (society_id, entry_date)`: Optimal equality-then-range order for society-scoped accounting reports.

## Global MariaDB Server Status Snapshot (Uptime: 2937s)
| Metric | Value | Assessment |
|---|---:|---|
| `Com_select` | 7757 | Total SELECT queries |
| `Select_scan` | 3581 | **46.2%** full table scans (expected partially for small lookup tables) |
| `Select_full_join` | 152 | Joins without index on inner table — monitor as data grows |
| `Created_tmp_tables` | 3737 | Total temp tables created |
| `Created_tmp_disk_tables` | 1323 | **35.4%** spilled to disk (influenced by `LONGTEXT`/`JSON`/`TEXT` columns & 16 MB `tmp_table_size`) |
| `Slow_queries` (> 10.000000s) | 0 | `slow_query_log` is `OFF` |
| Buffer Pool Hit Rate | 97.04% | Pool size is only `16 MB` (XAMPP default) |
| `Innodb_row_lock_waits` | 0 | No lock contention observed |
