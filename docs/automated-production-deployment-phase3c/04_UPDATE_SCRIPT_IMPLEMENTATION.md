# 04 — Automated Production Update Script (`UPDATE-UNITY-CREDIT-PROD.bat`)

- Launcher: `UPDATE-UNITY-CREDIT-PROD.bat` → `scripts/deploy/update-prod.ps1`
- Config template: `scripts/deploy/deploy-config.example.json` (zero hardcoded secrets!)

## 7-Stage Controlled Pipeline
1. **Stage A — Preflight:** Advisory `deploy.lock`, hostname check (`DESKTOP-MO77NK8`), project path check, required tools, disk & RAM thresholds, clean Git tree, explicit approved `-TargetCommit` (never arbitrary latest!), DB name/version check, `INNODB_TRX = 0`, interactive `YES` confirmation.
2. **Stage B — Release Preparation:** Optional build validation while preserving `.env`, `uploads/`, `backups/`.
3. **Stage C — Backup & Maintenance:** Creates `maintenance.flag`, captures fresh dynamic baseline (`reconcile-snapshot.mjs`), consistent `mysqldump` + `.env` backup + SHA-256, checks `encryptedRecoveryPath`, **verifies isolated restore** into temp DB before any DDL. Never prunes existing backups.
4. **Stage D — Database Migration:** Runs `node scripts/migrate.mjs --apply` with online DDL, lock timeout, preconditions, and operation journaling.
5. **Stage E — Application Activation:** Checks out exact approved commit via `Invoke-Native` (handles PS5.1 stderr safely), restarts & verifies health checks.
6. **Stage F — Financial Reconciliation:** Captures post-deploy snapshot & diffs **every** count & GL balance dynamically against Stage C baseline.
7. **Stage G — Completion:** Saves `last-deployment-state.json`, clears `maintenance.flag` **only** after all checks pass, writes timestamped JSON report under `logs/deployments/`.
