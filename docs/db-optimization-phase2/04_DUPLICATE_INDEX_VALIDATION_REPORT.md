# 04 — Duplicate & Redundant Index Validation Report

## Codebase Explicit Index Hint Check
Searched all `server/src/**/*.js` for `USE INDEX`, `FORCE INDEX`, `IGNORE INDEX`, `ix_members_mobile`, `ix_loan_schedule_due`, `ix_rt_family`:
- **0 explicit index hints found.**
- `migrate-production-modules.js:214` declares `KEY ix_rt_family (family_id)` inside `CREATE TABLE IF NOT EXISTS refresh_tokens` (harmless for existing tables; update in Phase 2/3 if cleaning DDL).

## Isolated Drop Validation Results (`cooperative_society_phase2_test`)
| Table | Dropped Index | Covered By (Kept) | FKs on Table | Online Drop (`INPLACE, LOCK=NONE`) | `CHECK TABLE` | Verdict |
|---|---|---|---:|---|---|---|
| `members` | `ix_members_mobile` | `uq_members_mobile(mobile)` (UNIQUE) | 3 | ✅ OK | `OK` | **SAFE TO DROP (with approval)** |
| `loan_schedules` | `ix_loan_schedule_due` | `ix_ls_due_status_app(due_date, status, application_id)` | 1 | ✅ OK | `OK` | **SAFE TO DROP (with approval)** |
| `refresh_tokens` | `ix_rt_family` | `ix_rt_active_session(family_id, subject_type, subject_id, revoked_at, expires_at)` | 0 | ✅ OK | `OK` | **SAFE TO DROP (with approval)** |

## FK-Linked Prefixed Indexes — **NOT DROPPED** (Require Separate Explicit Approval)
- `expenses.ix_expenses_society` (supports FK)
- `membership_fees.ix_membership_fees_society` (supports FK)
- `member_beneficiaries.ix_ben_member` (supports FK)
- `savings_transactions.ix_savings_txn_account` (supports FK)

> **Unused Index Note:** `performance_schema` and `userstat` remain `OFF`; no index was classified as unused.
