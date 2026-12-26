# UNITY_PERFORMANCE_AUDIT.md

**Audit Date:** 2026-12-26

## 1. Database Indexes Audited (`information_schema.STATISTICS`)
- Verified existing indexes on `audit_logs`, `journal_lines`, `loan_repayments`, and `savings_transactions` (`ix_savings_txn_account`, `ix_savings_txn_date`, `uq_savings_txn_idempotency`, `uq_savings_txn_number`, etc.) — **PASS**.
- Verified `migrate-performance-indexes.js` composite indexes on `refresh_tokens`, `journal_entries`, `loan_disbursements`, `loan_schedules`, and added `ix_st_acct_date` on `savings_transactions (savings_account_id, txn_date)` for Savings Reports and passbook queries — **PASS**.
- Removed `LIMIT 2000` on period aggregation in `savings-reports.routes.js` (while retaining `.slice(0, 2000)` on the raw transaction array returned to the UI) so large historical periods remain accurate without bloating JSON payloads — **PASS**.

## 2. Live Latency & Android Startup Profiling
- End-to-end network latency / React re-render profiling / Android cold-start timing — **NOT TESTED** in this CLI pass.
