# Phases 11–13 — Evidence and release decision

19 December 2026. **Hold production deployment.** The historical links are now established in an earlier local backup. Their production provenance and the reason for later omissions remain unresolved. No database rows were changed, no backup was restored and no deployment, signing, key rotation or live message delivery occurred.

## Phase 11 — Financial evidence

Run `python server/scripts/check-historical-links.py` from the workspace root. This reads four exact SHA-256 matched local SQL files as text. It prints only counts, amounts and file fingerprint prefixes. The checks passed. The times are local file modification times and cannot establish an event timeline by themselves.

| File time | SHA-256 prefix | Journal lines present | Matching original transactions and accounts |
| --- | --- | ---: | ---: |
| Dec 10, 00:18:47 | bcb903109873 | 20 | 20 |
| Dec 10, 00:36:03 | cdedbd5dfecf | 20 | 0 |
| Dec 16, 17:57:35 | 40c4dfee49a6 | 20 | 0 |
| Dec 19, 00:53:33 | 767949be3f1e | 20 | 0 |

The same ten members each had one INR 500 savings deposit and one INR 900 share purchase. Checks used society, member, account, journal, journal line, ledger head and amount. The original linked accounts totaled INR 5,000 and INR 9,000. Two additional savings transfer legs involving the group also need tracing before rebuilding any statement. Other intervening files lack the same record set. These observations do not prove a specific deletion time, operator or reset.

**Finance decision required.** Preserve the files under access controls. Compare the authoritative society database, receipts, share certificates, transfer counterparts and recovery logs. The credits already exist in the historical general ledger. Do not post duplicate credits or import those members into the current two-member dataset. UC-01 and UC-02 remain open for disposition. The separate INR 2,000 share adjustment and INR 9,000 deposit classification still require source review.

## Phase 12 — Security and mobile

The tracked public cash-book CSV contained 13 data rows. A byte-identical copy existed in built public output. The CSV was removed from the Git index and four identical local copies were moved to the current Windows user's LocalAppData under UnityCredit/RestrictedReview-20261219. The file is ignored at its original path. No CSV contents are reproduced here. Historical access, deployed copies and CDN caches remain unverified. Have the site owner check production availability and access logs, remove any deployed copies, invalidate cached responses and assess disclosure with the security owner. Review prior signing archive and SQL dump exposure separately.

The existing December 17 release APK and AAB passed local signature verification with the same public certificate. The JAR verifier reported a self-signed certificate. The artifacts predate the fixes. Confirm the expected upload and app signing certificates with the Play owner. No connected device or locally configured Firebase Admin credentials were available. Device receipt, navigation and deferred Play installation are unverified.

## Phase 13 — Deployment readiness

The production npm build now scans static input and generated public output for selected private file types. A synthetic CSV was rejected. The isolated production build passed both checks and returned HTTP 404 at /cash-book.csv. These checks do not inspect every file's contents. The production PowerShell launcher passed syntax validation. It checks for a clean checkout, requires fast-forward updates, stops after failed build or PM2 commands and sets production mode before the fallback API starts.

**Do not publish the current index alone.** It holds staged removals while application changes and new files remain outside the index. Prepare a reviewed release commit including both new checks, repeat Phase 10 regressions on that commit, validate server configuration and staging recovery, and obtain finance, security and mobile sign-off before rollout. The public asset change is suitable for a separately reviewed urgent containment release. No production endpoint was queried.
