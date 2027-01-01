# 01 — Duplicate Index Cleanup Report (Local `DESKTOP-HKMJFS4`)

**Status:** ✅ **COMPLETE**

| Item | Verified Value |
|---|---|
| Pre-Cleanup Backup | `d:\Usama\main\server\backups\pre-phase3b-local-20261231-220713.sql` (`2,337,697` bytes) |
| Backup SHA-256 | `9bf2a201f567eeccb928caec6838aa7134a3fdce4917cc704af5a5d52c7659b6` |
| Duplicate Found | `staff_emi_notifications.ix_sen_society_created` (`NON_UNIQUE=1, BTREE, society_id,created_at`) |
| Preserved Original | `staff_emi_notifications.ix_staff_emi_notif_soc_dt` (`NON_UNIQUE=1, BTREE, society_id,created_at`) |
| FK Constraint | `fk_staff_emi_notif_society (society_id -> societies.id)` — intact & indexed |
| DDL Executed | `ALTER TABLE staff_emi_notifications DROP INDEX ix_sen_society_created, ALGORITHM=INPLACE, LOCK=NONE;` |
| `CHECK TABLE QUICK` | `OK` |
| Final Index Count | **`330`** (`331 − 1`), `81` tables, `81` PKs, `124` FKs, `0` exact duplicates |

## Exact Rollback SQL
```sql
ALTER TABLE `staff_emi_notifications`
  ADD INDEX `ix_sen_society_created` (`society_id`, `created_at`),
  ALGORITHM=INPLACE, LOCK=NONE;
```
