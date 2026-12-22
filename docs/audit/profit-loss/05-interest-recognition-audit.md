# 05. Interest Recognition Audit

**Severity:** Critical  
**Affected Source Files:** `server/src/index.js`, `server/src/services/loans.js`, `server/src/routes/ca-audit.routes.js`  
**Affected Database Tables:** `journal_entries`, `journal_lines`, `loan_disbursements`, `loan_applications`

---

## Findings

1. **No Existing `2410` → `4000` Transfer Mechanism:**
   - **Background Jobs (`server/src/index.js:146-148`):** Only `startNotificationWorker()`, `startEmiReminderScheduler()`, and `initializeBackupScheduler()` exist. There is **no** daily or monthly interest recognition job.
   - **Repayment / Loan Closure (`server/src/services/loans.js:506-625`):** When `recordLoanRepayment()` closes a loan (`status = 'closed'`), it updates `loan_applications.status = 'closed'` but **does not** check for unamortized `2410` upfront interest or post `Dr 2410 / Cr 4000`.
   - **Early Settlement / Cancellation / Reversal:** No automatic upfront-interest pro-rata recognition or unearned-portion refund exists on early closure or reversal (aside from full disbursement reversal).
2. **Pseudo-Recognition in P&L Endpoint (`server/src/routes/ca-audit.routes.js:87-107`):**
   - `/api/ca-audit/profit-loss` computes `eligibleUnearnedInterest` on the fly using `calcEligibleUpfront(from, to)` and caps it at `unearnedPeriodBalance - unearnedTransferredOut`.
   - However, line 141 explicitly skips adding it to P&L (`// Keep the time-based estimate separate. Only posted income enters P&L.`).
   - Result: Even after all 3 loans are **100% repaid and closed**, `4000` remains `₹0.00` and `2410` remains `₹2,756.17`.

---

## Recommended Correction (Phase 2)

1. On **loan closure / early settlement** of an upfront-interest loan (`interest_destination_code = '2410'`), automatically post an audited recognition journal: `Dr 2410 – Unearned Loan Interest` / `Cr 4000 – Interest Income on Loans` for the remaining unrecognized upfront balance (net of any approved interest rebate).
2. Optionally run an **idempotent monthly / period-end accrual batch** for active upfront loans (`pro-rata elapsed days`) so long-tenure upfront loans recognize earned interest in the correct accounting period without double-counting.
