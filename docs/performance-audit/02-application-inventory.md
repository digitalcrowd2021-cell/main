# 02 — Complete Application Inventory

## 1. Internal User Roles (`roles` table, MySQL `cooperative_society`)

All 8 system roles verified in `roles`:

| Role Code | Name | Sort Order | Access Scope |
|---|---|---|---|
| `super_admin` | Super Admin | 1 | Unrestricted access; bypasses permission checks (`auth.js:31`, `use-session.ts:24`) |
| `society_admin` | Society Admin | 2 | Society configuration and full operational management |
| `manager` | Manager | 3 | Operational and financial management |
| `accountant` | Accountant | 4 | Accounting, cash book, ledgers, and financial reports |
| `loan_officer` | Loan Officer | 5 | Loan applications, approvals, and collections |
| `cashier` | Cashier | 6 | Deposits, withdrawals, receipts, and cash operations |
| `staff` | Staff | 7 | Limited access to assigned modules |
| `ca_auditor` | CA / Auditor | 80 | Read-only statutory audit & financial reports (`ca_audit:view`) |

*Note: `branch_id` exists on `users` and `members` for branch-scoped filtering (`resolveSociety`, `dashboard.routes.js`, `members.routes.js`), though no separate `branch_admin` role row exists in `roles`.*

## 2. Permissions (`permissions` table — 24 Modules)

Verified module counts in `permissions`:
- `accounting` (10), `audit` (9), `backup` (9), `ca_audit` (2), `collections` (9), `compliance` (4), `dashboard` (9), `deposits` (9), `expenses` (6), `fund_transfer` (7), `kyc` (9), `loans` (10), `members` (10), `membership_fee` (7), `nominees` (9), `notifications` (3), `permissions` (9), `reports` (9), `roles` (9), `savings` (9), `settings` (9), `share_capital` (9), `society` (9), `users` (9).
- `role_permissions` contains `533` rows.

## 3. Internal Administration Frontend Routes (`src/routes/_authenticated/`)

Total: **38 route files** under `_authenticated/`:
- **Guard & Layout:** `route.tsx` (`AppShell` + `beforeLoad` token check)
- **Dashboard:** `dashboard.tsx`
- **Society & Admin:** `society.tsx`, `settings.index.tsx`, `settings.app-version.tsx`, `users.tsx`, `roles.tsx`, `audit.tsx`, `backup.tsx`, `notifications.tsx`, `correction-centre.tsx`
- **Members & Shares:** `members.index.tsx`, `members.new.tsx`, `members.$id.tsx`, `membership-fees.tsx`, `kyc.tsx`, `forms.tsx`, `ledger.$memberId.tsx`, `shares.index.tsx`, `shares.certificates.tsx`
- **Savings, Deposits & Transfers:** `savings.index.tsx`, `savings.$id.tsx`, `deposits.index.tsx`, `deposits.$id.tsx`, `collections.index.tsx`, `collections.reconciliation.tsx`, `fund-transfers.tsx`, `wallettowallettransfer.tsx`
- **Loans:** `loans.index.tsx`, `loans.new.tsx`, `loans.$id.tsx`, `loans.collect.tsx`, `loans.products.tsx`, `loans.overdue.tsx`
- **Accounting & Reports:** `accounting.index.tsx`, `accounting.journal.tsx`, `accounting.wallet.tsx`, `accounting.corrections.tsx`, `expenses.tsx`, `ca-audit.tsx`, `reports.deposits.tsx`, `reports.loans.tsx`, `reports.date-edits.tsx`

## 4. Shared Layouts, Providers & RPC Layer

- Root shell & global QueryClient error/401 subscriber: `src/routes/__root.tsx`
- QueryClient config (`staleTime: 30_000`, `gcTime: 300_000`, `refetchOnWindowFocus: false`): `src/router.tsx`
- Admin shell, sidebar, `GlobalSearch`, `PermissionGate`: `src/components/app-shell.tsx`
- Auth & token manager: `src/lib/api.ts`, `src/hooks/use-session.ts`, `src/lib/api-middleware.ts`
- **115 `createServerFn` functions** in `src/lib/*.functions.ts` proxying requests through Nitro (`:8080`) to Express (`:4000`).

## 5. Backend Express Routes (`server/src/routes/` — 30 Route Files)

- Public / Auth: `auth.routes.js`, `member-auth.routes.js`, `verify.routes.js`, `app-version.routes.js`
- Member Portal: `member-portal.routes.js`, `member-transfer.routes.js`
- Admin / Staff (behind `app.use('/api', requireAuth)` in `server/src/index.js:104`):
  `society.routes.js`, `rbac.routes.js`, `members.routes.js`, `shares.routes.js`, `savings.routes.js`, `deposits.routes.js`, `loans.routes.js`, `collections.routes.js`, `accounting.routes.js`, `reports.routes.js`, `audit.routes.js`, `dashboard.routes.js`, `ledger.routes.js`, `backup.routes.js`, `expenses.routes.js`, `wallet.routes.js`, `date-edit.routes.js`, `correction-centre.routes.js`, `admin-notifications.routes.js`, `membership-fees.routes.js`, `admin-transfers.routes.js`, `notifications.routes.js`, `compliance.routes.js`, `ca-audit.routes.js`, `savings-reports.routes.js`.

## 6. Background Services & External Integrations

- **Notification Queue Worker** (`server/src/services/notifications.js`): `setInterval(..., 30_000)` + `setImmediate` post-event dispatch.
- **EMI / FD / RD Reminder Scheduler** (`server/src/services/emi-reminder-scheduler.js`): `setInterval(..., 5 * 60 * 1000)` in `Asia/Kolkata`.
- **Auto Backup Service** (`server/src/services/backup.service.js`): 24-hour scheduled backup keeping 30 newest snapshots.
- **External Integrations:** Firebase Admin SDK (`firebase-admin/app`, `firebase-admin/messaging`), optional Email/SMS/WhatsApp webhooks, Cloudflare Tunnel (`credit-coop`).
