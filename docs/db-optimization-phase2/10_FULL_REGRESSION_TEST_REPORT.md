# 10 — Full Regression Test Report

**Environment:** Isolated databases (`ucs_isolated_test`, `cooperative_society_phase2_test`) — production untouched.

## Automated Suites Executed
### 1. `server/tests/ucs.test.mjs` — **9 / 9 PASSED** (5.49s)
- ✅ Idempotent 6-table UCS migration (disabled by default)
- ✅ Score clamping and 3-period 90-day split (no leave rollover)
- ✅ Working day / holiday exclusion, same-day dedup, 10-leave allowance
- ✅ Idempotent enrolment & disabled feature flag blocks assessment
- ✅ Initial 90-day assessment, EMI penalty deduplication, paid-EMI safety
- ✅ Confirmed loan default (-1000 clamped to -100) + duplicate prevention
- ✅ Manual adjustment, eligibility decision, generic notification & revocation
- ✅ Manual UCS score generation (before/after 90d provisional) preserves schedule & prevents duplicates
- ✅ Early eligibility approval across 1, 10, 30, 60, 90 day accounts

### 2. `server/tests/system-audit.test.mjs` (against `cooperative_society_phase2_test`) — **7 / 7 PASSED** (2.86s)
- ✅ All journal entries balanced (`SUM(debit) == SUM(credit)`)
- ✅ No duplicate transaction, voucher, or loan receipt numbers
- ✅ Member-level savings reconciliation and GL `2000` reconciliation across date ranges
- ✅ CA & Statutory Audit Trial Balance and Balance Sheet reconcile
- ✅ Loan schedule math (flat & reducing, daily/weekly/monthly, ceiling EMI rounding)
- ✅ Security & RBAC enforcement (401 unauthenticated, 403 non-super-admin on UCS)
- ✅ Website enquiry SMTP mailer delivers & rejects spam/failures

### 3. Isolated Data-Equivalence Checks (20-run hashes)
- ✅ Trial Balance (`Q12`), Liquid Balance (`Q13`), Member Lists, Savings/Loan Reports: **identical SHA-256 hashes**
- ✅ N+1 loan batching vs loop: **100% byte-identical JSON**
- ✅ Non-sargable rewrites (`authEmail`, `fundTransferDate`, `savingsLatestBalance`): **identical hashes**
- ✅ Duplicate/redundant index drops: `CHECK TABLE = OK` across all 3 tables

## Not Executed (Out of Scope / Require Live Browser or Credentials)
- Live UI/UX click-through (frontend code untouched)
- Live FCM push / SMS delivery (deliberately disabled to prevent real notifications)
- Production write-endpoint smoke tests (blocked until Phase 2 approval)
