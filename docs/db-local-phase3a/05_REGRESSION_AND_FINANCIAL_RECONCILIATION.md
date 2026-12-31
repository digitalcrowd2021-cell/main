# 05 — Regression Tests & Complete Financial Reconciliation

## Complete Financial Reconciliation (`cooperative_society`, Read-Only Consistent Snapshot)
| Metric | Value | Status |
|---|---:|---|
| Members | 70 | ✅ |
| Savings Accounts / Transactions | 70 / 147 | ✅ |
| Deposit Accounts (RD/FD) | 1 | ✅ |
| Share Accounts | 70 | ✅ |
| Loan Applications / Disbursements / Repayments / Schedules | 11 / 11 / 19 / 411 | ✅ |
| Journal Entries / Lines | 310 / 631 | ✅ |
| Total Debit / Total Credit | ₹6,11,561.00 / ₹6,11,561.00 | ✅ |
| **Debit − Credit Difference** | **₹0.00** | ✅ EXACT ZERO |
| Unbalanced / Empty Journal Entries | 0 / 0 | ✅ |
| Savings Balance vs GL `2000` | ₹1,41,900.00 vs ₹1,41,900.00 | ✅ EXACT MATCH |
| Deposit Balance vs GL `2200` (Recurring Deposits) | ₹80,000.00 vs ₹80,000.00 | ✅ EXACT MATCH |
| Loan Principal Outstanding vs GL `1200` | ₹2,30,290.00 vs ₹2,30,290.00 | ✅ EXACT MATCH |
| GL `2410` (Unearned Loan Interest) | ₹11,704.91 | ✅ Recorded |
| GL `3000` (Share Capital) | ₹66,900.00 | ✅ Recorded |
| GL `4200` (Membership Fee) | ₹7,000.00 (`70 × ₹100.00`) | ✅ EXACT MATCH |
| GL `5101 + 5102` (Expenses) | ₹10,000.00 + ₹236.00 = ₹10,236.00 | ✅ EXACT MATCH |
| Duplicate Refs (member/txn/receipt/voucher/repay/loan) | `0 / 0 / 0 / 0 / 0 / 0` | ✅ |

## Automated Regression Test Results (Isolated Databases — Zero Prod Writes)
| Test Suite | Result | Details |
|---|---|---|
| `server/tests/ucs.test.mjs` | ✅ **9 / 9 PASS** | Isolated `ucs_isolated_test` (dropped) |
| `server/tests/system-audit.test.mjs` | ✅ **7 / 7 PASS** | Isolated `cooperative_society_phase3a_regtest` (dropped) |
| `server/startup.test.js` | ✅ **PASS** | Idempotent 20-migration double-run verified |
| `server/membership-pdf.test.js` | ✅ **4 / 4 PASS** | png, jpeg, webp, null photo rendering |
| `server/id-card-print.test.js` | ⚠️ **3 / 4 PASS (1 pre-existing fail)** | `bulk fronts preserve the logo, photograph and signature` expected 3 images, got 4 (pre-existing template/test mismatch; unrelated to DB/Phase 3 changes) |
