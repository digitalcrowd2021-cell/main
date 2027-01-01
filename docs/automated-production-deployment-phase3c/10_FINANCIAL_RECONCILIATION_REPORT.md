# 10 — Financial Reconciliation Report (Dynamic Snapshot)

**Captured:** `2027-01-01T05:36:46.413Z` on `cooperative_society` (`10.11.16-MariaDB`, `DESKTOP-HKMJFS4`)
**Method:** `node server/scripts/reconcile-snapshot.mjs` (zero hardcoded historical values!)

| Metric | Value | Status |
|---|---:|---|
| Business Tables / PKs / FKs / Indexes | `81` / `81` / `124` / **`330`** | ✅ |
| Members / Savings Accts / Savings Txns | 70 / 70 / 147 | ✅ |
| Loans / Repayments / Journals / Lines | 11 / 19 / 310 / 631 | ✅ |
| Total Debit / Total Credit | ₹6,11,561.00 / ₹6,11,561.00 | ✅ |
| **Debit − Credit Diff** | **₹0.00** | ✅ EXACT ZERO |
| Unbalanced Journals | 0 | ✅ |
| Savings Balance vs GL `2000` | ₹1,41,900.00 vs ₹1,41,900.00 | ✅ MATCH |
| Deposit Balance vs GL `2200` | ₹80,000.00 vs ₹80,000.00 | ✅ MATCH |
| Loan Outstanding vs GL `1200` | ₹2,30,290.00 vs ₹2,30,290.00 | ✅ MATCH |
| Unearned Interest GL `2410` | ₹11,704.91 | ✅ |
| Share Capital GL `3000` | ₹66,900.00 | ✅ |
| Membership Fees vs GL `4200` | ₹7,000.00 vs ₹7,000.00 | ✅ MATCH |
| Active Expenses | ₹10,236.00 | ✅ |
