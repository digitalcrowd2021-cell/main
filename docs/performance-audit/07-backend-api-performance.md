# 07 — Backend API Performance Audit

## 1. Express Server & Middleware Assessment (`server/src/index.js`, `server/src/db.js`)

- **Positive Baseline Findings:**
  - `compression()` (`server/src/index.js:63`) and `helmet()` (`index.js:52`) are enabled.
  - `mysql2/promise` pool (`server/src/db.js:4-16`) is configured with `connectionLimit: 20`, `enableKeepAlive: true`, `waitForConnections: true`, `dateStrings: ['DATE']`, `decimalNumbers: true`.
  - Most list queries use `Promise.all` for `COUNT(*)` + `SELECT` (`members.routes.js:138`, `dashboard.routes.js:20`, `rbac.routes.js:30`).

## 2. Top Performance Bottlenecks & Slowest Endpoint Patterns

*Note on Live Latency Metrics: Median and P95 millisecond timings from production logs could not be collected because port 4000 and `https://www.unitycredit.in` were offline/unreachable during the audit. Below are the verified code-level slowest endpoints ranked by I/O, query complexity, and payload size.*

### Finding `PERF-API-01` — Critical: `POST /api/members/list` Reads & Base64-Encodes Photos From Disk Per Row
- **Source Location:** `server/src/routes/members.routes.js:99-177` (specifically lines `164-173`)
- **Root Cause:** On every call (including `MemberPicker` searches with `pageSize: 15`), the backend runs `readMemberPhoto(photo_url)` from the filesystem and embeds `photo_data_url` (base64 string) in every JSON item, alongside 5 correlated subqueries (`3 EXISTS` + `primary_account` + `nominee_count`).
- **Recommended Solution:** Add `include_photos?: boolean` (default `false` for `MemberPicker` and table list, or serve photos via a cacheable `/api/members/:id/media/photo?v=...` endpoint with `Cache-Control: private, max-age=86400`), and drop correlated `EXISTS` / `nominee_count` when `compact: true` is passed by `MemberPicker`.

### Finding `PERF-API-02` — High: Unbounded Queries & In-Memory JS Aggregation in `reports.routes.js` & `savings.routes.js`
- **Source Locations:**
  - `server/src/routes/reports.routes.js:26-79` (`POST /api/reports/deposits`: unbounded `deposit_accounts` + unbounded `deposit_transactions`, followed by `.filter().reduce()` in JS)
  - `server/src/routes/reports.routes.js:82-150` (`POST /api/reports/loans`: unbounded `loan_applications` + aggregations)
  - `server/src/routes/savings.routes.js:80-95` (`POST /api/savings/list`: `LIMIT 500` without pagination)
- **Recommended Solution:** Move `byType` / `collections` / `totalBalance` totals into SQL `SUM`/`GROUP BY` queries and paginate table rows (`page`, `pageSize` 25–50).

### Finding `PERF-API-03` — High: `POST /api/dashboard` Non-Sargable Date Expressions & Full `loan_disbursements` Aggregation
- **Source Location:** `server/src/routes/dashboard.routes.js:20-71`
- **Root Cause:** `COALESCE(joined_date, DATE(created_at)) >= ?` prevents index range scans on `members`; `loan_disbursements` subquery aggregates all disbursements in the society without status filtering index.

### Finding `PERF-API-04` — High: Multi-Query `requireAuth` Overhead on Every Endpoint
- **Source Location:** `server/src/lib/auth.js:75-100` (3–4 MySQL queries per request).

### Finding `PERF-API-05` — Medium: Synchronous File Writes in `backup.service.js` & Sequential Queries in `audit.routes.js`
- **Source Locations:**
  - `server/src/services/backup.service.js:255, 273, 465` (`fs.writeFileSync` blocks the Node.js event loop during backup/encryption).
  - `server/src/routes/audit.routes.js:56-63` (`countRow` and `rows` run sequentially instead of `Promise.all`).
  - `server/src/routes/ca-audit.routes.js:30-68` (5 parallel queries including full `loan_disbursements` scan for upfront interest recognition on every P&L load).
  - `server/src/routes/wallet.routes.js:44-95` (`getLiquidBalances` + `todayBreakdownRaw` + `transactionsRaw` over `journal_lines`).
  - `server/src/routes/savings.routes.js:161-190` (`withdrawal-context` reads photo + signature from disk AND opens a `transaction()` to write an audit log on every modal open).

## 3. Ranked Top 20 Potentially Slowest API Endpoints (By Code/Query/IO Complexity)

1. `POST /api/backup/create` & `POST /api/backup/restore` (synchronous crypto/file I/O + full DB dump/restore)
2. `POST /api/members/list` (filesystem photo reads + base64 JSON + 5 correlated subqueries + leading-wildcard `LIKE`)
3. `POST /api/reports/deposits` (unbounded `deposit_accounts` + `deposit_transactions` + JS aggregation)
4. `POST /api/reports/loans` (unbounded `loan_applications` + `loan_disbursements` + `loan_repayments` aggregations)
5. `POST /api/ca-audit/profit-loss` (2-year `journal_lines` aggregations + `2410` balance + `loan_disbursements` scan)
6. `POST /api/ca-audit/balance-sheet` (life-to-date `journal_lines` aggregation across all `account_heads`)
7. `POST /api/ca-audit/general-ledger` / `trial-balance` (date-ranged `journal_lines` joins + running balance)
8. `POST /api/savings/list` (`LIMIT 500` + `JSON_OBJECT` + `JSON.parse` per row)
9. `POST /api/savings/withdrawal-context` (2 disk reads + base64 + synchronous audit `transaction()`)
10. `POST /api/dashboard/` (6 parallel queries, non-sargable `COALESCE(joined_date, DATE(created_at))`, `audit_logs` filesort)
11. `POST /api/wallet/summary` (life-to-date liquid balances + daily breakdown + journal transaction join)
12. `POST /api/loans/list` / `POST /api/loans/disburse` / `POST /api/loans/repay` (multi-table locking + schedule rebuilds)
13. `POST /api/audit/list` (sequential `COUNT` + `SELECT`, `EXISTS` on `users`, `LIKE '%...%'` on `description`)
14. `POST /api/members/id-card/batch-pdf` / `membership-application-pdf` (PDF rendering + disk image embedding)
15. `POST /api/auth/login` (`bcrypt` cost 10 + `loadAccess` + `issueRefreshToken` + `writeAudit` transaction)
16. `POST /api/auth/refresh` (transactional refresh token rotation + `users` lookup)
17. `GET /api/auth/session` (`requireAuth` 3 queries + `societies` query + JSON parses)
18. `GET /api/rbac/roles-permissions` (all `roles`, `permissions`, `533` `role_permissions`)
19. `GET /api/admin/notifications/overview` (settings, 27 templates, active device count, push status group-by)
20. `POST /api/deposits/list` (filtered deposit accounts + member/product joins)
