# 06 — Application-Wide Query Performance Audit

**Files Scanned:** `112` JS files under `server/src/` (`92` contain SQL queries).
**Note:** The backend uses **raw parameterized SQL via `mysql2/promise`** — there are no Sequelize models in this repository.

## Static Query Audit Summary
| Metric | Count |
|---|---:|
| Total SQL Calls Inspected | 1164 |
| Total Flagged Queries | 368 |
| `SELECT *` Occurrences | 268 |
| Leading Wildcard `LIKE '%...'` | 1 |
| Function Applied in `WHERE` / Expression Filtering | 26 |
| Queries with Subqueries | 55 |
| Potential N+1 Query Patterns (heuristic, inside loops) | 38 |
| Queries with `ORDER BY` | 209 |
| Queries with `GROUP BY` | 30 |
| Queries with `JOIN` | 221 |

## Top 20 Files by Flagged Queries
| File | Total | Flagged | `SELECT *` | Leading `%` LIKE | Fn in WHERE | Subquery | N+1 Cand. |
|---|---:|---:|---:|---:|---:|---:|---:|
| `services/correction-centre.js` | 74 | 39 | 38 | 0 | 0 | 0 | 2 |
| `services/ucs.service.js` | 73 | 28 | 22 | 0 | 5 | 1 | 2 |
| `routes/loans.routes.js` | 49 | 24 | 20 | 0 | 0 | 3 | 4 |
| `routes/admin-transfers.routes.js` | 37 | 19 | 13 | 0 | 6 | 0 | 0 |
| `services/loans.js` | 48 | 13 | 10 | 0 | 0 | 3 | 0 |
| `routes/auth.routes.js` | 22 | 10 | 9 | 0 | 0 | 4 | 0 |
| `routes/membership-fees.routes.js` | 17 | 10 | 8 | 0 | 2 | 0 | 0 |
| `services/fund-transfers.js` | 31 | 10 | 10 | 0 | 0 | 0 | 0 |
| `services/membership-fees.js` | 21 | 9 | 7 | 0 | 2 | 0 | 0 |
| `routes/deposits.routes.js` | 15 | 7 | 7 | 0 | 0 | 0 | 0 |
| `services/advertisements.service.js` | 22 | 7 | 7 | 0 | 0 | 0 | 1 |
| `services/id-cards.js` | 24 | 7 | 7 | 0 | 0 | 0 | 0 |
| `services/migrate-expenses.js` | 9 | 7 | 1 | 0 | 0 | 6 | 0 |
| `routes/members.routes.js` | 28 | 6 | 4 | 0 | 0 | 2 | 0 |
| `services/core.js` | 16 | 6 | 4 | 0 | 0 | 0 | 2 |
| `services/loan-documentation-pdf.js` | 8 | 6 | 6 | 0 | 0 | 0 | 0 |
| `services/migrate-fund-transfers.js` | 13 | 6 | 0 | 0 | 0 | 4 | 2 |
| `services/savings-ledger-reports.js` | 13 | 6 | 2 | 0 | 0 | 2 | 2 |
| `routes/reports.routes.js` | 5 | 5 | 3 | 0 | 2 | 3 | 0 |
| `services/migrate-ca-upgrade.js` | 11 | 5 | 0 | 0 | 0 | 5 | 0 |

## Confirmed Key Code-Level Findings (Verified Against Source)
1. **True N+1 Loop — `routes/loans.routes.js:609-615`:** For each active loan, fires 3 separate queries (`loan_schedules`, `loan_repayments`, `loan_disbursements`) via `Promise.all`. Replace in Phase 2 with batched `WHERE application_id IN (...)` grouped in memory.
2. **True N+1 Loop — `routes/member-portal.routes.js:147-155`:** For each loan owned by a member, executes 3 separate queries (`loan_schedules`, `loan_repayments`, `loan_disbursements`). Batch into 3 single queries with `IN (...)`.
3. **Non-Sargable Date Functions — `routes/admin-transfers.routes.js:249-311`, `routes/membership-fees.routes.js:222`, `routes/dashboard.routes.js:30,39`:** Uses `DATE(created_at)`, `YEAR(collection_date)`, and `COALESCE(joined_date, DATE(created_at))` in filtering/grouping. Rewrite to range comparisons (`>= ? AND < ?`).
4. **Non-Sargable String Key Trick — `services/savings-ledger-reports.js:99`:** Uses `MAX(CONCAT(txn_date, '|', LPAD(UNIX_TIMESTAMP(created_at), 12, '0')))` to find latest balance row. Rewrite to window function `ROW_NUMBER() OVER (PARTITION BY savings_account_id ORDER BY txn_date DESC, created_at DESC)` in MariaDB 10.11.
5. **Leading Wildcard `LIKE` — `routes/expenses.routes.js:53`** (`name LIKE '%Fixed Asset%'`) and dynamic member search in `services/savings-ledger-reports.js:68-78` / `routes/members.routes.js`: Acceptable on tiny tables (`account_heads` = 36 rows), monitor on `members` as it grows past 50k rows (consider FULLTEXT index later if needed).
6. **Heavy `SELECT *` Usage (268 queries):** Concentrated in `services/correction-centre.js` (38), `services/ucs.service.js` (22), `routes/loans.routes.js` (20), `routes/admin-transfers.routes.js` (13). Risk of transferring large `TEXT`/`LONGTEXT`/`JSON` blobs (triggering temp-table disk spills).
7. **Note on `auth.routes.js` Login Lookup:** `LOWER(email) = LOWER(?)` is redundant under `utf8mb4_unicode_ci` (already case-insensitive) and forces a full scan on `users` if wrapped in `LOWER()`. At 3 rows this is ~0.9 ms today; removing `LOWER()` enables `uq_users_email` index lookup!

## Live EXPLAIN & Timing Baseline (22 Representative Read-Only Queries)
Median of 5 warmed executions against live `cooperative_society` (strictly `SELECT` + `EXPLAIN` + `EXPLAIN FORMAT=JSON`). Full JSON saved separately in audit scratch archive.

| Query ID | Module | Endpoint | Median (ms) | Rows | ALL / FS / TMP | EXPLAIN Plan | Status |
|---|---|---|---:|---:|---|---|---|
| `Q01_AUTH_STAFF_LOGIN` | Auth | `POST /api/auth/login` | 0.903 | 0 | YES / no / no | users: **ALL** key=`NULL` rows=3 Using where | OK |
| `Q02_AUTH_ROLE_PERMS` | Auth / RBAC | `Middleware requireAuth` | 4.659 | 199 | no / no / YES | ur: **ref** key=`uq_user_roles` rows=7 Using where; Using index; Using temporary<br>rp: **ref** key=`uq_role_permissions` rows=37 Using index<br>p: **eq_ref** key=`PRIMARY` rows=1  | OK |
| `Q03_AUTH_REFRESH_CLEANUP` | Auth Sessions | `POST /api/auth/refresh` | 0.672 | 0 | no / no / no | refresh_tokens: **ref** key=`ix_rt_active_session` rows=1 Using where; Using index | OK |
| `Q04_MEMBER_SEARCH_LIKE` | Members | `GET /api/members?search=...` | 1.302 | 50 | YES / YES / no | members: **ALL** key=`NULL` rows=70 Using where; Using filesort | OK |
| `Q05_MEMBER_LIST_RECENT` | Members | `GET /api/members` | 1.047 | 50 | YES / YES / no | members: **ALL** key=`NULL` rows=70 Using where; Using filesort | OK |
| `Q06_MEMBER_STATUS_COUNT` | Dashboard | `GET /api/dashboard` | 0.721 | 1 | no / no / no | members: **index** key=`ix_members_status` rows=70 Using where | OK |
| `Q07_SAVINGS_STATEMENT` | Savings | `GET /api/savings/:id/transactions` | 0.811 | 3 | no / YES / no | savings_transactions: **ref** key=`ix_savings_txn_account` rows=3 Using index condition; Using where; Using filesort | OK |
| `Q08_SAVINGS_MONTHLY_REPORT` | Savings Reports | `GET /api/savings-reports/monthly` | 3.072 | 70 | YES / YES / YES | sa: **ALL** key=`NULL` rows=70 Using temporary; Using filesort<br>m: **eq_ref** key=`PRIMARY` rows=1 Using where<br>st: **ref** key=`ix_savings_txn_account` rows=1 Using where | OK |
| `Q09_LOAN_PENDING_EMIS` | Loans / EMI | `GET /api/loans/overdue` | 1.635 | 1 | no / YES / YES | la: **ref** key=`uq_loan_app_number` rows=11 Using where; Using index; Using temporary; Using filesort<br>ls: **ref|filter** key=`uq_loan_schedule_installment|ix_loan_schedule_due` rows=18 (6%) Using where; Using rowid filter | OK |
| `Q10_LOAN_REPAYMENT_HISTORY` | Loans | `GET /api/loans/:id/repayments` | 1.13 | 7 | YES / YES / no | loan_repayments: **ALL** key=`NULL` rows=19 Using where; Using filesort | OK |
| `Q11_LOAN_COLLECTION_RANGE` | Loans / Collections | `GET /api/loans/collections` | 0.651 | 19 | YES / YES / no | lr: **ALL** key=`NULL` rows=19 Using where; Using filesort | OK |
| `Q12_TRIAL_BALANCE` | Accounting | `GET /api/accounting/trial-balance` | 9.009 | 10 | no / YES / YES | e: **range** key=`ix_je_society_date` rows=310 Using where; Using index; Using temporary; Using filesort<br>l: **ref** key=`ix_journal_lines_entry` rows=1 <br>h: **eq_ref** key=`PRIMARY` rows=1 Using where | OK |
| `Q13_LIQUID_BALANCE_SUBQUERY` | Accounting / Wallet | `GET /api/wallet/summary` | 6.705 | 1 | YES / no / no | ah: **ALL** key=`NULL` rows=36 Using where<br>jl: **ref** key=`ix_journal_lines_account` rows=31 <br>je: **eq_ref** key=`PRIMARY` rows=1 Using where<br>rev: **ref** key=`ix_journal_entries_reversal` rows=155 Using index | OK |
| `Q14_CASH_BOOK_RANGE` | Accounting | `GET /api/accounting/cash-book` | 8.205 | 577 | YES / YES / YES | e: **ALL** key=`NULL` rows=310 Using where; Using temporary; Using filesort<br>l: **ref** key=`ix_journal_lines_entry` rows=1  | OK |
| `Q15_AUDIT_LOGS_LIST` | Audit Logs | `GET /api/audit` | 2.534 | 50 | no / no / no | audit_logs: **index** key=`ix_audit_created` rows=107 Using where | OK |
| `Q16_TXN_NOTIFICATIONS_MEMBER` | Notifications | `GET /api/member/notifications` | 1.149 | 4 | no / YES / no | transaction_notifications: **ref** key=`ix_tn_member` rows=4 Using index condition; Using where; Using filesort | OK |
| `Q17_TXN_NOTIFICATIONS_QUEUE` | Notification Worker | `Background worker` | 0.866 | 0 | no / YES / no | transaction_notifications: **range** key=`ix_tn_queue` rows=2 Using index condition; Using filesort | OK |
| `Q18_ADS_ACTIVE_DISPLAY` | Advertisements | `GET /api/public/advertisements` | 1.278 | 4 | YES / YES / no | advertisements: **ALL** key=`NULL` rows=5 Using where; Using filesort | OK |
| `Q19_STAFF_EMI_NOTIF_UNREAD` | Staff EMI Notifications | `GET /api/staff-emi-notifications` | 1.574 | 40 | YES / YES / no | n: **ALL** key=`NULL` rows=40 Using where; Using filesort<br>r: **eq_ref** key=`uq_staff_notif_read` rows=1 Using where; Using index; Not exists | OK |
| `Q20_UCS_PROFILE_LOOKUP` | UCS | `GET /api/ucs/members` | 2.344 | 50 | no / YES / no | p: **range** key=`idx_ucs_eligibility` rows=67 Using index condition; Using filesort | OK |
| `Q21_JOURNAL_REVERSAL_LOOKUP` | Accounting | `Reversal check (multiple routes)` | 0.937 | 0 | no / no / no | journal_entries: **range** key=`ix_journal_entries_reversal` rows=1 Using index condition; Using where | OK |
| `Q22_SAVINGS_BY_SOCIETY_DATE` | Day Collection Report | `GET /api/reports/daily-collection` | 0.963 | 6 | no / no / no | savings_transactions: **ref** key=`ix_savings_txn_date` rows=6 Using where | OK |

> **Latency Attribution Note:** Today's DB query times are all **0.65–9.01 ms** because the dataset is currently `6,017` rows (`9.31 MiB`). Perceived end-to-end slowness (when observed) should also be checked for: bcrypt password hashing CPU time on login, PDF generation (`pdf-lib`/`jspdf`) & image encoding, React rendering, local network, and Cloudflare Tunnel RTT.
