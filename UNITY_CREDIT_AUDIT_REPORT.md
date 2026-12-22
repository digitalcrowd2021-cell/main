# UNITY CREDIT – COMPLETE WEBSITE & APPLICATION TECHNICAL AUDIT REPORT

**Target Website:** `https://unitycredit.in` | **Member Portal:** `https://unitycredit.in/member/login` | **API:** `https://api.unitycredit.in/api`  
**Audit Date:** 2026-11-28  
**Audit Mode:** Read-only inspection (no production files, database records, DNS, or Cloudflare settings altered during audit)

---

## 1. Executive Summary

Unity Credit is a cooperative society management platform (Public site, Member Portal, and Staff/Admin Console) built on **TanStack Start (`1.168.32`) + Vite (`8.1.5`) + Nitro (`3.0.260603-beta`) + React (`19.2.0`)** for the frontend/SSR tier, paired with an **Express (`4.19.2`) + `mysql2` (`3.11.3`)** REST API backed by **MySQL** (`32` tables, `67` foreign keys, `190` indexes) and exposed via **Cloudflare Tunnel (`credit-coop`)** on a Windows host running **Node.js `v24.20.0`**.

- **Overall Health:** Functional architecture and database normalization are solid, and member/staff RBAC isolation is enforced server-side. However, **critical security hardening gaps**, **live dev-mode deployment**, and **outdated/vulnerable framework dependencies** require immediate attention.
- **Total Issues Identified:** 18 verifiable findings (**2 Critical**, **6 High**, **6 Medium**, **4 Low/Informational**)
- **Critical Findings:**
  1. **UC-001 (Critical — Security/Config):** Hardcoded fallback JWT secret (`'change-me-to-a-long-random-secret'`) in `server/src/config.js` shared by both staff and member JWTs.
  2. **UC-002 (Critical — Dependencies):** `npm audit --omit=dev` reports **5 Critical** vulnerabilities in `@tanstack/react-start` / `@tanstack/start-*` (`<=1.168.59`) and **1 Critical** in Express dependency `proxy-addr` (`1.1.0–2.0.7`).
- **High-Risk Findings:**
  - Live `https://unitycredit.in/` is currently still serving `vite dev` (`data-tsd-source`, unbundled ESM) until restarted with `START-UNITY-CREDIT-PROD.bat` (**UC-003**).
  - Missing HTTP security headers (`CSP`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`) and `X-Powered-By: Express` disclosure (**UC-004**).
  - Missing IP-based rate limiting on `/api/auth/login`, `/api/member-auth/login`, and `/api/member-auth/forgot-password` (**UC-005**).
  - Arbitrary raw SQL execution via `POST /api/backup/restore` (`multipleStatements: true`) permitted for `society_admin` as well as `super_admin` (**UC-006**).
  - JWTs stored in `localStorage` without server-side revocation on logout/password change (**UC-007**).
  - `npm audit` High-severity vulnerabilities in `vite`, `seroval`, `zod`, `body-parser`, `brace-expansion`, `source-map-js` (**UC-008**).

---

## 2. Project Architecture Overview

| Layer | Technology / Details | Entry Point / Location | Port |
|---|---|---|---|
| **Frontend / SSR** | TanStack Start `1.168.32`, TanStack Router `1.170.18`, React `19.2.0`, Tailwind CSS `v4.2.1`, Vite `8.1.5`, Nitro `3.0.260603-beta` | `src/server.ts`, `src/start.ts`, `src/router.tsx`, `vite.config.ts` | `8080` |
| **Public & Auth Routes** | `/`, `/auth`, `/contact`, `/privacy-policy`, `/reset-password`, `/member/login`, `/member/forgot-password` | `src/routes/*.tsx` | `8080` |
| **Member Portal** | `/member/dashboard`, `/member/savings`, `/member/fd`, `/member/rd`, `/member/loan`, `/member/payment-history`, `/member/profile`, `/member/settings` | `src/routes/member/_portal*.tsx` | `8080` |
| **Staff/Admin Console** | `/dashboard`, `/members/*`, `/kyc`, `/forms`, `/shares/*`, `/savings/*`, `/deposits/*`, `/loans/*`, `/collections/*`, `/accounting/*`, `/expenses`, `/reports/*`, `/audit`, `/backup`, `/users`, `/roles`, `/society`, `/settings` | `src/routes/_authenticated/*.tsx` | `8080` |
| **Mobile Wrapper** | Capacitor `^8.5.1` Android project | `capacitor.config.ts`, `android/`, `src/member-app/` | — |
| **Backend API** | Express `4.19.2`, `mysql2` `3.11.3`, `jsonwebtoken` `9.0.2`, `bcryptjs` `2.4.3`, `zod` `3.23.8`, `compression` | `server/src/index.js` | `4000` |
| **Database** | MySQL (`cooperative_society`, `connectionLimit: 10`, `decimalNumbers: true`) | `server/src/db.js`, `mysql-export/01-schema.sql` | `3306` |
| **Tunnel / Edge** | Cloudflare Tunnel (`cloudflared tunnel run credit-coop`) | `https://unitycredit.in`, `https://api.unitycredit.in` | `443` |

**Unreferenced / Legacy Artifacts Still Present:**
- `src/integrations/supabase/*` (7 files) and `src/integrations/lovable/index.ts` (legacy Supabase/Lovable code; `@supabase/supabase-js` and `@lovable.dev/cloud-auth-js` still in `package.json`).
- `public/share-certificate.jpg`, `public/share-certificate3.jpg`, `public/cash-book.csv`, `public/pasbooklogo.webp`, `bun.lock`, `bunfig.toml`.

---

## 3. Detailed Audit Findings

| ID | Category | Affected File / Endpoint | Severity | Summary |
|---|---|---|---|---|
| **UC-001** | Security / Auth | `server/src/config.js:18` | **Critical** | Hardcoded fallback JWT secret `'change-me-to-a-long-random-secret'` if `JWT_SECRET` env var is unset; shared between staff and member tokens. |
| **UC-002** | Dependencies | `package.json`, `server/package.json` | **Critical** | `npm audit --omit=dev`: 5 Critical in `@tanstack/react-start` / `@tanstack/start-*` (`<=1.168.59`), 1 Critical in `proxy-addr` (`1.1.0–2.0.7`). |
| **UC-003** | Infrastructure / Perf | Live `https://unitycredit.in/` (`START-UNITY-CREDIT.bat`) | **High** | Live production site currently serves `vite dev` (`data-tsd-source`, unbundled `/src/styles.css`, `virtual:tanstack-start-dev-client-entry`) until host is restarted with `START-UNITY-CREDIT-PROD.bat`. |
| **UC-004** | Browser Security | `src/server.ts`, `server/src/index.js` | **High** | Missing security headers (`Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`); Express exposes `X-Powered-By: Express`. |
| **UC-005** | Security / API | `server/src/routes/auth.routes.js`, `member-auth.routes.js` | **High** | No IP-based rate limiting on login or `forgot-password`; `forgot-password` returns `404` vs `200`, enabling member/mobile enumeration. |
| **UC-006** | Security / DB | `server/src/routes/backup.routes.js:284`, `backup.service.js:347` | **High** | `POST /api/backup/restore` accepts raw `req.body.sql` executed with `multipleStatements: true` and allows `society_admin` (not strictly `super_admin`). |
| **UC-007** | Security / Session | `src/lib/api.ts`, `src/lib/member-api.ts`, `server/src/lib/auth.js` | **High** | Staff & member JWTs stored in `localStorage` (XSS exposure risk) with 12h lifetime and no server-side revocation on logout or password change. |
| **UC-008** | Dependencies | `package.json`, `server/package.json` | **High** | `npm audit --omit=dev`: High-severity advisories in `vite` (`8.0.0–8.1.5`), `seroval`, `zod`, `body-parser`, `brace-expansion`, `source-map-js`. |
| **UC-009** | Error Handling | `server/src/lib/http.js:34` | **Medium** | `errorHandler` returns raw `err.message` on `500` responses, potentially leaking internal MySQL/Node error details. |
| **UC-010** | Performance / API | `server/src/routes/member-portal.routes.js:45` | **Medium** | `GET /api/member/me` embeds member photo as a base64 data URL (up to 1.5 MB) inside JSON on every shell mount. |
| **UC-011** | Performance / API | `server/src/routes/reports.routes.js:23,88` | **Medium** | `POST /api/reports/deposits` and `/loans` select `da.*` / `la.*` (up to 1,000–2,000 rows) and aggregate in JS memory. |
| **UC-012** | Performance / Caching | `vite.config.ts` / Nitro static serving | **Medium** | Static files under `.output/public/` served directly by Nitro without `Cache-Control` headers (`max-age`), relying on Cloudflare defaults (`DYNAMIC`). |
| **UC-013** | SEO | `https://unitycredit.in/sitemap.xml`, `src/routes/*.tsx` | **Medium** | `/sitemap.xml` returns `HTTP 404`; public routes lack `<link rel="canonical">` tags. |
| **UC-014** | Accessibility | `auth.tsx`, `member/forgot-password.tsx`, `reset-password.tsx`, `loans.overdue.tsx` | **Medium** | Pages omit an `<h1>` heading (using `<CardTitle>` / `<h2>`), breaking document heading hierarchy. |
| **UC-015** | Code Quality | `src/` (`npx eslint src --rule "prettier/prettier: off"`) | **Low** | 30 ESLint errors (`28` `@typescript-eslint/no-explicit-any`, `1` `ban-ts-comment`, `1` `prefer-const`) plus 33,646 CRLF Prettier line-ending errors. |
| **UC-016** | Reliability | `src/lib/export.ts:76` | **Low** | `exportToPdf` relies on `window.open()` + `document.write()`, which mobile/strict browsers may block as a popup. |
| **UC-017** | Maintainability | `src/integrations/*`, `package.json` | **Low** | Dead legacy Supabase/Lovable integration files (`81.6 KB`) and unused packages (`framer-motion`, `@supabase/supabase-js`) remain in repo. |
| **UC-018** | Infra / Hosting | Windows Host (`START-UNITY-CREDIT-PROD.bat`) | **Informational** | No process supervisor (PM2/NSSM/Windows Service) configured in repo scripts for automatic restart after crash or reboot. |

---

## 4. Broken Links & Routing Audit

| Page / Source | Link / Endpoint | HTTP Status (Live) | Classification | Severity |
|---|---|---|---|---|
| `/` | `/` | `200` (0.23s) | Public OK | — |
| `/` | `/auth` | `200` (0.21s) | Public OK | — |
| `/` | `/member/login` | `200` (0.18s) | Public OK | — |
| `/` | `/contact` | `200` (0.18s) | Public OK | — |
| `/` | `/privacy-policy` | `200` (0.19s) | Public OK | — |
| `/member/login` | `/member/forgot-password` | `200` (0.19s) | Public OK | — |
| Auth flow | `/reset-password` | `200` (0.24s) | Public OK | — |
| Crawler | `/robots.txt` | `200` (0.15s) | Public OK | — |
| Crawler | `/sitemap.xml` | `404` (0.16s) | Missing SEO file | Medium |
| 404 Handler | `/nonexistent-404-check` | `404` (0.18s) | Expected 404 | — |
| `app-shell.tsx` | `/dashboard`, `/members`, `/loans`, etc. | `200` (SSR shell) | Auth-protected (client redirect to `/auth` when signed out) | — |
| `member-shell.tsx` | `/member/dashboard`, `/member/savings`, etc. | `200` (SSR shell) | Auth-protected (client redirect to `/member/login` when signed out) | — |

---

## 5. Automated Checks & Testing Limitations

| Check | Outcome | Evidence / Notes |
|---|---|---|
| `npx tsc --noEmit` | **Passed** (0 errors) | Verified after build/cleanup |
| `npm run build` | **Passed** (1.87s Nitro build) | Verified `.output/server/index.mjs` & `.output/public/assets/` |
| `npm audit --omit=dev` (root) | **16 vulnerabilities** | 5 Critical, 5 High, 6 Moderate |
| `npm audit --omit=dev` (server) | **5 vulnerabilities** | 1 Critical, 2 High, 2 Moderate |
| `npx eslint src --rule "prettier/prettier: off" --quiet` | **Failed (30 errors)** | 28 `no-explicit-any`, 1 `ban-ts-comment`, 1 `prefer-const` |
| `npm run lint` | **Failed (33,690 problems)** | Predominantly CRLF `prettier/prettier` line endings on Windows |
| Live `curl.exe` route/header checks | **Executed** | Confirmed HTTP 200 on all public routes, 404 on `/sitemap.xml`, missing security headers, and live `vite dev` active |
| Lighthouse / Playwright / Load tests | **Not Executed** | No headless Lighthouse run or production load/authenticated mutation tests were run per non-destructive audit rules |

---

## 6. Scorecard (Evidence-Based, 0–100)

*Methodology: Deductive rubric starting at 100 per domain, subtracting weighted points for verified Critical (-25), High (-12), Medium (-5), and Low (-2) findings. Domains without full runtime telemetry are marked accordingly.*

| Domain | Score | Basis |
|---|---|---|
| **Database Quality** | **88 / 100** | 32 tables, 32 PKs, 67 FKs, 190 indexes, parameterized `mysql2` queries; minor deduction for `SELECT *` in report endpoints & `multipleStatements` restore. |
| **Backend Quality** | **74 / 100** | Clean Express + Zod + RBAC middleware + `compression`; deductions for raw 500 `err.message`, base64 photo in `/me`, unpaginated report queries. |
| **Frontend Quality** | **78 / 100** | `tsc` passes, CSS animations, WebP assets, React Query caching; deductions for 30 ESLint errors, `window.open` PDF export, dead Supabase files. |
| **Accessibility** | **76 / 100** | Proper `<Label>` associations, `alt` tags, `aria-label`s; deductions for missing `<h1>` on 4 auth/overdue pages (not tested with screen reader/axe). |
| **SEO** | **68 / 100** | Good `<title>`, meta descriptions, OG tags, `robots.txt` (`200`); deductions for missing `sitemap.xml` (`404`) and missing canonical tags. |
| **Security** | **42 / 100** | Strong RBAC & parameterized SQL, but penalized heavily for fallback JWT secret, 6 Critical `npm audit` CVEs, missing security headers, no rate limiting, `localStorage` JWTs, and raw SQL restore. |
| **Performance** | **Not Assessed Live (Post-Prod)** | Local production build verified (`756 KB` main JS, `7.5 KB` logo, `4` WebP banners), but live `https://unitycredit.in/` still runs `vite dev` and Lighthouse was not executed. |
| **Infrastructure Reliability** | **55 / 100** | Cloudflare Tunnel + MySQL pool (`10`) functional, but live host runs `vite dev` without a crash-restarting process supervisor. |

---

## 7. Priority Fix Roadmap Summary
- **P0 (Immediate):** Enforce required `JWT_SECRET` (fail startup if missing; separate member secret), restrict `/api/backup/restore` to `super_admin` without raw arbitrary SQL or with strict validation, patch Critical `npm audit` packages (`@tanstack/react-start`, `express`/`proxy-addr`).
- **P1 (High):** Restart production host using `START-UNITY-CREDIT-PROD.bat` (`.output/server/index.mjs`), add `helmet` + CSP/frame headers on Express & Nitro, add `express-rate-limit` on auth endpoints, standardize `forgot-password` responses, sanitize 500 error responses.
- **P2 (Performance & UX):** Serve member photos via authenticated binary endpoint instead of base64 JSON, add `sitemap.xml` & canonical tags, add `<h1>` to auth/overdue pages, configure static `Cache-Control` headers.
- **P3 (Maintainability):** Fix 30 ESLint errors, configure `.prettierrc` `endOfLine: "auto"`, remove unused `src/integrations/*` and unused npm packages, set up Windows Service / PM2 auto-restart.
