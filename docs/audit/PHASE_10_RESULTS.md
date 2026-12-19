# Phase 10 — Release decision

19 December 2026 · **Hold production release.**

This review covers the 35 findings in the [original register](MASTER_ISSUE_REGISTER.csv) and the recovery risks identified in Phases 8 and 9. It covers the local working tree. No release commit, production change, financial adjustment, external notification or signed release was made.

## Phase 10 results

The report IDs matched all 35 original register IDs in order, with 24 verified locally, 7 partial and 4 open.

| Check | Outcome |
| --- | --- |
| TypeScript, production web build, Git whitespace checks | Passed |
| Server tests | 26 passed, zero failed or skipped |
| Five integration scripts | Savings, deposits, corrections, simulated push and isolated restore passed. Restore covered damaged input, orphan rejection, rollback and successful replacement. |
| Six Chromium suites | Staff sessions and layouts, member sessions and features, notifications and deposits passed. Width checks covered 320, 390 and 1366 pixels. |
| Android | The first offline run lacked aapt.exe. After local Build Tools 36 extraction, debug assembly passed using cached outputs. A forced unit test rerun passed, including both update prompt tests. No signed release build or device testing. |

Tests used disposable schemas and local loopback services. Historical financial findings come from Phase 8. No new production reconciliation was performed.

## Decision by finding

**Verified** means the original defect was addressed and exercised locally. **Partial** means a fix exists but a material acceptance check remains. **Open** means the underlying exception or exposure remains unresolved. A local pass does not certify production.

| ID | Status | Evidence and remaining work |
| --- | --- | --- |
| UC-01 | Open | Earlier backup reproduces the INR 5,000 savings gap. Trace ten credits. |
| UC-02 | Open | Earlier backup reproduces the INR 9,000 share gap. Trace ten credits and one conflicting reference. |
| UC-03 | Open | Signing archive removal staged. Confirm key use, past access and custody. |
| UC-04 | Verified | Both transfer reversal legs, fees and journal tested. |
| UC-05 | Partial | Shared period guard and lock tests passed. Exercise remaining legacy reversal paths. |
| UC-06 | Partial | Society and branch tests passed on synthetic roles. Verify actual grants, denial paths and exported files in staging. |
| UC-07 | Verified | Long correction audit actions preserved under strict SQL. |
| UC-08 | Verified | Date changes check locks and journal consistency and record correction history. |
| UC-09 | Partial | Posted income separated from estimated interest. Finance must validate the estimate against loan schedules. |
| UC-10 | Verified | Historical results preserve activity before later reversals. |
| UC-11 | Verified | Two-bank fixture matched 1,001 lines and selected-account totals. |
| UC-12 | Partial | Statements include allocation corrections once. Validate the historical INR 2,000 correction against the original receipt. |
| UC-13 | Partial | Staff and member views agree. Confirm the historical INR 9,000 deposit classification. |
| UC-14 | Verified | Daily, recurring and fixed deposits have distinct labels. |
| UC-15 | Verified | Missing prerequisites and failed migrations stop startup. |
| UC-16 | Verified | Staff sessions use memory and HttpOnly cookies. Rotation, expiry and cross-tab logout tested. |
| UC-17 | Verified | Opt-in daily reminders, holiday handling and repeat suppression tested locally. |
| UC-18 | Partial | Restart prompt state tested. Complete a deferred update on an enrolled Play device. |
| UC-19 | Verified | Strict deposit accounting fixture passes. |
| UC-20 | Verified | ID card layout selection, preview, download and print handoff exercised. |
| UC-21 | Verified | Duplicate routes removed. Pagination, filtering and ownership tested. |
| UC-22 | Open | Two full SQL export removals staged. Review historical copies and affected credentials. |
| UC-23 | Verified | Deposit progress covers more than 100 activities. |
| UC-24 | Verified | Trial balance includes opening and closing positions. |
| UC-25 | Partial | A temporary SDK supports local debug checks. Validate a clean managed runner, instrumentation and release signing. |
| UC-26 | Verified | 305 vouchers across four pages, CSV totals and print preview verified. |
| UC-27 | Verified | Accounting tabs fit narrow screens. |
| UC-28 | Verified | Reconciliation table scrolls inside its card. |
| UC-29 | Verified | Correction Centre actions wrap. |
| UC-30 | Verified | Dashboard cards fit narrow screens. |
| UC-31 | Verified | Deposit detail table fits its container. |
| UC-32 | Verified | Overdue loan view fits narrow screens. |
| UC-33 | Verified | Staff notification tabs wrap. |
| UC-34 | Verified | Deposit reports fit narrow screens. |
| UC-35 | Verified | Loan reports fit narrow screens. |

## Required before release

1. **Finance and database owners** must identify the authoritative dataset, preserve both dated snapshots, and resolve the [historical exceptions](PHASE_8_RESULTS.md) with source documents. The same nine corrections persisted between snapshots with no overlapping member or journal IDs. The cleanup script could produce that pattern. Its historical execution is unconfirmed. Do not add correction amounts to the two ledger gaps.
2. **Security and release owners** must review earlier Git history, clones and access to signing material and database exports. Record credential and key decisions. Local ignore rules leave previous copies accessible.
3. **Engineering and operations** must assemble and test a reviewed release commit. At review time only three archive removals were staged. Required application files were still untracked. Verify actual role grants, legacy posting locks and the [recovery procedure](PHASE_9_RESULTS.md) with representative volumes and writers paused. Keep an independently verified recovery copy. The current unresolved corrections can block a restore.
4. **Mobile release owner** must verify Firebase receipt and navigation in foreground, background and terminated states, then test the Play update flow on an eligible device. A simulated provider acceptance does not establish device delivery.
