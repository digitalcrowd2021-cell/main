# 08. Financial Year Audit

**Severity:** High  
**Affected Source Files:** `src/lib/fy.ts`, `src/routes/_authenticated/ca-audit.tsx`, `src/routes/_authenticated/society.tsx`, `src/components/report-filters.tsx`  
**Affected Database Tables:** `societies` (`financial_year_start`, `registration_date`)

---

## Root Cause of `21 Sept 2026 – 20 Sept 2027` vs `1 Apr 2026 – 31 Mar 2027`

1. **Database Value:**  
   In `societies`, `registration_date = '2026-09-17'` and `financial_year_start = '2026-09-21'`.
2. **Frontend FY Resolver (`src/lib/fy.ts:13-32`):**  
   `financialYearFor(on, configuredStart)` extracts `startMonth` and `startDay` from `session.society.financial_year_start`:
   - When `financial_year_start = '2026-09-21'`, it computes FY start = `2026-09-21` and end = `2027-09-20` (`FY 2026-27`).
   - When `financial_year_start` is `null` or unset, it falls back to `startMonth = 3, startDay = 1` (**`1 April – 31 March`**).
3. **Why Both Dates Appear:**
   - `CA & Auditor Portal` (`ca-audit.tsx:47-49`), `Accounting` (`accounting.index.tsx:68`), and `usePeriod()` (`report-filters.tsx:22`) pass `session?.society?.financial_year_start`, producing **`21 Sept 2026 – 20 Sept 2027`**.
   - Reports/environments where `financial_year_start` is `null` or `2026-04-01` (or custom date filters are set to standard Indian FY) use **`1 April 2026 – 31 March 2027`**.
4. **Timezone / Date Handling Note (`src/lib/fy.ts:17-18`):**  
   `new Date("2026-09-21")` parses as UTC midnight (`2026-09-21T00:00:00Z`), while `getMonth()` / `getDate()` read local timezone—safe in `IST (+05:30)` (`05:30` same day), but unsafe in negative UTC offsets (would shift to Sept 20). Parsing `YYYY-MM-DD` strings directly without `Date` timezone conversion is safer.
5. **Posting Date vs Creation Date:**  
   Backend P&L (`ca-audit.routes.js:36`) correctly filters by accounting date `je.entry_date`, not `created_at`.

---

## Recommended Correction (Phase 2)

- Confirm with Society Management / CA whether the statutory Financial Year is **1 April – 31 March** (`financial_year_start = '2026-04-01'` or `NULL` with default April 1).
- Separate **"Society Operations Start Date"** (`2026-09-21`) from **"Statutory Financial Year Start"** (`April 1 – March 31`) so FY presets align with Indian Income Tax / Co-operative Audit standards while preserving custom reporting date ranges.
