# 12 — Exact Future Production Deployment Instructions (`DESKTOP-MO77NK8`)

> **Do NOT run until explicitly approved and release branch is pushed.**

1. On `DESKTOP-HKMJFS4`, review & approve pushing `release/phase3c-automated-deploy` (or merging into `main`).
2. On `DESKTOP-MO77NK8`:
   - Copy `scripts\deploy\deploy-config.example.json` → `scripts\deploy\deploy-config.json` and set `encryptedRecoveryPath` to your verified encrypted off-site folder (and verify `mysqlExe`/`mysqldumpExe` paths).
   - Ensure the working tree is clean (`git status`).
   - Run `git fetch origin` (do NOT run `git pull` manually!).
   - Drain active staff transactions (low-traffic window).
3. Run:
   ```bat
   UPDATE-UNITY-CREDIT-PROD.bat -TargetCommit <APPROVED_COMMIT_HASH>
   ```
4. Confirm the displayed diff and type `YES`. The script automatically performs Stages A–G:
   - Preflight → Build → Maintenance + Fresh Backup + Isolated Restore Verify → Online Migration (`326 → 330` business indexes + `schema_migrations`) → Activate & Health Check → Dynamic Financial Reconciliation → Completion Report.
5. For future normal restarts, use `START-UNITY-CREDIT-PROD.bat`.
6. If rollback is ever needed, run `ROLLBACK-UNITY-CREDIT-PROD.bat`.
