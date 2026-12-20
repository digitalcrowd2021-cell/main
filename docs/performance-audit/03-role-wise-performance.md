# 03 — Role-Wise Performance Analysis

## 1. Shared Bottlenecks Across ALL 8 Internal Roles

Every internal role (`super_admin`, `society_admin`, `manager`, `accountant`, `loan_officer`, `cashier`, `staff`, `ca_auditor`) uses the exact same:
- `/auth` login route (`src/routes/auth.tsx`)
- `/_authenticated` route guard (`src/routes/_authenticated/route.tsx`)
- `<AppShell>` layout (`src/components/app-shell.tsx`)
- `requireAuth` backend middleware (`server/src/lib/auth.js`)
- `createServerFn` Nitro-to-Express proxy (`src/lib/*.functions.ts`)

Therefore, **login delay, page-reload waterfalls, sidebar blocking (`FullPageLoader`), and 3-query per-request auth overhead affect 100% of internal users equally.**

## 2. Role-Specific Impact Matrix

| Role | Primary Workflows | Role-Specific Bottlenecks | Severity |
|---|---|---|---|
| **Super Admin** (`super_admin`) | All 38 routes, Dashboard, Roles, Audit Logs, Backup, Notifications, Correction Centre | `loadAccess` loads all `permissions` (`~190+` rows, cached 30s); `dashboard` runs `audit_logs` `JOIN users` with `Using temporary; Using filesort` (if permitted); full sidebar (`12` groups) renders on every shell mount; `backup` uses synchronous `fs.writeFileSync` | High |
| **Society Admin** (`society_admin`) | Society profile, Users, Roles, Members, Loans, Deposits, Fund Transfers | `MemberPicker` & `members.index` hit `POST /api/members/list` which reads & base64-encodes member photos from disk per row; `rbac/roles-permissions` fetches full `roles`, `permissions`, and `533` `role_permissions` rows | Critical |
| **Manager** (`manager`) | Dashboard, Loan approvals/disbursements, Deposits, Collections, Reports | Dashboard loads `recharts` (`377 KB`) + `QrScannerDialog` (`127 KB`) + `loan_disbursements` subquery; `reports/deposits` & `reports/loans` load unbounded datasets into Node memory | High |
| **Accountant** (`accountant`) | Chart of Accounts, Day Book/Journal, Wallet, Expenses, Trial Balance, P&L, Balance Sheet | `wallet/summary` scans `journal_lines`/`journal_entries` life-to-date; `ca-audit` P&L & Balance Sheet compute multi-period aggregates + `loan_disbursements` upfront interest scans; `export.ts` pulls `jspdf` (`391.9 KB`) + `html2canvas` (`194.8 KB`) | High |
| **Loan Officer** (`loan_officer`) | Loan Applications, New Loan, Collect Loan, Loan Details, Overdue Loans | `loans.$id.tsx` chunk is `54.2 KB` (plus `export`/`recharts` dependencies); `MemberPicker` triggers base64 photo reads on member selection; `loans.collect.tsx` (`30.7 KB`) loads full loan + schedule + repayment history | High |
| **Cashier** (`cashier`) | Savings Deposit/Withdrawal, Membership Fees, Collections, Receipts | `savings/list` returns `LIMIT 500` rows without pagination; `savings/withdrawal-context` reads both photo & signature from disk + writes an audit log transaction on every context check; `MemberPicker` photo bloat slows every counter transaction | Critical |
| **Staff** (`staff`) | Assigned operational modules (Members, Savings, Collections, Loans) | Same shared auth/SSR/MemberPicker bottlenecks; `GlobalSearch` (`app-shell.tsx:312`) triggers `useServerFn(searchEverything)` through Nitro `:8080` and shows `"Search is not available for your role"` toast if `members:view` is missing | High |
| **CA / Auditor** (`ca_auditor`) | Read-only CA & Auditor Portal (`/ca-audit`), Financial Reports | `ca-audit.tsx` (`48.0 KB` chunk) loads `jspdf` + `html2canvas` + multi-tab financial statements (P&L, Balance Sheet, Trial Balance, Cash Book, General Ledger) | Medium |

## 3. Branch-Scoped Users (`users.branch_id IS NOT NULL`)

- Branch-scoped users add `(? IS NULL OR m.branch_id = ?)` filters across `dashboard.routes.js`, `members.routes.js`, `loans.routes.js`, `savings.routes.js`, and `reports.routes.js`.
- While `users.branch_id` narrows result sets, the `OR` predicate `(? IS NULL OR m.branch_id = ?)` prevents simple index selectivity unless rewritten conditionally in SQL (as `members.routes.js:109` already does, unlike `dashboard.routes.js:26` and `reports.routes.js:32`).
