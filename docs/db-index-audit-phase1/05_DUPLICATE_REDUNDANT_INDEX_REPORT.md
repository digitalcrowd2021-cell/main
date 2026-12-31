# 05 — Duplicate & Redundant Index Report

> **NO indexes were dropped during Phase 1.** Review and approve before Phase 2.
> Primary key, unique constraint, and required foreign key indexes are **never** recommended for blind removal.

## Exact Duplicate Index Groups (1)
| Table | Columns | Indexes | Recommendation |
|---|---|---|---|
| `members` | `mobile` | `ix_members_mobile` (NORMAL), `uq_members_mobile` (UNIQUE) | Drop non-unique `ix_members_mobile`; keep `uq_members_mobile` (Phase 2 only, after approval) |

## Redundant Leftmost-Prefix Candidates (7)
| Table | Redundant Index | Covered By (Leftmost Prefix) | Supports FK? | Safe Recommendation |
|---|---|---|---|---|
| `expenses` | `ix_expenses_society` (`society_id`) | `uq_expenses_idempotency` (`society_id,idempotency_key`) | Yes | Supports FK constraint — verify InnoDB automatically binds the FK to the covering index before dropping (test on staging first) |
| `loan_schedules` | `ix_loan_schedule_due` (`due_date`) | `ix_ls_due_status_app` (`due_date,status,application_id`) | No | Safe removal candidate (does not enforce PK/UQ/FK; strictly covered by leftmost prefix) |
| `membership_fees` | `ix_membership_fees_society` (`society_id`) | `uq_membership_fees_receipt` (`society_id,receipt_number`) | Yes | Supports FK constraint — verify InnoDB automatically binds the FK to the covering index before dropping (test on staging first) |
| `membership_fees` | `ix_membership_fees_society` (`society_id`) | `uq_membership_fees_reference` (`society_id,payment_reference`) | Yes | Supports FK constraint — verify InnoDB automatically binds the FK to the covering index before dropping (test on staging first) |
| `member_beneficiaries` | `ix_ben_member` (`member_id`) | `uq_member_beneficiary` (`member_id,beneficiary_account_id`) | Yes | Supports FK constraint — verify InnoDB automatically binds the FK to the covering index before dropping (test on staging first) |
| `refresh_tokens` | `ix_rt_family` (`family_id`) | `ix_rt_active_session` (`family_id,subject_type,subject_id,revoked_at,expires_at`) | No | Safe removal candidate (does not enforce PK/UQ/FK; strictly covered by leftmost prefix) |
| `savings_transactions` | `ix_savings_txn_account` (`savings_account_id`) | `ix_st_acct_date` (`savings_account_id,txn_date`) | Yes | Supports FK constraint — verify InnoDB automatically binds the FK to the covering index before dropping (test on staging first) |

## Notes on Index Cleanup Safety
- **Safe immediate candidates (non-FK, non-unique, strictly prefixed):**
  1. `members.ix_members_mobile` (exact duplicate of `uq_members_mobile`)
  2. `loan_schedules.ix_loan_schedule_due` (prefixed by `ix_ls_due_status_app`)
  3. `refresh_tokens.ix_rt_family` (prefixed by `ix_rt_active_session`)
- **FK-supporting prefixed candidates (verify FK index switch in staging first):**
  - `expenses.ix_expenses_society`, `membership_fees.ix_membership_fees_society`, `member_beneficiaries.ix_ben_member`, `savings_transactions.ix_savings_txn_account`.
- **Unused Index Classification:** Not performed because `performance_schema` and `userstat` are both `OFF`.
