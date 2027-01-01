# 01 — Existing Deployment & Migration Audit

## Findings in Previous `START-UNITY-CREDIT-PROD.bat`
- No port conflict / duplicate listener protection on ports `4000` or `8080`.
- Always blindly spawned `cloudflared tunnel run credit-coop` (duplicate tunnel risk).
- Did not verify MariaDB availability, required build artifacts, or pending migrations.
- Did not enforce `NODE_ENV=production` on backend startup.
- Did not verify HTTP health endpoints before reporting success.

## Findings in `server/src/services/migrate-production-modules.js`
- `KEY ix_rt_family (family_id)` (line 214) existed **only inside `CREATE TABLE IF NOT EXISTS refresh_tokens`**.
- Therefore, **existing** databases did NOT recreate `ix_rt_family` on startup.
- **Fresh** installations previously created `ix_rt_family`, later overlapped by `ix_rt_active_session`.
- **Fixed in Phase 3C:** Replaced `KEY ix_rt_family (family_id)` with `KEY ix_rt_active_session (family_id, subject_type, subject_id, revoked_at, expires_at)` so fresh installs never introduce the redundant index.

## Route Diff vs. Production Baseline Commit `d2ddb42`
Only the 4 approved optimization files changed:
- `server/src/routes/admin-transfers.routes.js` (12 lines changed)
- `server/src/routes/loans.routes.js` (43 lines changed)
- `server/src/routes/member-portal.routes.js` (52 lines changed)
- `server/src/routes/savings-reports.routes.js` (16 lines changed)
