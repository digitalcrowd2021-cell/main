# Phase 5 — Notifications and Android

Verified locally on 19 December 2026 using synthetic members and isolated MariaDB schemas.

## Notification delivery

- UC-21. The member portal now owns notification listing and read actions. The duplicate transfer routes were removed. The list defaults to 100 items for existing clients. The notification centre requests 25 at a time and can load older items using a member-scoped cursor. The bell and transfer alerts use the full unread total.
- Notification details and Android taps use the same approved member destinations. Unknown destinations return to the notification centre.
- Push registration must have a live member session for queueing and delivery. A queued retry rechecks membership, device, session, society push settings, event exclusions and template availability. Ineligible deliveries stop. Legacy devices without a session binding need to register again.
- UC-17. The earlier daily-deposit scheduler remains opt-in. Its regression tests passed alongside EMI, FD and RD scheduling.

## Android

- UC-18. A downloaded flexible update offers Restart now or Later. The app checks again on resume, avoids duplicate prompts and permits a retry after installation failure. The regular web prompt closes while a flexible update is active.
- UC-25. The installed SDK lacked aidl.exe. A temporary SDK assembled from the existing Android 36 platform and Build Tools 36.0.0 archive passed the debug build and unit tests. Configure an equivalent SDK on the release runner. No signing configuration was changed.

## Tests and release limits

- All 26 Node tests passed. The push integration script passed with simulated acceptance, missing provider, concurrent workers, logout, expiry and disabled events. Provider acceptance is recorded separately from delivery.
- The web production build passed. Chromium loaded 101 synthetic notifications, paged to older entries, marked one and then all as read, filtered loans and checked horizontal overflow at 320 × 568, 390 × 844 and 1366 × 860.
- Gradle passed :app:testDebugUnitTest and :app:assembleDebug, including two new prompt state tests. The debug APK contains the native update plugin and loads the hosted member login. Deploy the API and web application together before testing the Android release.
- No live notifications, production deployment, release signing or Play distribution occurred. No device was attached. Verify foreground, background and terminated-app delivery, notification permission, tap navigation and a deferred Play update on an enrolled Android device with two eligible builds.
