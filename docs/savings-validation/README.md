# Unity Credit savings and identity verification

Implementation and test report · 14 December 2026

## Result

Deposit and Withdraw now open separate forms from the register and passbook. The original savings service still posts both transactions. The other transaction dialog retains internal transfers, interest and charges. No financial role grants, changes to fund transfer rules, loan calculations, member numbers or savings account numbers were made.

The configured database already contained the initial verification schema during inspection. I saved a schema-only snapshot before testing. All test writes used separate, disposable MySQL databases, temporary upload directories and independent authentication secrets. The configured system remained in use and its data changed independently during testing. A final read-only check found one member with both files. Both files were readable. An in-memory application for that member had two A4 pages, one image added to page one and none added to page two. No personal images, member PDFs or authentication secrets are included in this report.

## What changed

The incoming work had a combined transaction selector, partial verification handlers, duplicate registration controls, a client-selectable approval flag, and upload code that overwrote files before commit. The savings list filtered only the first 500 records. The collection register generated an invalid double table alias for the payment mode. The crop canvas could mount after the drawing effect, producing an empty result.

- The toolbar uses Excel/CSV, Print / PDF, Deposit, Withdraw and Open Account. Search runs before the result limit. A fresh account selection clears the previous state. The amount, amount in words, date, method, optional reference in narration, remarks and projected balance are shown. The form scrolls internally and the action bar stays visible.
- Withdrawal requires the operator to compare the person and signed physical voucher. No matching algorithm or reproduced signature is involved. The confirmation dialog shows the selected account, amounts, method, remarks and both checks.
- The API issues a ten-minute signed verification token tied to the staff bearer session, account, member, current balance, both image versions, their content digest and a single request key. The server verifies the confirmations and proof, locks the account and member, checks the balance, versions and file contents again, then posts through the existing journal and numbering functions. Repeating the same request returns its saved receipt. Reusing its key with different details fails.
- Cash withdrawal uses the existing available balance with a zero floor. No separate cash limit or approved exception policy was found. The transfer minimum is unchanged. Overrides fail even for an approver. Manual attestations record an operator's decision and cannot establish that the physical comparison actually occurred.
- The existing private photograph reference is reused. Photos and signatures are stored separately under the API working directory in uploads/members and uploads/signatures. New files get random names. The server checks decoded format, size (2 MiB), dimensions and corruption, normalizes orientation and re-encodes images. JPG/JPEG and PNG are supported. Existing WebP photo support remains. Signature PNG transparency is preserved. Old files are retired after commit and failed uploads are cleaned up on rollback.
- First photo upload time and uploader are retained in the upload_photo audit event. The member row retains last-update metadata and both versions, plus original signature uploader and time. Replacement and removal require a reason. The audit records changes, identity views and completed postings without copying image contents or private paths.
- No image is added to savings receipts. The existing LD0801 transport remains available, with a 58 mm PDF download and transaction details. The application PDF retains its corrected coordinates and declarations. Signature data is excluded from the Member Portal and general member payloads.

## Access and API

All paths below use the authenticated /api prefix and private, no-store API responses. Access is scoped to the user's society. Unassigned legacy accounts resolve only in a single-society installation.

| Route | Access and behavior |
| --- | --- |
| POST /members/create | members:create accepts optional photo_data_url and signature_data_url during registration |
| POST /members/get and /members/update | Existing member details and edits, with private references excluded from returned details and audit snapshots |
| POST /members/photo/get and /members/signature/get | members:view for photographs. Signatures also require members:edit or savings:create |
| POST /members/photo/upload, /members/photo/remove, /members/signature/upload and /members/signature/remove | members:edit for changes on an existing member |
| GET /members/:id/application-meta and /members/:id/application-pdf | members:view with society check |
| POST /savings/list and /savings/statement | savings:view for four-field search and passbooks |
| POST /savings/withdrawal-context | savings:create. Deposit purpose excludes images. Withdrawal returns private images and proof only when both files are available |
| POST /savings/transaction | savings:create. Existing route with verification enforced for withdrawals |
| POST /collections/list | Corrected the duplicate payment-mode alias in the existing savings query |

The inspected mappings give super admins, society admins, managers, accountants and cashiers savings creation access. Cashiers can register members but lack existing-member edit access. Staff with members:view alone cannot see signatures or post. The Member Portal uses a different authentication system. No permissions were added. During testing the Vite dev server returned 403 for a harmless file placed inside private uploads. One legacy upload was already tracked by Git before these changes. The ignore rule protects new files only. Review that legacy file and repository access separately.

## Test evidence

| Requested cases | Result |
| --- | --- |
| 1–2 Deposit and withdrawal | Passed through the API and the browser, including the second confirmation |
| 3–6 Name, membership number, account number and mobile | All four returned the expected account |
| 7–10 Both images, either missing and both missing | Passed. No proof was available when the required pair was incomplete |
| 11–14 Existing uploads, registration and replacement | Passed with non-biometric image codec samples in temporary storage. Browser crop outputs were 350 × 450 and 540 × 180. Both edit uploads reappeared in the withdrawal form. Replacement without a reason was rejected |
| 15 Account switching | Passed in Chrome. No prior image or check survived. Both enlarge actions opened |
| 16–17 Missing verification and unauthorized override | Rejected. Wrong account, different session, missing proof and stale images were rejected too |
| 18–20 Balance, minimum, invalid amounts | Insufficient funds, dormant account, zero and fractional paise rejected. A cash withdrawal below the transfer floor succeeded |
| 21–22 Duplicate and concurrent requests | Identical submissions returned one transaction. Two separate simultaneous withdrawals against the same snapshot produced one success and one rejection |
| 23–24 Access and unsafe files | Unauthenticated, unauthorized and cross-society requests rejected. Corrupt, mismatched and oversized uploads rejected. Failed registration left no new member or photo |
| 25–26 Receipts | Chrome desktop print preview opened for each receipt. Both downloaded as a single 58 mm PDF and transaction details opened. Physical USB, serial and Bluetooth printing remain unverified |
| 27 Application PDF | Four PDF regression cases passed. The isolated registration test also confirmed one photo in the application overlay |
| 28–31 Passbook, journal, trial balance and wallet | Passed, including collection register, daily expected collections and savings reconciliation |
| 32 Mobile layout | Chrome at 390 × 844 showed stacked cards, internal scrolling, a visible footer and no horizontal dialog overflow |
| 33 Migration | Passed on an empty copy of the original schema and again with transactions present. Schema-only backups were written before migration |

The isolated accounting run produced two deposits totaling ₹1,010 and two withdrawals totaling ₹710. Savings, member ledger and wallet closed at ₹300, including ₹290 cash and ₹10 bank. Four transactions produced four journals, eight lines and two verification rows. Trial balance debits and credits were each ₹1,720. The collection register and expected daily collections were ₹1,010, including ₹1,000 cash. Withdrawals reduce the wallet and are excluded from collections under the existing rules. Savings reconciliation variance was ₹0. A deliberately failed verification insert produced the expected database error and rolled back the financial changes.

Production build and git diff checks passed. The standalone TypeScript check reported 25 errors in existing code, including optional membership-fee parameters, portal navigation and export types. No errors were reported in the new savings or image components. Chrome development mode logged a hydration mismatch in the shared NavigationProgressBar before rerendering. Live operator identity decisions, physical printer output and deployment were outside these tests.

## Files and rollout

- Frontend under src/components — savings-actions.tsx, member-form.tsx, member-photo-panel.tsx, image-crop-upload.tsx and thermal-receipt-dialog.tsx.
- Frontend under src/lib — savings.functions.ts, members.functions.ts, schemas.ts and thermal-print.ts.
- Routes under src/routes/_authenticated — savings.index.tsx, savings.$id.tsx and members.$id.tsx.
- Backend under server/src — index.js, db.js, lib/http.js, lib/member-photos.js, lib/society-scope.js, routes/members.routes.js, routes/savings.routes.js, routes/collections.routes.js, services/members.js, services/savings.js, services/withdrawal-verification.js and services/migrate-savings-verification.js.
- Storage and testing — .gitignore, vite.config.ts and server/check-savings.mjs. The earlier PDF work supplies sharp, the corrected master and server/src/services/membership-application-pdf.js.

The migration is explicit. In the server directory install the locked dependencies and run `node src/services/migrate-savings-verification.js` against the intended deployment database before enabling the new API. It saves the affected CREATE TABLE statements, adds missing member media columns, the unique nullable savings request key and savings_withdrawal_verifications. Keep schema snapshots and uploads in private storage. Deploy UI and API together because old withdrawal clients cannot supply the proof. Restart the API for cached template changes.

To reproduce the isolated checks from server, run `node check-savings.mjs` with a local MySQL account that can create and remove a temporary database, followed by `node --test membership-pdf.test.js`. Only table structures and role/permission mappings are copied. The script creates test records, simulates a rollback and removes its temporary database and files.

## Screenshots

All views use isolated test accounts. Solid color patches are image decoder test inputs, not photographs or generated signatures.

[Register](savings.png) · [Deposit](deposit.png) · [Withdrawal](withdrawal.png) · [Confirmation](review.png) · [Missing images](missing.png) · [Mobile](mobile.png) · [Register Member](registration.png) · [Edit Member](edit.png)

