# 04 — Maintenance Mode & Off-Host Recovery Verification

## 1. Real Maintenance Mode Enforcement (Added & Verified in Phase 3D)
Previously, `maintenance.flag` was only checked at startup. Phase 3D closed that gap in `server/src/index.js`:
- Checks `logs/deployments/maintenance.flag` (or `MAINTENANCE_FLAG_PATH`) on **every** `/api/*` request.
- `/api/health` returns `200 OK` with `{ "ok": true, "maintenance": true }`.
- **All write requests (`POST`, `PUT`, `PATCH`, `DELETE`)** return **HTTP `503 Service Unavailable`** with `{ "maintenance": true }`.
- On startup while `maintenance.flag` exists, **all 5 background schedulers** (notifications, EMI reminders, savings monthly reports, advertisements, auto-backup) are **NOT started**.

### Live Verification Output
- `HEALTH_MAINT={"ok":true,"maintenance":true,"time":"2027-01-01T05:40:29.862Z"}`
- `WRITE_MAINT_STATUS=503`
- `WRITE_AFTER_CLEAR_STATUS=400` *(normal Zod validation immediately restored after removing flag)*
- Log: `[api] maintenance.flag active — background schedulers NOT started`

## 2. Off-Host Encrypted Recovery (`DESKTOP-79S87OI` → `F:\UnityRecovery_OffHost`)
- Because `F:\UnityRecovery_OffHost` resides on management PC **`DESKTOP-79S87OI`** (not mounted on production server `DESKTOP-MO77NK8`), `deploy-config.example.json` now uses `recoveryMode: "manual_attestation"`.
- **Secure Manual Transfer Procedure (Do NOT expose `F:\UnityRecovery_OffHost` publicly!):**
  1. Stage C prints the exact backup filename and SHA-256 checksum on `DESKTOP-MO77NK8`.
  2. Copy the backup + `.sha256` file over encrypted/physical transfer (e.g., encrypted USB or private authenticated LAN share) to `DESKTOP-79S87OI`.
  3. Encrypt and store under `F:\UnityRecovery_OffHost\`.
  4. Verify the SHA-256 checksum matches on `DESKTOP-79S87OI`.
  5. Type `OFFHOST-VERIFIED` at the `update-prod.ps1` prompt to authorize Stage D DDL.

## 3. Backup, Restore, Partial Recovery & Rollback Safety
- Isolated restore verification runs before every DDL change (never restores over production).
- `operations_json` records exact `ADDED`/`DROPPED`/`SKIPPED_*` actions; rollback never removes pre-existing indexes and never overwrites newer financial transactions with an older backup.
