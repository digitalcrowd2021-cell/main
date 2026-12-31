# Production Deployment Guide (`DESKTOP-MO77NK8` — MariaDB `10.4.32`)

1. **NEVER** import or overwrite `DESKTOP-MO77NK8` with the local `DESKTOP-HKMJFS4` database!
2. On `DESKTOP-MO77NK8`, take a fresh `mysqldump` backup + SHA-256 and test-restore into an isolated DB first.
3. Verify each of the 7 indexes in `01_mariadb_10_4_migration.sql` does **not** already exist via `SHOW INDEX`.
4. Confirm `staff_emi_notifications.ix_staff_emi_notif_soc_dt` exists (do NOT add `ix_sen_society_created`).
5. Apply `01_mariadb_10_4_migration.sql` statement by statement during a low-traffic window.
6. Run financial reconciliation (Dr = Cr, Savings = GL `2000`, Loans = GL `1200`, Deposits = GL `2200`).
7. Deploy only the 4 surgical backend route edits (`loans.routes.js`, `member-portal.routes.js`, `admin-transfers.routes.js`, `savings-reports.routes.js`) after verifying they match `DESKTOP-MO77NK8`'s base version.
8. Keep `02_mariadb_10_4_rollback.sql` ready for immediate reversal if needed.
