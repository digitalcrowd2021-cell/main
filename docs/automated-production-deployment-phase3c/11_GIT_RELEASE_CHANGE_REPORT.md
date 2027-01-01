# 11 — Git Release Change Report

- Base production commit: `d2ddb42`
- Phase 1–3A local checkpoint: `b2bd375`
- Phase 3B local checkpoints: `b15348b`, `e92d884`
- Phase 3C local release branch: `release/phase3c-automated-deploy` (NO remote push performed)

## Included in Phase 3C Release
- `START-UNITY-CREDIT-PROD.bat`, `UPDATE-UNITY-CREDIT-PROD.bat`, `ROLLBACK-UNITY-CREDIT-PROD.bat`
- `scripts/deploy/deploy-config.example.json`, `start-prod.ps1`, `update-prod.ps1`, `rollback-prod.ps1`
- `server/src/services/migration-runner.js`
- `server/migrations/20270101_001_phase3_indexes.json`
- `server/scripts/migrate.mjs`, `server/scripts/reconcile-snapshot.mjs`
- `server/src/services/migrate-production-modules.js` (1-line fix: `ix_rt_family` → `ix_rt_active_session` for fresh installs)
- `docs/automated-production-deployment-phase3c/` (13 reports)

## Excluded (Preserved Untouched in Working Tree)
- `server/package.json`, `server/package-lock.json`
- `server/src/routes/public.routes.js`, `server/src/services/enquiry-mailer.js`
- `server/tests/system-audit.test.mjs`, `src/components/public/public-sections.tsx`
- Local backups, secrets (`.env`), `node_modules`, and temporary test databases.
