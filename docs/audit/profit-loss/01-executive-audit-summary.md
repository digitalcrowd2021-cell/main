# 01. Executive Audit Summary — Unity Credit Phase 1 Profit & Loss & Accounting Audit

**Audit Date:** 21 December 2026  
**Database Confirmed:** `cooperative_society` on `localhost:3306` (`10.11.16-MariaDB`, host `Mohammed`)  
**Society:** Unity Mutually Aided Thrift & Credit Co-operative Society Ltd. (`TG/ADB/MACS/2026-10/CRDT`)  
**Mode:** Strictly Read-Only Investigation (Zero DB/Code/UI Mutations)

---

## Executive Verdict

The core double-entry ledger (`journal_entries` & `journal_lines`) is **mathematically balanced** (`19` journal entries, `0` unbalanced entries, Trial Balance difference `₹0.00`, Assets = Liabilities + Equity = `₹1,00,46,422.17`). However, **4 Critical/High accounting and reporting defects** cause Profit & Loss to understate earned loan interest by **`₹2,756.17`**, mislabel collected upfront interest, default to a non-standard Financial Year (`21 Sept – 20 Sept`), and omit summary/total rows in exports.

---

## Summary of Findings by Severity

| ID | Severity | Finding | Financial Impact |
|---|---|---|---|
| **F-01** | **Critical** | **Missing Interest Recognition Mechanism (`2410` → `4000`):** All 3 upfront-interest loans (`LA/000001`, `LA/000002`, `LA/000003`) are **fully repaid & closed**, yet `₹2,756.17` remains stuck in Liability `2410` (`Unearned Loan Interest`) while `4000` (`Interest Income on Loans`) shows `₹0.00`. | Understates Net Profit by **`₹2,756.17`** (`₹200.00` vs true `₹2,956.17`). |
| **F-02** | **High** | **Misleading P&L Dashboard Label:** `ca-audit.tsx` labels `eligibleUnearnedInterest` (`₹2,756.17`) as *"Estimated interest excluded from profit"*, when it is actually **cash upfront interest already collected/withheld** at disbursement on now-closed loans. | Misleads CA/Management into treating earned cash interest as an uncollected estimate. |
| **F-03** | **High** | **Financial Year Configuration Drift (`21 Sept – 20 Sept` vs `1 Apr – 31 Mar`):** `societies.financial_year_start` is set to `2026-09-21`, causing `src/lib/fy.ts` to default CA Audit & Accounting FY presets to `21 Sept 2026 – 20 Sept 2027` instead of standard `1 April 2026 – 31 March 2027`. | Causes period mismatch across reports and statutory filing dates. |
| **F-04** | **High** | **Dataset / Environment Divergence (`₹200` Profit vs `₹4,500` Loss Report):** The observed `cooperative_society` DB has `₹200.00` Membership Fee (`4200`), `₹0.00` expenses, and **no account `5101`**. The `1 Apr 2026 – 31 Mar 2027` report (`₹5,500` Membership Fee, `₹10,000` Registration Challans, `₹4,500` Net Loss) originates from a different dataset/environment or external statement. | Cannot reconcile external figures without inspecting that dataset/environment. |
| **F-05** | **Medium** | **Missing Account `5101 – Registration Challans / Fees` in Default Chart of Accounts:** `account_heads` has `5100 – Operating Expenses` (`is_system = 1`) and `5700 – Audit Fees`, but lacks a dedicated `5101` statutory/registration fee head. | Forces registration/challan expenses into `5100` or `5800` (`Miscellaneous`). |
| **F-06** | **Medium** | **P&L Exports Omit Totals, Net Profit & Interest Cards:** `ca-audit.tsx` CSV/PDF/Print exports export only line-item `income` and `expenses` arrays, omitting `Total Income`, `Total Expenses`, `Net Profit / (Loss)`, `Earned Loan Interest`, `Upfront Interest`, and `2410` balance. | Incomplete statutory P&L printouts/PDFs. |
| **F-07** | **Low** | **No Automated Deposit Interest Accrual Job:** Deposit interest posting (`5000` Dr / `2400` or deposit liability Cr) exists only on manual/maturity posting in `deposits.js`; no periodic accrual batch exists. | Acceptable if cash-basis/maturity-posted, but must be documented for statutory audit. |

---

## Index of Phase 1 Audit Reports (`docs/audit/profit-loss/`)

1. [01-executive-audit-summary.md](./01-executive-audit-summary.md)
2. [02-chart-of-accounts-audit.md](./02-chart-of-accounts-audit.md)
3. [03-upfront-interest-reconciliation.md](./03-upfront-interest-reconciliation.md)
4. [04-periodic-interest-audit.md](./04-periodic-interest-audit.md)
5. [05-interest-recognition-audit.md](./05-interest-recognition-audit.md)
6. [06-deposit-interest-expense-audit.md](./06-deposit-interest-expense-audit.md)
7. [07-income-and-expense-audit.md](./07-income-and-expense-audit.md)
8. [08-financial-year-audit.md](./08-financial-year-audit.md)
9. [09-role-based-report-comparison.md](./09-role-based-report-comparison.md)
10. [10-profit-loss-calculation-audit.md](./10-profit-loss-calculation-audit.md)
11. [11-pdf-and-export-audit.md](./11-pdf-and-export-audit.md)
12. [12-financial-reconciliation-report.md](./12-financial-reconciliation-report.md)
13. [13-root-cause-analysis.md](./13-root-cause-analysis.md)
14. [14-phase-2-recommended-fixes.md](./14-phase-2-recommended-fixes.md)
