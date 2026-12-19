# Phase 1 implementation and remaining decisions

19 December 2026. Local working tree only. The original audit reports describe the earlier snapshot. This supplement records follow-up work against the [issue register](MASTER_ISSUE_REGISTER.csv).

## Reconciliation

UC-01 and UC-02 remain open. The configured local database contained the following unmatched credits. Production identity is unconfirmed. The dates below come from journal creation timestamps. The business dates on all 20 entries were earlier than their creation dates.

| Created | Members missing both accounts | Savings 2000 | Shares 3000 |
|---|---:|---:|---:|
| 29 November 2026 | 8 | ₹4,000 | ₹7,200 |
| 5 December 2026 | 2 | ₹1,000 | ₹1,800 |
| Total | 10 | ₹5,000 | ₹9,000 |

The same ten member records exist on both sides. Each has one ₹500 savings opening credit and one ₹900 share credit. One of the share references matches a transaction number for a different member, amount and journal. The number alone cannot establish a valid link. The evidence does not establish when or why the accounts became absent. The separate ₹2,000 share correction from UC-12 is already included in account balances.

Run `node server/scripts/reconcile-member-ledgers.mjs` for the read-only aggregate comparison. Exit code 2 means at least one member position differs. The optional `--vouchers` flag includes internal member IDs and voucher references for restricted local review. Do not commit or distribute that output. The script uses one consistent read-only transaction and prints no names or contact details. The current comparison assumes account ownership can be resolved through members.

Finance should reconcile each exception against original receipts, share certificates, cash or bank evidence, historical account records and protected backups. Use society, member and journal identities together. Record the source documents and the decision for each discrepancy before proposing an adjustment or restoration. No changes to existing transactions, balances or numbering have been made.

## Controls implemented

| Issue | Local change | Remaining verification |
|---|---|---|
| UC-03 | Removed android/signing.zip from the Git index and ignored signing archives. Preserved the local archive. | The removal is staged. Earlier history and other copies remain. Release owner must confirm actual key use, custody and replacement requirements before signing. |
| UC-04 | Correction Centre uses the transfer reversal service for SUCCESS and UNDER_REVIEW. Validates source links and balances, reverses the journal and both savings legs with the fee, and retains correction history. Blocks isolated edits or reversal of a transfer leg. | High-risk reversals must use the existing two-person Fund Transfers workflow. A standalone savings transfer without a corresponding transfer record needs separate review. |
| UC-05 | Posting and reversal share a period check that propagates database failures. Reversal locks the original entry and checks ownership, totals and earlier reversals. Journal-less legacy reversal branches also check the period. | Independently exercise every product and legacy variant. The separate date-edit path in UC-08 remains open. |
| UC-06 | Scoped accounting, CA, expense and wallet books to the resolved society, including report drilldowns and period locks. Restricted the Correction Centre and affected reversal routes. | Journals have no branch key. Branch-assigned users are denied society-wide books and affected actions, including privileged users with branch assignments. Validate the branch policy before rollout. Other modules and exports still require independent access testing. |

## Evidence

- All 21 Node server tests passed against a disposable local MariaDB instance seeded with synthetic records. No test requests went to production.
- The accounting controls test used two societies, foreign voucher and account head checks, trial balance, P&L, balance sheet, books, branch denial, ambiguous assignment denial, locked dates, an unavailable lock lookup and two concurrent reversal attempts. Exactly one reversal succeeded.
- The member feature test exercised a fee-bearing QR transfer correction, matching passbook links and balances, duplicate request replay, a locked period, denial of a high-risk correction, rejection of the same approver and a successful second approver.
- The push queue integration suite passed without provider delivery. The extra deposit suite passed using the temporary fixture with a joined date. The correction suite passed using a temporary non-strict session. UC-07 and UC-19 remain open under the original strict conditions.
- Both reconciliation modes were run read-only on the configured database. The detailed run returned 20 exceptions and one reference collision. No identifying results were saved in this report.

Release remains on hold pending finance review, key custody review, remaining role and product tests and deployment approval.
