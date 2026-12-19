# Android and update management

**Native behaviour NOT VERIFIED.** ADB reported no connected device. Offline Gradle testDebugUnitTest and assembleDebug stopped before compilation because the Android SDK location was unavailable. The existing release AAB passed jarsigner verification. That check covers the existing archive only. Current source parity, signing identity, fresh APK/AAB generation and Play acceptance remain open.

Capacitor declares com.unitycredit.member, webDir src/member-app/dist and a hosted /member/login URL. The local member fallback also redirects to the hosted site. Both browser builds succeeded. Network loss and startup delay require a device. app/build.gradle declares versionCode 6 and versionName 1.5. Release signing is configured. Resolve UC-03 before signing. The manifest includes Internet, camera, notification and biometric permissions. Local Firebase client configuration is present. Permission grants, service credentials and delivery were not verified.

## Navigation and unlock

MainActivity routes back handling through native callbacks. src/lib/android-navigation.ts 43–94 maintains up to 50 pathname entries, attempts to close the top overlay, exits on auth paths, requests confirmation on dashboard and otherwise uses browser back or a previous path. A dashboard fallback exists for missing history. The pathname stack does not by itself prove that browser history, replaced routes and gesture events remain synchronized. AppLockStore and UnityAppLockPlugin plus the web overlay provide implementation evidence only.

Run hardware, gesture and in-page back on every member path in COMPLETE_PAGE_INVENTORY.csv. Record previous and actual destination. Include repeated routes with different query strings, sheets, dialogs, keyboard, refresh, notification deep links, sign-out and app relaunch. Verify dashboard exit confirmation and restoration of a valid session after PIN or fingerprint unlock. Test revoked and expired sessions separately.

## Version management

| Control | Evidence |
|---|---|
| Dedicated page and sidebar | Production browser showed App Version Management on /settings/app-version. Numbering remains at /settings. Role filter in app-shell.tsx. |
| Backend policy | Isolated authorized save and reload of code 9 passed. Anonymous and staff denials passed. Local policy history table had zero records. |
| Installed version | Native plugin reads package versionCode. Runtime comparison open. |
| Update availability | Play response gates display. Native plugin selects immediate or flexible and can open store fallback. |
| Optional and mandatory UI | app-update-prompt.tsx checks activation, policy mode, minimum supported code, availability, dismissal interval and in-progress state. Later is hidden when mandatory. Release text and Update Now need device checks. |
| Offline, rollout and repetition | Availability checks and a checking flag exist. Test missing config, slow Play, disabled policy, staged eligibility below minimum and repeated resume. |
| Completion | UC-18. No app-managed flexible download completion path identified. See [Google Play update flow](https://developer.android.com/guide/playcore/in-app-updates/kotlin-java). |

A Play Console owner must provide an eligible test track, two compatible signed versions, an enrolled account and a device. Record availability, refusal, install, relaunch, reminder delay, unavailable rollout and forced minimum scenarios. No Play delivery was attempted.

## Push and QR

Server queue tests passed for synthetic registration, rotation, two devices, logout and duplicate suppression. A deposit rollback and provider-unavailable retry were tested. The 13 explicitly routed events were withdrawal, transfer sent, QR sent, transfer received, loan approval, disbursement, EMI payment, FD created and closed, RD created, paid and matured, and announcement. Scheduler cases covered EMI due/overdue and FD/RD reminders. Dedicated daily deposits are distinct from a daily-frequency RD. See UC-17. General account and app-update campaigns remain unverified.

The member bell API and history were exercised. push-notifications.ts validates destinations and handles navigation fallback. No foreground, background, closed-app, token-refresh-on-device or deep-link delivery is claimed. A gallery QR payment passed in Chromium. Camera scan, Android PDF handoff, native notification permission, battery restrictions and process death remain open.
