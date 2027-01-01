# 05 — Controlled Rollback Launcher (`ROLLBACK-UNITY-CREDIT-PROD.bat`)

- Launcher: `ROLLBACK-UNITY-CREDIT-PROD.bat` → `scripts/deploy/rollback-prod.ps1`
- Reverts **only** migrations actually recorded as applied by the deployment (reversing `operations_json` so pre-existing indexes are **never** touched).
- Reverts Git code to `previousCommit` while preserving `.env`, `uploads/`, `backups/`, and **all** financial transactions.
- Runs post-rollback dynamic financial integrity check (`debit_credit_diff == 0`, `unbalanced_journals == 0`).
- **NEVER** restores an older DB backup over newer financial transactions.
- Keeps `maintenance.flag` active if any rollback step or integrity check fails.
