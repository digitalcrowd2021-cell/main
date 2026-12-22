# 11 — Search Performance Audit

## 1. Search Entry Points Audited

1. **Global Header Search (`src/components/app-shell.tsx:312-387`)**
   - Uses `250 ms` debounce + `latestQueryRef` race guard + minimum `2` chars.
   - **Issues:** Calls `useServerFn(searchEverything)` (Nitro `:8080` → Express `:4000` double-hop); lacks `AbortController` cancellation for in-flight HTTP requests; triggers error toast for roles without `members:view`.

2. **Shared `MemberPicker` (`src/components/member-picker.tsx:20-238`)**
   - Used across Savings, Loans, Deposits, Shares, Membership Fees, and Fund Transfers.
   - Uses `180 ms` debounce and TanStack Query caching (`staleTime: 30_000` for search, `60_000` for single fetch).
   - **Critical Bottleneck (`PERF-SRCH-01`):** `MemberPicker` calls `useServerFn(listMembers)` → `POST /api/members/list`, which:
     1. Proxies through Nitro SSR (`:8080`).
     2. Executes leading-wildcard `LIKE '%term%'` across `members.full_name`, `members.member_number`, `members.mobile` **plus** 3 correlated `EXISTS` subqueries (`savings_accounts`, `deposit_accounts`, `loan_applications`) **plus** 2 correlated scalar subqueries (`primary_account`, `nominee_count`).
     3. **Reads `photo_url` from disk and base64-encodes `photo_data_url` for all 15 returned members** on every keystroke batch, even though `MemberPicker` never displays photos (`displayLabel` only uses `full_name`, `member_number`, `primary_account`).

3. **Module Table Searches (`savings.routes.js`, `loans.routes.js`, `deposits.routes.js`, `audit.routes.js`)**
   - All use leading-wildcard `LIKE '%term%'`, which forces full index/table scans instead of prefix/B-tree range scans (`term%` when searching `member_number`, `account_number`, `mobile`, `receipt_number`, `voucher_number`).

## 2. Recommended Search Optimizations
1. Create or use a lightweight `/api/members/picker` (or `compact: true` flag on `/members/list`) that **never** calls `readMemberPhoto`, drops `nominee_count`, and returns only `{ id, member_number, full_name, mobile, primary_account }`.
2. Call `api.post` directly instead of `useServerFn` in `GlobalSearch` and `MemberPicker`.
3. For exact/prefix identifiers (`MEM-`, `LA/`, `SB`, mobile digits, `voucher_number`, `receipt_number`), use prefix `LIKE 'term%'` where appropriate so MySQL B-tree indexes (`uq_members_society_number`, `uq_members_mobile`, `uq_savings_accounts_number`, `uq_loan_app_number`) can be used.
