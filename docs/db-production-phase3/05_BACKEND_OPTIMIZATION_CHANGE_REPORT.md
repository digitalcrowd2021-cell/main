# 05 — Backend Query Optimization Change Report

> All edits are surgical query optimizations only. **Zero changes** to UI/UX, financial formulas, UCS rules, permissions, or API response contracts. **No git push performed.**

| File | Optimization Applied | Exact Verification |
|---|---|---|
| `server/src/routes/loans.routes.js` (`/diagnostics`) | Replaced per-loan 3-query loop (`1 + 3N`) with chunked (500 IDs) batched `IN (...)` queries for `loan_schedules`, `loan_repayments`, and `loan_disbursements`, grouped in memory by `application_id`. | `node --check` PASS; HTTP `200 OK` (`array(11)`, `121.72 ms`). Phase 2 benchmark: **34 → 4 queries**, byte-identical JSON. |
| `server/src/routes/member-portal.routes.js` (`/loans`) | Replaced per-loan 3-query loop with chunked (500 IDs) batched `IN (...)` queries grouped by `application_id`. | `node --check` PASS; HTTP `200 OK` (`keys(loans)`, `28.42 ms`). |
| `server/src/routes/admin-transfers.routes.js` (`/transfers/reports`) | Rewrote all 6 `WHERE DATE(created_at) >= ? AND DATE(created_at) <= ?` filters to sargable half-open range `created_at >= CONCAT(?, ' 00:00:00') AND created_at < DATE_ADD(?, INTERVAL 1 DAY)`. | `node --check` PASS; HTTP `200 OK` (`daily:6, monthly:1, memberWise:7, accountWise:7, failed:0, reversed:0`, `29.23 ms`). Exact microsecond boundary preserved. |
| `server/src/routes/savings-reports.routes.js` (`/summary`) | Rewrote `MAX(CONCAT(txn_date,'|',LPAD(UNIX_TIMESTAMP(created_at),12,'0'),'|',id))` self-join to MariaDB 10.11 native `ROW_NUMBER() OVER (PARTITION BY savings_account_id ORDER BY txn_date DESC, created_at DESC, id DESC) = 1`. | `node --check` PASS; HTTP `200 OK` (`89.13 ms`). |
| `server/src/routes/auth.routes.js` (`/login`) | **No edit required** — already uses sargable `WHERE email = ? LIMIT 1` with `[data.email.toLowerCase()]`, hitting `uq_users_email` (`type=const`, `0.66 ms`). | Verified via `EXPLAIN` (`users:const:uq_users_email:1`). |
