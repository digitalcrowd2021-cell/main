# 02 — Version-Controlled Migration System Design

Extends the existing `server/src/services/` architecture (no competing framework, no Sequelize ORM).

## Files Added
- `server/src/services/migration-runner.js` — Core engine
- `server/migrations/20270101_001_phase3_indexes.json` — Declarative checksummed migration (#1)
- `server/scripts/migrate.mjs` — CLI (`--status`, `--check-pending`, `--dry-run`, `--apply`, `--rollback <id>`)
- `server/scripts/reconcile-snapshot.mjs` — Dynamic read-only financial reconciliation & diff CLI

## Additive Tracking Table: `schema_migrations`
- `ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
- `1` primary key index (`id`) — **reported separately** from the `330` business indexes.
- Columns: `id`, `version`, `description`, `checksum_sha256`, `status`, `mariadb_version`, `operations_json`, `error_message`, `started_at`, `completed_at`, `rolled_back_at`, `duration_ms`.

## Key Safety Features
- Advisory lock via `GET_LOCK('unity_credit_schema_migration', 30)` prevents concurrent runs.
- SHA-256 checksum verification detects tampered/modified migration files (exit code `3`).
- MariaDB minimum version check + `SET SESSION lock_wait_timeout = 15`.
- Explicit preconditions (verifies `ix_staff_emi_notif_soc_dt` exists so duplicate `ix_sen_society_created` is never added; verifies replacement index exists before dropping any redundant index).
- Exact operation journal in `operations_json` (`ADDED`, `DROPPED`, `SKIPPED_ALREADY_EXISTS`, `SKIPPED_ALREADY_ABSENT`) so **rollback NEVER removes pre-existing indexes**.
- Partial-failure recovery: `failed` rows persist completed ops and resume cleanly on retry.
