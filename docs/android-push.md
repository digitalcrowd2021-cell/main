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
