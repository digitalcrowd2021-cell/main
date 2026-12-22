# Unity Credit member session audit and rollout

14 December 2026 · Local implementation and verification

## Confirmed cause

The Android shell and fallback web entry both start at `/member/login`. The old root unlock callback removed the lock and navigated only if `isMemberSignedIn()` already saw an unexpired JWT. The login component repeated that same check. Neither path called refresh. The configured member JWT lasted 12 hours, so next-day fingerprint verification could succeed locally while both checks left the password form in place. PIN verification had the same behavior. This follows directly from the pre-change control flow. No production logs or member data were used to identify it.

The old protected-route guard attempted refresh independently of the native lock. It treated network errors, server errors and invalid credentials alike and could call logout. The fetch wrapper and query-cache handlers both retried 401s, including business errors. Some ID-card calls bypassed that wrapper. The API issued a refresh cookie and also returned the refresh token in JSON. The client kept both tokens in localStorage. Rotation created a new seven-day deadline each time. A valid JWT survived refresh-family revocation until JWT expiry.

The real password identifier is the registered mobile number. The project contains an Android Capacitor shell, a remotely served TanStack portal, Express with MySQL and an existing Android Keystore vault. There is no native iOS target, iOS plugin or browser biometric enrollment flow in this checkout.

## Updated behavior

| Area | Implementation |
| --- | --- |
| Startup | One React gate covers login and protected member routes. It holds the outlet until initialization, device unlock, renewal and a successful account-matched `GET /api/member/me` on restoration. It clears cached data and in-memory access on lock. A fresh password login uses the returned profile identity and the shell loads the member profile. |
| Access | Member-only HS256 JWT with member subject, type, session family ID and a 15-minute maximum capped by the original session deadline. Access stays in memory. Member routes including optional member QR verification check a live family and active, unrestricted account. The existing staff policy is separate. |
| Refresh | A random initial credential travels only in the `cs_member_rt` HttpOnly, SameSite Strict, host-only cookie under `/api`. Secure is set in production and on HTTPS. The database stores SHA-256 hashes. A non-exportable P-256 key signs a 90-second challenge tied to the cookie and rotation state. The signing private key stays native. PIN entry uses the existing WebView keypad and passes transiently to the native verifier. |
| Rotation | SQL row locks serialize rotation. Successors inherit the exact original 30-day limit. Reuse revokes the family including outstanding access. If a response was lost, a fresh signature for the same unfinished operation can recover its still-live successor. An identical replay cannot. Web Locks serialize cookie changes in supporting browsers. A shared promise queues renewal within one page. Only GETs receive one automatic retry. |
| Android | The Android Keystore stores the signing key. The WebView persists and flushes the HttpOnly cookie. Neither credential alone completes renewal. The encrypted AES-GCM vault retains per-member salted PBKDF2 PIN verifiers and biometric preferences. The native plugin gates signing, requires a strong AndroidX BiometricPrompt crypto operation or PIN verification, and refuses fallback to an unprotected prompt. Changed biometric enrollment requires PIN and re-enabling biometric unlock. No fingerprint data or original member password is stored by the app. |
| Browser | Non-exportable WebCrypto key held through IndexedDB structured cloning. localStorage holds only coordination metadata for member authentication. Existing member token keys are removed. Cookie operations require a configured exact Origin, JSON and a custom header. The password-only browser does not offer simulated fingerprint or PIN authentication. |
| Lock and logout | Five-minute inactivity maximum with existing shorter settings honored. The Android immediate-background preference defaults on. Android protects previews with FLAG_SECURE. Five failed PIN checks require full authentication. Password-only users sign in again after inactivity. Logout removes the signing key, clears state and revokes the current family. A failed logout remains pending for retry. Password changes, staff resets and status restrictions revoke all affected sessions. |
| Errors | Temporary restoration failures show Retry. A revoked or expired session requires password login. Business 401s and 403s do not initiate renewal. Transaction MPIN checks and accounting logic are unchanged. |

### API and migration

All paths below are relative to `/api/member-auth`. Requests for login, challenge, refresh and logout require `X-Unity-Member: 1`, a trusted Origin and JSON. Browser requests include credentials.

| POST endpoint | Contract |
| --- | --- |
| `/login` | Mobile number, password, base64 SPKI deviceKey. Returns member and access JWT, sets cookie. |
| `/challenge` | New endpoint. Empty JSON request. Returns a short-lived challenge. |
| `/refresh` | Challenge, operation UUID, signature and encoding. Returns a new access JWT and rotates the cookie. |
| `/logout` | Revokes current family and clears the cookie. |
| `/change-password` | Requires bearer access and current password. Revokes all sessions on success. |

Staff `/api/members/set-password`, `/set-status` and the member edit path revoke affected member sessions. A forgot-password request alone does not change the password. Existing staff approval is preserved.

The idempotent migration adds nullable `device_public_key`, `session_started_at` and `last_activity_at` to `refresh_tokens`. Existing family, subject, creation, expiry, replacement, hash and revocation fields are reused. The family is the session ID. The public key identifies the enrolled device session. No member records or passwords need conversion. Legacy sessions have no trustworthy device key. Members must sign in once after upgrade using their registered mobile number and password. Existing per-account PIN and biometric settings survive on the same installation.

## Files

- Session service, access checks and migration in `server/src/lib/{member-sessions,member-auth,refresh-tokens}.js` and `server/src/services/migrate-production-modules.js`.
- API integration in `server/src/routes/{member-auth,members,verify}.routes.js`.
- Browser transport, device binding and session state in `src/lib/{api,api-transport,member-api,member-device,member-session,android-app-lock,id-cards.functions}.ts` and `src/hooks/use-member-portal.ts`.
- Gate, navigation, lock and enrollment in `src/routes/__root.tsx`, `src/routes/member/{login,_portal,_portal/settings}.tsx` and `src/components/member/{member-session-gate,member-shell,app-lock-overlay,app-lock-setup-dialog}.tsx`.
- Android in `capacitor.config.ts`, `android/app/build.gradle`, `android/app/src/main/AndroidManifest.xml` and `android/app/src/main/java/com/unitycredit/member/{AppLockStore,MainActivity,UnityAppLockPlugin}.java`.
- Verification in `server/member-session.test.js`, `server/member-browser.e2e.js` and `server/test-support/member-fixture.js`. This report is `docs/member-session-audit.md`.

## Verification

The test harness creates uniquely named disposable local MySQL schemas using empty table definitions, generated test users, fresh signing secrets and real Express routers. It drops only the fixture database it created. No production endpoint, production credential or real transaction was used.

| Run | Observed result |
| --- | --- |
| Node HTTP and MySQL | **10 passed, 0 failed**. Login and cookie properties, cross-origin and missing-header denial, mismatched private key, expiration and absolute limit, lost response recovery, replay and device isolation, logout, account isolation and transaction PIN requirement, staff login/status/reset, password change. |
| Playwright Chromium | **8 passed, 0 failed**. Login and storage, reopening the login URL, aborted network request and retry, simulated 503 and retry, four concurrent expired GETs with one renewal, expired POST without resubmission, logout with deep-link guard, simulated five-minute password-only inactivity. |
| Android emulator | Real Capacitor WebView, Android Keystore and Android biometric dialog with emulator fingerprint events. Used a temporary loopback configuration with adb reverse, removed after testing. The test API clock was advanced. See the observations below. |
| Physical phones | **0 runs**. No attached physical device. Emulator fingerprint events cannot establish OEM-specific behavior or hardware security level. |
| Builds | Production web build, member wrapper build, Capacitor Android copy and Gradle debug APK succeeded. Repository-wide TypeScript check reported 13 errors in untouched files, including exports, backup, audit, loans, membership fees and the fund-transfer screen. No diagnostic pointed to a changed file. |

Android emulator observations, six checks passed after the resume correction

1. A generated member signed in, set a PIN and enabled strong biometric unlock. The native system had an enrolled emulator fingerprint.
2. On simulated day 1 after force-stop and relaunch, the fingerprint prompt restored the dashboard. Database rotation left one live token.
3. On day 7 after background and resume, an unregistered fingerprint did not unlock the account. PIN fallback rejected a wrong entry and accepted the registered PIN. The same dashboard returned.
4. After a Recents swipe and emulator reboot, day 29 fingerprint unlock restored the dashboard. Reinstalling the updated debug build in place also retained the enrollment.
5. A first resume test showed that the prompt could start while the activity was stopped. The corrected build deferred it until foreground. On day 30, resume opened the native prompt and a valid fingerprint led to the expiration message. The backend showed zero live credentials for that session.

6. After a new password sign-in, the prior enrollment remained available. Five rejected PIN verifications returned to the full login page with the lockout message and zero live refresh credentials.

**Estimated implementation score of 88/100.** The score credits 30/30 for tested server session behavior, 20/20 for browser restoration and request handling, 23/25 for Android emulator verification and 15/25 for rollout readiness. Physical-device behavior, production cookie/proxy configuration, a signed upgrade and broader financial regression coverage remain unverified. The score covers the existing browser and Android targets only.

Time changes were simulated. The day checks did not require waiting weeks. The emulator used a local API instance and synthetic records. These checks do not certify production HTTPS, reverse-proxy handling, signed release installation, iOS, physical sensor behavior, every offline event or the full financial regression suite. Financial testing confirmed rejection without a transaction PIN and zero resulting transfer rows.

## Release procedure

1. Back up the database and verify the intended environment. Configure a stable private `JWT_SECRET` and member signing secret across API replicas, `NODE_ENV=production`, HTTPS, correct forwarded protocol and exact portal origins in `CORS_ORIGIN`. Serve portal and API on the same site. Allow credentialed requests and the custom header. Keep request bodies, Authorization, cookies and responses out of proxy logs.
2. Install server dependencies with `npm ci --prefix server`. From the repository root run the following migration against the intended database before switching traffic. Startup also calls it. Verify all three columns because existing startup code logs migration failures and continues.

```powershell
node --input-type=module -e "import {migrateMemberSessions} from './server/src/services/migrate-production-modules.js'; import {pool} from './server/src/db.js'; try { await migrateMemberSessions() } finally { await pool.end() }"
```

3. Build the portal using `npm ci` and `npm run build`. Coordinate API and portal rollout. Restart the existing API process using `npm --prefix server start` and serve the new web output with `npm run start:prod` through the existing process manager. Ensure `https://unitycredit.in/member/login` and `https://api.unitycredit.in/api` reach matching releases. Purge outdated frontend assets as appropriate.
4. **A new signed Android APK or AAB is required.** The Android project now uses version code 3 and version 1.2. Confirm the version code exceeds the store version. Build with the original app ID and release signing key. The older plugin shows an update message on the new portal. Coordinate distribution before enforcing the new flow. Avoid uninstalling the old app so Android preserves its keys.

```powershell
npm --prefix src/member-app run build
npx cap copy android
Set-Location android
.\gradlew.bat :app:assembleRelease :app:bundleRelease
```

5. Check the release on a physical device using a designated test account, including upgrade, offline cold start, fingerprint changes, PIN lockout, background and restart. Verify that the secure cookie persists in the deployed WebView. No signed release was published or installed on a member device. A native iOS build requires a separate iOS target, Keychain and LocalAuthentication integration. This repository has no such target. Safari uses the password-only browser behavior.

To repeat automated tests, use Node 24 and a local MySQL installation with the current table definitions and permission to create temporary databases. Run `node --test server/member-session.test.js`. For the browser run, serve the built UI on 127.0.0.1 port 5189, leave port 5190 free and run `node server/member-browser.e2e.js`. Provide Playwright via an installed package or `PLAYWRIGHT_PATH` pointing to its entry module and optionally `CHROMIUM_PATH` for the executable.

Design references include the [Android biometric cryptography guide](https://developer.android.com/identity/sign-in/biometric-auth), [RFC 9700 on refresh token protection](https://www.rfc-editor.org/rfc/rfc9700.html#section-4.14.2) and [OWASP guidance on CSRF and custom request headers](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html).
