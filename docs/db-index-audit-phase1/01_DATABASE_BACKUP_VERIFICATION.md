# 01 — Pre-Audit Database Backup Verification

**Audit Date:** 2026-12-30 (Phase 1 — Read-Only Audit)
**Database:** `cooperative_society`
**Status:** ✅ VERIFIED (Consistent dump + isolated restore matched 100%)

## Engine & Environment
| Item | Verified Value |
|---|---|
| Database Engine | MariaDB Server `10.11.16-MariaDB` (Win64 x64) |
| Host / Port | `127.0.0.1:3306` (Windows / XAMPP) |
| Data Directory | `C:\xampp\mysql\data\` |
| Backend Stack | Node.js / Express + `mysql2/promise` (raw parameterized SQL; **no Sequelize ORM** is used) |
| Default Storage Engine | `InnoDB` |
| Database Default Charset/Collation | `utf8mb4` / `utf8mb4_unicode_ci` |
| Server Default Charset/Collation | `utf8mb4` / `utf8mb4_general_ci` ⚠️ |

## Backup Details
| Item | Value |
|---|---|
| Backup File | `d:\Usama\main\server\backups\pre-phase1-audit-20261230-182808.sql` |
| Method | `mysqldump --single-transaction --routines --triggers --events --hex-blob --set-charset --default-character-set=utf8mb4` |
| Size | `2,337,245` bytes (`2.23 MiB`) |
| SHA-256 | `4596b658bc50c1c1c900d79a67e228c896df10ebf10fd92524cd35719c963665` |
| Dump Exit Code | `0` (trailer confirmed: `-- Dump completed on 2026-12-30 18:28:11`) |
| Routines / Triggers / Events | Included (`0` / `0` / `0` present in DB) |
| Credentials / PII | Excluded from this report |

## Isolated Restore Verification
Restored into a temporary isolated database `cooperative_society_audit_verify` (never over production), compared metadata, and immediately dropped the temporary database.

| Metric | Live (`cooperative_society`) | Restored Verify DB | Match |
|---|---:|---:|---|
| Base Tables | 81 | 81 | ✅ |
| Primary Keys | 81 | 81 | ✅ |
| Foreign Keys | 124 | 124 | ✅ |
| Index Stat Rows | 441 | 441 | ✅ |
| Routines | 0 | 0 | ✅ |
| Triggers | 0 | 0 | ✅ |
| Events | 0 | 0 | ✅ |
| Restore Exit Code | — | `0` | ✅ |

> **Security Note:** Backup files under `server/backups/` contain full society records. Restrict OS folder ACLs to server administrators only and avoid committing `*.sql` files to version control.
