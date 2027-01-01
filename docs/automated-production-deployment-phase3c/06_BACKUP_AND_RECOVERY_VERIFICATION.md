# 06 — Backup & Recovery Verification

- Stage C creates `pre-update-YYYYMMDD-HHmmss.sql` via `mysqldump --single-transaction --routines --triggers --events --hex-blob --set-charset --default-character-set=utf8mb4`.
- Saves `pre-update-env-YYYYMMDD-HHmmss.bak` and `.sha256` checksum.
- Checks `encryptedRecoveryPath` availability before DDL (configurable in `deploy-config.json`).
- Restores into a **separate isolated verification DB** and drops the temp DB before any production schema change.
- Never prunes or deletes existing backups.
- Tested end-to-end in `S08` (failed backup halts & keeps maintenance flag) and `S09` (full verified backup + restore + migrate).
