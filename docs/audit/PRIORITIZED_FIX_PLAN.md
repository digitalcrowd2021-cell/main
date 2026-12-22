# Approval plan

**Approval requested for investigation and remediation design only.** No implementation has started. Separate approval is needed for changes to financial records, schemas, release custody or deployment.

## 1. P0 containment and evidence

1. Finance and database owners should confirm which environment generated the exceptions. Preserve a dated protected snapshot and supporting receipts. Reconcile UC-01 and UC-02 by voucher, linked account, member and posting date. Require signed dispositions for every exception. No automatic balancing entries.
2. Release and security owners should review UC-03 and the related UC-22 export exposure before further distribution. Confirm signing custody and data classification without revealing material. Agree a replacement and repository plan where needed.
3. Accounting engineering should design a single passbook-aware transfer reversal and common period checks for UC-04 and UC-05. Demonstrate atomic rollback, idempotency and locked-period refusal with synthetic data.
4. Access-control owners should address UC-06 across reports, books and exports. Verify two societies and multiple branches with negative and positive test cases.

## 2. P1 financial and operational consistency

- Resolve UC-07 and UC-08 before further correction rollout. Preserve action labels, historical evidence and correction links across SQL modes. Reconcile UC-12 and UC-13 without merging legitimate transactions.
- Obtain accounting policy approval for UC-09. Align historical reversal filters, book totals, trial balance openings and report cutoffs for UC-10, UC-11 and UC-24. Reconcile all three statements independently.
- Correct daily labels and installment aggregation under UC-14 and UC-23. Verify full member statements with 101+ transactions and mixed products.
- Address UC-15, UC-16 and UC-22 with seeded startup gates, session design review and controlled data handling. Require tested recovery and rollback procedures.

## 3. P2 and P3 completion

Resolve missing daily reminders, update completion, fixture and browser failures, Android build prerequisites, journal paging and nine small-screen layout findings. Consolidate duplicate notification handlers after compatibility tests. Use each register row as a retest specification.

## Release gates

Require finance approval of reconciliations, zero unresolved P0s, an explicit decision for each P1, strict SQL and browser regressions passing without test-only changes, approved recovery drill, all-role tests, Play-track and device evidence, provider delivery evidence and measured print samples. Keep uncertain results marked NOT VERIFIED until evidence exists.

## Issue-to-test checklist

| ID | Priority | Owner area | Acceptance check |
|---|---|---|---|
| UC-01 | P0 | Savings | Recompute totals and each member balance. Retain every voucher. |
| UC-02 | P0 | Shares | Recompute totals and each member balance. Retain every voucher. |
| UC-03 | P0 | Android | Verify replacement signing and repository exclusion without disclosing material. |
| UC-04 | P0 | Transfers | Reverse fee-bearing transfer once and retry. Compare both statements, balances and GL. |
| UC-05 | P0 | Periods | Exercise every reversal in closed and open periods using fixtures. |
| UC-06 | P0 | Accounting | Run two-society fixtures and compare lists, totals and exports for each role. |
| UC-07 | P1 | Corrections | Run strict and non-strict suites with full-key assertions. |
| UC-08 | P1 | Date edits | Try both directions across a lock and compare statements and register. |
| UC-09 | P1 | Accounting | Test pre-period drawdown, partial release, early settlement and zero movement. |
| UC-10 | P1 | Accounting | Post in one period, reverse next period, compare both trial balances. |
| UC-11 | P1 | Accounting | Compare 1001 rows across two banks against SQL sums. |
| UC-12 | P1 | Shares | Reconstruct shares from opening through adjustments and check original receipt. |
| UC-13 | P1 | Deposits | Check principal and independent later deposits separately. |
| UC-14 | P1 | Member portal | Load one of each type on mobile and desktop. |
| UC-15 | P1 | Deployment | Cold boot on empty schema, seeded schema and failed migration. |
| UC-16 | P1 | Staff session | Test renewal, logout, expiry and concurrent tabs. |
| UC-22 | P1 | Database | Check tracked history and clean-install fixtures without displaying values. |
| UC-23 | P1 | Member portal | Test two accounts with 101+ mixed transactions and reversals. |
| UC-24 | P1 | Accounting | Use nonzero opening and zero activity, compare CA and standard reports. |
| UC-17 | P2 | Notifications | Test dates, repeat runs, holidays and opt-out. |
| UC-18 | P2 | Android | Install older internal build and finish deferred update. |
| UC-19 | P2 | Deposit tests | Run unchanged assertions with strict SQL. |
| UC-20 | P2 | ID print tests | Exercise both layouts, preview and download. |
| UC-25 | P2 | Deployment | Unit, instrumentation, debug and signed release validation. |
| UC-26 | P2 | Journal | Traverse 301 matches without gaps. |
| UC-27 | P2 | Accounting | Repeat 320, 390, 430 and 1366 px with long labels and keyboard. |
| UC-28 | P2 | Collections | Repeat 320, 390, 430 and 1366 px with long labels and keyboard. |
| UC-29 | P2 | Corrections | Repeat 320, 390, 430 and 1366 px with long labels and keyboard. |
| UC-30 | P2 | Dashboard | Repeat 320, 390, 430 and 1366 px with long labels and keyboard. |
| UC-31 | P2 | Deposits | Repeat 320, 390, 430 and 1366 px with long labels and keyboard. |
| UC-32 | P2 | Loans | Repeat 320, 390, 430 and 1366 px with long labels and keyboard. |
| UC-33 | P2 | Notifications | Repeat 320, 390, 430 and 1366 px with long labels and keyboard. |
| UC-34 | P2 | Reports | Repeat 320, 390, 430 and 1366 px with long labels and keyboard. |
| UC-35 | P2 | Reports | Repeat 320, 390, 430 and 1366 px with long labels and keyboard. |
| UC-21 | P3 | Notifications | Test paging, filters, ownership, unread count and deep links. |
