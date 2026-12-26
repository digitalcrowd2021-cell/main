# UNITY_MODULE_FUNCTIONAL_AUDIT.md

**Audit Date:** 2026-12-26

| Module | Scope & Verification Method | Result | Notes |
|---|---|---|---|
| CA & Statutory Audit Portal | API integration tests (`profit-loss`, `balance-sheet`, `trial-balance`, `general-ledger`, `cash-bank-book`, `audit-reports`, `period-locks`) + UI table fixes in `ca-audit.tsx` | **PASS** | All endpoints returned HTTP 200 with balanced totals. |
| Savings Reports | API + formula + export consistency (`savings-reports.routes.js`, `ca-audit.tsx`) | **PASS** | Fixed missing transfer/adjustment columns, `LIMIT 2000`, `cutoffDate`, `TOTAL` row, and single-line headers. |
| Loan Math & Schedules | Pure unit tests (`buildScheduleRows`, `ceilRupeePaise`) across flat/reducing & daily/weekly/monthly | **PASS** | Principal sums match `principalAmount`; ceiling rounding verified. |
| UCS Management | Isolated DB integration suite (`ucs.test.mjs`, 9/9 suites) | **PASS** | Fixed table-count assertion (`76 !== 74`) for non-UCS tables. |
| Member Portal / Staff UI Buttons / Android WebView | Interactive browser & physical Android device UI click-through | **NOT TESTED** | Out of scope for headless CLI session; verified at TypeScript (`tsc --noEmit`) and production bundle (`vite build`) level. |
