# Phase 6 — Regression and release readiness

19 December 2026. **Hold production release.** Local regression passed on Windows with isolated MariaDB schemas and synthetic accounts. No production deployment, financial record repair, database restore, signing operation or external notification occurred.

## Changes

- Fixed the TypeScript errors in session locking, exports, member and loan fields, and backup handling. CA print activity now uses the supported export action with PRINT as its format.
- Removed the backup screen's second restore request after an exception. A lost response leaves the outcome uncertain. Check the database and restore logs before considering another attempt.
- Updated the ID-card test to choose Other layouts before Custom (UC-20). Staff tests use cookie sessions and wait for the login screen to initialize. Member tests check desktop field stability and require a successful dashboard deposit response.

## Local results

| Check | Result |
| --- | --- |
| TypeScript and production web build | 13 initial compiler errors resolved, zero on rerun. Build passed. |
| Server suite | 26 passed, zero failed |
| Integration scripts | Savings, deposits, correction centre and simulated push passed. Deposit trial balance was 22,700 on each side. |
| Chromium member sessions | Desktop scheme change, login, dashboard deposits, cookie restoration, service interruption, expiry and logout passed. |
| Chromium member features | Mobile scheme change and reduced keyboard viewport, gallery QR transfer, member editing, ID card preview, download and print handoff passed. |
| Chromium deposits and notifications | Both suites passed at 320 × 568, 390 × 844 and 1366 × 860. |
| Chromium staff | Login, reload, concurrent tabs, storage and logout passed. |
| Git whitespace checks | Working and staged diffs passed. |

## Open release decisions

1. Finance must reconcile historical savings, share and receipt exceptions and approve the interest treatment. Synthetic results cannot verify live balances.
2. Review previous Git copies of SQL exports and signing material. Verify credential rotation and signing custody. Removing files from the index leaves history intact.
3. Verify the production role and export matrix, journal pagination (UC-26) and the nine staff mobile overflow findings (UC-27 through UC-35). Member screen coverage does not cover these staff routes.
4. Rehearse migration failure, backup recovery and rollback in staging. Check the restore outcome after a simulated response loss. No restore was executed in this run.
5. Phase 5 verified Android debug assembly and update state tests. Live Firebase delivery, physical-device behaviour and signed Play updates remain unverified.

The isolated API, UI and database were stopped after testing.
