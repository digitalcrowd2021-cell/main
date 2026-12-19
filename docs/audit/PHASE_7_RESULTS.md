# Phase 7 — Staff mobile layouts and journal pagination

Local production build verified on 19 December 2026. All records used for testing were synthetic.

## UC-27 through UC-35

Chromium reproduced document overflow on all nine routes at 320 and 390 pixels. Tabs and action buttons now wrap, narrow grids use a single constrained column, and wide tables can scroll within their cards. Dashboard activity and report headers can wrap.

After the changes, accounting, collection reconciliation, correction centre, dashboard, deposit detail, overdue loans, notifications, deposit reports and loan reports all fit the document width at 320, 390 and 1366 pixels. The journal passed at the same widths with populated ledger lines.

## UC-26

The existing journal query already returned the full filtered range. The accounting controls test confirmed 1,004 entries. The new Chromium test verified 305 distinct vouchers across four pages of 100, 100, 100 and 5 and a search from the last page. Pagination controls and voucher headers now wrap. The server still sends all matching entries in one response. Production-scale performance was not measured.

## Verification scope

From page four at 1366 pixels, the downloaded journal CSV contained all 305 vouchers and 610 ledger lines. Debit and credit each totaled 3,050. After filtering for one voucher at 390 pixels, the CSV contained two lines with debit and credit of 10 each. Both print previews matched the expected voucher sets and line counts. Physical printing and the operating system's Save as PDF dialog were not tested.

The production build, TypeScript check, accounting controls, server/staff-layout.e2e.js and Git whitespace check passed. The layout test measures document width on initial views in Chromium. It does not exercise every tab, dialog or physical device. Phase 6 release holds still apply. No deployment or live database change was made.
