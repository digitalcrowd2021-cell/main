# 07 — Final Production Deployment Safety Fix Report

**Status:** ✅ **ALL 12 MANDATORY CORRECTIONS IMPLEMENTED & VERIFIED (`8 / 8` PASS on Isolated MariaDB `10.4.32` + PowerShell 5.1)**

## Corrections Implemented
1. **Default Config Selection (`deploy-config.json`):** `start-prod.ps1`, `update-prod.ps1`, and `rollback-prod.ps1` now default strictly to `scripts/deploy/deploy-config.json` (never silently falling back to `deploy-config.example.json`) and validate required fields before proceeding.
2. **Stop & Drain Before Baseline:** Stage C creates `maintenance.flag`, gracefully stops any Node backend listener on `backendPort` (refusing to kill non-Node processes), verifies `maintenance.flag` exists, and waits up to 30s for `information_schema.INNODB_TRX` to reach `0` **before** capturing the financial baseline.
3. **Maintenance Protection Verified:** Physically verifies `maintenance.flag` is active before baseline, backup, or DDL.
4. **Isolated Release Staging:** When `targetCommit != previousCommit`, prepares & builds the approved target release in an isolated `git worktree` (never overwriting the running directory prior to activation) and cleans up the worktree in `finally`.
5. **Migrations From Approved Target Release:** Executes `migrate.mjs` and `reconcile-snapshot.mjs` from the staged target release directory (or current dir in same-commit DB-only mode).
6. **Same-Commit DB-Only Migration Mode:** When `targetCommit == previousCommit` (e.g., production commit `0d35655` applying `20270101_001_phase3_indexes`), skips frontend rebuild and `git checkout` while keeping full preflight, maintenance stop/drain, backup, off-host recovery verification, strict restore verification, migration, and reconciliation.
7. **Deterministic Restore Verification:** Added `--with-checksums` (`CHECKSUM TABLE ... EXTENDED` across all business tables excluding `schema_migrations`) and `--compare-strict` to `server/scripts/reconcile-snapshot.mjs`. Stage C verifies schema counts, row counts, per-table checksums, and all financial balances match the baseline before declaring restore verification successful.
8. **No `-AutoApprove` Bypass of Off-Host Recovery:** Removed the bypass; Stage C strictly requires either a matching `-RecoveryAttestationFile` JSON (verified SHA-256 + destination `DESKTOP-79S87OI:F:\UnityRecovery_OffHost`) or interactive `OFFHOST-VERIFIED` confirmation.
9. **Single Scheduler Resume After Reconciliation:** Backend remains stopped during Stages C–F; `maintenance.flag` is cleared **only** after Stage F financial reconciliation passes, and `start-prod.ps1` starts production **exactly once** (resuming all 5 background schedulers once).
10. **Credential & Backup Protection:** Replaced `-pPASSWORD` CLI arguments with a temporary ACL-restricted `--defaults-extra-file` (deleted in `finally`). Applied `icacls` restriction (`current user + SYSTEM + Administrators`, inheritance removed) to generated `.sql`, `.sha256`, and `.bak` files.
11. **Non-Destructive Rollback:** `rollback-prod.ps1` reverts only recorded migration operations and code commit, never restoring an older dump over newer transactions, and reads reconciliation output directly from the BOM-free JSON file written by `reconcile-snapshot.mjs --out`.
12. **Additional PS5.1 Bugs Caught & Fixed During Testing:**
    - Switched JSON state/report writes in `update-prod.ps1` and `rollback-prod.ps1` to BOM-free UTF-8 so Node.js parses them cleanly.
    - Switched `rollback-prod.ps1` to read the reconciliation JSON file directly instead of stdout (immune to PS5.1 stderr prefixes).

## Verification Results (Isolated MariaDB `10.4.32`, Port `3307`)
- `T01_missing_deploy_config_fails` — ✅ **PASS**
- `T02_autoapprove_cannot_bypass_offhost` — ✅ **PASS**
- `T03_bad_attestation_sha256_rejected` — ✅ **PASS**
- `T04_strict_checksum_mismatch_detected` — ✅ **PASS**
- `T05_same_commit_db_only_and_10_4_migrate` — ✅ **PASS** (`326 → 330`, `dbOnlyMode: true`)
- `T06_rollback_restores_326_keeps_data` — ✅ **PASS** (`330 → 326`, financial data preserved)
- `T07_backup_acl_restricted` — ✅ **PASS** (no `Everyone` or `BUILTIN\Users` access)
- `T08_start_unity_bat_untouched` — ✅ **PASS**

## Restrictions Confirmed
- `start-unity.bat` was **NOT** modified, renamed, or deleted.
- No UI/UX, financial formula, business record, backup, live production, or secondary server changes.
- No remote Git push performed.
