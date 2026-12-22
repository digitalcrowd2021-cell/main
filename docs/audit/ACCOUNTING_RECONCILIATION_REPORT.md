# Accounting reconciliation

**Hold financial sign-off.** One local society, all available dates, INR. This is an aggregate comparison of recorded amounts. It provides no assurance that the physical cash, bank statement, opening balances, source vouchers or production database agree.

## Member balances and root causes

| Position | Subledger | GL net | GL excess | Evidence |
|---|---:|---:|---:|---|
| 2000 savings | 12,600 | 17,600 | 5,000 | 5 accounts reconstruct from deposits. 10 additional credits have a member but no account or linked savings transaction. |
| 3000 share capital | 14,700 | 23,700 | 9,000 | 6 accounts equal quantity × value. 10 credits lack accounts and linked transactions. |
| 2100 FD | 10,109,999.89 | 10,109,999.89 | 0 | 3 active accounts, 2 member groups. Both groups tie. |
| 2200 RD | 0 | 0 | 0 | Debit and credit of 10,000. No current RD account. Trace the reclassification before accepting historical mapping. |
| 2300 daily | No rows | 0 | — | Local chart confirms Daily Deposits, liability. No activity. |
| 1200 member loans | No rows | 0 | — | No applications, disbursements or repayments available. |
| 2400 interest payable and 2410 unearned interest | No independent schedule | 0 | — | Liability headings confirmed. No posted movement. |

Method — group account balances by member and union with signed credits less debits per liability or equity head. Compare each group before summing. Validate unmatched lines by left joins to members, account ownership and transaction journal IDs. Ten member groups differ in each of savings and shares. No journal member ID lacked a member. Whether old imports, subsequent changes or a different process produced the unmatched rows is unresolved. Do not assume a deletion or post a balancing plug.

Six share purchases total ₹12,700. A separate ₹2,000 share correction matches a journal by reference but has a null direct adjustment link. This explains the account-to-purchase gap independently of the ₹9,000 excess. Current share adjustment code changes the account without inserting a share transaction. Verify the historical implementation before assigning cause.

Three deposit openings match current FD balances in aggregate. Two revised opening amounts differ from the original journal amounts. Five principal adjustments have corresponding journals. Three consolidated rows total ₹189,000, including a ₹9,000 deposit. Staff statements exclude linked rows but member activity fetches all. A receipt-level reconstruction and evidence of whether the deposit was genuine remain outstanding. Do not consolidate by amount or date alone.

## Ledger controls

47 entries and 94 lines. Total debits and credits each ₹10,164,176.89. Zero entries with fewer than two lines, unequal sides or header amount differences. Zero invalid one-sided amounts or cross-society head joins. No current negative savings balance, account-to-signed-transaction difference or repeated sampled voucher/receipt groups. No reversal journals, transfers or period locks in the snapshot. A zero count cannot validate rejection or reversal behaviour.

| Code | Type | Lines | Debit | Credit |
|---|---|---|---|---|
| 1000 | asset | 46 | 10151599.89 | 2577.00 |
| 1010 | asset | 1 | 1000.00 | 0.00 |
| 1200 | asset | 0 | 0.00 | 0.00 |
| 1510 | asset | 1 | 1000.00 | 0.00 |
| 2000 | liability | 15 | 0.00 | 17600.00 |
| 2100 | liability | 8 | 0.00 | 10109999.89 |
| 2200 | liability | 2 | 10000.00 | 10000.00 |
| 2300 | liability | 0 | 0.00 | 0.00 |
| 2400 | liability | 0 | 0.00 | 0.00 |
| 2410 | liability | 0 | 0.00 | 0.00 |
| 3000 | equity | 17 | 0.00 | 23700.00 |
| 4200 | income | 3 | 0.00 | 300.00 |
| 5400 | expense | 1 | 577.00 | 0.00 |

Cash 1000 nets ₹10,149,022.89. Bank 1010 nets ₹1,000. Other asset 1510 nets ₹1,000. Total assets ₹10,151,022.89 equal liabilities ₹10,127,599.89 plus capital ₹23,700 less loss ₹277. Income ₹300 less expenses ₹577. This arithmetic tie does not resolve member discrepancies. Cash count and bank confirmation are outstanding.

## Interest and reporting

The configured mappings match server/src/lib/util.js 66–71 and migrate-ca-upgrade.js 109–122. That migration renames a legacy 2300 recurring label. Verify historical postings independently before any mapping decision. No account was changed.

Loan disbursement supports 2410 by default and a 4000 direct-income option in loans.js 702 and 1017. CA profit and loss calculates eligible days, caps against period activity, then includes a separate 2410 amount in income. A prior balance with no new credit can be excluded. No approved policy, deferral schedule or release reconciliation was supplied. Obtain the applicable policy and match earned portions, unearned closing amounts and posted releases across periods before accepting either treatment. No income recognition was performed.

Other material exceptions are UC-04–06, UC-08–11, UC-23–24 and UC-26. Standard trial balance uses movements as closing, CA filters reversals regardless of their date, and book totals can be truncated. Journal balancing is necessary but does not verify source selection, payment mode, member attribution or period correctness for every posting.

## Isolated evidence

A new member and savings account, ₹125 opening deposit corrected to ₹150 and replay produced one history record and unchanged receipt and transaction identity. Trial balance was ₹150 each side, closing assets and liabilities ₹150, P&L zero. Deposit fixture closed with ₹22,700 per side. Loan maths tests exercised 36 combinations. See TEST_EXECUTION_REPORT.md for fixture limitations. Historical branch, collection, expense, opening balance, loan payoff and reversal completeness remain NOT VERIFIED.
