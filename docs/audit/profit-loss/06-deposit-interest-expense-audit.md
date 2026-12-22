# 06. Deposit Interest Expense Audit

**Severity:** Low  
**Affected Source Files:** `server/src/services/deposits.js`, `server/src/services/savings.js`  
**Affected Database Tables:** `deposit_accounts`, `deposit_transactions`, `savings_accounts`, `journal_lines`

---

## Audit Verification

| Deposit Category | Sub-ledger Balance | GL Account | GL Balance | Interest Expense Posted (`5000`) | Variance |
|---|---:|---|---:|---:|---:|
| Savings Accounts (`2` accounts) | ₹21,666.00 | `2000` – Member Savings Deposits | ₹21,666.00 (Cr) | ₹0.00 | ₹0.00 |
| Fixed Deposits (`3` accounts) | ₹1,00,20,000.00 | `2100` – Fixed Deposits | ₹1,00,20,000.00 (Cr) | ₹0.00 | ₹0.00 |
| Recurring Deposits (`0` accounts) | ₹0.00 | `2200` – Recurring Deposits | ₹0.00 | ₹0.00 | ₹0.00 |
| Daily Deposits (`0` accounts) | ₹0.00 | `2300` – Daily Deposits | ₹0.00 | ₹0.00 | ₹0.00 |

- **Principal Classification:** All deposit principals are posted to liability accounts (`2000`–`2300`), never to Expense or Income.
- **Interest Posting Logic (`server/src/services/deposits.js:172-177`):** When `txn_type === 'interest'` is posted, it debits `5000 – Interest Expense on Deposits` and credits the respective deposit liability account (or payout account). Estimated future maturity interest (`maturity_amount - principal_amount`) is **not** recorded in P&L.
- **Gap Noted:** There is no automated periodic FD/Savings interest accrual job; interest is posted only when explicitly triggered (manual/maturity).
