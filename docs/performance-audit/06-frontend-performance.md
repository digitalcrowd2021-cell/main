# 06 — Frontend Performance Audit

## 1. Production Build Asset Measurements (`.output/public/assets`)

Measured directly from the production Vite build (`npm run build`):
- **Total asset directory size:** **3.05 MB**
- **Largest client chunks:**
  - `index-D4SKro9Q.js`: **461.8 KB** (main client runtime / router / React / TanStack / UI primitives)
  - `vendor-jspdf-CztDfE48.js`: **391.9 KB**
  - `vendor-recharts-czJt-BIi.js`: **377.0 KB**
  - `vendor-html2canvas-B0B6ouS-.js`: **194.8 KB**
  - `index.es-BlhqCbpQ.js`: **147.9 KB**
  - `styles-B_SECWo9.css`: **139.7 KB**
  - `jsQR-DPIlyH9H.js`: **127.2 KB**
  - `fund-transfer-D3xhyLVM.js` (Member): **64.5 KB**
  - `matchContext-BdFOBGzm.js`: **58.2 KB**
  - `types-Lf67-hYm.js`: **55.2 KB**
  - `loans._id-Cqgn1dEL.js`: **54.2 KB**
  - `app-shell-B0LIp6iu.js`: **53.0 KB**
  - `login-D-IOXTbR.js`: **48.8 KB**
  - `ca-audit-CwbzWS62.js`: **48.0 KB**
  - `fund-transfers--137KdHk.js`: **42.2 KB**

*Note: `vite.config.ts:43-48` already splits `jspdf`, `html2canvas`, and `recharts` into manual vendor chunks, and TanStack Start performs route-based code splitting.*

---

## 2. Verified Frontend Findings

### Finding `PERF-FE-01` — High: Eager Imports of `recharts`, `jsQR`, and `export.ts` (`jspdf` + `html2canvas`)
- **Affected Roles:** All internal roles (especially Dashboard, Reports, CA Audit, Accounting)
- **Source Locations:**
  - `src/routes/_authenticated/dashboard.tsx:5-17` (synchronously imports `recharts` `377 KB` and `QrScannerDialog` → `jsQR` `127.2 KB`)
  - `src/lib/export.ts` imported synchronously in 18+ admin routes (`accounting.*`, `ca-audit.tsx`, `members.index.tsx`, `loans.index.tsx`, `savings.index.tsx`, `deposits.*`, `expenses.tsx`, `fund-transfers.tsx`, `reports.*`, `shares.*`, `audit.tsx`)
- **Root Cause:** Although `jspdf` (`391.9 KB`) and `html2canvas` (`194.8 KB`) are in separate vendor chunks, any route importing `downloadTablePdf` or `exportToPdf` from `@/lib/export` triggers loading those heavy PDF chunks even when the user never clicks Export/Download PDF. Similarly, `dashboard.tsx` loads `recharts` and `QrScannerDialog` (`jsQR`) on initial dashboard render.
- **Recommended Solution:**
  1. Lazy-import `jspdf` and `html2canvas` **inside** `exportToPdf` / `downloadTablePdf` (`const { jsPDF } = await import("jspdf")`) when the user clicks Download/Export.
  2. Lazy-load `<QrScannerDialog />` (`React.lazy`) and defer chart rendering (`React.lazy`) on `dashboard.tsx` so KPI cards paint first.
- **Estimated Improvement:** Removes ~586 KB (PDF/canvas) + ~127 KB (`jsQR`) from initial route navigation payloads; improves LCP and INP.
- **Implementation Risk:** Low.
- **Required Regression Tests:** Dashboard QR scan modal, CSV/PDF export across Accounting, CA Audit, Loans, Savings, and Members.

### Finding `PERF-FE-02` — High: Double-Hop `useServerFn` Proxy Architecture (`115` Functions)
- **Affected Roles:** All 8 internal roles
- **Source Locations:** `src/lib/*.functions.ts` (115 `createServerFn` exports) and `src/routes/_authenticated/*.tsx`
- **Root Cause:** Almost all admin pages call `useServerFn(...)` instead of `api.get`/`api.post` directly. Even when running purely client-side (`ssr: false` in `_authenticated/route.tsx:6`), `useServerFn` sends requests to Nitro (`:8080/_serverFn/...`) which then runs `requireApiAuth` and forwards HTTP to Express (`:4000/api/...`).
- **Recommended Solution:** Migrate read/search/mutation calls in `_authenticated/*` to call `api.post`/`api.get` directly against `/api/*` (matching `dashboard.tsx:51-52` and `use-session.ts:13-14`, which already bypass `useServerFn` on `window !== "undefined"`).
- **Estimated Improvement:** Eliminates 1 full SSR network hop + Zod re-validation + payload serialization per API call (~20–80 ms local, higher under concurrency).
- **Implementation Risk:** Medium (must preserve bearer token + 401 refresh behavior in `api.ts`).

### Finding `PERF-FE-03` — Medium: Core Web Vitals & Font / Image / Hydration Notes
- **Font & CSS:** `styles-B_SECWo9.css` is `139.7 KB` (single stylesheet). Logo `/Cslogo.webp` is `width=28 height=28` with `decoding="async"` (`app-shell.tsx:180-186`).
- **Core Web Vitals (Estimated / Unmeasured Live):** LCP on `/dashboard` is delayed by the auth waterfall (`refresh` → `session` → `dashboard`) plus `recharts` hydration. Live CWV (`LCP`, `INP`, `CLS`) could not be measured because the production server was unreachable during the audit.
