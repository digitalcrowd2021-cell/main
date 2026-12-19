# Correction Centre and receipt integrity

**PARTIALLY WORKING.** The central router enforces Super Admin at correction-centre.routes.js 22–28. A staff fixture received 403 for history. A wrong privileged password failed in the service suite. The original savings transaction and receipt survived a correction and retry. Verify every standalone reversal and edit independently before certifying exclusivity.

## Coverage by operation

| Family | Observed behaviour | Open work |
|---|---|---|
| Member master | Compatibility suite recorded district and state changes with a correction number | Compare direct edits, nominees, KYC, introducer, media and deletions with register |
| Membership fees | Adjustment case in correction-centre.js 930 | Collection, reversal and linked receipt retests |
| Shares | Account and journal updated at 963–1005 | UC-02, UC-07 and UC-12. Resolve statement reconstruction and direct links |
| Savings | Original edit at 806 and account adjustment at 1008 exercised | Cross-period edits, separate additional payments and withdrawal verification |
| FD, RD, daily | Principal and terms paths at 1054 onward. FD compatibility checks passed | Oldest visible row selected at 1087. Prove identity when several legitimate payments exist. UC-13 |
| Loans | Terms case at 1231 | Repayment corrections, accrued interest, penalties, partial disbursements and regenerated schedules |
| Transfers | Dedicated correction path at 1252 | UC-04. Compare both member statements with ordinary reversal |
| Journals and cash/bank | Adjustment and reversal cases at 1296 and 1320 | Locks, partial reversals and original-source linkage |
| Products, accounts, locks | Config edit, head edit and reopen paths at 1333–1387 | Authorizer, configuration version and reporting checks |
| Date edits | Separate restricted date route writes audit_logs | UC-08. Register and period coverage are incomplete |

The sensitive-action list includes names such as loan_repayment_reverse and share_reverse without corresponding direct cases in applyCorrection. Alternate reversal routes require independent tracing. Presence in a list alone does not prove a connected workflow.

## Evidence and unresolved history

Nine local correction rows comprise five principal adjustments, three term edits and one share adjustment. All nine have original and corrected values. Five principal adjustments have direct journal links. The share event can be found by reference only. The audit log contains other historical correction-labelled events. Different populations, legacy records and retained test logs are possible. A one-to-one reconciliation was not established.

The register uses correction_history. Date-edit routes instead write audit_logs. Snapshot JSON is useful evidence but cannot prove preservation of exact earlier printed receipts. No database triggers were visible. Append-only privileges, archived versions and tamper resistance remain NOT VERIFIED. UC-07 demonstrates loss of action precision under non-strict mode and transaction failure with strict settings.

## Approval conditions

Preserve all original journal and transaction IDs, voucher numbers, receipt images and historical values. Require adjustment lineage, effective date and posting date. Prove two concurrent requests cannot double-post, locks reject disallowed dates, genuine later payments remain distinct, and every authorized correction appears exactly once in the register, member view and relevant reports. Reconcile printed and exported versions. No consolidation, cleanup or repair script was run.
