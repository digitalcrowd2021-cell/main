# 04. Periodic Interest Audit

**Severity:** Low (No defects observed in current DB; code verified sound)  
**Affected Source Files:** `server/src/services/loans.js` (`recordLoanRepayment`, `computeRepaymentAllocation`), `server/src/services/loan-math.js` (`buildScheduleRows`)  
**Affected Database Tables:** `loan_applications`, `loan_schedules`, `loan_repayments`, `journal_entries`, `journal_lines`

---

## Findings

1. **Current Periodic Interest Loans in `cooperative_society`:** `0` periodic-interest loans have been disbursed to date (all 3 disbursed loans `LA/000001..03` used `upfront_only`).
2. **Code Verification (`disburseLoan` & `recordLoanRepayment`):**
   - `disburseLoan` (`server/src/services/loans.js:820`): `upfrontEnabled = collectionPolicy !== 'periodic' && Boolean(payload.upfront_interest_enabled)` ensures periodic-only loans **never** deduct upfront interest.
   - `buildScheduleRows` (`server/src/services/loan-math.js:221-346`): Separates `principal` and `interest` using BigInt paise `Actual/365` (or `Actual/360`).
   - `recordLoanRepayment` (`server/src/services/loans.js:569-572`):
     - Debits Cash/Bank (`1000`/`1010`) for total `amount`.
     - Credits `1200 – Loans to Members` for `principalTotal` (excluded from Income).
     - Credits `4000 – Interest Income on Loans` for `interestTotal` (recognized only upon actual repayment).
     - Credits `4300 – Penalty & Late Fee Income` for `penaltyInput`.
   - **Estimated Future Interest:** `loan_schedules` rows are never posted to `journal_entries`; only actual `loan_repayments` post to `4000`. Estimated future interest is properly excluded from P&L.
3. **Zero-Interest Loan Verification:** When `interest_rate = 0`, `buildScheduleRows` yields `interest = 0`, `computeUpfrontInterest` returns `upfrontInterest = 0`, and `recordLoanRepayment` posts `principalTotal` to `1200` only—zero P&L impact.
