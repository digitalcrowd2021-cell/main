# Access control and security

**Hold security sign-off.** Four primary risks are UC-03, UC-06, UC-16 and UC-22. This was defensive code review and ordinary authorization testing against synthetic identities. No public endpoint probing, brute-force attempts, signing key inspection or external notification sending took place.

## Release and information handling

A tracked signing archive includes two entries with key-container extensions. The directory ignore rule does not cover that archive. Key validity, custody and use are unknown. Limit distribution, have the release owner assess access history and identify the affected signing role before approving a response. Follow [Android signing guidance](https://developer.android.com/studio/publish/app-signing). Two tracked SQL exports contain member-related insert statements. Determine whether they are approved synthetic data. No values were reproduced here.

## Identity and permissions

The 8 role codes are accountant, ca_auditor, cashier, loan_officer, manager, society_admin, staff and super_admin. The admin-labelled database role is society_admin. Members authenticate through a separate portal. ROLE_PERMISSION_AUDIT.csv shows the 202 permission definitions across 25 modules. Empty grants indicate no explicit assignment in the snapshot. Nine permissions lack explicit assignments, including eight correction permissions. auth.js 31 and 94 provide the Super Admin override. A permission definition alone does not imply access.

- App shell lines 49 and 202 gate version management, the route checks the role and the server checks Super Admin. Tests returned 401 unauthenticated, 403 staff and 200 for authorized read and save. Staff also received 403 for correction history.
- Accounting report SQL lacks consistent society filters. General staff authentication and permission checks do not by themselves scope data. One society in the local snapshot cannot establish cross-society exposure. Branch isolation, exports, comprehensive direct URL denial and all role permutations remain NOT VERIFIED.
- Member fixture tests exercised signed refresh challenges, cookie protection, cross-origin rejection, access expiry, replay handling, day 1/7/29 renewal and absolute cutoff, logout, session invalidation, scoped reads, PIN checks and device ownership. Browser tests exercised reconnect, multiple expired GETs and no repeat of expired POST. Check every balance screen through network failure before asserting that misleading zeros are impossible.
- Staff token storage uses localStorage in src/lib/api.ts 41–50. Member session code removes legacy storage entries. Staff and member security properties differ. Android fingerprint, PIN key lifecycle and device restoration require hardware validation.

## Remaining controls

| Area | Evidence and limits |
|---|---|
| Credentials | Password hashing, compare helpers, JWT checks, transaction PIN handling and account lockout code exist. No secret values inspected for strength. Verify deployment configuration under controlled access. |
| Abuse controls | Express rate limiting and failed login handling present. Per-route coverage, production proxy identity and thresholds unverified. |
| SQL and validation | Bound parameters, Zod and dynamic SQL fragments coexist. Inventory fields identify review points. No blanket injection clearance. |
| Browser and files | Helmet, CORS, media size limits, PDF, print and upload paths present. Verify trusted origins, escaping, uploaded content handling, storage permissions and file lifecycle independently. |
| Financial integrity | Row locks, idempotency and transactions are present in selected paths. Replay and rollback checks passed in fixtures. Universal race protection, duplicate journal prevention and append-only history unverified. |
| Operations | Installed dependency trees resolved offline. No current advisory clearance, penetration test, external infrastructure assessment or credential scan certification is implied. |

Recheck the society, branch and member boundaries with contrasting synthetic users. Compare navigation, direct route, API, PDF and export decisions. Record denied cases and verify no protected state changed.
