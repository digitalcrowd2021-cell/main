# 07 — Non-Sargable Query Optimization Report

> Production source files were **NOT** modified yet — all rewrites below were verified side-by-side on `cooperative_society_phase2_test` for exact result equivalence.

| Query / Location | Existing Predicate | Proposed Sargable Rewrite | Before Key | After Key | Output Match |
|---|---|---|---|---|---|
| **Staff Login** (`auth.routes.js`) | `WHERE LOWER(email) = LOWER(?)` | `WHERE email = ?` *(relies on `utf8mb4_unicode_ci` case-insensitive collation; bcrypt unchanged!)* | `NULL` (full scan) | **`uq_users_email`** (index lookup!) | ✅ Exact match |
| **Fund Transfer Reports** (`admin-transfers.routes.js:249-311`) | `WHERE DATE(created_at) >= ? AND DATE(created_at) <= ?` *(6 queries)* | `WHERE created_at >= ? AND created_at < DATE_ADD(?, INTERVAL 1 DAY)` *(with `00:00:00` start)* | Full scan | Uses `ix_ft_society_status_created` (**`+96.4%` faster** at 5k rows: `60.1 → 2.1 ms`) | ✅ Exact match |
| **Latest Savings Balance** (`savings-ledger-reports.js:99`) | `MAX(CONCAT(txn_date, '\|', LPAD(UNIX_TIMESTAMP(created_at), 12, '0')))` | `ROW_NUMBER() OVER (PARTITION BY savings_account_id ORDER BY txn_date DESC, created_at DESC, id DESC) = 1` | String concat + self-join | Clean window scan (MariaDB 10.11 native) | ✅ Exact match |
| **Membership Fees Yearly** (`membership-fees.routes.js:222`) | `GROUP BY YEAR(mf.collection_date)` | **No change needed** — `YEAR()` is only in `SELECT`/`GROUP BY`, NOT in `WHERE`. | — | — | N/A |
| **Dashboard Growth** (`dashboard.routes.js:30,39`) | `COALESCE(joined_date, DATE(created_at)) >= ?` | Keep as-is unless `joined_date` is guaranteed `NOT NULL`; backfilling `joined_date` is out of scope for Phase 2. | — | — | Documented |

> **Timezone & Boundary Note:** `created_at >= 'YYYY-MM-DD 00:00:00' AND created_at < DATE_ADD('YYYY-MM-DD', INTERVAL 1 DAY)` preserves exact inclusive start/end calendar-day boundaries including microsecond `DATETIME(6)` values (unlike `<= 'YYYY-MM-DD 23:59:59'`, which would miss `.000001–.999999`!).
