# 08 — MariaDB Configuration Recommendation (`my.ini`)

> **NO changes were made to `my.ini` and MariaDB was NOT restarted.** Apply during an approved maintenance window.

## Actual Hardware & Process Snapshot
| Resource | Measured Value |
|---|---|
| CPU | Intel Core i5-8265U @ 1.60 GHz (4 cores / 8 logical threads) |
| Total RAM | **`7.85 GB`** (Windows 11 Pro) |
| Free RAM (at audit time) | **`0.89 GB`** ⚠️ *(tight — do NOT allocate 2 GB+ to MariaDB!)* |
| Storage | `INTEL SSDSCKKF256G8H` **SSD** (238.5 GB; `C:` 64.88 GB free, `D:` 110.63 GB free) |
| `mysqld.exe` Memory | `42.5 MB` working set / `234.8 MB` private commit |
| `node.exe` Processes (5) | `~264 MB` working set / `~849 MB` private commit combined |
| Max Used Connections | `7` / `151` |

## Conservative, Hardware-Safe `my.ini` Recommendations (8 GB Windows Host)
| Setting | Current (XAMPP Default) | Recommended | Rationale |
|---|---|---|---|
| `innodb_buffer_pool_size` | `16M` | **`256M`** *(or `128M` if RAM remains <1 GB free)* | 16x larger than default; easily fits current `9.31 MiB` DB and future 20x growth without starving Windows/Node. |
| `innodb_log_file_size` | `5M` | **`64M`** | Reduces checkpoint stalls during bulk imports/writes; safe on SSD. |
| `tmp_table_size` | `16M` | **`32M`** | Reduces disk temp-table spills (currently `35.4%`). |
| `max_heap_table_size` | `16M` | **`32M`** | Must match `tmp_table_size`. |
| `collation_server` | `utf8mb4_general_ci` | **`utf8mb4_unicode_ci`** | Prevents future imported/new tables from mismatching app collation! |
| `character_set_server` | `utf8mb4` | `utf8mb4` | Keep. |
| `slow_query_log` | `OFF` | `ON` (`long_query_time = 0.5`) | Enable temporarily during Phase 2 post-deploy monitoring. |

### Deferred Until Secondary Server Phase (Do NOT Enable Yet Unless Approved)
- `log_bin = mysql-bin`, `binlog_format = ROW`, `sync_binlog = 1`, `expire_logs_days = 7`, `gtid_strict_mode = ON`, `log_slave_updates = ON`, `server_id = 1`.
