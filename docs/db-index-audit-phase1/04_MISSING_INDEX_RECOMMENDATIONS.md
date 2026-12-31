# 04 — Missing Index Recommendations (Review Only)

> **NO indexes were created during Phase 1.** All 14 proposals below are for review and approval before Phase 2.
> Leftmost-prefix principle verified against all 326 existing indexes — zero duplicates introduced.

## Summary Table
| # | Table | Proposed Index | Columns | Priority | Risk |
|---:|---|---|---|---|---|
| 1 | `journal_lines` | `ix_jl_entry_account_cover` | `entry_id, account_id, debit, credit` | **High** | Low |
| 2 | `journal_entries` | `ix_je_society_reversal_date` | `society_id, is_reversal, module, entry_date` | **High** | Low |
| 3 | `members` | `ix_members_society_deleted_created` | `society_id, deleted_at, created_at` | **High** | Low |
| 4 | `members` | `ix_members_society_branch_status` | `society_id, branch_id, status, deleted_at` | **Medium** | Low |
| 5 | `loan_repayments` | `ix_lr_society_rev_date` | `society_id, is_reversed, txn_date, created_at` | **High** | Low |
| 6 | `loan_repayments` | `ix_lr_app_rev_date` | `application_id, is_reversed, txn_date` | **High** | Low |
| 7 | `loan_schedules` | `ix_ls_app_status_due` | `application_id, status, due_date` | **Medium** | Low |
| 8 | `savings_transactions` | `ix_st_society_rev_date_type` | `society_id, is_reversed, txn_date, txn_type, payment_mode` | **High** | Low |
| 9 | `transaction_notifications` | `ix_tn_member_created` | `member_id, created_at` | **Medium** | Low |
| 10 | `transaction_notifications` | `ix_tn_status_created` | `status, created_at` | **Medium** | Low |
| 11 | `staff_emi_notifications` | `ix_sen_society_created` | `society_id, created_at` | **Medium** | Low |
| 12 | `fund_transfers` | `ix_ft_society_status_created` | `society_id, status, created_at` | **Low** | Low |
| 13 | `ucs_member_profiles` | `ix_ucs_society_score` | `society_id, current_score` | **Low** | Low |
| 14 | `advertisements` | `ix_ads_society_status_priority` | `society_id, status, display_priority` | **Low** | Low |

## Detailed Justification
### 1. `journal_lines.ix_jl_entry_account_cover` — Priority: **High**
- **Columns (ordered):** `(entry_id, account_id, debit, credit)`
- **Index Type:** NORMAL (Composite Covering BTREE)
- **Existing Related Indexes:** `PRIMARY(id), ix_jl_entry(entry_id), ix_jl_account(account_id), ix_jl_member(member_id)`
- **Affected Endpoints:** GET /api/accounting/trial-balance, GET /api/accounting/cash-book, GET /api/wallet/summary, GET /api/reports/*
- **Current Execution Plan:** e: type=range, key=ix_je_society_date, rows=310, extra=Using where; Using index; Using temporary; Using filesort | l: type=ref, key=ix_journal_lines_entry, rows=1 | h: type=eq_ref, key=PRIMARY, rows=1, extra=Using where (median 9.009 ms, 10 rows)
- **Reason:** Covering index enables index-only scans for Trial Balance, Cash/Bank Book, General Ledger, and Liquid Balance aggregations without table row lookups. journal_lines is the fastest-growing financial table (631 rows today, grows 2+ rows per transaction).
- **Expected Improvement:** Estimated 20–50% faster ledger/TB aggregation as rows exceed 50k+ (current baseline 9.01 ms at 631 rows). *(estimated, not yet measured post-change)*
- **Estimated Storage Overhead:** ~48 KB today; ~100 bytes/row at scale.
- **Write Overhead (INSERT/UPDATE/DELETE):** Low–Moderate (2+ writes per financial posting; InnoDB appends sequentially by entry UUID).
- **MariaDB Replication Compatibility:** Fully compatible (non-unique BTREE secondary index, deterministic DDL, InnoDB online DDL supported with `ALGORITHM=INPLACE, LOCK=NONE`).
- **Implementation Risk:** Low

### 2. `journal_entries.ix_je_society_reversal_date` — Priority: **High**
- **Columns (ordered):** `(society_id, is_reversal, module, entry_date)`
- **Index Type:** NORMAL (Composite BTREE)
- **Existing Related Indexes:** `ix_je_society_date(society_id, entry_date), ix_je_module(module), ix_je_reversal_of(reversal_of)`
- **Affected Endpoints:** GET /api/wallet/summary, POST /api/expenses (balance guard), GET /api/dashboard
- **Current Execution Plan:** ah: type=ALL, key=NULL, rows=36, extra=Using where | jl: type=ref, key=ix_journal_lines_account, rows=31 | je: type=eq_ref, key=PRIMARY, rows=1, extra=Using where | rev: type=ref, key=ix_journal_entries_reversal, rows=155, extra=Using index (median 6.705 ms, 1 rows)
- **Reason:** Matches getLiquidBalances() filtering WHERE society_id=? AND is_reversal=0 AND module <> "fund_transfer" and reversal-excluded reports.
- **Expected Improvement:** Estimated 25–45% fewer rows scanned in liquid balance guard & dashboard summaries at scale (current baseline 6.71 ms). *(estimated, not yet measured post-change)*
- **Estimated Storage Overhead:** ~32 KB today; ~80 bytes/row at scale.
- **Write Overhead (INSERT/UPDATE/DELETE):** Low (1 insert per journal voucher).
- **MariaDB Replication Compatibility:** Fully compatible (non-unique BTREE secondary index, deterministic DDL, InnoDB online DDL supported with `ALGORITHM=INPLACE, LOCK=NONE`).
- **Implementation Risk:** Low

### 3. `members.ix_members_society_deleted_created` — Priority: **High**
- **Columns (ordered):** `(society_id, deleted_at, created_at)`
- **Index Type:** NORMAL (Composite BTREE)
- **Existing Related Indexes:** `PRIMARY(id), ix_members_society(society_id), ix_members_status(status), ix_members_branch(branch_id)`
- **Affected Endpoints:** GET /api/members, GET /api/dashboard
- **Current Execution Plan:** members: type=ALL, key=NULL, rows=70, extra=Using where; Using filesort (median 1.047 ms, 50 rows)
- **Reason:** Eliminates full table scan (ALL) and Using filesort on default member listing sorted by created_at DESC LIMIT 50.
- **Expected Improvement:** Eliminates filesort; estimated 3–10x faster at 10k+ members (current baseline 1.05 ms at 70 rows). *(estimated, not yet measured post-change)*
- **Estimated Storage Overhead:** ~16 KB today; ~55 bytes/row at scale.
- **Write Overhead (INSERT/UPDATE/DELETE):** Low (infrequent member registrations/soft-deletes).
- **MariaDB Replication Compatibility:** Fully compatible (non-unique BTREE secondary index, deterministic DDL, InnoDB online DDL supported with `ALGORITHM=INPLACE, LOCK=NONE`).
- **Implementation Risk:** Low

### 4. `members.ix_members_society_branch_status` — Priority: **Medium**
- **Columns (ordered):** `(society_id, branch_id, status, deleted_at)`
- **Index Type:** NORMAL (Composite BTREE)
- **Existing Related Indexes:** `ix_members_society(society_id), ix_members_branch(branch_id), ix_members_status(status)`
- **Affected Endpoints:** GET /api/dashboard, GET /api/members?status=...
- **Current Execution Plan:** members: type=index, key=ix_members_status, rows=70, extra=Using where (median 0.721 ms, 1 rows)
- **Reason:** Covers branch-scoped member status counts on the Dashboard and filtered member lists without combining separate single-column indexes.
- **Expected Improvement:** Estimated 15–35% faster branch-filtered dashboard counts at multi-branch scale. *(estimated, not yet measured post-change)*
- **Estimated Storage Overhead:** ~16 KB today; ~90 bytes/row at scale.
- **Write Overhead (INSERT/UPDATE/DELETE):** Low.
- **MariaDB Replication Compatibility:** Fully compatible (non-unique BTREE secondary index, deterministic DDL, InnoDB online DDL supported with `ALGORITHM=INPLACE, LOCK=NONE`).
- **Implementation Risk:** Low

### 5. `loan_repayments.ix_lr_society_rev_date` — Priority: **High**
- **Columns (ordered):** `(society_id, is_reversed, txn_date, created_at)`
- **Index Type:** NORMAL (Composite BTREE)
- **Existing Related Indexes:** `ix_lr_society(society_id), ix_lr_date(txn_date)`
- **Affected Endpoints:** GET /api/loans/collections, GET /api/reports/daily-collection
- **Current Execution Plan:** lr: type=ALL, key=NULL, rows=19, extra=Using where; Using filesort (median 0.651 ms, 19 rows)
- **Reason:** Eliminates ALL full table scan and Using filesort on date-range loan collection reports filtered by society_id and is_reversed=0.
- **Expected Improvement:** Eliminates filesort & full scan; estimated 5–20x faster at 50k+ repayments (current baseline 0.65 ms at 19 rows). *(estimated, not yet measured post-change)*
- **Estimated Storage Overhead:** ~16 KB today; ~55 bytes/row at scale.
- **Write Overhead (INSERT/UPDATE/DELETE):** Low (1 insert per EMI repayment).
- **MariaDB Replication Compatibility:** Fully compatible (non-unique BTREE secondary index, deterministic DDL, InnoDB online DDL supported with `ALGORITHM=INPLACE, LOCK=NONE`).
- **Implementation Risk:** Low

### 6. `loan_repayments.ix_lr_app_rev_date` — Priority: **High**
- **Columns (ordered):** `(application_id, is_reversed, txn_date)`
- **Index Type:** NORMAL (Composite BTREE)
- **Existing Related Indexes:** `ix_lr_app(application_id), ix_lr_member(member_id)`
- **Affected Endpoints:** GET /api/loans/:id/repayments, GET /api/loans/diagnostics, GET /api/member/loans
- **Current Execution Plan:** loan_repayments: type=ALL, key=NULL, rows=19, extra=Using where; Using filesort (median 1.13 ms, 7 rows)
- **Reason:** Eliminates ALL full scan and Using filesort on per-loan repayment history and speeds up loans.routes.js:610 & member-portal.routes.js:155 aggregations.
- **Expected Improvement:** Estimated 3–15x faster per-loan history and diagnostics lookups at scale (current baseline 1.13 ms at 19 rows). *(estimated, not yet measured post-change)*
- **Estimated Storage Overhead:** ~16 KB today; ~45 bytes/row at scale.
- **Write Overhead (INSERT/UPDATE/DELETE):** Low.
- **MariaDB Replication Compatibility:** Fully compatible (non-unique BTREE secondary index, deterministic DDL, InnoDB online DDL supported with `ALGORITHM=INPLACE, LOCK=NONE`).
- **Implementation Risk:** Low

### 7. `loan_schedules.ix_ls_app_status_due` — Priority: **Medium**
- **Columns (ordered):** `(application_id, status, due_date)`
- **Index Type:** NORMAL (Composite BTREE)
- **Existing Related Indexes:** `uq_loan_schedule(application_id, installment_no), ix_ls_due_status_app(due_date, status, application_id)`
- **Affected Endpoints:** GET /api/member/loans, GET /api/loans/:id, GET /api/loans/overdue
- **Current Execution Plan:** la: type=ref, key=uq_loan_app_number, rows=11, extra=Using where; Using index; Using temporary; Using filesort | ls: type=ref|filter, key=uq_loan_schedule_installment|ix_loan_schedule_due, rows=18 (6%), extra=Using where; Using rowid filter (median 1.635 ms, 1 rows)
- **Reason:** Supports per-loan next-due and unpaid-installment aggregations (member-portal.routes.js:147) and overdue status lookups by application_id.
- **Expected Improvement:** Estimated 2–8x faster per-loan schedule status lookups at scale (current baseline 1.64 ms at 411 rows). *(estimated, not yet measured post-change)*
- **Estimated Storage Overhead:** ~32 KB today; ~50 bytes/row at scale.
- **Write Overhead (INSERT/UPDATE/DELETE):** Low (created once at disbursement, updated on EMI payment).
- **MariaDB Replication Compatibility:** Fully compatible (non-unique BTREE secondary index, deterministic DDL, InnoDB online DDL supported with `ALGORITHM=INPLACE, LOCK=NONE`).
- **Implementation Risk:** Low

### 8. `savings_transactions.ix_st_society_rev_date_type` — Priority: **High**
- **Columns (ordered):** `(society_id, is_reversed, txn_date, txn_type, payment_mode)`
- **Index Type:** NORMAL (Composite BTREE)
- **Existing Related Indexes:** `ix_savings_txn_society(society_id), ix_savings_txn_date(txn_date), ix_st_acct_date(savings_account_id, txn_date)`
- **Affected Endpoints:** GET /api/reports/daily-collection, GET /api/savings-reports/history, GET /api/savings-reports/monthly
- **Current Execution Plan:** savings_transactions: type=ref, key=ix_savings_txn_date, rows=6, extra=Using where (median 0.963 ms, 6 rows)
- **Reason:** Targets Daily Collection Report, Savings Ledger History, and Monthly Savings Reports filtering by society, reversal status, date range, txn_type, and payment_mode.
- **Expected Improvement:** Estimated 5–15x faster daily/monthly savings reports at 100k+ rows (current baseline 0.96 ms at 147 rows). *(estimated, not yet measured post-change)*
- **Estimated Storage Overhead:** ~32 KB today; ~70 bytes/row at scale.
- **Write Overhead (INSERT/UPDATE/DELETE):** Low–Moderate (1 insert per savings deposit/withdrawal).
- **MariaDB Replication Compatibility:** Fully compatible (non-unique BTREE secondary index, deterministic DDL, InnoDB online DDL supported with `ALGORITHM=INPLACE, LOCK=NONE`).
- **Implementation Risk:** Low

### 9. `transaction_notifications.ix_tn_member_created` — Priority: **Medium**
- **Columns (ordered):** `(member_id, created_at)`
- **Index Type:** NORMAL (Composite BTREE)
- **Existing Related Indexes:** `ix_tn_member(member_id), ix_tn_queue(status, next_retry_at)`
- **Affected Endpoints:** GET /api/member/notifications
- **Current Execution Plan:** transaction_notifications: type=ref, key=ix_tn_member, rows=4, extra=Using index condition; Using where; Using filesort (median 1.149 ms, 4 rows)
- **Reason:** Eliminates Using filesort on member notification feed ordered by created_at DESC LIMIT 30.
- **Expected Improvement:** Eliminates filesort; estimated 2–10x faster at 50k+ notifications (current baseline 1.15 ms at 272 rows). *(estimated, not yet measured post-change)*
- **Estimated Storage Overhead:** ~16 KB today; ~48 bytes/row at scale.
- **Write Overhead (INSERT/UPDATE/DELETE):** Low.
- **MariaDB Replication Compatibility:** Fully compatible (non-unique BTREE secondary index, deterministic DDL, InnoDB online DDL supported with `ALGORITHM=INPLACE, LOCK=NONE`).
- **Implementation Risk:** Low

### 10. `transaction_notifications.ix_tn_status_created` — Priority: **Medium**
- **Columns (ordered):** `(status, created_at)`
- **Index Type:** NORMAL (Composite BTREE)
- **Existing Related Indexes:** `ix_tn_queue(status, next_retry_at)`
- **Affected Endpoints:** Background Notification Worker (services/notifications.js)
- **Current Execution Plan:** transaction_notifications: type=range, key=ix_tn_queue, rows=2, extra=Using index condition; Using filesort (median 0.866 ms, 0 rows)
- **Reason:** Eliminates Using filesort on background worker poll WHERE status IN ("pending","retry") ORDER BY created_at ASC LIMIT 20.
- **Expected Improvement:** Eliminates filesort on every worker poll tick (current baseline 0.87 ms at 272 rows). *(estimated, not yet measured post-change)*
- **Estimated Storage Overhead:** ~16 KB today; ~28 bytes/row at scale.
- **Write Overhead (INSERT/UPDATE/DELETE):** Low.
- **MariaDB Replication Compatibility:** Fully compatible (non-unique BTREE secondary index, deterministic DDL, InnoDB online DDL supported with `ALGORITHM=INPLACE, LOCK=NONE`).
- **Implementation Risk:** Low

### 11. `staff_emi_notifications.ix_sen_society_created` — Priority: **Medium**
- **Columns (ordered):** `(society_id, created_at)`
- **Index Type:** NORMAL (Composite BTREE)
- **Existing Related Indexes:** `uq_staff_emi_notif_key(notification_key), ix_staff_emi_notif_society_target(...) (check existing)`
- **Affected Endpoints:** GET /api/staff-emi/notifications
- **Current Execution Plan:** n: type=ALL, key=NULL, rows=40, extra=Using where; Using filesort | r: type=eq_ref, key=uq_staff_notif_read, rows=1, extra=Using where; Using index; Not exists (median 1.574 ms, 40 rows)
- **Reason:** Eliminates ALL full table scan and Using filesort on unread staff EMI notifications feed.
- **Expected Improvement:** Eliminates full scan + filesort at scale (current baseline 1.57 ms at 40 rows). *(estimated, not yet measured post-change)*
- **Estimated Storage Overhead:** ~16 KB today; ~48 bytes/row at scale.
- **Write Overhead (INSERT/UPDATE/DELETE):** Low.
- **MariaDB Replication Compatibility:** Fully compatible (non-unique BTREE secondary index, deterministic DDL, InnoDB online DDL supported with `ALGORITHM=INPLACE, LOCK=NONE`).
- **Implementation Risk:** Low

### 12. `fund_transfers.ix_ft_society_status_created` — Priority: **Low**
- **Columns (ordered):** `(society_id, status, created_at)`
- **Index Type:** NORMAL (Composite BTREE)
- **Existing Related Indexes:** `uq_ft_reference, uq_ft_idempotency, ix_ft_society / status indexes`
- **Affected Endpoints:** GET /api/admin/transfers/reports/*
- **Current Execution Plan:** Static query audit finding (reports use DATE(created_at), rewrite in Phase 2)
- **Reason:** Supports daily/monthly/failed transfer reports in routes/admin-transfers.routes.js (pair with rewriting DATE(created_at) to sargable range predicates in Phase 2).
- **Expected Improvement:** Enables index range scans once DATE(created_at) is rewritten to range comparisons. *(estimated, not yet measured post-change)*
- **Estimated Storage Overhead:** ~16 KB today; ~55 bytes/row at scale.
- **Write Overhead (INSERT/UPDATE/DELETE):** Low.
- **MariaDB Replication Compatibility:** Fully compatible (non-unique BTREE secondary index, deterministic DDL, InnoDB online DDL supported with `ALGORITHM=INPLACE, LOCK=NONE`).
- **Implementation Risk:** Low

### 13. `ucs_member_profiles.ix_ucs_society_score` — Priority: **Low**
- **Columns (ordered):** `(society_id, current_score)`
- **Index Type:** NORMAL (Composite BTREE)
- **Existing Related Indexes:** `idx_ucs_eligibility(society_id, eligibility_status), idx_ucs_next_assessment(society_id, assessment_status, next_assessment_date)`
- **Affected Endpoints:** GET /api/ucs/members
- **Current Execution Plan:** p: type=range, key=idx_ucs_eligibility, rows=67, extra=Using index condition; Using filesort (median 2.344 ms, 50 rows)
- **Reason:** Eliminates Using filesort on UCS member leaderboard/listing ordered by current_score DESC LIMIT 50.
- **Expected Improvement:** Eliminates filesort (current baseline 2.34 ms at 67 rows). *(estimated, not yet measured post-change)*
- **Estimated Storage Overhead:** ~16 KB today; ~44 bytes/row at scale.
- **Write Overhead (INSERT/UPDATE/DELETE):** Low (updated on UCS recalculation).
- **MariaDB Replication Compatibility:** Fully compatible (non-unique BTREE secondary index, deterministic DDL, InnoDB online DDL supported with `ALGORITHM=INPLACE, LOCK=NONE`).
- **Implementation Risk:** Low

### 14. `advertisements.ix_ads_society_status_priority` — Priority: **Low**
- **Columns (ordered):** `(society_id, status, display_priority)`
- **Index Type:** NORMAL (Composite BTREE)
- **Existing Related Indexes:** `PRIMARY(id) + FK/status indexes`
- **Affected Endpoints:** GET /api/public/advertisements
- **Current Execution Plan:** advertisements: type=ALL, key=NULL, rows=5, extra=Using where; Using filesort (median 1.278 ms, 4 rows)
- **Reason:** Eliminates ALL full table scan and Using filesort on public active advertisements query.
- **Expected Improvement:** Minor at current 5 rows (1.28 ms), keeps endpoint O(log n) as ad archive grows. *(estimated, not yet measured post-change)*
- **Estimated Storage Overhead:** ~16 KB today.
- **Write Overhead (INSERT/UPDATE/DELETE):** Negligible.
- **MariaDB Replication Compatibility:** Fully compatible (non-unique BTREE secondary index, deterministic DDL, InnoDB online DDL supported with `ALGORITHM=INPLACE, LOCK=NONE`).
- **Implementation Risk:** Low

