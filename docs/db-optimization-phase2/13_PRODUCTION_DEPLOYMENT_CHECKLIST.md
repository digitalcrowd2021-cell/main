# 13 — Production Deployment Checklist (Pending Approval)

## Pre-Deployment
- [ ] Explicit approval received for **8 new indexes + 3 dropped indexes** (`11_PROPOSED_PRODUCTION_MIGRATION.sql`)
- [ ] Explicit approval received for optional backend code refactors (`loans.routes.js`, `member-portal.routes.js`, `auth.routes.js`, `admin-transfers.routes.js`, `savings-ledger-reports.js`)
- [ ] Schedule brief low-traffic maintenance window (expected DDL duration: **< 5 seconds** total on current 9.31 MiB DB; online `INPLACE, LOCK=NONE`)
- [ ] Capture fresh `mysqldump` backup + SHA-256 checksum immediately before running DDL
- [ ] Record pre-deploy financial totals (Dr, Cr, Savings balance, Loan GL `1200`)

## Execution Sequence
1. Apply `11_PROPOSED_PRODUCTION_MIGRATION.sql` statement by statement (remember: DDL implicitly commits!).
2. Verify all 8 new indexes exist, 3 dropped indexes are gone, and total count is **`331`** (`326 + 8 - 3`).
3. Run `system-audit.test.mjs` against production **read-only checks** or isolated post-migration clone.
4. *(If approved)* Deploy the N+1 batching & non-sargable SQL code patches and restart Node.js API.
5. *(Separately, if approved)* Update `my.ini` (`innodb_buffer_pool_size=256M`, `innodb_log_file_size=64M`, `tmp_table_size=32M`, `max_heap_table_size=32M`, `collation_server=utf8mb4_unicode_ci`) and restart MariaDB.

## Post-Deployment Verification & Rollback Trigger
- [ ] `GET http://localhost:4000/api/health` returns `{"ok":true}`
- [ ] Financial reconciliation matches pre-deploy baseline to the exact paisa (`diff = ₹0.00`)
- [ ] Roll back immediately using `12_PROPOSED_PRODUCTION_ROLLBACK.sql` if any error, unexpected lock wait, or query regression occurs.

## Expected Locking & Risk
- **Risk:** **Low** — all statements use `ALGORITHM=INPLACE, LOCK=NONE`, verified on MariaDB `10.11.16`.
- **Expected Downtime:** **0 seconds** for index DDL (brief metadata lock only at start/end of each `ALTER TABLE`); ~2–3 seconds if restarting Node.js API for code patches.
