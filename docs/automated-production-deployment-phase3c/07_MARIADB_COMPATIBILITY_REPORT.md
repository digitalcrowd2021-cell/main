# 07 — MariaDB `10.4.32` & `10.11.16` Compatibility Report

| Feature | MariaDB `10.4.32` (Isolated Port `3307`) | MariaDB `10.11.16` (Local XAMPP) |
|---|---|---|
| `schema_migrations` tracking table | ✅ Verified | ✅ Verified |
| `GET_LOCK` / `RELEASE_LOCK` advisory locking | ✅ Verified | ✅ Verified |
| `ALTER TABLE ... ADD/DROP INDEX ..., ALGORITHM=INPLACE, LOCK=NONE` | ✅ Verified | ✅ Verified |
| `SET SESSION lock_wait_timeout = 15` | ✅ Verified | ✅ Verified |
| `ROW_NUMBER() OVER (...)` (`savings-reports.routes.js`) | ✅ Verified (`200 OK`) | ✅ Verified (`200 OK`) |
| `VIRTUAL GENERATED` cols with `RTRIM(member_id)` | ✅ Verified | ✅ Verified |
| `collation_server` default | `latin1_swedish_ci` *(explicitly set `utf8mb4_unicode_ci` on DBs)* | `utf8mb4_general_ci` |
