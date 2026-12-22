# Test execution and limitations

The review spanned 18–19 December 2026 local session dates. Node 24.22.1, Windows, MariaDB, Nitro and headless Chromium. Work ran in a temporary copy using existing dependencies. Source inventory covers the working tree including uncommitted changes. Compared frontend, API and native Java sources showed no difference at scan time. No live writes, real communications or deployment.

## Isolation

Only schema metadata and aggregate SELECT checks ran against configured local MySQL. A separate loopback MariaDB instance on 35489 used definitions without source rows. Tests created synthetic societies, users and transactions there. Fixture teardown was confined to the disposable environment. The API copy omitted the original environment, uploads and backups. Test-specific edits in the temporary copy added fixture routes and schema coverage, not product fixes.

## Execution record

| Check | Outcome | Evidence |
|---|---|---|
| Production build and start | WORKING | npm run build, Nitro served on 5189. Separate member shell built. |
| Dependency trees | WORKING for resolution | npm ls --depth=0 and npm ls --all --offline in root and server returned zero. |
| Backend startup | PARTIALLY WORKING | Schema-only boot on isolated host. Expenses and CA seed role FK failures while health reported success. |
| node --test *.test.js | WORKING | 20 passed, 0 failed, 0 skipped. Classes include membership PDFs, card layout, authenticated QR payments and session tests. |
| member-browser.e2e.js | WORKING | Eight checkpoints including login, restart, retry, rotation, logout and inactivity. |
| member-features.e2e.js | BROKEN as supplied | Five browser checkpoints passed. Bulk ID test timed out on Custom at line 188. Temporary Other layouts step passed through preview and printing. |
| test-support/push-integration.mjs | WORKING for queue assertions | Five checkpoint groups. Provider intentionally unavailable. No delivery evidence. |
| scripts/test-deposit-accounting.mjs | BROKEN as supplied | Required joined_date missing. After providing the date to a temporary fixture, ten checks passed including FD, RD, daily, interest, insufficient balance, reversal, closure and ₹22,700 per side. |
| scripts/test-correction-centre.mjs | BROKEN under strict SQL | Action too long at line 203. Session-only non-strict compatibility run passed 14 checkpoints with seven history records and ₹7,800 per side. Truncation remains a defect. |
| Additional service and API journey | WORKING in stated scope | Member creation with synthetic KYC, savings open 125, edit to 150, replay, same identity, same receipt, one register row, matching running and account balances, both trial balances, balanced balance sheet, zero P&L. First P&L attempt lacked a fixture table. Included loan_disbursements and repeated successfully. |
| Version policy and authorization | WORKING for tested cases | Super Admin heading present and Numbering heading absent. Saved and reloaded version 9. Anonymous admin read 401, staff read and history 403, authorized actions 200. |
| Loan schedule checks | WORKING for invariants | 3 frequencies × 2 methods × 3 policies × 2 day bases. ₹10,000.17 over three months at 12% from 2026-01-01. Principal conserved to paise, dates increasing, amounts nonnegative, final balance zero, upfront-only periodic interest zero. Separate 36,500 at 10% for 30/365 gave 300 interest and 36,200 net. |
| Route smoke | WORKING for navigation only | All 61 URLs at both widths returned 200 on intended path, visible document text observed. Nine mobile document overflow cases. |
| Android | NOT VERIFIED | No SDK or connected device. Offline Gradle stopped before tests. Existing release AAB signature check passed. |

A smoke result is not a full page result. The browser loaded each page for a public, member or Super Admin fixture, with synthetic IDs for dynamic URLs. Browser observations in COMPLETE_PAGE_INVENTORY.csv are keyed by width. Array positions are HTTP status, path matched, body text length, excess document width in px, heading count, DOMContentLoaded end in ms and observed errors. A 650 ms post-navigation interval cannot capture all late responses. Request observations exclude server-to-server fetches.

## Specific controls and outstanding tests

- Verified member name/ID selection in tested flows, state filtering, dependent district reset, introducer selection and clearing, self exclusion, legacy district persistence, gallery QR, recipient account selection, MPIN and PDF controls. No universal coverage of mobile, loan, deposit, receipt, payment source or correction reference search.
- API and button inventories are navigation aids. Static signal absence is not proof of disconnection. No universal authorized/denied matrix, output validation audit, race test, independent source-document review or full search/form automation was completed.
- Approval gates include all remaining role and branch combinations, complete loan lifecycle and closure, additional corrections and report exports, offsite recovery, signed builds, hardware back, Play eligibility, FCM delivery, biometric restoration and physical printers.

## Observed browser API responses

| Method | Normalized endpoint | HTTP |
|---|---|---|
| GET | /api/accounting/account-heads | 200 |
| GET | /api/admin/notifications/logs | 200 |
| GET | /api/admin/notifications/overview | 200 |
| GET | /api/admin/transfer-settings | 200 |
| GET | /api/admin/transfers | 200 |
| GET | /api/admin/transfers/dashboard | 200 |
| GET | /api/admin/transfers/disputes | 200 |
| GET | /api/admin/transfers/reports | 200 |
| GET | /api/admin/transfers/security | 200 |
| GET | /api/app-version/admin | 200 |
| GET | /api/auth/session | 200 |
| GET | /api/auth/signup-open | 200 |
| GET | /api/dashboard | 200 |
| GET | /api/member/beneficiaries | 200 |
| GET | /api/member/deposits | 200 |
| GET | /api/member/id-card | 200 |
| GET | /api/member/loan-payments | 200 |
| GET | /api/member/loans | 200 |
| GET | /api/member/me | 200 |
| GET | /api/member/mpin/status | 200 |
| GET | /api/member/notifications | 200 |
| GET | /api/member/savings | 200 |
| GET | /api/member/transfer/consent | 200 |
| GET | /api/member/transfer/history | 200 |
| GET | /api/membership-fees | 200 |
| GET | /api/membership-fees/member/:id | 200 |
| GET | /api/membership-fees/reports | 200 |
| GET | /api/verify/member/:id | 200 |
| GET | /api/wallet/transfers | 200 |
| POST | /api/ca-audit/balance-sheet | 200 |
| POST | /api/ca-audit/profit-loss | 200 |
| POST | /api/ca-audit/trial-balance | 200 |
| POST | /api/correction-centre/history | 200 |
| POST | /api/correction-centre/search | 200 |
| POST | /api/date-edit/report | 200 |
| POST | /api/member-auth/challenge | 200 |
| POST | /api/member-auth/login | 200 |
| POST | /api/member-auth/refresh | 200 |
| POST | /api/members/list | 200 |

These are distinct tuples. Dynamic identifiers were normalized. Anonymous, role-denial and service tests were recorded separately above.
