# 12. Financial Reconciliation Report

**Severity:** Critical (on `2410` / `4000` classification); Balanced on GL/TB/BS  
**Affected Database:** `cooperative_society` (`localhost:3306`) as of `2026-12-21`

---

## 1. General Ledger vs Trial Balance vs Balance Sheet

| Statement | Debits / Assets | Credits / Liabilities + Equity | Difference | Status |
|---|---:|---:|---:|---|
| **Trial Balance (All-Time / Current FY)** | ₹1,01,73,666.00 | ₹1,01,73,666.00 | **₹0.00** | **Balanced** |
| **Trial Balance (Closing Net)** | ₹1,00,46,422.17 | ₹1,00,46,422.17 | **₹0.00** | **Balanced** |
| **Balance Sheet (Assets vs Liab + Equity + P&L)** | ₹1,00,46,422.17 | ₹1,00,46,422.17 | **₹0.00** | **Balanced** |
| **Unbalanced Journal Entries (`19` JEs)** | — | — | **0 entries** | **Clean** |

## 2. Sub-Ledger vs General Ledger Reconciliation

| Module | Sub-Ledger Source | Sub-Ledger Total | GL Code | GL Balance | Variance | Notes |
|---|---|---:|---|---:|---:|---|
| **Cash in Hand** | Cash-book movements | ₹1,00,46,422.17 | `1000` | ₹1,00,46,422.17 (Dr) | **₹0.00** | Matches |
| **Bank Balances** | Bank-book movements | ₹0.00 | `1010` | ₹0.00 | **₹0.00** | Matches |
| **Loan Receivables** | `65,000` disb - `65,000` repaid | ₹0.00 | `1200` | ₹0.00 | **₹0.00** | All 3 loans closed |
| **Unearned Interest** | `49.32 + 1,917.81 + 789.04` | ₹2,756.17 | `2410` | ₹2,756.17 (Cr) | **₹0.00** | **Should be `₹0.00` (loans closed)** |
| **Member Savings** | `savings_accounts` (`2`) | ₹21,666.00 | `2000` | ₹21,666.00 (Cr) | **₹0.00** | Matches |
| **Fixed Deposits** | `deposit_accounts` FD (`3`) | ₹1,00,20,000.00 | `2100` | ₹1,00,20,000.00 (Cr) | **₹0.00** | Matches |
| **Recurring Deposits** | `deposit_accounts` RD (`0`) | ₹0.00 | `2200` | ₹0.00 | **₹0.00** | Matches |
| **Daily Deposits** | `deposit_accounts` DD (`0`) | ₹0.00 | `2300` | ₹0.00 | **₹0.00** | Matches |
| **Share Capital** | `share_accounts` (`2`) | ₹1,800.00 | `3000` | ₹1,800.00 (Cr) | **₹0.00** | Matches |
| **Membership Fees** | `membership_fees` paid (`2`) | ₹200.00 | `4200` | ₹200.00 (Cr) | **₹0.00** | Matches |
| **Loan Interest Income** | Closed upfront loans earned int. | **₹2,756.17** | `4000` | **₹0.00** | **-₹2,756.17** | **Unrecognized earned interest** |
