# 08 — Database Performance Audit (MySQL `cooperative_society`)

## 1. Current Database Footprint (Measured Live on Local MySQL)

- **Engine:** MySQL on `localhost:3306`, schema `cooperative_society`, `connectionLimit: 20` (`server/src/db.js:7`).
- **Largest tables currently:** `audit_logs` (`262` rows, `0.28 MB`), `role_permissions` (`533` rows, `0.27 MB`), `journal_lines` (`116` rows, `0.09 MB`), `journal_entries` (`56` rows, `0.08 MB`), `members` (`20` rows, `0.11 MB`).
- **Important Note:** While current row counts are small on this local snapshot, the query patterns and missing composite indexes below will degrade non-linearly as `members`, `savings_transactions`, `journal_lines`, `loan_schedules`, and `audit_logs` grow to 10,000–100,000+ rows.

---

## 2. Read-Only `EXPLAIN` Findings

1. **`EXPLAIN` on `refresh_tokens` (`requireAuth` -> `assertStaffSession`)**
   - Query: `SELECT id FROM refresh_tokens WHERE family_id=? AND subject_type='staff' AND subject_id=? AND revoked_at IS NULL AND expires_at > NOW(6) LIMIT 1`
   - Plan: `key: ix_rt_subject (subject_type, subject_id)`, `filtered: 5.26`, `Extra: Using where`.
   - **Issue (`PERF-DB-01`, High):** `family_id`, `revoked_at`, and `expires_at` are not covered by a composite index with `(subject_type, subject_id)`.

2. **`EXPLAIN` on `audit_logs` (`dashboard.routes.js` & `audit.routes.js`)**
   - Query: `SELECT a.id, ... FROM audit_logs a JOIN users u ON u.id=a.user_id WHERE u.society_id=? ORDER BY a.created_at DESC LIMIT 8`
   - Plan: `u` uses `ix_users_society` (`Using index; Using temporary; Using filesort`), then joins `a` via `ix_audit_user`.
   - **Issue (`PERF-DB-02`, Medium):** Joining `users` to filter `audit_logs` by `society_id` forces a temporary table + filesort before `LIMIT 8`. Adding `society_id` to `audit_logs` with composite index `(society_id, created_at)` eliminates the join and filesort.

3. **`EXPLAIN` on Trial Balance (`account_heads` → `journal_lines` → `journal_entries`)**
   - Plan: `ah` (`uq_account_heads_society_code`), `jl` (`ix_journal_lines_account`), `je` (`PRIMARY`, `Using index`).
   - **Issue (`PERF-DB-03`, Medium):** For date-ranged P&L / Cash Book / Trial Balance (`WHERE je.society_id = ? AND je.entry_date >= ? AND je.entry_date <= ?`), `journal_entries` only has single-column `ix_journal_entries_date (entry_date)` and `uq_journal_entries_voucher (society_id, voucher_number)` — missing composite `(society_id, entry_date)`.

---

## 3. Additional Schema & Query Bottlenecks (No Schema Changes Applied)

| ID | Severity | Table(s) | Issue | Recommended Composite Index / Query Fix |
|---|---|---|---|---|
| `PERF-DB-04` | High | `members`, `savings_accounts`, `deposit_accounts`, `loan_applications` | Leading wildcard `LIKE '%term%'` + 5 correlated subqueries in `members/list` | Add `FULLTEXT` or separate `/members/search` endpoint; remove correlated subqueries from picker queries |
| `PERF-DB-05` | Medium | `members` | `COALESCE(joined_date, DATE(created_at)) >= ?` in `dashboard.routes.js:24, 35, 43` is non-sargable | Filter on `created_at >= ?` / `joined_date >= ?` directly + index `(society_id, status, created_at)` |
| `PERF-DB-06` | Medium | `loan_disbursements` | `WHERE society_id = ?` + `GROUP BY application_id` scans all society disbursements | Add composite index `(society_id, status, application_id)` |
| `PERF-DB-07` | Medium | `loan_schedules` | Scheduler queries `ls.status <> 'paid' AND ls.due_date BETWEEN ? AND ?` | Add composite index `(due_date, status, application_id)` |
| `PERF-DB-08` | Low | `audit_logs` | `audit.routes.js:56-63` runs `COUNT(*)` and `SELECT` sequentially | Run `COUNT(*)` and `SELECT` in `Promise.all` |
