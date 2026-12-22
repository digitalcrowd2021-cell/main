# Unity Credit system audit

**Decision requested — hold release approval and authorize investigation of the P0 items first.** This review found real ledger gaps in the configured local database. It does not establish a production loss. Confirm environment identity and record provenance before any accounting decision. No remediation, live test entries, deployment or data changes were made.

The configured database contains one society. All 47 journals balance, yet GL savings exceed accounts by ₹5,000 and share capital exceeds accounts by ₹9,000. Ten unmatched postings per head explain those gaps. The separate ₹2,000 share history difference is already included in the account balance. Do not add it to the GL differences.

**App Version Management is correctly routed.** A Super Admin browser rendered its heading at /settings/app-version with zero Numbering & Settings headings. The separate /settings route uses settings.index.tsx. Staff received 403 from version administration and correction history. Actual Play delivery remains open.

## Measured scope

| Population | Count | Basis |
|---|---|---|
| Source and configuration files | 376 | Text inventory including migration and test inputs |
| Source modules | 28 | Non-overlapping file groups below. Separate from RBAC modules |
| Pages | 61 | Addressable route components including entry and dynamic routes |
| Frontend routes | 64 | 61 pages, two pathless layouts and root. 63 createFileRoute declarations |
| Functions | 4530 | AST implementations plus supplemental language matches, including callbacks |
| API method and path pairs | 255 | 257 mounted registrations including aliases and shadowed handlers |
| Tables | 64 | Configured local base tables |
| Database roles | 8 | Member is a separate identity, not a ninth stored role |
| Permissions | 202 | 25 permission modules |
| Accounting risk issues | 12 | Register classification |
| Security risk issues | 4 | Register classification |
| P0 | 6 | Priority in MASTER_ISSUE_REGISTER.csv |
| P1 | 13 | Priority in MASTER_ISSUE_REGISTER.csv |
| P2 | 15 | Priority in MASTER_ISSUE_REGISTER.csv |
| P3 | 1 | Priority in MASTER_ISSUE_REGISTER.csv |

The 35 findings include observed failures, data exceptions and design risks. P0 indicates potential impact and need for immediate review. It does not imply every scenario occurred. Source snapshot includes uncommitted work. File hashes identify the reviewed text. Counts refer to this working tree, not a released binary.

## Feature decisions

| Status | Count |
|---|---|
| WORKING | 24 |
| PARTIALLY WORKING | 33 |
| BROKEN | 4 |
| NOT IMPLEMENTED | 1 |
| NOT VERIFIED | 79 |
| ACCOUNTING RISK | 12 |
| SECURITY RISK | 1 |
| DUPLICATE | 1 |
| NOT CONNECTED | 0 |
| NOT APPLICABLE | 0 |

The denominator is 155 checks, comprising 149 role-specific bullets from section 4 of the request and six additional checks listed last. Each has one outcome. A working result applies only to the stated scenario. Partial results identify the limited evidence. Risk counts here are feature rows. Overall risk totals above count unique register issues. Lack of a match alone does not establish missing code.

## How to use the evidence

Start with [priorities](PRIORITIZED_FIX_PLAN.md), [accounting](ACCOUNTING_RECONCILIATION_REPORT.md), [the issue register](MASTER_ISSUE_REGISTER.csv) and [execution evidence](TEST_EXECUTION_REPORT.md). Consult [database](DATABASE_AUDIT.md), [security](SECURITY_AUDIT.md), [corrections](CORRECTIONS_SYSTEM_AUDIT.md), [Android](ANDROID_APPLICATION_AUDIT.md), [printing](PRINT_AND_PDF_AUDIT.md) and [operations](PRODUCTION_READINESS_REPORT.md) for scope limits.

- COMPLETE_FILE_INVENTORY.csv covers project text returned by ripgrep including hidden project files, excluding dependencies, builds, generated router and Capacitor glue, assets, secrets, user uploads, backups, binaries, data directories, documentation and prior audit outputs. SQL exports were treated as source text, never executed. Package lock integrity was assessed separately via installed trees. SHA-256 is of decoded source encoded as UTF-8.
- COMPLETE_FUNCTION_INVENTORY.csv uses TypeScript AST nodes with bodies including methods, closures and callback contexts. Java, SQL, Python and PowerShell use declaration patterns. Callback labels can repeat. Line and file identify scope. Import and symbol matches are candidates, not a complete runtime call graph. Repeated bodies over 160 characters and single mentions need human confirmation.
- COMPLETE_PAGE_INVENTORY.csv records local control signals, button counts, route gates, inferred API and table candidates and measured browser results. Wrapper components, aliased routes and shared libraries can hide or overstate features. Blank fields mean no direct signal. The two wallet paths reuse AccountingWalletPage. Member Ledger sidebar opens member selection. No duplicate canonical page path was found.
- COMPLETE_API_INVENTORY.csv expands router mounts, two media loops, aliases and health. Each controller line points to its registration. Client matching uses URL literals, dynamic segments and shared imports. Empty caller fields require investigation of server functions, optional integrations and aliases. Direct SQL, schemas and middleware signals can omit transitive controls. Observed HTTP codes alone show reachability. WORKING refers to an asserted case, not all parameter combinations.
- ROLE_PERMISSION_AUDIT.csv lists all permission rows and explicit role grants plus the Super Admin override. See security report for access tests. File-level issue IDs are context, not a claim that every function in that file fails.
- Static classifications default to NOT VERIFIED. Individual files and functions were machine-indexed with focused source review. Full manual review of every path, button, validation branch, role and device was not established. No completion percentage is inferred.

## Source grouping

| Group | Files |
|---|---|
| Access | 10 |
| Accounting | 14 |
| Android | 36 |
| Backup | 4 |
| Cards | 7 |
| Collections | 6 |
| Compliance | 4 |
| Corrections | 10 |
| Dashboard | 3 |
| Deposits | 5 |
| Documents | 6 |
| Fees | 6 |
| Legacy SQL | 11 |
| Loans | 12 |
| Member portal | 32 |
| Membership | 23 |
| MySQL | 7 |
| Notifications | 9 |
| Operations | 7 |
| Platform | 59 |
| Reports | 13 |
| Savings | 9 |
| Shares | 5 |
| Society | 5 |
| Tests | 8 |
| Transfers | 15 |
| UI | 47 |
| Version | 3 |

## Feature evidence

| Area | Feature | Status | Scope |
|---|---|---|---|
| Society Management | Society Profile | NOT VERIFIED | No complete functional assertion |
| Society Management | Branch Management | NOT VERIFIED | No complete functional assertion |
| Society Management | Numbering & Settings | NOT VERIFIED | No complete functional assertion |
| Society Management | Business Configuration | NOT VERIFIED | No complete functional assertion |
| Society Management | App Version Management | PARTIALLY WORKING | Correct heading and policy API tested. Play delivery open |
| Member Management | Member Registration | PARTIALLY WORKING | Synthetic member and KYC created through service. Full onboarding open |
| Member Management | All Members | PARTIALLY WORKING | List opened and two records selected. Full paging open |
| Member Management | Member Profile | WORKING | Edit, district dependency, introducer exclusion, save and reload in browser |
| Member Management | Member Editing | WORKING | Edit, district dependency, introducer exclusion, save and reload in browser |
| Member Management | KYC | PARTIALLY WORKING | Synthetic member and KYC created through service. Full onboarding open |
| Member Management | Nominee | NOT VERIFIED | No complete functional assertion |
| Member Management | Introducer | WORKING | Edit, district dependency, introducer exclusion, save and reload in browser |
| Member Management | Membership Fees | NOT VERIFIED | No complete functional assertion |
| Member Management | Application Forms | PARTIALLY WORKING | PDF photo fixtures and card media assertions only |
| Member Management | Member Ledger | NOT VERIFIED | No complete functional assertion |
| Member Management | Member ID Cards | WORKING | Card sides, dimensions, preview, download and print handoff in browser and PDF tests |
| Member Management | Member Documents | NOT VERIFIED | No complete functional assertion |
| Member Management | Photo and Signature | PARTIALLY WORKING | PDF photo fixtures and card media assertions only |
| Share Capital | Share Value Configuration | NOT VERIFIED | No complete functional assertion |
| Share Capital | Share Allocation | NOT VERIFIED | No complete functional assertion |
| Share Capital | Share Purchase | NOT VERIFIED | No complete functional assertion |
| Share Capital | Share Surrender | NOT VERIFIED | No complete functional assertion |
| Share Capital | Share Refund | NOT VERIFIED | No complete functional assertion |
| Share Capital | Share Accounts | ACCOUNTING RISK | UC-01, UC-02 and UC-12. Subledger reconciliation failed |
| Share Capital | Share Ledger | ACCOUNTING RISK | UC-01, UC-02 and UC-12. Subledger reconciliation failed |
| Share Capital | Share Certificates | NOT VERIFIED | No complete functional assertion |
| Share Capital | Share Corrections | BROKEN | UC-07. Strict database rejects audit action. Compatibility run passed |
| Savings | Savings Products | NOT VERIFIED | No complete functional assertion |
| Savings | Account Opening | WORKING | New account with cash opening and correction. Receipt, retry and GL asserted |
| Savings | Cash Deposit | WORKING | New account with cash opening and correction. Receipt, retry and GL asserted |
| Savings | Cash Withdrawal | NOT VERIFIED | No complete functional assertion |
| Savings | Savings Transactions | ACCOUNTING RISK | UC-01, UC-02 and UC-12. Subledger reconciliation failed |
| Savings | Savings Passbook | NOT VERIFIED | No complete functional assertion |
| Savings | Minimum Balance | NOT VERIFIED | No complete functional assertion |
| Savings | Account Closure | NOT VERIFIED | No complete functional assertion |
| Savings | Account Corrections | WORKING | New account with cash opening and correction. Receipt, retry and GL asserted |
| Deposit Management | Fixed Deposits | WORKING | Isolated deposit postings, interest, settlement and reversal with dated fixture |
| Deposit Management | Recurring Deposits | WORKING | Isolated deposit postings, interest, settlement and reversal with dated fixture |
| Deposit Management | Daily Deposits | WORKING | Isolated deposit postings, interest, settlement and reversal with dated fixture |
| Deposit Management | Deposit Products | NOT VERIFIED | No complete functional assertion |
| Deposit Management | Deposit Opening | WORKING | Isolated deposit postings, interest, settlement and reversal with dated fixture |
| Deposit Management | Deposit Collections | WORKING | Isolated deposit postings, interest, settlement and reversal with dated fixture |
| Deposit Management | Interest Calculation | WORKING | Isolated deposit postings, interest, settlement and reversal with dated fixture |
| Deposit Management | Maturity Calculation | PARTIALLY WORKING | FD maturity recalculated on compatibility run only |
| Deposit Management | Deposit Ledger | ACCOUNTING RISK | UC-13. Consolidated transaction visibility differs |
| Deposit Management | Deposit Certificates | NOT VERIFIED | No complete functional assertion |
| Deposit Management | Premature Closure | NOT VERIFIED | No complete functional assertion |
| Deposit Management | Deposit Renewal | NOT VERIFIED | No complete functional assertion |
| Deposit Management | Maturity Settlement | WORKING | Isolated deposit postings, interest, settlement and reversal with dated fixture |
| Deposit Management | Deposit Corrections | BROKEN | UC-07. Strict database rejects audit action. Compatibility run passed |
| Loan Management | Loan Products | NOT VERIFIED | No complete functional assertion |
| Loan Management | Loan Applications | NOT VERIFIED | No complete functional assertion |
| Loan Management | Loan Approval | NOT VERIFIED | No complete functional assertion |
| Loan Management | Loan Disbursement | NOT VERIFIED | No complete functional assertion |
| Loan Management | Loan Collection | NOT VERIFIED | No complete functional assertion |
| Loan Management | Daily Repayment | PARTIALLY WORKING | Schedule invariants tested. Actual loan collection and policy open |
| Loan Management | Weekly Repayment | PARTIALLY WORKING | Schedule invariants tested. Actual loan collection and policy open |
| Loan Management | Monthly Repayment | PARTIALLY WORKING | Schedule invariants tested. Actual loan collection and policy open |
| Loan Management | Flat Interest | PARTIALLY WORKING | Schedule invariants tested. Actual loan collection and policy open |
| Loan Management | Reducing Balance Interest | PARTIALLY WORKING | Schedule invariants tested. Actual loan collection and policy open |
| Loan Management | Upfront Interest | PARTIALLY WORKING | Schedule invariants tested. Actual loan collection and policy open |
| Loan Management | Periodic Interest | PARTIALLY WORKING | Schedule invariants tested. Actual loan collection and policy open |
| Loan Management | EMI Schedule | PARTIALLY WORKING | Schedule invariants tested. Actual loan collection and policy open |
| Loan Management | Loan Repayment History | NOT VERIFIED | No complete functional assertion |
| Loan Management | Loan Outstanding | NOT VERIFIED | No complete functional assertion |
| Loan Management | Overdue Loans | NOT VERIFIED | No complete functional assertion |
| Loan Management | Penalties | NOT VERIFIED | No complete functional assertion |
| Loan Management | Foreclosure | NOT VERIFIED | No complete functional assertion |
| Loan Management | Loan Closure | NOT VERIFIED | No complete functional assertion |
| Loan Management | Loan Corrections | NOT VERIFIED | No complete functional assertion |
| Fund Transfers | Member-to-member transfers | WORKING | Authenticated gallery QR payment, MPIN, recipient and posting tested |
| Fund Transfers | Account number transfers | NOT VERIFIED | No complete functional assertion |
| Fund Transfers | Mobile number transfers | NOT VERIFIED | No complete functional assertion |
| Fund Transfers | Beneficiaries | NOT VERIFIED | No complete functional assertion |
| Fund Transfers | MPIN authorization | WORKING | Authenticated gallery QR payment, MPIN, recipient and posting tested |
| Fund Transfers | QR Scan and Pay | WORKING | Authenticated gallery QR payment, MPIN, recipient and posting tested |
| Fund Transfers | Transfer charges | PARTIALLY WORKING | Isolated flat fee and selected failure paths. Other transfer variants open |
| Fund Transfers | Transfer limits | NOT VERIFIED | No complete functional assertion |
| Fund Transfers | Transfer history | NOT VERIFIED | No complete functional assertion |
| Fund Transfers | Failed transfers | PARTIALLY WORKING | Isolated flat fee and selected failure paths. Other transfer variants open |
| Fund Transfers | Transfer reversals | ACCOUNTING RISK | UC-04. Correction reversal and passbook writes diverge |
| Accounting | Chart of Accounts | NOT VERIFIED | No complete functional assertion |
| Accounting | Account Heads | NOT VERIFIED | No complete functional assertion |
| Accounting | General Ledger | ACCOUNTING RISK | UC-01, UC-02 and UC-12. Subledger reconciliation failed |
| Accounting | Journal Entries | ACCOUNTING RISK | UC-05, UC-09 through UC-11, UC-24 or UC-26. See accounting report |
| Accounting | Receipt Vouchers | NOT VERIFIED | No complete functional assertion |
| Accounting | Payment Vouchers | NOT VERIFIED | No complete functional assertion |
| Accounting | Contra Vouchers | NOT VERIFIED | No complete functional assertion |
| Accounting | Cash in Hand | NOT VERIFIED | No complete functional assertion |
| Accounting | Bank Accounts | NOT VERIFIED | No complete functional assertion |
| Accounting | Income | NOT VERIFIED | No complete functional assertion |
| Accounting | Expenses | NOT VERIFIED | No complete functional assertion |
| Accounting | Opening Balances | NOT VERIFIED | No complete functional assertion |
| Accounting | Financial Period Locks | ACCOUNTING RISK | UC-05, UC-09 through UC-11, UC-24 or UC-26. See accounting report |
| Accounting | Trial Balance | ACCOUNTING RISK | UC-05, UC-09 through UC-11, UC-24 or UC-26. See accounting report |
| Accounting | Balance Sheet | PARTIALLY WORKING | 150 asset and liability case only |
| Accounting | Profit & Loss | ACCOUNTING RISK | UC-05, UC-09 through UC-11, UC-24 or UC-26. See accounting report |
| Accounting | Cash Book | ACCOUNTING RISK | UC-05, UC-09 through UC-11, UC-24 or UC-26. See accounting report |
| Accounting | Bank Book | ACCOUNTING RISK | UC-05, UC-09 through UC-11, UC-24 or UC-26. See accounting report |
| Corrections and Audit | Correction Centre | PARTIALLY WORKING | Tested savings and compatibility cases. See UC-07 and UC-08 |
| Corrections and Audit | Corrections Register | PARTIALLY WORKING | Tested savings and compatibility cases. See UC-07 and UC-08 |
| Corrections and Audit | Financial Corrections | PARTIALLY WORKING | Tested savings and compatibility cases. See UC-07 and UC-08 |
| Corrections and Audit | Non-Financial Corrections | WORKING | Master edit and savings receipt identity exercised in isolated runs |
| Corrections and Audit | Original Receipt Corrections | WORKING | Master edit and savings receipt identity exercised in isolated runs |
| Corrections and Audit | Internal Adjustment Journals | PARTIALLY WORKING | Tested savings and compatibility cases. See UC-07 and UC-08 |
| Corrections and Audit | Correction History | PARTIALLY WORKING | Tested savings and compatibility cases. See UC-07 and UC-08 |
| Corrections and Audit | Immutable Audit Logs | NOT VERIFIED | No complete functional assertion |
| Staff Management | Staff Accounts | NOT VERIFIED | No complete functional assertion |
| Staff Management | Staff Permissions | PARTIALLY WORKING | Two role denials and grant review. No full matrix |
| Staff Management | Member Registration | NOT VERIFIED | No complete functional assertion |
| Staff Management | Deposit Collection | NOT VERIFIED | No complete functional assertion |
| Staff Management | Loan Collection | NOT VERIFIED | No complete functional assertion |
| Staff Management | Collection History | NOT VERIFIED | No complete functional assertion |
| Staff Management | Staff Reports | NOT VERIFIED | No complete functional assertion |
| Staff Management | Assigned Members | NOT VERIFIED | No complete functional assertion |
| Member Portal | Login | WORKING | Browser login, dashboard, expiry, retry and logout checks |
| Member Portal | Dashboard | WORKING | Browser login, dashboard, expiry, retry and logout checks |
| Member Portal | Savings | PARTIALLY WORKING | Member route and API response observed. Full data or device checks open |
| Member Portal | Passbook | PARTIALLY WORKING | Member route and API response observed. Full data or device checks open |
| Member Portal | Fund Transfer | PARTIALLY WORKING | Isolated flat fee and selected failure paths. Other transfer variants open |
| Member Portal | QR Payment | WORKING | Authenticated gallery QR payment, MPIN, recipient and posting tested |
| Member Portal | Fixed Deposits | PARTIALLY WORKING | Member route and API response observed. Full data or device checks open |
| Member Portal | Recurring Deposits | PARTIALLY WORKING | Member route and API response observed. Full data or device checks open |
| Member Portal | Daily Deposits | BROKEN | UC-14. Binary label misclassifies daily account |
| Member Portal | Loans | PARTIALLY WORKING | Member route and API response observed. Full data or device checks open |
| Member Portal | EMI Schedule | NOT VERIFIED | No complete functional assertion |
| Member Portal | Notifications | PARTIALLY WORKING | Member route and API response observed. Full data or device checks open |
| Member Portal | Profile | PARTIALLY WORKING | Member route and API response observed. Full data or device checks open |
| Member Portal | ID Card | WORKING | Card sides, dimensions, preview, download and print handoff in browser and PDF tests |
| Member Portal | PIN | NOT VERIFIED | No complete functional assertion |
| Member Portal | Fingerprint Authentication | NOT VERIFIED | No complete functional assertion |
| Android Application | Capacitor configuration | NOT VERIFIED | No complete functional assertion |
| Android Application | Android permissions | NOT VERIFIED | No complete functional assertion |
| Android Application | Camera | NOT VERIFIED | No complete functional assertion |
| Android Application | QR Scanner | NOT VERIFIED | No complete functional assertion |
| Android Application | Push Notifications | NOT VERIFIED | No complete functional assertion |
| Android Application | Firebase integration | NOT VERIFIED | No complete functional assertion |
| Android Application | Device registration | NOT VERIFIED | No complete functional assertion |
| Android Application | Fingerprint authentication | NOT VERIFIED | No complete functional assertion |
| Android Application | PIN authentication | NOT VERIFIED | No complete functional assertion |
| Android Application | Session persistence | NOT VERIFIED | No complete functional assertion |
| Android Application | Back button navigation | NOT VERIFIED | No complete functional assertion |
| Android Application | Gesture navigation | NOT VERIFIED | No complete functional assertion |
| Android Application | App update detection | NOT VERIFIED | No complete functional assertion |
| Android Application | Google Play In-App Updates | NOT VERIFIED | No complete functional assertion |
| Android Application | APK generation | NOT VERIFIED | No complete functional assertion |
| Android Application | AAB generation | NOT VERIFIED | No complete functional assertion |
| Android Application | Release signing | NOT VERIFIED | No complete functional assertion |
| Android Application | Production configuration | NOT VERIFIED | No complete functional assertion |
| Notifications | Dedicated daily deposit reminder | NOT IMPLEMENTED | UC-17 |
| Reporting | Society scoping of accounting reports | SECURITY RISK | UC-06 |
| Deployment | Migration readiness | PARTIALLY WORKING | UC-15 |
| Deployment | Production frontend build | WORKING | Both Vite builds succeeded |
| Documents | Bulk print browser regression test | BROKEN | UC-20. Temporary updated journey passed |
| Notifications | Secondary notification handlers | DUPLICATE | UC-21 |
