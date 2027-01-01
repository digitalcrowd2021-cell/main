# 09 — Complete Regression Test Report (Phase 3C)

| Suite | Result | Details |
|---|---|---|
| Phase 3C Deployment & Failure Suite (MariaDB `10.4.32`) | ✅ **18/18 PASS** | All startup, deploy, rollback, lock, checksum, recovery & failure paths |
| `server/tests/ucs.test.mjs` | ✅ **9/9 PASS** | Isolated `ucs_isolated_test` |
| `server/startup.test.js` | ✅ **PASS** | Confirms fresh installs use `ix_rt_active_session` instead of redundant `ix_rt_family` |
| `server/id-card-print.test.js` | ✅ **4/4 PASS** | Preserves logo, official stamp, photo, signature & QR back |
| `server/membership-pdf.test.js` | ✅ **4/4 PASS** | png, jpeg, webp, null photo formats |
| JS & PS5.1 Syntax Checks | ✅ **PASS** | All 4 JS files & 3 PS1 scripts parsed cleanly |
