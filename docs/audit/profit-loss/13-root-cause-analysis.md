# 13. Root Cause Analysis

## Summary of Root Causes

### RC-1 (Critical): No `2410` → `4000` Interest Recognition Lifecycle
- **Why it happens:** `disburseLoan()` (`server/src/services/loans.js:940-946`) credits upfront interest to `2410 – Unearned Loan Interest` (liability). However, **no function anywhere in `server/src/`** posts `Dr 2410 / Cr 4000` when time elapses, when instalments are paid, or when a loan closes (`recordLoanRepayment()` lines `611-618`).
- **Proof in DB:** `LA/000001` (`₹49.32`), `LA/000002` (`₹1,917.81`), and `LA/000003` (`₹789.04`) are all `status = 'closed'`, yet `2410 = ₹2,756.17` and `4000 = ₹0.00`.

### RC-2 (High): Misleading UI Card Copy for `2410`
- **Why it happens:** `ca-audit.tsx:292` labels `eligibleUnearnedInterest` (`₹2,756.17`) as `"Estimated interest excluded from profit"`. That figure is actually the time-elapsed portion of **cash upfront interest already collected**, not an uncollected estimate.

### RC-3 (High): `societies.financial_year_start` Set to `2026-09-21`
- **Why it happens:** `societies.financial_year_start = '2026-09-21'` causes `src/lib/fy.ts` (`financialYearFor`) to compute `2026-09-21` to `2027-09-20`, conflicting with the standard `1 April – 31 March` financial year used in other reports/environments.

### RC-4 (High): Two Different Datasets/Reports Compared (`₹200` Profit vs `₹4,500` Loss)
- **Why it happens:** The `1 Apr 2026 – 31 Mar 2027` report (`Membership Fee ₹5,500`, `Registration Challans ₹10,000`, `Net Loss ₹4,500`) does not match `cooperative_society` on `localhost:3306` (`2` members, `₹200` fees, `0` expenses, no `5101` head). It belongs to a different database/environment or manual schedule.

### RC-5 (Medium): Incomplete P&L Exports & Missing `5101` Head
- **Why it happens:** `ca-audit.tsx:229-278` exports only line items without Total Income, Total Expenses, Net Profit, or `2410` disclosures; and `account_heads` lacks `5101 – Registration Challans / Fees`.
