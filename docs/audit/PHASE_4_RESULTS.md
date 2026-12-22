# Phase 4 — Security and access controls

Local implementation and verification completed on 19 December 2026. No production deployment, live migration, credential rotation or history rewrite occurred.

## Changes

- UC-06. Staff management, member requests, reports and financial operations now check society and applicable branch boundaries. The corrections register requires Super Admin. Audit responses omit raw snapshots. Database-wide backups are unavailable from branch accounts or installations with multiple societies.
- UC-15. Startup checks the base roles and runs required migrations before starting workers or accepting requests. Failure stops startup.
- UC-16. Staff access tokens stay in memory. The browser uses an HttpOnly refresh cookie and clears legacy storage keys. The API checks the session family and distinguishes expired staff sessions from application errors. Logout revokes the family. Password changes, resets and deactivation invalidate staff sessions. Member device sessions remain separate.
- UC-22. Git removals for both full SQL exports are staged. Both local files remain in place and are ignored. The earlier Android signing archive removal is also staged.

## Verification

- All 25 Node tests passed against isolated MariaDB schemas. Synthetic cases covered eight staff roles with test grants, two societies, branch restrictions, loan detail access, deposit and loan reports, cookie rotation, logout and expiration. Startup checks included missing schema, missing roles, migration failure and two successful runs.
- Deposit accounting, savings integration and push scheduling checks passed. No live Firebase delivery was tested.
- The production frontend build passed. Chromium verified staff login, reload, simultaneous tabs, absence of persistent token keys and logout across tabs. One run timed out waiting for the sign-out button. Both a diagnostic run and the unchanged test passed afterward.

## Before release

1. Review access to prior Git history, clones and local exports. Have the owners assess exposed credentials and signing material, rotate affected credentials and coordinate any history cleanup. Staged removals take effect in a future commit and leave earlier copies accessible.
2. Verify the schema and base roles super_admin, society_admin, manager and accountant. Rehearse recovery from a failed migration on a restored staging backup. Restrict first-administrator signup during provisioning.
3. Deploy the staff client and API together over HTTPS. Configure exact allowed origins. Refresh and logout require a cookie, an allowed Origin and the X-Unity-Staff header set to 1. Older staff sessions may require sign-in again.
4. Verify production role grants and exported files in staging. The synthetic tests do not cover every report, export and role combination. Review any shared notification settings and arrange a separate controlled backup process for multi-society installations.
