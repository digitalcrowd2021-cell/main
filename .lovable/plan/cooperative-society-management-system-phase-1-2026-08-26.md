# Cooperative Society Management System — Phase 1

A production-grade foundation for a Mutually Aided Thrift & Credit Co-operative Society platform: secure auth, granular roles/permissions, society setup, and full member management with KYC and nominees — all backed by a real PostgreSQL database (Lovable Cloud), not mock data.

Phase 1 deliberately builds the schema core and shared plumbing (money handling, numbering, audit log, RBAC) so later phases (share capital, savings, deposits, loans, accounting, reports) plug in without rework.

## Stack mapping

The requested Next.js/Node/Prisma split maps onto this platform as:
- Next.js App Router → TanStack Start (React 19, file-based routing, SSR)
- Node REST controllers → typed server functions + `/api` server routes
- Prisma + self-hosted Postgres → Lovable Cloud managed PostgreSQL with SQL migrations, row-level security, and generated types
- Auth/JWT/refresh/hashing → Lovable Cloud Auth (bcrypt-hashed passwords, JWT access + refresh rotation, session management)

Everything else — TypeScript, Tailwind, shadcn/ui, React Hook Form, Zod, TanStack Query — is used exactly as requested.

## What Phase 1 delivers

### 1. Database foundation
Tables (all with timestamps, FKs, unique constraints, indexes, soft-delete where sensible):
`societies`, `branches`, `profiles`, `roles`, `permissions`, `role_permissions`, `user_roles`, `members`, `member_kyc`, `member_nominees`, `member_documents`, `numbering_series`, `audit_logs`, `system_settings`.

Placeholders reserved for later phases so foreign keys stay stable: `share_accounts`, `savings_accounts`, `loan_products` (schema stubs only, no UI yet).

Rules baked in:
- Roles live in a dedicated `user_roles` table (never on profiles) with a `has_role()` / `has_permission()` security-definer function used by every policy.
- Money stored as `numeric(18,2)`; all arithmetic done in SQL or with a decimal-safe helper — never raw JS floats.
- RLS on every table, explicit grants, audit-log rows immutable to non-admins (insert-only policy, no update/delete).

### 2. Authentication
Email + password sign-in/sign-up, sign-out, forgot password, `/reset-password` page, change password, session-aware header, protected route layout, failed-attempt lockout tracking on the profile record.

### 3. Roles & permissions
Seven default roles (Super Admin, Society Admin, Manager, Accountant, Loan Officer, Cashier, Staff) and a permission matrix over modules × actions (view, create, edit, delete, approve, reject, print, export, manage). A permission management screen lets Super/Society Admin toggle any cell; sidebar, routes and server functions all check permissions server-side.

### 4. Society setup
Full profile (name, registration no./date, address, city/district/state/PIN, contact, email, PAN, GSTIN, logo upload), financial year, working days, holidays, interest defaults, and configurable numbering series for member/receipt/loan/deposit numbers (prefix, start, padding).

### 5. Members & KYC
- Register member: personal details, address, auto-generated unique member number (e.g. `MEM-000001`) issued atomically from `numbering_series`.
- KYC tab: Aadhaar, PAN, Voter ID, other ID, proofs uploaded to private storage, KYC status workflow. Numbers masked in all lists and only revealed to permitted roles.
- Nominees: multiple nominees with relationship, DOB, address, mobile, percentage share validated to total 100%.
- Status lifecycle: Active / Inactive / Suspended / Closed / Deceased.
- Member list: search, filters, sorting, pagination, Excel/PDF export.
- Member profile page with tabs — Details, KYC, Nominees, Documents, and stub tabs (Share, Savings, Deposits, Loans, Ledger) wired for later phases.

### 6. Dashboard & shell
Sidebar matching the requested navigation tree (later-phase items visible but marked coming soon), top bar with global member search, real KPI cards (total/active members, KYC pending, new members this month) computed from the database, and member-growth chart.

### 7. Audit log
Every create/update/delete/approve records user, action, module, record id, timestamp, IP, old value, new value. Admin-only audit log viewer with filters and export.

### 8. Demo data (seeded in migration)
One demo society, admin/manager/accountant/cashier/loan-officer users with clearly labelled dev credentials, ~15 members with varied KYC and nominee states, and matching audit entries.

## Design direction

Professional financial-software look: dense but calm — deep navy/slate sidebar, white content surfaces, a single restrained accent for primary actions, semantic green/amber/red for status, tabular numerals for all amounts. Every colour is a semantic token in the design system; light and dark themes; fully responsive down to mobile.

## Technical notes

- Server functions in `src/lib/*.functions.ts` grouped by module (auth, society, members, kyc, nominees, rbac, audit) as the REST-equivalent service layer; each validates input with Zod server-side before touching the database.
- Multi-step writes (member + KYC + nominees + numbering + audit) run inside a Postgres function so they are atomic and roll back as one unit.
- Reads go through TanStack Query with route-loader prefetch; forms use React Hook Form + shared Zod schemas.
- Numbering, money formatting (Indian ₹ / lakh-crore), masking, permission checks and export helpers live in shared utilities reused by all future modules.
- PDF/Excel export helpers built once in Phase 1 with the standard report header (logo, society, title, range, generated by/date, page numbers).

## Out of scope for Phase 1

Share capital, savings, daily deposit, FD, RD, loans, EMI/interest engine, collections, overdue, accounting, cash/bank book, passbook/receipt printing, full report centre, notifications, backups. These follow in subsequent phases on top of this foundation.
