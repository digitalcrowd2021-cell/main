# UNITY member enhancements

Implementation and local verification, 18 December 2026
UNITY MUTUALLY AIDED THRIFT & CREDIT CO-OPERATIVE SOCIETY LTD.

The web production build, API integration suite, browser workflows and Android debug build passed locally. Testing used synthetic members on a disposable MariaDB instance. No production database, real member account or live deployment was changed. Physical Android and printer acceptance remain open.

## Implemented behavior

| Area | Behavior and safeguards |
| --- | --- |
| Scan & Pay | The portal shows the same verification URL as the active ID card. The URL carries an opaque token. The authenticated API resolves trusted Unity URLs and existing card tokens within the sender's society. It still accepts previously signed `UNITYPAY:v1` codes for their specific account. An account QR remains available to members without a card under the existing generation settings. |
| Payment authorization | Scanning shows the recipient name and masked active savings accounts. The sender chooses an account when needed, confirms the recipient, enters the amount, reviews fees and authorizes with MPIN. Preview and execution check the scanned target. Execution repeats the check under database locks and requires the current terms and a single-use MPIN authorization, even if other transfer methods have optional MPIN. The existing ledger, balance, limit, fee and notification services perform the posting. |
| Introducer | Add Member and Edit Member reuse the member picker with name, member number, mobile and savings account search. The results show the matching account, including secondary accounts. A single optional reference allows “No Introducer”. The server rejects self, missing, deleted and cross-society references. An omitted field preserves its prior value. Staff see name and member number on the profile. The member sees the introducer's name. Creation and changes use the existing audit log. |
| Address | Searchable state or union territory and dependent district fields reset the district when the state changes. Saved values outside the directory remain visible and editable. No address field was backfilled or normalized in the database. The other address inputs retain their previous behavior. |
| Login | The mobile page follows the visual viewport with safe-area padding, a single vertical scroll container and focus handling for reduced height. Fixed promotional image space, disabled carousel dragging and overscroll containment keep the form stable. Android uses resize-on-keyboard and disables WebView overscroll. Existing sign-in, fingerprint and app-lock authentication logic remains in place. |
| Single ID cards | Staff and members can choose front, back or both. The existing drawing code produces one landscape **85.35 × 53.98 mm** PDF page per selected side. Photos and signatures retain their aspect ratios. The browser sends the generated PDF to the print viewer. The updated Android app sends the original PDF to the system print service or document picker from the active member portal. |
| Bulk ID cards | **Print ID Cards** follows **Print / PDF** in Members. The modal supports 1, 2, 3, 4, 6, 8, 10 and custom integer quantities from 1 through 10. It provides multi-select search, duplicate prevention, removal, side and duplex choices, optional cutting marks, member/page/sheet counts, a paged PDF preview, download, print and cancel. Each output request checks current card status and records an audit entry. |

### Data sources and limits

- The bundled state and district list contains **36 states and union territories and 790 districts** from the Ministry of Panchayati Raj [Local Government Directory](https://data.gov.in/resource/local-government-directory-lgd-districts) under GODL-India, using the [8 December 2026 snapshot](https://github.com/ramSeraph/opendata/releases/download/lgd-latest/districts.08Dec2026.csv.7z). The list works offline. To update it, extract a new LGD all-districts CSV and run `python scripts/update-india-districts.py <csv-path>`. Review changes in names and coverage before building. The import rejects missing and duplicate district entries.
- The QR resolver accepts the production Unity domains and the configured public origin, with the verification path and a valid token. It never fetches scanned URLs. Unknown hosts, revoked tokens and unresolvable codes require a current QR. Public verification retains masked verification details. It does not supply payment accounts, full member names, phone numbers or KYC.
- Batches are limited to **100 distinct members per request** to bound PDF memory usage. Larger runs use successive batches. Each selected member must already have an active card. Printing cannot issue or reactivate a card.
- Each A4 page measures **210 × 297 mm**. The generator places the same card pages at unit scale. It allows 5 mm between columns and 3 mm between rows, reserves a 6 mm outer margin, and draws optional marks 0.25 to 1.2 mm outside each card. At 10 per page the card edges are 17.15 mm from the left and right and 7.55 mm from the top and bottom. Long-edge backs mirror column positions. Short-edge backs mirror row positions. Text and QR images retain their normal orientation. The final partially filled sheet keeps the same slots.

## Database and access

- Startup calls `migrateIntroducer()`. The additive migration creates nullable `members.introducer_id CHAR(36)` matching the character set and collation of `members.id`, index `idx_members_introducer` and self-reference `fk_members_introducer` with `ON DELETE SET NULL`. Existing members start with no introducer. The migration checks for the existing reference before running. The fixture ran it twice after inserting members.
- For new tables, the existing ID card and membership fee creation statements use `RTRIM(member_id)` in their indexed generated columns for MariaDB compatibility. Existing tables are left intact. No payment, accounting, address or card-token backfill is required. Existing QR, card, consent and MPIN tables must be present through the application's standard migrations.
- Staff lookup and card output use `members:view`. Registration uses `members:create`. Member edits, card issuance, regeneration and revocation use `members:edit`. Staff queries are scoped to the current society. Member card output uses the signed-in member's identity. The Android update requests no new runtime permission.

## Verification

The four server test files reported **20 passed, 0 failed, 0 skipped**. The end-to-end browser script is separate.

| Check | Observed result |
| --- | --- |
| Existing codes and payment | The portal and generated card returned the same URL. A card image scanned through the gallery selected the second active account and paid after confirmation and MPIN. No transfer existed before the final confirmation. A previously issued signed payment code also succeeded and was rejected after revocation. |
| Invalid and duplicate payments | Unauthenticated, self, unknown origin, altered, disabled, revoked, mismatched account, invalid MPIN, reused authorization, balance and limit cases were rejected. Two concurrent submissions with one key returned one transfer and one replay. For a ₹100 transfer with ₹2 fee the sender lost ₹102 and the recipient received ₹100. The test found two savings records, three journal lines with ₹102 on each side and two in-app notifications. |
| Member records and access | Four lookup methods, registration, editing, clearing, omitted values, invalid references and audit history passed. Browser edit, save and reload showed the saved introducer and retained the old district. Removing staff roles blocked edits and bulk output. Public QR checks excluded private fields. |
| Address | Selecting Telangana and Hyderabad then switching to Kerala cleared the district. Hyderabad disappeared and Kollam was available. Tests preserved existing address, city, state, district and PIN values on unrelated edits. |
| Mobile browser | Headless Chrome with touch emulation passed at 320 × 568, 360 × 640, 390 × 844, 412 × 915, 430 × 1150 and 844 × 390. Checks covered viewport overflow, content that fits, promo change, sign-in and password visibility at 390 × 300 to simulate a keyboard. |
| Single and A4 PDFs | Automated tests converted PDF boxes from points to millimetres with tolerance below 0.0001 mm. Front and back alone each produced one card-sized page, both produced two. Tests inspected A4 media boxes, embedded card bounds, unscaled placement, photo, signature, logo, QR image resources, guides, valid layouts 1–10, invalid layouts, page breaks and partial duplex sheets. |
| Duplex and scanning | An independent PDFium rendering of two 13-member, 10-up duplex runs at 216 dpi yielded **26 of 26** back-side QR codes decoded by jsQR in their expected member slots across both flip settings. This checks digital placement and readability. |
| Output workflow | Browser tests exercised side selection, single download and print handoff, invalid custom 11, two members at one per page, four-page preview, page navigation, A4 download, print handoff, mobile removal and cancel. One rerun timed out during a concurrent compiler check. The standalone rerun passed all steps. |
| Regression and builds | Existing session and membership application PDF tests passed. The production Vite/Nitro build passed. Android debug assembly and JVM unit test tasks passed. The Android unit suite only contains an example test. |

### Remaining checks and known limitations

- No Android device or physical printer was connected. Verify a signed build on the supported device range with real keyboard, cutouts, rotation, biometric login, app-lock MPIN, camera scan, gallery, system save and print. Check external push delivery in staging. The local test verified in-app delivery.
- PDF print preferences request no scaling. A user or printer driver can override them. Android describes custom stock in thousandths of an inch and rounds the requested media size. The PDF itself retains its exact dimensions. Measure a physical proof, check edge coverage and duplex registration, and scan the printed codes before a production batch. Use a printer that supports the requested stock and margins.
- The existing Helvetica PDF fonts have limited character coverage. Check names and addresses in non-Latin scripts before printing those records. A 100-member production workload and every browser/printer combination were not tested.
- `tsc --noEmit` still reports the same 12 diagnostics as the original checkout in exports, backup, audit, loans, members and membership fees. The two new TSX files passed ESLint. A comparison of edited TS/TSX files with the original checkout found no lint findings on added lines. Existing lint findings remain. The full repository lint suite was not run. `git diff --check` passed for the implementation.

## Deployment and rollback

1. Back up the production database and record the currently deployed web, API and Android versions. Rehearse startup on a staging copy with permission to add the column, index and foreign key. Schedule the table alteration for a period with acceptable lock impact.
2. Install from the npm lockfiles with `npm ci` in the root and in `server`. Run `npm run build` from the root. Deploy the full frontend output, including the new PDF.js worker asset. Keep the existing API settings, signing secrets, logo, member photo/signature storage and notification configuration. Set `PUBLIC_APP_URL` to the trusted HTTPS web origin, normally `https://unitycredit.in`. Changing the member signing secret invalidates old signed payment codes.
3. Start one updated API instance with `npm start` from `server`. Check migration logs and `SHOW CREATE TABLE members` for the nullable field and reference before routing traffic. Startup logs individual migration errors and can continue after one. Verify member/profile reads, then roll out the remaining API instances and the matching web build using the existing production runner. Refresh cached clients. Earlier QR submissions without the scanned payload need a reload and a new scan.
4. Build a signed Android update with the existing `com.unitycredit.member` identity and signing key. Assign the next release version and publish through the normal channel after device checks. Older installed shells need the updated native plugin for saving and printing cards, or members can use the mobile browser.
5. In staging, verify access with view-only and edit roles. Exercise a controlled test payment and reconcile journal totals, fee, savings records and notifications. For physical proofs use **Actual Size / 100%**, one PDF page per sheet, matching card stock or portrait A4, zero extra margins and the selected duplex binding. Disable fit, shrink and extra browser headers or footers.
6. If rollback is needed, restore the prior matched application versions. Leave the nullable column and existing data in place. Reconcile any committed transfers through the established accounting process.

### Repeating the checks

Use Node with the installed dependencies and a disposable local MySQL-compatible schema with the application's existing migrations applied. Set test `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER` and `DB_PASSWORD` for a local account allowed to create and drop temporary test databases. The fixture copies table definitions and removes its generated database on exit. Keep push disabled and avoid production credentials. This run used MariaDB 10.11.16.

- From `server` run `node --test id-card-print.test.js member-features.test.js member-session.test.js membership-pdf.test.js`.
- For the browser test start the production web build on `127.0.0.1:5189` with `API_URL=http://127.0.0.1:5190/api`. Run `node member-features.e2e.js` from `server`. The script starts a disposable API and proxy on port 5190. It accepts `PLAYWRIGHT_PATH` pointing to the Playwright module entry and `CHROMIUM_PATH` pointing to the Chrome executable, or an installed Playwright and its Chromium.
- With the Android SDK and project JDK configured, run `gradlew.bat :app:assembleDebug :app:testDebugUnitTest` from `android`. The debug APK is under `android/app/build/outputs/apk/debug/`.

## Files changed

### Android

- `android/app/src/main/AndroidManifest.xml`
- `android/app/src/main/java/com/unitycredit/member/MainActivity.java`
- `android/app/src/main/java/com/unitycredit/member/UnityCardPdfPlugin.java` (new)

### Dependencies and data

- `package-lock.json`
- `package.json`
- `scripts/update-india-districts.py` (new)
- `src/lib/india-districts.json` (new)

### API and database

- `server/src/index.js`
- `server/src/lib/id-card-pdf.js`
- `server/src/routes/compliance.routes.js`
- `server/src/routes/member-portal.routes.js`
- `server/src/routes/member-transfer.routes.js`
- `server/src/routes/members.routes.js`
- `server/src/services/fund-transfers.js`
- `server/src/services/id-cards.js`
- `server/src/services/members.js`
- `server/src/services/migrate-id-cards.js`
- `server/src/services/migrate-introducer.js` (new)
- `server/src/services/migrate-membership-fees.js`
- `server/src/services/qr-target.js` (new)
- `server/src/services/qr-transfers.js`

### Web app

- `src/components/address-region-fields.tsx` (new)
- `src/components/id-card/id-card-printing.tsx` (new)
- `src/components/id-card/member-id-card-panel.tsx`
- `src/components/id-card/membership-id-card-view.tsx`
- `src/components/member-form.tsx`
- `src/components/member-picker.tsx`
- `src/components/member/app-lock-overlay.tsx`
- `src/components/member/qr-transfer-panels.tsx`
- `src/lib/fund-transfers.functions.ts`
- `src/lib/id-cards.functions.ts`
- `src/lib/schemas.ts`
- `src/routes/_authenticated/members.$id.tsx`
- `src/routes/_authenticated/members.index.tsx`
- `src/routes/member/_portal/fund-transfer.tsx`
- `src/routes/member/_portal/id-card.tsx`
- `src/routes/member/_portal/profile.tsx`
- `src/routes/member/login.tsx`
- `src/styles.css`

### Verification

- `server/id-card-print.test.js` (new)
- `server/member-features.e2e.js` (new)
- `server/member-features.test.js` (new)
- `server/test-support/member-fixture.js`

### Report

- `docs/member-enhancements-report.md` (new)
