# 02. Chart of Accounts Audit

**Severity:** Medium (Missing `5101`, `2410` recognition gap)  
**Affected Source Files:** `server/src/services/migrate-ca-upgrade.js`, `server/src/routes/accounting.routes.js`, `server/src/routes/ca-audit.routes.js`  
**Affected Database Tables:** `account_heads`, `journal_lines`, `journal_entries`

---

## Complete Chart of Accounts Verification (`cooperative_society`)

All `28` active account heads in `account_heads` were audited against `journal_lines` and `journal_entries` (entry date span: `2026-12-18` to `2026-12-21`):

| Code | Account Name | Type | Normal Bal | Opening | Total Debits | Total Credits | Closing Balance | Primary Sources |
|---|---|---|---|---:|---:|---:|---:|---|
| `1000` | Cash in Hand | Asset | Debit | ₹0.00 | ₹1,01,08,666.00 | ₹62,243.83 | **₹1,00,46,422.17 (Dr)** | Deposits, Savings, Shares, Membership, Loan Disb/Repay |
| `1010` | Bank Account | Asset | Debit | ₹0.00 | ₹0.00 | ₹0.00 | ₹0.00 | None posted |
| `1200` | Loans to Members | Asset | Debit | ₹0.00 | ₹65,000.00 | ₹65,000.00 | **₹0.00** | `LDB-000001..03` (Dr), `LRC-000001..03` (Cr) |
| `1300` | Interest Receivable | Asset | Debit | ₹0.00 | ₹0.00 | ₹0.00 | ₹0.00 | Unused |
| `1500` | Fixed Assets | Asset | Debit | ₹0.00 | ₹0.00 | ₹0.00 | ₹0.00 | Unused |
| `1510` | Furniture & Fixtures | Asset | Debit | ₹0.00 | ₹0.00 | ₹0.00 | ₹0.00 | Unused |
| `1520` | Computers & IT Equipment | Asset | Debit | ₹0.00 | ₹0.00 | ₹0.00 | ₹0.00 | Unused |
| `1530` | Office Equipment | Asset | Debit | ₹0.00 | ₹0.00 | ₹0.00 | ₹0.00 | Unused |
| `2000` | Member Savings Deposits | Liability | Credit | ₹0.00 | ₹0.00 | ₹21,666.00 | **₹21,666.00 (Cr)** | `STR/000001..05`, `COR-000010` |
| `2100` | Fixed Deposits | Liability | Credit | ₹0.00 | ₹0.00 | ₹1,00,20,000.00 | **₹1,00,20,000.00 (Cr)** | `DTX-000001..03` |
| `2200` | Recurring Deposits | Liability | Credit | ₹0.00 | ₹0.00 | ₹0.00 | ₹0.00 | Unused |
| `2300` | Daily Deposits | Liability | Credit | ₹0.00 | ₹0.00 | ₹0.00 | ₹0.00 | Unused |
| `2400` | Interest Payable | Liability | Credit | ₹0.00 | ₹0.00 | ₹0.00 | ₹0.00 | Unused |
| **`2410`** | **Unearned Loan Interest** | **Liability** | **Credit** | ₹0.00 | **₹0.00** | **₹2,756.17** | **₹2,756.17 (Cr)** | `JV/000005`, `JV/000011`, `JV/000012` |
| `3000` | Share Capital | Equity | Credit | ₹0.00 | ₹0.00 | ₹1,800.00 | **₹1,800.00 (Cr)** | `STX/000001..02` |
| `3100` | Reserve Fund | Equity | Credit | ₹0.00 | ₹0.00 | ₹0.00 | ₹0.00 | Unused |
| `3200` | Retained Earnings | Equity | Credit | ₹0.00 | ₹0.00 | ₹0.00 | ₹0.00 | Unused |
| **`4000`** | **Interest Income on Loans** | **Income** | **Credit** | ₹0.00 | ₹0.00 | ₹0.00 | **₹0.00** | None recognized |
| `4100` | Fees and Charges | Income | Credit | ₹0.00 | ₹0.00 | ₹0.00 | ₹0.00 | Unused |
| **`4200`** | **Membership Fee** | **Income** | **Credit** | ₹0.00 | ₹0.00 | **₹200.00** | **₹200.00 (Cr)** | `JV/000001`, `JV/000006` |
| `4210` | Audit Fee Income | Income | Credit | ₹0.00 | ₹0.00 | ₹0.00 | ₹0.00 | Unused |
| `4300` | Penalty & Late Fee Income | Income | Credit | ₹0.00 | ₹0.00 | ₹0.00 | ₹0.00 | Unused |
| `5000` | Interest Expense on Deposits | Expense | Debit | ₹0.00 | ₹0.00 | ₹0.00 | ₹0.00 | Unused |
| `5100` | Operating Expenses | Expense | Debit | ₹0.00 | ₹0.00 | ₹0.00 | ₹0.00 | Unused |
| `5200` | Salary | Expense | Debit | ₹0.00 | ₹0.00 | ₹0.00 | ₹0.00 | Unused |
| `5300` | Rent | Expense | Debit | ₹0.00 | ₹0.00 | ₹0.00 | ₹0.00 | Unused |
| `5400` | Electricity | Expense | Debit | ₹0.00 | ₹0.00 | ₹0.00 | ₹0.00 | Unused |
| `5500` | Stationery & Printing | Expense | Debit | ₹0.00 | ₹0.00 | ₹0.00 | ₹0.00 | Unused |
| `5600` | Travel | Expense | Debit | ₹0.00 | ₹0.00 | ₹0.00 | ₹0.00 | Unused |
| `5700` | Audit Fees | Expense | Debit | ₹0.00 | ₹0.00 | ₹0.00 | ₹0.00 | Unused |
| `5800` | Miscellaneous | Expense | Debit | ₹0.00 | ₹0.00 | ₹0.00 | ₹0.00 | Unused |
| `5900` | Fixed Assets & Equipment Maint. | Expense | Debit | ₹0.00 | ₹0.00 | ₹0.00 | ₹0.00 | Unused |

---

## Specific Audit Findings

1. **`2410 – Unearned Loan Interest`:** Correctly classified as `liability` (`Credit` normal balance). It is **excluded** from `income` in P&L (`ca-audit.routes.js` line 31 filters `account_type IN ('income','expense')`), which is accounting-correct at disbursement, but lacks subsequent transfer to `4000`.
2. **Missing Account `5101 – Registration Challans / Fees`:** Not present in `account_heads`. If society registration challans/statutory fees are to be tracked separately from `5100 – Operating Expenses`, `5101` must be added in Phase 2.
3. **No Duplicate or Misclassified Heads:** No duplicate codes or names exist (`28` unique codes). Deposit liabilities `2000`, `2100`, `2200`, `2300` are properly separated.
4. **Recommended Correction:** Seed `5101 – Registration Challans / Fees` (`expense`, `is_system = 0`) if required, and implement `2410` → `4000` recognition (see Report 05 & 14).
