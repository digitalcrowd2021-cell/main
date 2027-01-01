# 04 — MariaDB 10.4.32 Production Compatibility Report

## Local Testing Limitation (IMPORTANT)
- Only **MariaDB `10.11.16`** (`C:\xampp\mysql\bin\mysqld.exe`) is installed on `DESKTOP-HKMJFS4`.
- **MariaDB `10.4.32` is NOT installed locally.** Per instructions, no additional software was installed without approval.
- Therefore, runtime compatibility against an actual `10.4.32` binary is **NOT VERIFIED locally** — perform a staging run on `DESKTOP-MO77NK8` (`10.4.32`) using the included package before touching live production.

## Static Feature Compatibility Matrix (MariaDB 10.4.32 vs. 10.11.16)
| Feature Used in Package / Code | Min MariaDB Version | Compatible with `10.4.32`? | Notes |
|---|---|---|---|
| `ALTER TABLE ... ADD INDEX ..., ALGORITHM=INPLACE, LOCK=NONE` | 10.0 | ✅ YES | Safe online DDL; takes brief metadata lock start/end |
| `ALTER TABLE ... DROP INDEX IF EXISTS ..., ALGORITHM=INPLACE, LOCK=NONE` | 10.1.4 | ✅ YES | Safe rollback DDL |
| `ROW_NUMBER() OVER (PARTITION BY ... ORDER BY ...)` | 10.2 | ✅ YES | Used in `savings-reports.routes.js` |
| `VIRTUAL GENERATED` col with `RTRIM(member_id)` | 10.2 | ✅ YES | Required for indexed `CHAR(36)` generated cols in MariaDB |
| `CONCAT(?, ' 00:00:00')` & `DATE_ADD(?, INTERVAL 1 DAY)` | 5.x / 10.x | ✅ YES | Exact microsecond range preservation |
| `utf8mb4_unicode_ci` collation | 10.x | ✅ YES | Verify `DESKTOP-MO77NK8` table collations match before adding FKs/queries |
| `ANALYZE TABLE` | 10.x | ✅ YES | Refreshes optimizer stats (fast, non-destructive) |
| **Excluded duplicate:** `staff_emi_notifications.ix_sen_society_created` | — | **EXCLUDED** | Pre-existing `ix_staff_emi_notif_soc_dt` already covers `(society_id, created_at)` |

> **Approval Request:** If you want true local binary verification on `MariaDB 10.4.32`, approve downloading/extracting a portable MariaDB `10.4.32` ZIP into an isolated folder (never replacing XAMPP).
