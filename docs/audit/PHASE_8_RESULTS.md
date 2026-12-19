# Phase 8 — Financial reconciliation

19 December 2026. **Hold financial sign-off.** The configured local XAMPP database contained one society, two members and nine journals. Its scope differs from the prior audit. The cause of that difference is unknown. A temporary loopback MariaDB instance ran with global read-only mode enabled and scheduled events disabled. Queries used read-only snapshots. The instance was stopped afterward.

## Current balances in INR

| Account | Subledger | General ledger | Difference |
| --- | ---: | ---: | ---: |
| Savings 2000 | 6,000 | 6,000 | 0 |
| Share capital 3000 | 1,800 | 1,800 | 0 |
| Fixed deposits 2100 | 10,000 | 10,000 | 0 |

All nine journals balanced individually. Total debits and credits were 23,000 each. No duplicate voucher numbers within a society or orphaned journal lines were found. Two share purchases and one fixed deposit opening matched their postings. Both savings deposits matched after including the linked adjustment for one edited deposit. No consolidated deposit rows were present. No recurring or daily deposit balances were available to test.

## Applied correction exceptions

Nine of ten checked corrections lacked both the referenced member and target account in this snapshot. Counts below overlap with the missing member count.

| Action | Records | Finding |
| --- | ---: | --- |
| Fixed deposit principal | 5 | All five stored adjustment journal IDs failed to resolve. No matching correction references. |
| Fixed deposit terms | 3 | Target records unavailable. No monetary journal expected for these zero differences. |
| Share allocation | 1 | INR 2,000 difference with no adjustment journal ID or matching correction reference. |
| Savings edit | 1 | Member, transaction and adjustment journal matched. |

From the server directory run `node scripts/reconcile-member-ledgers.mjs` and `node scripts/reconcile-correction-links.mjs`. The first returned 0. The second returned 2 as designed for exceptions. The new script checks applied share allocations, deposit principal, terms and transaction adjustments, and savings or deposit transaction edits. It emits aggregate counts. A missing link alone does not establish a financial loss.

## Evidence required

Keep UC-01, UC-02, UC-12 and the historical portion of UC-13 open. Compare the original dated audit snapshot and authorized receipts with the current data, including the prior INR 5,000 savings and INR 9,000 share gaps and the consolidated INR 9,000 deposit. Confirm whether the correction history belongs to a different restore or data set before proposing any linkage. Preserve existing evidence. No entries were posted, relinked, deleted or restored.

## Follow-up — offline comparison of December 19 backups

The two latest local SQL files were parsed as text without executing their SQL. Times below are local file modification times, not verified event times. SHA-256 fingerprints identify the files inspected and do not establish provenance.

| File time | Members | Journals | Corrections | Corrections with target records |
| --- | ---: | ---: | ---: | ---: |
| 00:53:33 | 16 | 47 | 9 | 9 |
| 00:59:57 | 1 | 4 | 9 | 0 |

- Earlier file SHA-256 `767949be3f1e172dd3ffd8ca4b81b5de47626f3e36ffe6acb3bd8ca38154bf94`
- Later file SHA-256 `00b70bf50257a7ba9b15f4955e040d6ce5d4ded91cc114643927eb0032f505bb`

All nine parsed correction rows were identical between files. No member IDs or journal IDs overlapped. The current database's nine applied corrections with missing members matched the backup correction ID set by count and the first 16 hexadecimal characters of the SHA-256 digest of sorted, comma-separated IDs. The evidence shows a change in dataset composition. It does not identify the operation or operator.

The earlier file reproduces UC-01 and UC-02. Savings GL 17,600 exceeded accounts 12,600 by 5,000. Share GL 23,700 exceeded accounts 14,700 by 9,000. Each gap involved ten lines for members lacking corresponding accounts. None of those lines had a transaction linked by journal ID. One share reference also appeared as a transaction number, so reference matching alone is unsafe.

All five principal changes had matching journal IDs and matching member amounts in the earlier file. The share adjustment had no stored journal ID but one matching correction reference and matching member amount. Three consolidated deposit rows comprised two 90,000 principal correction credits and a 9,000 deposit. Verify the original deposit receipt before deciding how to classify it.

Preserve both files under restricted access. Obtain the authorized dataset identity, restore or reset logs and source receipts. Do not merge the earlier members or journals into the later database based on matching correction IDs. The later snapshot's zero balance differences do not resolve the earlier exceptions.
