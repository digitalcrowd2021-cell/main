# 10 — Financial Transaction Performance and Safety Audit

## 1. Atomic Transaction Pattern (`server/src/db.js:41-79`)

All financial writes use `transaction(async (tx) => { ... })` with:
- `conn.beginTransaction()`, `conn.commit()`, `conn.rollback()`, and `conn.release()` in `finally`.
- `onCommit` / `onRollback` hooks so non-critical side effects (notifications, queue wakeup) run **after** commit (`Promise.allSettled(commitTasks)`), preventing notification delays from holding MySQL row locks.

## 2. Module-by-Module Write Path Assessment

1. **Savings (`server/src/services/savings.js`):**
   - `postSavingsTransaction` & `reverseSavingsTransaction` lock the savings account row with `FOR UPDATE`, compute balance delta, insert `savings_transactions`, post balanced `journal_entries`/`journal_lines`, and dispatch notifications post-commit (`void dispatchMemberEventNotification(...)`).
   - **Finding (`PERF-FIN-01`, Low):** `savings/withdrawal-context` (`savings.routes.js:186`) opens a write `transaction()` to insert into `audit_logs` every time a staff member opens the withdrawal verification modal, adding unnecessary write lock contention on `audit_logs` before any money moves.

2. **Member-to-Member & QR Fund Transfers (`server/src/services/fund-transfers.js`, `qr-transfers.js`):**
   - Locks sender & receiver `savings_accounts` in deterministic order (`FOR UPDATE`), enforces ₹500 minimum balance lock, daily/monthly limits, MPIN authorization, idempotency key, double-entry journal, and dispatches push/in-app notifications via `setImmediate` after commit.
   - **Safety Verdict:** Atomic and safe; no duplicate-submission or stale-balance risk found.

3. **Loan Disbursement & Repayment (`server/src/services/loans.js`):**
   - `disburseLoan` and `recordLoanRepayment` run inside a single `transaction(tx)` with `FOR UPDATE` on `loan_applications`, `loan_schedules` updates/rebuilds, `journal_entries`/`journal_lines` posting, and `numbering_series` sequence increments (`FOR UPDATE` on `numbering_series`).
   - **Finding (`PERF-FIN-02`, Medium):** `numbering_series` row lock (`FOR UPDATE`) serializes concurrent writes of the same voucher/receipt series across the society. While required for gapless statutory numbering, keeping transactions short (avoiding any filesystem I/O or PDF rendering inside `transaction()`) is critical. Currently `loans.js` and `savings.js` do **not** render PDFs inside `transaction()`, which is good practice.

4. **Deposits (`server/src/services/deposits.js`):**
   - `openDepositAccount`, `postDepositTransaction`, and `reverseDepositTransaction` follow the same `FOR UPDATE` + `postJournal` + post-commit notification pattern.

## 3. Guardrails for Future Optimizations
- Never cache account balances, loan outstandings, `numbering_series`, or `journal_lines` in JS memory across requests.
- Never move `postJournal()` or `FOR UPDATE` locks outside `transaction(tx)`.
- Optimize **read** paths (`MemberPicker`, `list`, `reports`, `requireAuth`) first; keep financial write transactions strictly atomic.
