# Phase 3 member deposits

Implemented locally. All verification used synthetic members in isolated MariaDB schemas. No live balances, receipts or notification preferences changed.

| Finding | Result |
| --- | --- |
| UC-13 | Member and staff statements exclude linked consolidation rows and retain standalone deposits. Both showed the same 104 transaction IDs for one test account. The historical receipt investigation remains open. |
| UC-14 | Daily, recurring and fixed deposits have separate labels. The member dashboard includes daily balances and the deposit screen shows per-account activity, revisions and reversals. |
| UC-17 | Daily collection reminders have a separate society setting in Notifications, off by default. The scheduler checks society time in IST, working days, holidays, account status, maturity, visible collections, disabled events and duplicate claims. |
| UC-23 | Per-account installment counts use the complete transaction history. The recurring reminder and portal use the same schedule. Tests covered 101 installments, a second recurring account, a reversed payment, a consolidated row and an additional deposit. |

## Rules and limits

- Each positive, unreversed, standalone transaction recorded as an installment counts once. Additional deposits, collections and interest do not settle scheduled installments. The schedule starts one frequency interval after opening. Monthly dates follow the opening day and clamp to month end. This changes displayed progress and reminders only.
- Staff date-range statements report the closing balance at the end of the selected range. An idle period carries the preceding balance.
- The synthetic ₹9,000 additional deposit stayed visible. The historical ₹9,000 row identified in the audit was already linked to another receipt. Its original documentation is still needed to decide whether the link was correct. No backfill or reclassification was performed.
- Daily reminders use the existing notification channels. Confirm the society's member consent requirements before enabling them. No real provider delivery or physical-device testing was performed.

## Local verification

The 23 server tests, isolated push queue integration checks and frontend production build passed. Chromium tests covered login, dashboard navigation, deposit labels, progress, revised and reversed activity, earlier transactions and horizontal overflow at 320 × 568, 390 × 844 and 1366 × 860.
