# Plan: Deposit, Loan, Collection, and Report Modules

## Scope
Build the missing cooperative finance modules requested:
- Deposit Reports
- Loan Reports
- Collections
- Overdue & Defaulters
- Daily Deposit
- Fixed Deposit
- Recurring Deposit

The existing diagnostics work is complete and build-clean; these modules will be added as the next implementation phase.

## What will be added

### 1. Deposit product foundation
- Add deposit product types for Daily Deposit, Fixed Deposit, and Recurring Deposit.
- Support product configuration: interest rate, tenure rules, minimum/maximum amount, maturity rules, and active/inactive status.
- Seed sensible demo products and demo accounts so the screens are immediately useful.

### 2. Daily Deposit module
- Open daily deposit accounts for members with automatic account numbers.
- Record daily collections with receipt numbers.
- Track collector/member/date/payment mode.
- Show account ledger, balance/collection summary, and printable collection receipt.

### 3. Fixed Deposit module
- Open FD accounts with principal, tenure, interest rate, start date, and maturity date/value.
- Record maturity/closure and cancellation/refund workflows through authorized reversal/correction patterns.
- Generate FD statement and printable FD certificate/receipt views.

### 4. Recurring Deposit module
- Open RD accounts with monthly installment, tenure, interest rate, start date, and maturity estimate.
- Record installment collections with receipt numbers.
- Track paid/missed installments and account ledger.
- Generate RD statement/passbook PDF preview.

### 5. Collections module
- Create a consolidated daily collection screen for staff/collectors.
- Include savings deposits, daily deposits, RD installments, and loan EMI collections.
- Add filters by date, collector, member, payment mode, and module.
- Show totals split by cash/bank/transfer.

### 6. Overdue & Defaulters
- Add overdue loan installment view based on due date, outstanding amount, and paid status.
- Add missed RD installment tracking.
- Provide aging buckets such as 0–30, 31–60, 61–90, and 90+ days.
- Add printable/exportable defaulter report.

### 7. Deposit and loan reports
- Deposit report dashboard: balances, maturity pipeline, product-wise totals, collection totals, and account status.
- Loan report dashboard: sanctioned portfolio, outstanding principal, overdue amount, approval pipeline, and defaulter aging.
- Add CSV export and polished print/PDF preview pages.

## Technical details
- Use Lovable Cloud database migrations for all schema/RPC changes.
- Add explicit GRANTs and RLS policies for every new public table.
- Use server-side permission checks through existing RBAC modules.
- Use server functions for all app-internal reads and writes.
- Post every financial transaction into the existing journal engine with balanced cash/bank/member ledger lines.
- Reuse the existing reversal/correction engine for cancellations and backdated corrections.
- Add routes under the authenticated app shell and wire them into the sidebar.
- Keep printable pages token-aligned and optimized for A4 output.

## Validation
- Verify the app builds cleanly.
- Run the in-app server health check after implementation.
- Smoke-test account opening, collections, reports, and print preview flows with seeded demo data.
