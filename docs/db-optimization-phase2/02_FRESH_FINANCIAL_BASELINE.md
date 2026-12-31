# 02 — Fresh Financial Integrity Baseline (Phase 2)

**Captured:** `2026-12-30T13:08:27.945Z` on isolated snapshot of `cooperative_society`
**Status:** ✅ **EXACT MATCH with Phase 1 Baseline (0 discrepancies)**

| Metric | Phase 1 Baseline | Fresh Phase 2 Baseline | Status |
|---|---:|---:|---|
| Total Debit (`journal_lines`) | ₹6,11,561.00 | ₹6,11,561.00 | ✅ |
| Total Credit (`journal_lines`) | ₹6,11,561.00 | ₹6,11,561.00 | ✅ |
| Debit − Credit Difference | ₹0.00 | ₹0.00 | ✅ |
| Savings Accounts | 70 | 70 | ✅ |
| Savings Total Balance | ₹1,41,900.00 | ₹1,41,900.00 | ✅ |
| GL `2000` (Member Savings) | ₹1,41,900.00 | Verified via `system-audit.test.mjs` #3 | ✅ |
| GL `1200` (Loans to Members) | ₹2,30,290.00 | ₹2,30,290.00 | ✅ |

Additional integrity verification via isolated `system-audit.test.mjs`:
- All journal entries balanced (`SUM(debit) == SUM(credit)`): **PASS**
- No duplicate transaction, voucher, or loan receipt numbers: **PASS**
- Member-level savings & GL `2000` reconciliation across date ranges: **PASS**
- CA & Statutory Audit Trial Balance and Balance Sheet reconcile: **PASS**
