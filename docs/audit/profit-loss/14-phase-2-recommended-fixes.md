# 14. Phase 2 Recommended Fixes (Awaiting Approval)

> **Note:** Per Phase 1 rules, **no fixes have been applied**. Proceed only after explicit user/CA approval.

---

## Priority 1 — Critical

1. **Implement `2410` → `4000` Upfront Interest Recognition:**
   - **On Loan Closure (`recordLoanRepayment` in `server/src/services/loans.js`):** When a loan with `interest_destination_code = '2410'` transitions to `closed`, calculate `unrecognized = total_upfront_2410 - already_recognized_to_4000` and post an idempotent journal entry: `Dr 2410 – Unearned Loan Interest` / `Cr 4000 – Interest Income on Loans`.
   - **Periodic Accrual (Optional / Monthly Job):** For active multi-month upfront loans, post pro-rata monthly `Dr 2410 / Cr 4000` entries capped at remaining `2410` balance per loan.
   - **Historical Backfill Migration (One-Time, Idempotent):** Post recognition journals for the 3 already-closed loans (`LA/000001` `₹49.32`, `LA/000002` `₹1,917.81`, `LA/000003` `₹789.04` = `₹2,756.17`), moving `4000` from `₹0.00` to `₹2,756.17` and `2410` from `₹2,756.17` to `₹0.00`.
   - **Verification:** Re-run `/api/ca-audit/profit-loss` and Trial Balance; verify `4000 = ₹2,756.17`, `2410 = ₹0.00`, Net Profit = `₹2,956.17`, Balance Sheet difference = `₹0.00`.

## Priority 2 — High

2. **Fix Misleading `2410` Dashboard Card Label (`src/routes/_authenticated/ca-audit.tsx`):**
   - Rename *"Estimated interest excluded from profit"* to *"Upfront Interest Collected (Pending Recognition in 2410)"*, showing `periodLedgerBalance` (`2410` liability) and `eligibleUnearnedInterest` (earned-by-time pending transfer to `4000`).
3. **Standardize Financial Year (`societies.financial_year_start` & `src/lib/fy.ts`):**
   - Set `financial_year_start` to `'2026-04-01'` (or `NULL` so `src/lib/fy.ts` defaults to `1 April – 31 March`) if approved by the Society/CA, keeping `registration_date = '2026-09-17'` untouched.
   - Parse `YYYY-MM-DD` strings in `src/lib/fy.ts` without UTC-to-local shift risk.

## Priority 3 — Medium

4. **Seed Account `5101 – Registration Challans / Fees` (`expense`):**
   - Add `5101` in `migrate-ca-upgrade.js` (`ensureAccountHead`) if statutory registration challans should be separated from `5100 – Operating Expenses`.
5. **Enhance P&L CSV / PDF / Print Exports (`src/routes/_authenticated/ca-audit.tsx`):**
   - Append `Total Income`, `Total Expenses`, `Net Profit / (Loss)` (`isTotal: true`), and `2410 Unearned Interest` disclosure rows to CSV, PDF, and Print exports.
6. **Reconcile External `1 Apr 2026 – 31 Mar 2027` Report:**
   - If the `₹5,500` / `₹10,000` / `-₹4,500` report came from the live production server, run the same read-only `audit-db.mjs` script against that DB before Phase 2 backfill.
