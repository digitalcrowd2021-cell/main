# 16 — Regression Testing Plan

Before and after implementing any optimization from `15-optimization-roadmap.md`, run the following non-negotiable verification suite:

## 1. Authentication, Session & RBAC Regression
- **All 8 Roles (`super_admin`, `society_admin`, `manager`, `accountant`, `loan_officer`, `cashier`, `staff`, `ca_auditor`):**
  - Verify login redirects to `/dashboard` without extra `/auth/session` call when cache-seeded.
  - Verify F5 reload on deep route (e.g. `/loans`, `/accounting/journal`, `/ca-audit`) preserves session without redirect loop.
  - Verify immediate 401/redirect after `/logout`, `/change-password`, user deactivation, and role permission revocation (validates `requireAuth` cache invalidation).
  - Verify multi-tab logout sync via `localStorage` event.

## 2. Member Search, Pickers & Photo/Signature Safety
- Verify `MemberPicker` returns results by name, `MEM-` number, mobile, and account number across Savings, Loans, Deposits, Shares, Membership Fees, and Fund Transfers.
- Verify `members.index.tsx` and `members.$id.tsx` still display member photos/signatures properly after removing base64 blobs from `POST /api/members/list`.
- Verify `savings/withdrawal-context` still displays photo + signature and logs `view_withdrawal_identity` audit events.

## 3. Financial Integrity & Accounting Accuracy
- Verify double-entry Trial Balance (`Total Debit === Total Credit`), Balance Sheet (`Assets === Liabilities + Equity`), Profit & Loss, and Wallet Summary (`Cash 1000 + Bank`) match **to the paisa** before and after SQL aggregation/index changes.
- Verify Savings deposit/withdrawal, Loan disbursement/repayment, FD/RD transactions, and Fund Transfers (including ₹500 minimum balance lock and `numbering_series`) remain atomic and idempotent.

## 4. PDF Exports, Charts & Printing
- Verify `exportToCsv`, `exportToPdf`, and `downloadTablePdf` work in Accounting, CA Audit, Loans, Savings, Deposits, and Members after lazy-loading `jspdf` and `html2canvas`.
- Verify Dashboard charts (`recharts`) and `QrScannerDialog` (`jsQR`) render and scan cleanly after `React.lazy` splitting.

## 5. Live Performance & Network Verification Gate
- Capture live P50/P95 API latencies, TTFB, LCP, INP, and CLS on `https://www.unitycredit.in` vs `http://localhost:8080` and verify all Phase 1–2 targets in `14-performance-baseline.md` improve without public caching of any `/api/*` response.
