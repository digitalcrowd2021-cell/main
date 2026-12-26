# UNITY_FINANCIAL_ACCURACY_AUDIT.md

**Audit Date:** 2026-12-26  
**Database:** `cooperative_society` (Read-only SQL & API verification; zero records modified)

## 1. Journal Entry & Trial Balance Verification
- **Unbalanced Journal Entries**: `0` out of `45` entries (`SUM(debit) == SUM(credit)` on every entry) — **PASS**.
- **Duplicate Numbers**: `0` duplicate `savings_transactions.txn_number`, `0` duplicate `journal_entries.voucher_number`, `0` duplicate `loan_repayments.receipt_number` — **PASS**.
- **Trial Balance (`2026-04-01` to `2027-03-31`)**:
  - `period_debit`: `₹1,20,19,204.72` | `period_credit`: `₹1,20,19,204.72` (**Balanced**) — **PASS**.
  - `closing_debit`: `₹1,11,00,066.40` | `closing_credit`: `₹1,11,00,066.40` (**Balanced**) — **PASS**.

## 2. Balance Sheet & Profit & Loss (`2026-04-01` to `2027-03-31`, As Of `2027-03-31`)
- **Profit & Loss**:
  - `4000` Interest Income on Loans: `₹7,379.19`
  - `4200` Membership Fee: `₹200.00`
  - Total Income: `₹7,579.19` | Total Expenses: `₹0.00` | Net Profit: `₹7,579.19`
  - `2410` Unearned Loan Interest (Liability): `₹1,150.68`
- **Balance Sheet**:
  - Assets: `1000` Cash `₹1,10,89,366.40`, `1010` Bank `₹10,000.00`, `1200` Loans to Members `-₹49,858.42` (see Section 3), `1530` Office Equipment `₹700.00` → Total Assets `₹1,10,50,207.98`.
  - Liabilities: `2000` Savings `₹10,19,678.11`, `2100` Fixed Deposits `₹1,00,20,000.00`, `2410` Unearned Interest `₹1,150.68` → Total Liabilities `₹1,10,40,828.79`.
  - Equity: `3000` Share Capital `₹1,800.00`, Current Period Net Profit `₹7,579.19` → Total Equity `₹9,379.19`.
  - Difference: `₹0.00` (`isBalanced: true`) — **PASS**.

## 3. Savings Subledger & Member-Level Reconciliation
- **Combined GL `2000` vs `savings_accounts`**: `₹10,19,678.11` vs `₹10,19,678.11` (`reconciliationVariance: 0`) — **PASS**.
- **Member-Level Formula Verified** (`Opening + Deposits - Withdrawals + Transfer In - Transfer Out + Interest + Credit Adj. - Debit Adj. == Closing == Recorded balance_after`):
  - `2026-04-01`..`2027-03-31`: `SB-01000001` (`₹0.00 + ₹10,20,678.11 - ₹54,189.00 = ₹9,66,489.11`), `SB-01000002` (`₹0.00 + ₹1,000.00 + ₹54,189.00 - ₹2,000.00 = ₹53,189.00`), `memberMismatchCount = 0` — **PASS**.
  - `2026-12-25`..`2026-12-25`: `SB-01000001` (`₹10,18,478.11` → `₹10,18,478.11`), `SB-01000002` (`₹3,200.00 - ₹1,000.00 = ₹2,200.00`), `memberMismatchCount = 0` — **PASS**.
  - `2026-12-26`..`2026-12-26`: `SB-01000001` (`₹10,18,478.11 - ₹51,989.00 = ₹9,66,489.11`), `SB-01000002` (`₹2,200.00 - ₹1,000.00 + ₹51,989.00 = ₹53,189.00`), `memberMismatchCount = 0` — **PASS**.

## 4. Loan Portfolio & Historical Over-Repayment Observation
- Total disbursed across 10 loans (`LA/000001`..`LA/000010`): `₹4,25,000.00`.
- `LA/000009` (`₹50,000.00` disbursed) has 2 historical repayments (`₹50,301.00` + `₹50,000.00` = `₹1,00,301.00`), creating the `-₹49,858.42` net credit balance in GL `1200`. Current `recordLoanRepayment()` rejects payments exceeding remaining outstanding and enforces `idempotency_key`. Historical records were preserved untouched per audit safety rules.
- `loan_schedules.outstanding` stores remaining principal after each installment (not installment unpaid amount); active queries (`ca-audit.routes.js:386`, `loans.routes.js:1315`) correctly aggregate `SUM(total_due - paid_amount)`.
