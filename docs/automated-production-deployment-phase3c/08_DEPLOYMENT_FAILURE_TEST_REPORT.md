# 08 — Automated Deployment & Failure Simulation Report

**Target:** Isolated temp Git repo + isolated **MariaDB `10.4.32`** (`127.0.0.1:3307`) — zero production or local `cooperative_society` touches.
**Result:** **`18 / 18 PASSED`**

| Scenario | Result | Detail |
|---|---|---|
| `S01_start_blocks_pending_migration` | ✅ PASS | code=1 RTUP ERROR] Pending database migrations detected. Run UPDATE-UNITY-CREDIT-PROD.bat to apply approved migrations safely.  |
| `S02_wrong_hostname_blocked` | ✅ PASS | code=1 |
| `S03_insufficient_disk_blocked` | ✅ PASS | code=1 |
| `S04_concurrent_deploy_lock_blocked` | ✅ PASS | code=1 |
| `S05_invalid_git_commit_blocked` | ✅ PASS | code=1 |
| `S06_failed_db_connection_blocked` | ✅ PASS | code=1 |
| `S07_failed_build_blocked` | ✅ PASS | code=1 |
| `S08_failed_backup_keeps_maintenance` | ✅ PASS | code=1 maintFlag=true |
| `S09_successful_full_deployment` | ✅ PASS | code=0 business_indexes=330 maintFlag=false  |
| `S10_repeated_deploy_idempotent` | ✅ PASS | code=0 business_indexes=330 |
| `S11_check_pending_clean_exit0` | ✅ PASS | code=0 |
| `S12_checksum_tamper_detected` | ✅ PASS | code=3 |
| `S13_controlled_rollback_restores_326` | ✅ PASS | code=0 business_indexes=326  |
| `S14_partial_migration_recovery` | ✅ PASS | code=0 business_indexes=330 |
| `S15_unexpected_schema_diff_blocked` | ✅ PASS | code=1 |
| `S16_failed_health_keeps_maintenance` | ✅ PASS | code=1 maintFlag=true |
| `S17_failed_reconcile_keeps_maintenance` | ✅ PASS | code=1 maintFlag=true |
| `S18_post_migration_status_persisted` | ✅ PASS | pending=0 |

## Real Bug Caught & Fixed During Testing
Windows PowerShell 5.1 with `$ErrorActionPreference = "Stop"` treats normal stderr output from `git checkout` (`"HEAD is now at ..."`) as a terminating `NativeCommandError` when redirected with `2>&1`. Fixed via an `Invoke-Native` wrapper in `update-prod.ps1` and `rollback-prod.ps1` that checks `$LASTEXITCODE` reliably.
