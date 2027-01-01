# 03 — Normal Production Startup Script (`START-UNITY-CREDIT-PROD.bat`)

- Launcher: `START-UNITY-CREDIT-PROD.bat` → `scripts/deploy/start-prod.ps1`
- Auto-resolves project directory (`%~dp0`).
- Validates required files: `server/src/index.js`, `.output/server/index.mjs`, `server/.env`, and checks no active `maintenance.flag`.
- Runs read-only `node scripts/migrate.mjs --check-pending` — **stops safely** with clear instructions if migrations are pending (exit `2`) or checksum mismatched (exit `3`).
- Prevents duplicate listeners on ports `4000` and `8080`.
- Preserves `server/` CWD and sets `NODE_ENV=production`.
- Polls local health endpoints (`/api/health` and frontend HTTP `200`).
- Checks existing Cloudflare service/process without spawning duplicates.
- **Never** executes `git pull`, `npm install`, frontend rebuilds, unapproved migrations, secret generation, or force-kills.
