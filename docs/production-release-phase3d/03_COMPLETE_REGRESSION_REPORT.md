# 03 — Complete Regression Report (Phase 3D)

## Automated Suites Executed (Isolated Databases — Zero Production Writes)
| Suite | Result | Duration |
|---|---|---:|
| `server/tests/system-audit.test.mjs` | ✅ **7 / 7 PASS** | `10.03s` |
| `server/tests/ucs.test.mjs` | ✅ **9 / 9 PASS** | `8.14s` |
| `server/startup.test.js` | ✅ **PASS** | `8.24s` |
| `server/id-card-print.test.js` | ✅ **4 / 4 PASS** (official stamp preserved) | `10.84s` |
| `server/membership-pdf.test.js` | ✅ **4 / 4 PASS** | `2.29s` |
| Phase 3C Deployment & Failure Suite (18 scenarios on MariaDB `10.4.32`) | ✅ **18 / 18 PASS** | Phase 3C verified |
| Phase 3D Maintenance HTTP `503` & Scheduler Gate | ✅ **PASS** | Live verified on port `4055` |
| Phase 3D First-Time Bootstrap (`d2ddb42` isolated clone) | ✅ **PASS** | Dry-run exit `0` |

## Explicitly Untested Items (Out of Scope / Require Live Browser or External Providers)
- Interactive browser UI click-through across Staff, Member, and Super Admin portals.
- Live FCM push / SMS / SMTP delivery (intentionally disabled in local tests).
- Real write-flow E2E tests (`deposit-portal.e2e.js`, `member-browser.e2e.js`, `staff-session.e2e.js`, etc.) against a live running frontend.
- Live execution on `DESKTOP-MO77NK8` (blocked until explicit approval & push).
