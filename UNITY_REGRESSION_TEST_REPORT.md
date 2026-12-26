# UNITY_REGRESSION_TEST_REPORT.md

**Audit Date:** 2026-12-26  
**Command:** `npm --prefix server run test:audit` (`node --test tests/ucs.test.mjs tests/system-audit.test.mjs`)

## 1. `server/tests/system-audit.test.mjs` (6/6 Passed)
1. `All journal entries are balanced (SUM(debit) == SUM(credit))` — **PASS**.
2. `No duplicate transaction, voucher, or loan receipt numbers` — **PASS**.
3. `Member-level savings reconciliation and GL 2000 reconciliation across date ranges` (`2026-04-01..2027-03-31`, `2026-12-25..2026-12-25`, `2026-12-26..2026-12-26`) — **PASS**.
4. `CA & Statutory Audit Trial Balance and Balance Sheet reconcile` — **PASS**.
5. `Loan schedule math (flat & reducing, daily/weekly/monthly, ceiling EMI rounding)` — **PASS**.
6. `Security & RBAC enforcement (401 unauthenticated, 403 non-super-admin on UCS)` — **PASS**.

## 2. `server/tests/ucs.test.mjs` (9/9 Isolated DB Suites Passed on `ucs_isolated_test`)
1. Idempotent 6-table UCS migration and disabled-by-default settings — **PASS**.
2. Score clamping and 3-period 90-day split — **PASS**.
3. Working day / holiday exclusion, same-day dedup, and 10-leave allowance — **PASS**.
4. Idempotent enrolment & disabled feature flag — **PASS**.
5. Initial 90-day assessment, EMI penalty deduplication, and paid-EMI safety — **PASS**.
6. Confirmed loan default (-1000 clamped to -100) + duplicate default prevention — **PASS**.
7. Manual adjustment, eligibility decision, generic notification & revocation — **PASS**.
8. Manual UCS score generation (before 90d provisional & after 90d) — **PASS**.
9. Early eligibility approval across 1, 10, 30, 60, 90 day accounts — **PASS**.
