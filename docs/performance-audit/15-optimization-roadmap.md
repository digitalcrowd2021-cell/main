# 15 — Prioritized Optimization Roadmap

*Ordered by impact-to-risk ratio. **Do not implement without user approval.***

## Phase 1 — Quick Wins (1–2 Days, Lowest Risk, Largest Perceived Speedup)

1. **Remove Base64 Photos & Heavy Subqueries from `MemberPicker` / `members/list` (`PERF-API-01`)**
   - Add `include_photos: false` / `compact: true` for `MemberPicker` and table listings; serve member photos via cacheable image endpoints.
   - **Est. Improvement:** 60–85% faster member search & picker interactions across all 6 financial modules.
2. **Eliminate Duplicate Post-Login `/auth/session` Fetch (`PERF-AUTH-01`)**
   - Seed `queryClient.setQueryData(["session"], ...)` in `src/routes/auth.tsx` from `signIn()` response (instead of `removeQueries`).
   - **Est. Improvement:** 300–600 ms faster login → dashboard transition.
3. **Lazy-Load `jspdf`, `html2canvas`, `recharts`, and `QrScannerDialog` (`PERF-FE-01`)**
   - Dynamic `import("jspdf")` / `import("html2canvas")` inside `src/lib/export.ts`; `React.lazy` for `recharts` & `QrScannerDialog` in `dashboard.tsx`.
   - **Est. Improvement:** Removes ~713 KB of deferred JS from initial dashboard/route loads.
4. **Verify & Enforce Production Startup on `UNITY SERVER PC` (`PERF-INFRA-01`)**
   - Fix/retire `UNITY-CREDIT-STARTUP.bat` (which runs `npm run dev`) and confirm PM2 / `START-UNITY-CREDIT-PROD.bat` runs `node .output/server/index.mjs`.

## Phase 2 — Core Architecture & Database Tuning (3–5 Days, Medium Risk)

5. **Combine Reload Bootstrap (`/auth/refresh` + Session) (`PERF-AUTH-01`)**
   - Return lightweight user/roles/permissions/society on `/auth/refresh` (or add `/auth/bootstrap`) to cut page-reload auth from 2 sequential requests to 1.
6. **Short-TTL In-Memory Session & Access Cache in `requireAuth` (`PERF-AUTH-02`)**
   - Cache active `(userId, familyId)` session + user + roles for 10–15s with explicit invalidation on `/logout`, `/change-password`, and `rbac` changes.
7. **Migrate High-Traffic `useServerFn` Calls to Direct `api.*` (`PERF-ARCH-01`, `PERF-FE-02`)**
   - Start with `GlobalSearch`, `MemberPicker`, `members.index`, `savings.index`, `loans.index`, `deposits.index`, and `accounting.*`.
8. **Add Missing Composite MySQL Indexes & Paginate Reports (`PERF-DB-01..07`, `PERF-API-02`)**
   - Indexes: `refresh_tokens(family_id, subject_type, subject_id, revoked_at, expires_at)`, `journal_entries(society_id, entry_date)`, `loan_disbursements(society_id, status, application_id)`, `loan_schedules(due_date, status, application_id)`, `audit_logs(society_id, created_at)`.
   - Paginate `POST /api/savings/list` and move `reports/deposits` + `reports/loans` totals to SQL `SUM`/`GROUP BY`.

## Phase 3 — Infrastructure & Polish (1–2 Days)

9. **Async File I/O in `backup.service.js` (`PERF-INFRA-02`)** — replace `fs.writeFileSync` with `fs.promises.writeFile`.
10. **Cloudflare Cache Rules & Live Baseline Capture (`PERF-NET-02`)** — verify edge caching for `/assets/*` (strictly excluding `/api/*`) and capture P50/P95 & Core Web Vitals on `UNITY SERVER PC`.
