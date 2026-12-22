# 07. Income and Expense Audit

**Severity:** High (External report discrepancy + missing `5101` head)  
**Affected Source Files:** `server/src/services/membership-fees.js`, `server/src/services/shares.js`, `server/src/routes/expenses.routes.js`, `server/src/routes/ca-audit.routes.js`  
**Affected Database Tables:** `membership_fees`, `share_accounts`, `share_transactions`, `expenses`, `journal_entries`, `journal_lines`

---

## 1. Income Audit (`cooperative_society`)

- **Membership Fees (`4200`):** `2` paid records (`₹100.00 × 2 = ₹200.00`) posted via `JV/000001` (`2026-12-18`) and `JV/000006` (`2026-12-19`). Matches GL `4200` (`₹200.00 Cr`) exactly.
- **Share Capital (`3000`):** `2` share accounts totaling `₹1,800.00` (`STX/000001`, `STX/000002`) properly classified under Equity `3000`, **not** included in P&L income.
- **Loan Interest (`4000`):** `₹0.00` (see Report 03 & 05 regarding `₹2,756.17` stuck in `2410`).
- **Audit Fee Income (`4210`), Fees & Charges (`4100`), Penalty (`4300`):** `₹0.00`.

## 2. Expense Audit (`cooperative_society`)

- **`expenses` table:** `0` rows.
- **`journal_lines` for all `5xxx` accounts:** `0` rows (`₹0.00` total expenses).
- **Reconciliation of the External `₹10,000` Registration Challan / `₹5,500` Membership Fee Report (`1 Apr 2026 – 31 Mar 2027`):**
  - That report (`Membership Fee ₹5,500.00`, `Registration Challans / Fees ₹10,000.00`, `Net Loss ₹4,500.00`) **does not exist in the local `cooperative_society` database**, which contains only `2` members (`₹200.00` membership fees) and `0` expenses, and does not have account `5101` in `account_heads`.
  - It reflects a separate dataset/environment (e.g., production DB with 55 members × ₹100 = ₹5,500 and a ₹10,000 registration challan) or an external/manual accounting sheet.
