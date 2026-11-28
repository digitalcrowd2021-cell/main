# UNITY CREDIT – DEVELOPER FIX ROADMAP

This document provides exact file-level remediation instructions for every finding in `UNITY_CREDIT_AUDIT_REPORT.md`. **No fixes were applied during this audit.**

---

## P0 – Critical Security & Reliability Risks

### UC-001: Remove Hardcoded Fallback JWT Secret
- **Exact File:** `server/src/config.js` (`config.jwt.secret`, line 18)
- **Root Cause:** `process.env.JWT_SECRET || 'change-me-to-a-long-random-secret'` allows token forgery if `.env` is missing or misconfigured, and both staff and member tokens share the same secret.
- **Required Correction:** Throw an error at boot if `!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32`. Optionally use `MEMBER_JWT_SECRET` for member tokens.
- **Possible Side Effects:** Server will refuse to start if `server/.env` lacks a 32+ char `JWT_SECRET`; existing active sessions will be invalidated if secret changes.
- **Testing:** Boot `server/src/index.js` without `JWT_SECRET` (must fail) and with a 32+ char secret (must succeed).
- **Rollback:** Restore previous `config.js` via `git checkout -- server/src/config.js`.

### UC-002: Patch Critical `npm audit` Vulnerabilities
- **Exact Files:** `package.json`, `package-lock.json`, `server/package.json`, `server/package-lock.json`
- **Root Cause:** `@tanstack/react-start` (`1.168.32`) and Express transitive `proxy-addr` (`1.1.0–2.0.7`) have known Critical advisories.
- **Required Correction:** Run `npm update @tanstack/react-start @tanstack/react-router` in root and `npm update express` in `server/`, then re-run `npm audit --omit=dev`.
- **Possible Side Effects:** Minor TanStack Start API deprecation warnings may change.
- **Testing:** `npx tsc --noEmit`, `npm run build`, and smoke test all public, member, and staff routes.
- **Rollback:** Restore `package.json` and `package-lock.json` from git and run `npm ci`.

### UC-006: Harden Database Restore Endpoint
- **Exact Files:** `server/src/routes/backup.routes.js` (line 283–329), `server/src/services/backup.service.js` (`restoreDatabaseBackup`, line 328)
- **Root Cause:** `POST /api/backup/restore` accepts arbitrary `req.body.sql` executed with `multipleStatements: true` and permits `society_admin` in addition to `super_admin`.
- **Required Correction:** Restrict `POST /api/backup/restore` strictly to `roles.includes('super_admin')` and remove arbitrary raw `sql` execution (allow restoring only validated server-side backup filenames via `getBackupPath(filename)`).
- **Possible Side Effects:** Admins can no longer paste arbitrary SQL into the restore UI; they must upload/select a valid backup file.
- **Testing:** Attempt restore as `society_admin` (expect `403`) and with raw `sql` payload (expect `400`).
- **Rollback:** Revert `backup.routes.js` and `backup.service.js`.

---

## P1 – High-Priority Defects

### UC-003: Switch Live Host from `vite dev` to Production Build
- **Exact Files:** `START-UNITY-CREDIT-PROD.bat` (already created) vs running process on host port `8080`
- **Root Cause:** Live `https://unitycredit.in/` is still running the old `vite dev` process.
- **Required Correction:** Stop only the port `8080` and `4000` UnityCredit windows on the Windows host and start `START-UNITY-CREDIT-PROD.bat`.
- **Testing:** `curl -s https://unitycredit.in/` must not contain `data-tsd-source` and must reference `/assets/*.js`.
- **Rollback:** Run `START-UNITY-CREDIT.bat`.

### UC-004: Add HTTP Security Headers
- **Exact Files:** `server/src/index.js`, `src/server.ts`
- **Root Cause:** No `helmet` on Express (`x-powered-by: Express` exposed) and no `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, or `CSP` on Nitro SSR responses.
- **Required Correction:** Install `helmet` in `server/` (`app.use(helmet())`) and set `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin` on `src/server.ts` responses.
- **Possible Side Effects:** Overly strict CSP can block inline scripts/print windows (`print.ts`, `export.ts`); test print/PDF dialogs after adding CSP.
- **Testing:** `curl -sI` on `https://unitycredit.in/` and `https://api.unitycredit.in/api/health`, plus test Share Certificate print & PDF export.
- **Rollback:** Revert `server/src/index.js` and `src/server.ts`.

### UC-005: Add Rate Limiting & Prevent Account Enumeration
- **Exact Files:** `server/src/routes/auth.routes.js`, `server/src/routes/member-auth.routes.js`
- **Root Cause:** No IP rate limiting on `/login` or `/forgot-password`, and `/member-auth/forgot-password` returns `404` when mobile+member_number don't match.
- **Required Correction:** Install `express-rate-limit` in `server/` (e.g., 10–15 requests / 15 min per IP on `/login` and `/forgot-password`) and return a uniform `200` message on `/forgot-password` regardless of match.
- **Testing:** Send repeated invalid logins (expect `429`) and test `/forgot-password` with invalid pair (expect generic `200`).
- **Rollback:** Revert auth route files.

### UC-007: Mitigate `localStorage` JWT Exposure & Add Token Revocation
- **Exact Files:** `src/lib/api.ts`, `src/lib/member-api.ts`, `server/src/lib/auth.js`, `server/src/lib/member-auth.js`
- **Root Cause:** JWTs remain valid for 12h even after logout or password change.
- **Required Correction:** Add `password_changed_at` / `token_version` validation in `requireAuth` and `requireMemberAuth` (comparing `payload.iat` against `password_changed_at`), and consider migrating to `HttpOnly; Secure; SameSite=Lax` cookies.
- **Testing:** Log in, change password, and verify the old token returns `401`.
- **Rollback:** Revert auth middleware changes.

### UC-008: Update High-Severity Dependencies
- **Exact Files:** `package.json`, `server/package.json`
- **Required Correction:** Update `vite`, `zod`, `body-parser` (via `express`), and lockfile transitive packages, then verify `tsc --noEmit` and `npm run build`.

---

## P2 – Performance, SEO & Accessibility

- **UC-009 (`server/src/lib/http.js`):** In `errorHandler`, mask `err.message` with `'Unexpected server error'` when `status >= 500` in production.
- **UC-010 (`server/src/routes/member-portal.routes.js`):** Replace inline `photo_data_url` base64 in `GET /api/member/me` with an authenticated `GET /api/member/photo` binary route.
- **UC-011 (`server/src/routes/reports.routes.js`):** Replace `SELECT da.*` / `la.*` in `POST /reports/deposits` and `/loans` with explicit column lists and SQL `SUM`/`GROUP BY`.
- **UC-012 (`vite.config.ts` / Cloudflare Cache Rules):** Add long-lived `Cache-Control` for `/assets/**` and `/ads/*.webp` at the static file server or Cloudflare edge.
- **UC-013 (`public/sitemap.xml`, `src/routes/*.tsx`):** Add `public/sitemap.xml` listing public URLs (`/`, `/auth`, `/member/login`, `/contact`, `/privacy-policy`) and `<link rel="canonical">`.
- **UC-014 (`auth.tsx`, `member/forgot-password.tsx`, `reset-password.tsx`, `loans.overdue.tsx`):** Add a semantic `<h1>` heading to each route.

---

## P3 – Code Quality & Maintainability

- **UC-015 (`.prettierrc`, `src/`):** Add `"endOfLine": "auto"` in `.prettierrc` and replace the 28 `any` types in `src/` with proper TypeScript types.
- **UC-016 (`src/lib/export.ts`):** Add popup-blocker detection/fallback toast in `exportToPdf`.
- **UC-017 (`src/integrations/*`, `package.json`):** Remove legacy Supabase/Lovable files and uninstall `framer-motion`, `@supabase/supabase-js`, `@lovable.dev/cloud-auth-js`.
- **UC-018 (Windows Host):** Run backend and `.output/server/index.mjs` under PM2 or NSSM Windows Services for automatic crash/reboot recovery.
