# 01 — Executive Summary: Unity Credit Internal Administration Portal Performance Audit

**Audit Date:** 2026-12-20  
**Scope:** Complete internal administration portal ("Staff Portal") across all 8 internal roles (`super_admin`, `society_admin`, `manager`, `accountant`, `loan_officer`, `cashier`, `staff`, `ca_auditor`), shared layout, authentication, frontend bundles, Express API, MySQL database, Windows server startup/process setup, and Cloudflare Tunnel (`credit-coop`).  
**Mode:** Read-only audit (zero source code, schema, or production data modified).

---

## 1. Why the Entire Internal Administration Portal Feels Slow

The slowdown is **not** isolated to the `staff` role or a single page. It is caused by **five compounding architectural bottlenecks** shared by every internal role:

1. **Double-Hop SSR Server-Function Proxy on 115 Calls (`PERF-ARCH-01`, Critical)**
   - Admin routes call `useServerFn(...)` (`115` `createServerFn` wrappers across `src/lib/*.functions.ts`) instead of calling Express (`:4000`) directly.
   - Every table load, member search, and form action travels: **Browser → Nitro SSR (`:8080`, `/_serverFn/...`) → `requireApiAuth` → Express (`:4000`) → MySQL → Express → Nitro → Browser**, adding serialization, middleware, and local socket overhead on every request.

2. **3-Step Authentication & Session Waterfall on Every Page Reload (`PERF-AUTH-01`, Critical)**
   - `accessToken` is held only in JS module memory (`src/lib/api.ts:39`). Every browser refresh or new tab forces `_authenticated/route.tsx` `beforeLoad` to call `POST /api/auth/refresh` (rotating the refresh token in a MySQL transaction), then `AppShell` mounts and calls `GET /api/auth/session` (ignoring the just-loaded login/refresh context), and only then does the target page start fetching data.
   - On login (`src/routes/auth.tsx:75`), `queryClient.removeQueries({ queryKey: ["session"] })` discards the `user`, `roles`, and `permissions` already returned by `POST /api/auth/login`, forcing an immediate duplicate `GET /api/auth/session` + blocking `FullPageLoader`.

3. **Per-Request Multi-Query Auth Middleware (`PERF-AUTH-02`, High)**
   - `requireAuth` (`server/src/lib/auth.js:75-100`) executes **3–4 MySQL queries on every single authenticated API request** (`refresh_tokens` lookup, `users` row lookup, `user_roles` lookup, plus `permissions` on cache miss).

4. **Base64 Member Photos Embedded in `POST /api/members/list` & Unbounded List/Report Payloads (`PERF-API-01`, Critical)**
   - `POST /api/members/list` (`server/src/routes/members.routes.js:164-173`) reads every matched member's photo file from disk (`readMemberPhoto`) and base64-encodes it into `photo_data_url` inside the JSON list response. Because `MemberPicker` calls `listMembers` across Savings, Loans, Deposits, Shares, Membership Fees, and Fund Transfers, **every member search/picker interaction incurs disk I/O + base64 payload bloat**.
   - Several endpoints (`reports.routes.js`, `savings.routes.js` `LIMIT 500`) fetch large datasets into Node.js memory for JS `.filter().reduce()` aggregation instead of SQL aggregation + server pagination.

5. **Heavy Frontend Asset Footprint (`PERF-FE-01`, High)**
   - `.output/public/assets` totals **3.05 MB**, led by `index-D4SKro9Q.js` (`461.8 KB`), `vendor-jspdf` (`391.9 KB`), `vendor-recharts` (`377.0 KB`), `vendor-html2canvas` (`194.8 KB`), `styles.css` (`139.7 KB`), and `jsQR` (`127.2 KB`). `dashboard.tsx` imports `recharts` and `QrScannerDialog` (`jsQR`) eagerly, and `export.ts` is imported synchronously by 18+ admin routes.

---

## 2. Measurement & Environment Availability Note

- **Verified locally:** Codebase static analysis, `.output/public/assets` build sizes, Windows workstation CPU/RAM/disk/processes, and MySQL `cooperative_society` schema, table sizes, indexes, and `EXPLAIN` plans.
- **Unavailable live production measurements:** At the time of audit (`2026-12-20`), `http://localhost:8080/`, `http://localhost:4000/api/health`, and `https://www.unitycredit.in/` were unreachable/timed out from this workstation (`15s` timeout). Live P50/P95 API timings and production `UNITY SERVER PC` process state could not be directly sampled and are explicitly marked as **Unavailable — Requires Live Production Sampling** in Reports 07, 12, 13, and 14.

---

## 3. Priority Findings Summary

| ID | Severity | Area | Root Cause | Est. Impact |
|---|---|---|---|---|
| `PERF-API-01` | Critical | Members / Search / Pickers | `POST /api/members/list` reads & base64-encodes `photo_url` from disk per row | 60–85% smaller payloads & faster pickers |
| `PERF-ARCH-01` | Critical | Frontend ↔ Backend | 115 `createServerFn` calls proxy through Nitro `:8080` instead of direct `:4000` API | Eliminates 1 full HTTP+SSR hop per call |
| `PERF-AUTH-01` | Critical | Auth / Reload | Login discards session payload (`removeQueries`); reload forces sequential `refresh` → `session` → data | 400–900 ms faster login & reload |
| `PERF-AUTH-02` | High | Backend Middleware | `requireAuth` runs 3–4 DB queries on every API request | 30–60% lower DB query load |
| `PERF-FE-01` | High | Frontend Bundle | 3.05 MB assets; eager `recharts`/`jsQR`/`export.ts` imports on routes | 35–50% smaller initial JS parse |
| `PERF-API-02` | High | Reports / Savings | Unbounded `SELECT *` + JS `.filter().reduce()` in `reports.routes.js` & `LIMIT 500` in `savings.routes.js` | Scales safely to 10k+ accounts |
| `PERF-DB-01` | Medium | MySQL Queries | Correlated subqueries in `members/list`, non-sargable `COALESCE(joined_date, DATE(created_at))` in `dashboard`, `EXISTS` in `audit_logs` | Prevents scan degradation at scale |
| `PERF-INFRA-01` | High | Production Scripts | `UNITY-CREDIT-STARTUP.bat` launches `npm run dev` (Vite dev server) + markdown fence syntax error; `ecosystem.config.cjs` uses 1 fork | Ensures prod Nitro + PM2 stability |
