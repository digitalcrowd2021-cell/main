# 11. PDF, Excel and Print Audit

**Severity:** Medium  
**Affected Source Files:** `src/routes/_authenticated/ca-audit.tsx` (lines 225–282), `src/lib/export.ts`  
**Affected Database Tables:** None (Presentation layer)

---

## Comparison: Dashboard vs CSV / PDF / Print

| Field | Dashboard Summary Cards | Account-Wise Tables | Excel / CSV Export | PDF Export | Print Report |
|---|---|---|---|---|---|
| Income & Expense Account Rows | — | Present | Present | Present | Present |
| Previous FY Account Amounts | — | Present | Present | Present | Present |
| **Total Income** | Present (`₹200.00`) | Missing total row | **Missing** | **Missing** | **Missing** |
| **Total Expenses** | Present (`₹0.00`) | Missing total row | **Missing** | **Missing** | **Missing** |
| **Net Profit / (Loss)** | Present (`₹200.00`) | Missing | **Missing** | **Missing** | **Missing** |
| **Earned Loan Interest (`4000`)** | Present (`₹0.00`) | In table | In table | In table | In table |
| **Upfront / Unearned Interest (`2410`)** | Present (`₹2,756.17`) | Missing | **Missing** | **Missing** | **Missing** |
| **Previous FY Summary Totals** | Present | Missing | **Missing** | **Missing** | **Missing** |

---

## Root Cause & Recommended Correction

- **Root Cause:** `ca-audit.tsx:229-278` builds export `rows` using only `[...income, ...expenses]` without appending summary/total rows (`Total Income`, `Total Expenses`, `Net Profit / (Loss)`) or a `2410 Unearned Interest` disclosure note.
- **Recommended Correction (Phase 2):** Append `Total Income`, `Total Expenses`, `Net Profit / (Loss)` summary rows (marked `isTotal: true` for bold PDF/Print styling in `export.ts:103`) and include `2410` Upfront/Unearned Interest disclosure in PDF/Print/CSV exports.
