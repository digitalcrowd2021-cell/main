# 06 — N+1 Query Optimization Report

## Verified Live-Snapshot Benchmark (11 Active Loans)
| Implementation | Total SQL Queries | Elapsed Time | Output Match |
|---|---:|---:|---|
| **Existing Loop** (`loans.routes.js:609-615`) | **34** (`1 + 3N`) | **46.947 ms** | Baseline |
| **Proposed Batched `IN (...)`** (Phase 2 patch) | **4** (`1 + 3`) | **8.53 ms** | ✅ **100% Byte-Identical JSON** |
| **Improvement** | **−88.2% DB round trips** | **−81.8% (5.50x faster)** | Zero regressions |

> At 100 active loans, the existing loop would execute **301 SQL queries** per request vs **4 queries** batched.

## Locations Prepared for Phase 2 Approval (Production Code NOT Yet Modified)
1. **`server/src/routes/loans.routes.js:609-615`** — Replace per-loan `Promise.all([loan_schedules, loan_repayments, loan_disbursements])` inside `for (const a of apps)` with 3 batched `WHERE application_id IN (?)` queries (`GROUP BY application_id` for aggregates) mapped in memory by `application_id`.
2. **`server/src/routes/member-portal.routes.js:147-155`** — Same 3-query batching pattern for a member's loan list.
- Safety note: Chunk `IN (...)` arrays at 500 IDs if a society ever exceeds 500 simultaneous loans.
- Zero duplicate rows (no 1:N join multiplication — each child table is fetched separately and grouped by `application_id`).
