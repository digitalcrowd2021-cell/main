# 11 — Future Secondary Standby Server Readiness (Read-Only)

**Overall Readiness:** ⚠️ **SCHEMA READY — CONFIGURATION CHANGES REQUIRED BEFORE REPLICATION**

> Strictly read-only assessment. No replication, configuration changes, networking, or secondary PC setup was performed in Phase 1.

## Schema Compatibility (Excellent ✅)
| Requirement | Status | Details |
|---|---|---|
| Storage Engine | ✅ READY | All `81/81` tables use `InnoDB` (0 MyISAM/MEMORY tables) |
| Primary Keys | ✅ READY | All `81/81` tables have a `PRIMARY KEY` (required for efficient ROW replication) |
| Foreign Keys | ✅ READY | All `124/124` foreign keys intact & indexed |
| Database / Table Collations | ✅ READY | All `81/81` tables use `utf8mb4_unicode_ci` (`utf8mb4_bin` on 14 JSON/binary cols) |
| Database Size | ✅ VERY SMALL | `4.06 MiB` data + `5.25 MiB` index = **`9.31 MiB`** (fast initial snapshot!) |
| Generated Columns | ✅ FIXED | `membership_fees.active_member_id` and `member_id_cards.active_member_lock` use MariaDB-safe `RTRIM(member_id)` |

## Current MariaDB Configuration vs. Replication Requirements
| Variable | Current Value | Required / Recommended for Primary | Status |
|---|---|---|---|
| `version` | `10.11.16-MariaDB` | Match minor version (`10.11.x`) on secondary | ✅ |
| `log_bin` | **`OFF`** | `ON` (`log-bin=mysql-bin`) | ❌ **BLOCKER** |
| `binlog_format` | `MIXED` | `ROW` | ⚠️ Change |
| `binlog_row_image` | `FULL` | `FULL` | ✅ |
| `sync_binlog` | **`0`** | `1` (crash-safe durability) | ⚠️ Change |
| `expire_logs_days` | `0.000000` | `7` (or `14`) to prevent disk fill | ⚠️ Change |
| `server_id` | `1` | Keep `1` on primary; use `2` on secondary | ✅ |
| `gtid_strict_mode` | **`OFF`** | `ON` (recommended for MariaDB GTID failover) | ⚠️ Change |
| `log_slave_updates` | **`OFF`** | `ON` (for clean failover/promotion) | ⚠️ Change |
| `innodb_flush_log_at_trx_commit` | `1` | `1` | ✅ |
| `collation_server` | **`utf8mb4_general_ci`** | Set `utf8mb4_unicode_ci` on both primary & secondary | ⚠️ Prevent mismatch |
| `innodb_buffer_pool_size` | **`16.00 MiB`** | Increase to e.g. `256M`–`512M` (RAM permitting) | ⚠️ Perf |
| `innodb_log_file_size` | **`5.00 MiB`** | Increase to `64M`–`128M` | ⚠️ Perf |
| `slow_query_log` | `OFF` | Enable during tuning (`long_query_time=0.5`) | Optional |
| `performance_schema` | `OFF` | Enable only if profiling approved | Optional |

## Additional Replication Notes
- **File Uploads / Assets:** Photos, signatures, gallery images, ad images, and backups live on disk under `server/uploads/` and `server/backups/`. MariaDB replication does **not** sync disk files — plan separate file sync (e.g., `robocopy` / Syncthing / rsync) in the standby server phase.
- **Background Schedulers:** Notification worker, EMI reminder scheduler, advertisement scheduler, savings monthly report scheduler, and auto-backup scheduler run inside the Node.js API — **must be disabled** on a passive standby server to avoid duplicate notifications or conflicting backups!
- **Network Security:** Use TLS or VPN/WireGuard between primary and standby; restrict the replication user to `REPLICATION SLAVE` only from the standby IP.
- **Consistent Version Warning:** Match MariaDB `10.11.x` on the standby PC (do **not** mix MySQL 8 and MariaDB 10.11 because of JSON/generated-column differences we already observed).
