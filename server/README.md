# Co-operative Society API (Express + MySQL)

This is the only component that talks to the database. The React app talks to this
API over HTTP and never sees a database credential.

## 1. Create the database in XAMPP

Start Apache/MySQL in the XAMPP control panel, then either use phpMyAdmin (Import tab)
or the command line:

```bash
cd mysql-export
mysql -u root -h 127.0.0.1 < 01-schema.sql
mysql -u root -h 127.0.0.1 cooperative_society < 02-data.sql
```

`01-schema.sql` creates the `cooperative_society` database with all 30 tables,
foreign keys and indexes. `02-data.sql` loads the reference/configuration data
(society, roles, permissions, chart of accounts, numbering series, deposit and loan
products, system settings) plus a bootstrap administrator:

```
email:    admin@society.local
password: Admin@12345
```

Change that password immediately after the first sign-in (Settings → your profile).

## 2. Configure and run the API

```bash
cd server
npm install
npm run dev     # http://localhost:4000
```

`server/.env` holds the credentials:

```
PORT=4000
DB_HOST=localhost
DB_PORT=3306
DB_NAME=cooperative_society
DB_USER=root
DB_PASSWORD=
JWT_SECRET=change-me-to-a-long-random-secret
CORS_ORIGIN=http://localhost:8080,http://localhost:5173,http://localhost:3000,
```

Set a long random `JWT_SECRET` before real use.

Health check: `GET http://localhost:4000/api/health`.

## 3. Point the frontend at the API

The app defaults to `http://localhost:4000/api`. To change it, set
`VITE_API_URL` in the project's `.env` and restart the dev server.

## Architecture

- `src/index.js` — Express app, CORS, router mounting, error handler.
- `src/db.js` — `mysql2/promise` pool plus `query` / `queryOne` / `execute` /
  `transaction` helpers.
- `src/lib/auth.js` — bcrypt password hashing, JWT issuing/verification,
  `requireAuth` and `requirePermission` middleware. Because MySQL has no row level
  security, **every** endpoint carries an explicit permission guard here — this is
  where the old PostgreSQL RLS policies now live.
- `src/services/*` — the former PostgreSQL `SECURITY DEFINER` functions rewritten as
  transactional JavaScript: numbering series, double-entry journal posting and
  reversal, member registration, savings/share/deposit transactions, loan approval
  with installment schedule generation, loan repayment allocation and daily
  collection reconciliation.
- `src/routes/*` — REST endpoints per module.

Every money-moving endpoint runs inside a single MySQL transaction with
`SELECT ... FOR UPDATE` row locks, writes an immutable `audit_logs` row, and posts a
balanced journal entry. Corrections are never destructive: they create contra
entries through the reversal endpoints.
