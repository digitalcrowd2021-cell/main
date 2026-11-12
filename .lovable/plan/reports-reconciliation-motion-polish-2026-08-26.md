# Reports, Reconciliation & Motion Polish

## 1. Shared period filter on every report screen

A single reusable filter bar used by Collections, Deposit Reports, Loan Reports, Overdue & Defaulters and the member ledger:

- Financial-year selector (last 5 FYs, honouring the society's configured FY start) plus quick presets: Today, This week, This month, This FY, Custom.
- Custom range shows the two date pickers already present today.
- The selected period drives the query key so results refresh correctly, and the period label is carried into every export header.

Loan Reports and Overdue currently work "as of today" only — they gain the same period controls, and overdue aging is computed against the selected period end date.

## 2. PDF + Excel exports everywhere

Every report screen gets Excel/CSV and Print/PDF buttons that already exist on Deposit Reports, extended to:

- Collection Register (rows plus cash/bank/transfer/adjustment totals row).
- Loan Reports (portfolio summary, applications list, aging buckets).
- Overdue & Defaulters (member, loan, installments overdue, days overdue, overdue amount, penalty/interest split).
- Deposit reports gain separate exports for the DD/FD/RD summary and the maturity pipeline.

Each export header carries society name, report title, selected period and the user who generated it.

## 3. Daily collection reconciliation workflow

New screen: Collections → Reconciliation, backed by the existing `collection_batches` table.

Flow:

```text
Pick date + collector -> system pulls that day's postings
   (savings / deposits / loan repayments, split by mode)
-> staff enters counted cash / bank slip / transfer totals
-> screen shows per-mode Expected vs Counted vs Difference
-> Post & close batch  (blocked while any difference is unexplained,
   unless a remark is supplied)
-> batch becomes read-only with who/when recorded
```

Audit-friendly: differences are shown per payment mode with the underlying transaction list, the batch stores the entered totals and remarks, and closing writes an audit log entry. Reopening a closed batch requires the approve permission.

## 4. Overdue & defaulters dashboard widget

Added to the main dashboard for the selected financial year:

- Total overdue, defaulter count, and aging split (0–30 / 31–60 / 61–90 / 90+).
- Top at-risk members list (highest overdue, longest overdue) with a link straight to the loan.
- Summarised penalty and interest components for the FY.
- Animated count-up numbers and a small aging bar.

## 5. RBAC on every report and download

- Every report route stays wrapped in the permission gate; Collections uses `collections:view`, reports use `reports:view`, reconciliation posting requires `collections:create` and reopening `collections:approve`.
- Export and print buttons are hidden unless the user has `reports:export` (falls back to the module's view permission when the role lacks it), so staff who can view cannot necessarily print member documents.
- Server functions that back reports re-check permission server-side, so a hidden button cannot be bypassed.
- Ledger/passbook printing requires `reports:export`; every export action writes an audit log row (who printed what, for which period).

## 6. Attractive + motion pass

- Consistent report page shell: gradient stat cards with icon, subtle card hover lift, sticky table headers, zebra rows, tabular numbers.
- Motion via a small CSS/utility layer plus `framer-motion` for: page/section fade-and-rise on mount, staggered stat cards and table rows, animated number count-up, smooth chart mount, dialog and filter transitions.
- All motion respects `prefers-reduced-motion` and stays under ~250ms so data screens still feel fast.

## Technical notes

- New `src/components/report-filters.tsx` (FY + range presets) and `src/components/motion.tsx` (fade/stagger/count-up primitives) to avoid repetition.
- `getLoanReport` gains `from`/`to` inputs; `getDepositReport` and `listCollections` already accept ranges. New `getOverdueSummary` for the dashboard widget and reconciliation server functions (`getReconciliationDraft`, `saveCollectionBatch`, `closeCollectionBatch`) in a new `src/lib/reconciliation.functions.ts`.
- No schema change expected — `collection_batches` already stores cash/bank/transfer totals, status, collector and remarks. If a `counted_*` column set proves necessary for expected-vs-counted, that will be a small migration presented for approval first.
- Route additions: `collections.reconciliation.tsx`; navigation and diagnostics endpoint inventory updated.
