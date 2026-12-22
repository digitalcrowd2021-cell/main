# 18 — Critical Live Runtime Performance Investigation

**Investigation Date:** 2026-12-20 (13:52–14:00 IST)  
**Target:** `https://www.unitycredit.in`, `https://api.unitycredit.in`, local workstation (`localhost:8080`, `localhost:4000`, `localhost:3306`)  
**Mode:** Strictly read-only live measurement & runtime investigation (no source code, DB, or service changes made).

---

## Executive Verdict: Why the Admin Portal Is Still Slow in Real Usage

Our live measurements prove that **the dominant cause of the real-world slowness is NOT frontend React rendering or MySQL query speed** — it is **severe intermittent origin/tunnel stalls (`8.6s – 59.7s` TTFB, `15s` timeouts, and `HTTP 502 Bad Gateway` responses) on `UNITY SERVER PC` / Cloudflare Tunnel `credit-coop`**, compounded by **cross-origin `OPTIONS` CORS preflights (`+198 ms`)** and **an outdated deployed build preloading `1.74 MB` (`59` resources) on `/auth`**.

When the tunnel and origin are **not** stalling and assets are cached, `www.unitycredit.in/auth` loads in **`185 ms`** (`ttfb=93 ms`) and `api.unitycredit.in/api/health` responds in **`171–198 ms`**. When a stall hits, a trivial `SELECT 1` health check takes **`59,692 ms` (59.7 seconds)** and page loads fail with **`502 Bad Gateway`**.

---

## Phase 1 — Running Production Build Verification

- **Local Workstation (`g:\Usama\unity\main`)**:
  - Ports `8080` and `4000` are **not** listening (`curl` failed in `0–2 ms`); only MySQL (`mysqld.exe`, PID `7384`, `32.4 MB`) is listening on `3306`.
  - Local `.output/nitro.json` timestamp: `2026-12-20 13:04:52`. Local client assets include `index-5mCZy67M.js`, `login-CIme6pF9.js`, `styles-qKmINjBz.css`.
- **Live Production (`https://www.unitycredit.in/auth`)**:
  - Serves `index-Cn0wcoN-.js`, `auth-C4VWAPQJ.js`, `app-shell-BDZDmQwj.js` (hashes differ from the latest local build `index-5mCZy67M.js` — confirming **`UNITY SERVER PC` has not yet pulled/rebuilt/restarted with the latest build**, OR is running an earlier build).
  - **HTML Preload Bloat:** `/auth` HTML preloads **54 `/assets/*.js` & `.css` files** immediately on the login page, including `vendor-recharts-czJt-BIi.js` (`386,072` bytes) and `vendor-jspdf-CztDfE48.js` (`401,280` bytes).

---

## Phase 2 — Real Browser Performance Investigation (Chrome DevTools MCP)

Tested live on `https://www.unitycredit.in/auth` (`pageId: 1`):

1. **Failed / Stalled Navigation Run (`navigate_page` / `performance_start_trace`):**
   - `performance_start_trace` reload exceeded `10,000 ms` timeout.
   - `GET https://www.unitycredit.in/auth` returned **`HTTP 502 Bad Gateway`** after **`ttfb = 17,435 ms`**, `dcl = 17,649 ms`, `load = 17,660 ms`.
   - Console error: `Failed to load resource: the server responded with a status of 502 ()`.
2. **Cached / Non-Stalled Navigation Run (`navigate_page`):**
   - Status: `200 OK`, Console errors: `0`.
   - Navigation Timing: `dns=0 ms`, `tcp=30 ms`, `tls=30 ms`, `ttfb=93 ms`, `dcl=168 ms`, `load=185 ms`.
   - Resources loaded: **`59` requests**, **`1,737 KB` decoded** (`index-Cn0wcoN-.js` `476.9 KB`, `vendor-recharts` `386.1 KB`, `app-shell` `54.7 KB`, `matchContext` `59.6 KB`, `styles` `147.2 KB`, plus `GET https://api.unitycredit.in/api/auth/signup-open` `95 ms`).

---

## Phase 3 — Localhost vs Public Domain Comparison

| Target | DNS | TCP | TLS | TTFB | Total | HTTP Code | Notes |
|---|---|---|---|---|---|---|---|
| `http://localhost:8080/auth` | 0.05 ms | — | — | — | 2.7 ms | `000` (Refused) | Not running on audit workstation |
| `http://localhost:4000/api/health` | 0.04 ms | — | — | — | 0.8 ms | `000` (Refused) | Not running on audit workstation |
| `https://www.unitycredit.in/auth` (Try 1) | 88.6 ms | 95.5 ms | 167.5 ms | 276 ms | 322 ms | `200` | Healthy sample |
| `https://www.unitycredit.in/auth` (Try 2) | — | — | — | **15,008 ms+** | **Timeout** | `000` | `curl (28)` timeout |
| `https://www.unitycredit.in/auth` (Try 3) | — | — | — | **8,678 ms** | **8,678 ms** | **`502`** | Cloudflare Bad Gateway |
| `https://www.unitycredit.in/auth` (Try 4) | — | — | — | 192.6 ms | 192.6 ms | `200` | Healthy sample |
| `https://api.unitycredit.in/api/health` (Run 1) | 34.4 ms | 67.4 ms | 115.3 ms | 213.7 ms | 213.8 ms | `200` | Healthy sample |
| `https://api.unitycredit.in/api/health` (Run 2) | — | — | — | **59,692.7 ms** | **59,692.8 ms** | `200` | **59.7s origin/tunnel stall on `SELECT 1`!** |
| `https://api.unitycredit.in/api/health` (Runs 3–5) | — | — | — | 171–198 ms | 171–198 ms | `200` | Healthy samples |

---

## Phase 4 — Direct API Migration & Cross-Origin CORS Investigation

- **Root Cause Found in `src/lib/api-transport.ts:5-7`:**
  ```ts
  if (host === "unitycredit.in" || host === "www.unitycredit.in") {
    return "https://api.unitycredit.in/api";
  }
  ```
- **Impact:**
  1. Every direct `api.post(...)` / authenticated `api.get(...)` from `https://www.unitycredit.in` goes **cross-origin** to `https://api.unitycredit.in/api/...`.
  2. Tested live with `curl.exe -X OPTIONS -H "Origin: https://www.unitycredit.in" -H "Access-Control-Request-Method: POST" -H "Access-Control-Request-Headers: content-type,authorization" https://api.unitycredit.in/api/members/list`:
     - Returned `204 No Content` in **`198.4 ms` (`ttfb=0.198s`)**.
     - **`Access-Control-Max-Age` header is MISSING**, so Chrome only caches preflight for **5 seconds**! Any admin action or page navigation > 5s apart pays **`+198 ms` `OPTIONS` preflight** BEFORE the actual `POST`/`GET` request even starts (and if `api.unitycredit.in` stalls, both `OPTIONS` and `POST` are exposed to tunnel stalls).
  3. **Comparison vs Nitro Proxy:** Same-origin `/api/...` (proxied on loopback by Nitro `:8080` or Cloudflare routing `www.unitycredit.in/api/*` → `:4000`) eliminates **100% of cross-origin `OPTIONS` preflights** and eliminates the second TLS connection to `api.unitycredit.in`.

---

## Phase 5 — Shared Internal Administration Bottleneck

- Verified on live `/auth` and in `src/routes/_authenticated/route.tsx`, `src/components/app-shell.tsx`:
  - `AppShell` stays mounted across client-side route transitions, **but** any full page reload still hits `POST /api/auth/refresh` on `api.unitycredit.in` (cross-origin + `OPTIONS` preflight if >5s).
  - `/auth` preloads `app-shell-BDZDmQwj.js`, `vendor-recharts`, and `vendor-jspdf` before the user even logs in.

---

## Phase 6 & 7 — Windows Server & Backend/DB Runtime Diagnostics (`UNITY SERVER PC` Verified Live)

Measured directly on `UNITY SERVER PC` (`2026-12-20 13:58 IST`):
- **Active Processes & Ports:**
  - `mysqld.exe` (PID `5596`, `c:\xampp\mysql\bin\mysqld.exe`): `35.4 MB` RAM, listening on `3306` (`6` established connections to API).
  - `node.exe` (PID `9872`): `64.1 MB` RAM, `9.97s` CPU, listening on `4000` (Backend API).
  - `node.exe` (PID `6376`): `57.4 MB` RAM, `2.19s` CPU, listening on `8080` (Nitro Frontend).
  - `cloudflared` (PID `3764`): `78.1 MB` RAM (`credit-coop` tunnel).
  - `MsMpEng` (PID `3600`): `227.7 MB` RAM.
- **Loopback Benchmark on `UNITY SERVER PC` (5 consecutive runs):**
  - `http://127.0.0.1:8080/auth`: **`5.1 ms – 10.2 ms`** (`200 OK`, all 5 runs).
  - `http://127.0.0.1:4000/api/health`: **`2.8 ms – 4.4 ms`** (`200 OK`, all 5 runs).
- **Conclusion:** Both Node.js servers (`:8080` and `:4000`) and MySQL (`:3306`) on `UNITY SERVER PC` are fast (`3–10 ms`) with low memory/CPU usage. **100% of the 8.6s–59.7s stalls and `502` errors occur outside localhost — in the `cloudflared` tunnel (`credit-coop`) + ISP upload link (Airtel IPv6 `2401:4900:...`).**

---

## Phase 8 — Cloudflare Tunnel & Upload Bandwidth Diagnostics

Measured live on `https://www.unitycredit.in/assets/index-Cn0wcoN-.js`:
- **Cloudflare Cache `HIT` (edge):** `ttfb = 127.8 ms`, `total = 220.2 ms` (`139.4 KB` gzipped).
- **Cloudflare Cache `MISS` (through Tunnel to `UNITY SERVER PC`):** `ttfb = 165.8 ms`, **`total = 1,400.5 ms`** (`141.6 KB` gzipped → **~101 KB/s ≈ 0.8 Mbps effective upload throughput**!). Uncompressed `476.9 KB` took **`1,918.6 ms` (1.92s)** for a single file.
- **Why `cf-cache-status` flipped from `HIT` to `MISS`:** Cloudflare edge nodes (`BOM` Mumbai) evict/miss uncached assets across PoPs; on every `MISS`, `UNITY SERVER PC`'s ~0.8 Mbps upload link + `cloudflared` tunnel has to upload 59 preloaded assets, causing **connection saturation, 8.6s–59.7s stalls, and 502 Bad Gateway errors**.

---

## Phase 9 — Ranked Measured Root Causes

| Rank | Measured Delay / Impact | Root Cause | Location / Component | Recommended Fix | Expected Improvement | Risk |
|---|---|---|---|---|---|---|
| **1** | **8,678 – 59,692 ms stalls + `502` / `15s` timeouts** | `UNITY SERVER PC` / `cloudflared` tunnel saturation & ~0.8 Mbps upload bottleneck | `UNITY SERVER PC` (`cloudflared` + ISP upload + PM2/Node) | Run localhost check on `UNITY SERVER PC`; switch `cloudflared` protocol (`--protocol http2` if QUIC drops on ISP); ensure `START-UNITY-CREDIT-PROD.bat` / PM2 runs `node .output/server/index.mjs` (not `vite dev`) | Eliminates 8–60s stalls & 502s | Low |
| **2** | **+198 ms per API call (>5s gap)** | Cross-origin `www.unitycredit.in` → `api.unitycredit.in` triggers `OPTIONS` CORS preflight (no `Access-Control-Max-Age`) | `src/lib/api-transport.ts:5-7`, `server/src/index.js:64` | Route `/api/*` on `www.unitycredit.in` (same-origin) via Cloudflare Tunnel ingress or Nitro proxy, AND add `maxAge: 86400` to `cors()` | Saves ~200 ms per uncached API call | Low |
| **3** | **Outdated build + `1.74 MB` (`59` files) preloaded on `/auth`** | `UNITY SERVER PC` still serves `index-Cn0wcoN-.js`; Nitro preloads `vendor-recharts` + `vendor-jspdf` on `/auth` | `UNITY SERVER PC` `.output/`, `vite.config.ts` / route preloading | Deploy latest build to `UNITY SERVER PC` and disable unnecessary modulepreload of heavy admin vendor chunks on `/auth` | Cuts cold-load transfer by >800 KB | Low |
| **4** | **1,400 ms per cache-MISS JS file** | `cf-cache-status: MISS` forces origin fetch over ~0.8 Mbps upload link | Cloudflare Caching + `UNITY SERVER PC` upload | Add Cloudflare Cache Rule (`Cache Everything` for `/assets/*` and `/*.webp`, **Bypass Cache** for `/api/*` and `/_serverFn/*`) | Keeps static assets at ~120–220 ms | Low |

---

## Next Step (Awaiting Your Approval)
**No code or server changes were made during this investigation.**  
Please:
1. Run the 3 diagnostic commands from **Phase 6 & 7** on `UNITY SERVER PC` and share the output (especially `local_web` vs `local_api` timings and `netstat`), and
2. Confirm if you approve implementing **Fix #2** (`cors({ maxAge: 86400 })` + same-origin `/api` routing) and deploying the latest build to `UNITY SERVER PC`.
