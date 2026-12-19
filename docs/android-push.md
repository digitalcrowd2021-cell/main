# Unity Credit Android push

The member application loads the hosted member portal. Release the backend and the production web build along with the signed APK. The API runs the notification migration before starting the queue worker. Confirm the migration succeeded in the API log before relying on delivery.

## Enable the sender

1. In Firebase project `unity-13156`, enable the Firebase Cloud Messaging API and provision a server identity with permission to send FCM messages. Keep service-account keys off the phone, outside the repository and outside the public web directory.
2. On the API server set `FIREBASE_SERVICE_ACCOUNT_PATH` to the protected JSON file. The API also accepts `FIREBASE_SERVICE_ACCOUNT_JSON` as raw JSON or base64, or `GOOGLE_APPLICATION_CREDENTIALS` pointing to service-account JSON. Set only one. The Android `google-services.json` file cannot authorize a server send.
3. Restart the API with the updated environment. Check the Super Admin notification overview for the correct project, push enabled and active devices. A configured provider only confirms local credential parsing. Test an actual send to verify cloud authorization.
4. Sign in on the test phone and grant notifications. The authenticated registration route binds the token to the verified member and session family. A new device can coexist with other sessions. Token changes are reconciled at the next authenticated registration if the WebView was not running. Explicit logout disables that session's mapping.

## Verify the notification path

- Use Super Admin's test action for one authorized test member. Record the timestamp, bell item ID and per-device delivery statuses. Never copy registration tokens into logs or support tickets.
- One in-app row holds the full event. Each Android delivery references that row through `in_app_id`. Its `recipient_address` contains a device row ID. The worker resolves the active token immediately before sending. A member with no active devices gets a bell item only.
- A pending row can be retried by the API worker. Check the error before retrying failed items, especially old financial events. A Firebase message ID means FCM accepted the request. Confirm arrival separately on the phone.
- Send separate tests with the app open, minimized, dismissed from Recents, screen locked and reopened. Check the matching channel, icon, sound, vibration and absence of personal details on the lock screen. Tap one while locked, authenticate, and verify the destination and unread count. Repeat after disabling and restoring notification permission with a **new** message.
- In a test database, commit an authorized test deposit. Verify a single bell event and a delivery per device. Roll back a second test transaction and confirm no event. Do not use live funds.
- Firebase handles [background notification messages](https://firebase.google.com/docs/cloud-messaging/android/receive-messages) outside the WebView. Android [force-stop](https://developer.android.com/about/versions/15/behavior-changes-all#enhanced-stop-states) puts the package in the stopped state. Reopen it before sending a fresh test. Swiping away Recents is a separate test.

## Realme and ColorOS

Under App info for Unity Credit, enable notifications and check each category's banner, sound, vibration and lock-screen preferences. Keep sensitive content hidden. Check Do Not Disturb and battery saver. Under Battery usage or App battery management, allow background activity and auto-launch where offered. If the app is restricted, review battery optimization for Unity Credit. Menu names vary by device. See [Realme support](https://www.realme.com/global/support/faq). No additional Android permissions are required.

## Verification on 17 December 2026

The inspected local API had push enabled for its society, no Firebase Admin credential and zero device registrations. The previous event handler could save a bell item while skipping the push queue entirely when either prerequisite was missing. It also looked up the first society's settings and sent each device's delivery ID as the bell ID. The production server configuration and member mappings were unavailable for verification.

| Check | Result |
| --- | --- |
| API and session tests | All 11 passed, including authenticated device registration, notification ownership and logout. |
| Isolated database | Five test groups passed. A committed cash deposit of 50 on a synthetic account produced balanced journal entries, one bell item and two linked device jobs. The jobs recorded missing sender credentials and remained pending for retry. Rollback produced no alerts. No production funds or member accounts were used. |
| Other events | Tested routing for withdrawals, transfers including QR, loan approval and disbursement, EMI payments, FD and RD events and announcements. Ran the scheduler twice to verify upcoming and overdue EMI, FD and RD reminders and duplicate suppression. These routing checks did not execute every financial workflow. |
| Payload | Firebase Admin validated 18 event payloads offline. The notification contains a generic Unity Credit preview. Android receives priority, channel, private visibility, icon, sound, vibration and a stable tag. Data includes `notification_id`, `event_type`, `channel_id` and `deep_link`. The member API checks ownership before returning a navigation destination. |
| Release build | Portal and member builds, Capacitor sync and signed release build succeeded. The installed APK matched `android/app/build/outputs/apk/release/app-release.apk` by SHA-256. The release certificate matched the existing installation. The separate TypeScript check still reported errors in unrelated export and staff screens. |
| Wireless ADB | Realme RMX5116, API 37. Firebase initialized, the SDK returned a token, and all six channels existed. Background operations were allowed, the app was in the active standby bucket and battery saver was off. No matching fatal exception appeared in the inspected crash log. |
| Local foreground test | Two of three instrumentation tests passed. A synthetic message posted on the fund transfers channel with private visibility and a tap intent. Firebase selected `ic_stat_unity`, but the posted notification reported the launcher icon. The icon assertion failed twice. |
| Permission cycle | With notifications disabled, the app cold-started successfully. After re-enabling notifications, Logcat confirmed token availability. Camera and notification permissions were both granted at the end. |
| Live FCM | No authorized server credential or test member was available. No FCM send response, production token mapping, authenticated tap, or real delivery was verified with the app open, minimized, dismissed from Recents, locked, reopened or after changing notification permission. |

### Files changed

Paths below are relative to the indicated directory.

| Directory | Files |
| --- | --- |
| Repository root | `capacitor.config.ts`, `docs/android-push.md` |
| `android/app/src/main` | `AndroidManifest.xml`, `res/drawable/ic_stat_unity.xml`, `res/values/notification_colors.xml` |
| `android/app/src/main/java/com/unitycredit/member` | `UnityApplication.java`, `GuardedPushNotificationsPlugin.java`, `UnityPushGuardPlugin.java` |
| `android/app/src/androidTest/java/com/unitycredit/member` | `UnityPushTest.java` |
| `server/src/services` | `fcm.js`, `notifications.js`, `push-devices.js`, `migrate-notifications-qr.js` |
| `server/src/lib` | `member-auth.js`, `member-sessions.js` |
| `server/src/routes` | `admin-notifications.routes.js`, `notifications.routes.js`, `member-portal.routes.js`, `member-transfer.routes.js` |
| `server` | `member-session.test.js`, `test-support/member-fixture.js`, `test-support/push-integration.mjs` |
| `src` | `lib/push-notifications.ts`, `components/member/member-shell.tsx`, `routes/_authenticated/notifications.tsx`, `routes/member/_portal/notifications.tsx`, `routes/member/_portal/fund-transfer.tsx` |
