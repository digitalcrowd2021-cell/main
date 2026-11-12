# User Manual: Role Guide + Loan Repayment Procedure

Produce a downloadable operating manual (Markdown + Word/PDF) covering how every role uses
the system, and the exact staff procedure for recording loan repayments.

## Roles as configured today

| Role | Scope |
| --- | --- |
| Super Admin | Everything, all modules, unrestricted |
| Society Admin | Same functional access for this society + users, roles, settings, backup |
| Manager | Members, KYC, nominees, shares, savings, deposits, loans (approve/reject/disburse), collections, accounting, reports, audit |
| Accountant | Accounting, savings, deposits, loans, members, reports — view/create/edit/export/print, no approvals |
| Loan Officer | Members, KYC, loans (create/approve/reject/disburse), collections, reports |
| Cashier | Counter work: members, savings, deposits, collections — create + print only |
| Staff | Read-only dashboard and member list |

## How staff record a loan repayment

Permission required: `loans:create` or `collections:create` (Cashier, Loan Officer,
Accountant, Manager, Admins). The loan must already be **disbursed/active** — approval
alone is not enough.

1. Loans → search by application number, member name or member number → open the loan.
2. Review the installment schedule (due, paid, status).
3. In the **Record repayment** panel enter amount, payment mode (cash / bank / transfer /
   adjustment) and date.
4. Click **Post repayment**. In one transaction the system:
   - allocates the money to the oldest unpaid installment first (FIFO), rolling into later
     installments if money remains;
   - splits each allocation into interest and principal in the installment's proportion;
   - treats any excess beyond all dues as advance principal;
   - marks installments partial/paid, issues transaction + receipt numbers, posts the
     double-entry journal, and writes an audit-log entry.
5. Print the receipt for the member. It appears in the loan payment history and the
   member's portal history.
6. Wrong entry → Accounting → Corrections / Reverse with a reason (Manager/Admin only).
   Never re-post a negative amount.
7. Day end → Collections → Reconciliation: compare expected vs counted cash/bank/transfer,
   explain any difference, close the batch.

## Deliverable

Write `cooperative-society-user-manual` to the documents area with these sections:
login (staff vs member), role matrix, role-wise daily routine, module-by-module
instructions (society setup, users/roles, members, KYC, nominees, shares, savings,
deposits, loans, collections, accounting, reports, audit), the full loan repayment
procedure above, and a member-portal reference section.

Formats: Markdown plus a formatted Word (.docx) file for printing/circulation. No code
changes to the application.
