# Migrate the application from Supabase/Postgres to local MySQL (XAMPP) + Express

## One thing to know before we start

This app will become a **locally-run stack**: React frontend + Express API + your XAMPP MySQL.
The Lovable preview window here cannot reach `localhost:3306` on your machine, so after this
migration the preview will show a "cannot reach API" state. You run and test the app locally with
`npm run dev` (frontend) and `npm run dev` in `server/` (API). Everything is delivered as real
source code in this project, so you can clone/download and run it on your machine.

## What gets built

### 1. Database files (`mysql-export/`)
- `01-schema.sql` — MySQL 8 schema for all 30 tables: societies, branches, profiles (users),
  roles, permissions, role_permissions, user_roles, members, member_kyc, member_nominees,
  member_documents, numbering_series, share_accounts, share_transactions, share_certificates,
  savings_accounts, savings_transactions, deposit_products, deposit_accounts,
  deposit_transactions, loan_products, loan_applications, loan_schedules, loan_guarantors,
  loan_documents, loan_repayments, collection_batches, account_heads, journal_entries,
  journal_lines, audit_logs, system_settings — with all PKs, FKs, unique keys and indexes preserved.
  Adds `password_hash` to the users table (Supabase Auth no longer stores it).
- `02-data.sql` — reference/config seed: society row, roles, the full permissions matrix,
  role_permissions, system account heads, numbering series, and a bootstrap `super_admin`
  login (email + bcrypt hash you can change).
- `03-procedures.sql` — reference translation of the Postgres routines; the authoritative logic
  lives in the Express service layer (below), inside MySQL transactions.

Type mapping: `uuid → CHAR(36)`, `numeric(18,2) → DECIMAL(18,2)`, `boolean → TINYINT(1)`,
`timestamptz → DATETIME(6)` (UTC), `jsonb → JSON`, `text[] → JSON`.

### 2. Express backend (`server/`)
- `mysql2/promise` connection pool reading `server/.env`:
  `PORT=4000 DB_HOST=localhost DB_PORT=3306 DB_NAME=cooperative_society DB_USER=root DB_PASSWORD=`
- **Auth**: `POST /api/auth/login` (bcrypt verify → JWT access token), `/api/auth/me`,
  `/api/auth/logout`, `/api/auth/change-password`, failed-attempt lockout preserved.
- **Authorization middleware** replacing RLS: `requireAuth` (verify JWT) and
  `requirePermission(module, action)` — the same `has_role` / `has_permission` matrix, now
  enforced per route. Every route gets an explicit permission, so nothing loosens.
- **Service layer** — the money-critical Postgres functions rewritten as transactional
  JS services: `nextSeriesNumber`, `postJournal` (balance check enforced), `reverseJournal`,
  `createMember`, `openSavingsAccount`, `postSavingsTransaction`, `reverseSavingsTransaction`,
  `recordShareTransaction` (+ certificate issue/cancel/transfer), `reverseShareTransaction`,
  `openDepositAccount` (FD/RD/daily maturity maths), `postDepositTransaction`,
  `reverseDepositTransaction`, `createLoanApplication`, `decideLoanApplication` (flat &
  reducing schedule generation), `recordLoanRepayment` (FIFO allocation),
  `collectionExpectedTotals`, `saveCollectionReconciliation`. Each runs in a single
  `BEGIN…COMMIT` with `SELECT … FOR UPDATE` where the Postgres version locked rows, and writes
  the same audit_logs entries. Immutability of ledgers (no update/delete on transaction tables)
  is enforced in the API layer, matching today's deny policies.
- **REST routes** for every module: society, branches, users, roles/permissions, members,
  member KYC, nominees, documents, numbering, shares (accounts/transactions/certificates),
  savings, deposit products/accounts/transactions, loan products/applications/schedules/
  guarantors/documents/repayments, collections + reconciliation, account heads, journal,
  audit logs, system settings, dashboard, and all reports (deposits, loans, overdue, collections,
  ledger) with financial-year/date-range filters intact.
- Zod validation on every request body; central error handler; request logging.

### 3. Frontend changes
- New `src/lib/api.ts`: typed `fetch` client (base URL from `VITE_API_URL`, default
  `http://localhost:4000`), attaches the JWT from localStorage, handles 401 by redirecting to login.
- All 17 `src/lib/*.functions.ts` server-function modules are rewritten as plain async API
  client modules with **identical exported names and return shapes**, so route components,
  TanStack Query keys, tables, dialogs, print/export helpers, motion and filters stay as they are.
- `src/hooks/use-session.ts` and the `_authenticated` route gate switch to the JWT session.
- `src/routes/auth.tsx` becomes an Express login form (sign-up removed; staff are created by an
  admin under Users, which matches cooperative practice — say the word if you want open sign-up).
- Deleted: `src/integrations/supabase/*`, `src/integrations/lovable`, `src/start.ts` Supabase
  middleware, `@supabase/supabase-js` and `@lovable.dev/cloud-auth-js` dependencies,
  `supabase/` folder, and all `VITE_SUPABASE_*` / `SUPABASE_*` env usage. No Supabase call
  remains anywhere in the frontend.

### 4. Docs
`README-LOCAL-SETUP.md`: import the two SQL files in phpMyAdmin, create `server/.env`,
`npm install && npm run dev` in `server/`, then run the frontend, and log in with the
bootstrap admin.

## Order of work

1. `mysql-export/` schema + seed + procedure reference.
2. `server/` — config, pool, auth, permission middleware, services, routes.
3. Frontend API client + rewrite of the 17 data modules.
4. Auth/session/route-gate swap; strip Supabase files, deps and env vars.
5. Typecheck/build, then the local setup README.

Because it is a large migration, I will build it module by module and keep the build green as I go.
