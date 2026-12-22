# 10. Profit & Loss Calculation Audit

**Severity:** Medium (Formula sound, `2410` recognition missing, UI label misleading)  
**Affected Source Files:** `server/src/routes/ca-audit.routes.js` (`/profit-loss`), `src/routes/_authenticated/ca-audit.tsx`  
**Affected Database Tables:** `account_heads`, `journal_entries`, `journal_lines`, `loan_disbursements`

---

## Formula Verification

`server/src/routes/ca-audit.routes.js:120-143` implements:
- **Income:** `Posted Income Credits - Posted Income Debits` (`account_type === 'income'`, `credit - debit`) — **Verified Correct**.
- **Expenses:** `Posted Expense Debits - Posted Expense Credits` (`account_type === 'expense'`, `debit - credit`) — **Verified Correct**.
- **Net Profit / (Loss):** `totalIncome - totalExpenses` — **Verified Correct**.

## Exclusion Checks

| Non-P&L Item | Excluded from P&L? | Evidence |
|---|---|---|
| Loan Principal (`1200`) | **Yes** | `account_type = 'asset'` |
| Savings / FD / RD / DD Principal (`2000`–`2300`) | **Yes** | `account_type = 'liability'` |
| Share Capital (`3000`) | **Yes** | `account_type = 'equity'` |
| Contra Transfers (`1000` ↔ `1010`) | **Yes** | Both `asset` |
| Unearned Loan Interest (`2410`) | **Yes** | `account_type = 'liability'` |
| Estimated Future Schedule Interest | **Yes** | `loan_schedules` never enters `journal_lines` |
| Draft / Failed / Pending Disbursements | **Yes** | Only `status = 'completed'` posts journals |
| Reversal Journal Entries | **Yes** | Both original & reversal (`is_reversal = 1`) net out by `entry_date` |

## Defect Identified

- **UI Card Mislabeling (`ca-audit.tsx:292`):**  
  `totals.eligibleUnearnedInterest` (`₹2,756.17`) is displayed as **"Estimated interest excluded from profit"** (`2410 closing liability ₹2,756.17`). In reality, `₹2,756.17` is **cash upfront interest already collected** on 3 loans that are now `closed`, waiting for a `Dr 2410 / Cr 4000` recognition entry.
