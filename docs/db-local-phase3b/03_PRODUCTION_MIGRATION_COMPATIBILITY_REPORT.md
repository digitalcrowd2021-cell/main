# 03 — MariaDB 10.4.32 Production Migration Compatibility Report

**Overall Result:** ✅ **100% COMPATIBLE — ALL MIGRATION, ROLLBACK, AND ROUTE TESTS PASSED ON REAL `10.4.32`**

| Feature Tested on `10.4.32` | Result | Evidence |
|---|---|---|
| Pre-Phase-3 Backup Import (`81` tbls, `124` FKs, `326` idxs) | ✅ PASS | Imported in `3091.8 ms` |
| `VIRTUAL GENERATED` cols w/ `RTRIM(member_id)` | ✅ PASS | Both present & indexed (`membership_fees`, `member_id_cards`) |
| `ALTER TABLE ... ADD/DROP INDEX ..., ALGORITHM=INPLACE, LOCK=NONE` | ✅ PASS | All 7 adds + 3 drops executed online |
| `DROP INDEX IF EXISTS ..., ALGORITHM=INPLACE, LOCK=NONE` | ✅ PASS | All 7 rollback drops executed cleanly |
| `ROW_NUMBER() OVER (PARTITION BY ... ORDER BY ...)` | ✅ PASS | `POST /api/savings-reports/summary` returned `200 OK` (`184.84 ms`) |
| Chunked batched `IN (...)` loan queries | ✅ PASS | `/api/loans/diagnostics` (`200`), `/api/member/loans` (`200`) |
| Sargable `CONCAT`/`DATE_ADD` date range filters | ✅ PASS | `/api/admin/transfers/reports` (`200`, `42.77 ms`) |
| `system-audit.test.mjs` against `10.4.32` | ✅ **7/7 PASS** | `2.11s` |
| `CHECK TABLE QUICK` (all 81 tables post-migration) | ✅ **0 failures** | All `OK` |

## Key Difference Found Between MariaDB `10.4.32` and `10.11.16`
- **Default `collation_server`:** `10.4.32` portable defaults to **`latin1_swedish_ci`** (XAMPP `10.11.16` defaults to `utf8mb4_general_ci`).
- **Action for deployment:** Always explicitly declare `CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci` when creating databases or importing dumps on `DESKTOP-MO77NK8`.
