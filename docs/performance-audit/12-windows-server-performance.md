# 12 — Windows Production Server Performance Audit

## 1. Local Workstation Measurements (Verified Live)

Measured on the audit workstation (`2026-12-20 12:35 IST`):
- **CPU:** `AMD Ryzen 5 3500 6-Core Processor`, utilization at check: `43%`.
- **RAM:** `31.93 GB` total, `15.71 GB` free (`~51%` used).
- **Disk:** `C:` `475.87 GB` (`127.95 GB` free), `G:` `443.23 GB` (`144.74 GB` free).
- **Active Processes on Workstation:** `mysqld.exe` (`84.4 MB` + `11.7 MB`), 4 idle `node.exe` processes (`58–88 MB` each); **ports `8080` and `4000` and `cloudflared` were NOT running on this workstation** (production runs on `UNITY SERVER PC`).

---

## 2. Production Startup & Runtime Configuration Findings (Verified in Repo)

### Finding `PERF-INFRA-01` — High: Broken / Dev-Mode Startup Script (`UNITY-CREDIT-STARTUP.bat`)
- **Source Location:** `UNITY-CREDIT-STARTUP.bat:1-39`
- **Root Cause:**
  1. Line 1 starts with a literal markdown fence ```` ```bat ```` and line 39 ends with ```` ``` ````, making the batch file syntactically broken if executed directly.
  2. Line 20 runs `npm run dev -- --host 0.0.0.0 --port 8080` (Vite development server with unbundled on-demand ESM transforms) instead of `node .output/server/index.mjs`! If `UNITY SERVER PC` ever starts using `UNITY-CREDIT-STARTUP.bat` or `npm run dev`, every route load compiles/serves dozens of unbundled TypeScript/ESM files over the tunnel, causing multi-second delays.
- **Comparison with Production Scripts:**
  - `START-UNITY-CREDIT-PROD.bat` and `START-UNITY-CREDIT.bat` correctly run `node .output/server/index.mjs` on port `8080` and `node src/index.js` on port `4000`.
  - `ecosystem.config.cjs` uses PM2 `instances: 1`, `exec_mode: 'fork'`, `max_memory_restart: '450M'` for both `unity-api` (`:4000`) and `unity-web` (`:8080`).

### Finding `PERF-INFRA-02` — Medium: Single-Instance Fork Mode & Synchronous Backup Disk I/O
- **Source Locations:** `ecosystem.config.cjs:7-21`, `server/src/services/backup.service.js:255, 273, 465`
- **Root Cause:** `unity-api` runs as a single Node process (`instances: 1`). Any synchronous CPU/disk work (such as `fs.writeFileSync` + AES-256-GCM encryption in `backup.service.js` or PDF generation) blocks the single event loop for all concurrent staff users.
- **Recommended Solution:**
  1. Remove or fix `UNITY-CREDIT-STARTUP.bat` so production only ever launches via `START-UNITY-CREDIT-PROD.bat` or `start-production.ps1` + PM2 (`ecosystem.config.cjs`).
  2. Verify on `UNITY SERVER PC` via `pm2 status` / Task Manager that `vite` / `npm run dev` is NOT running on port `8080`, and that `node .output/server/index.mjs` is serving production mode.
  3. Convert `backup.service.js` `writeFileSync` calls to `fs.promises.writeFile`.
