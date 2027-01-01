# 06 — Complete Regression Test Report (Phase 3B)

| Test Suite | Database Engine | Result |
|---|---|---|
| `server/tests/ucs.test.mjs` | MariaDB `10.11.16` (isolated) | ✅ **9 / 9 PASS** (`8.61s`) |
| `server/tests/system-audit.test.mjs` | MariaDB `10.4.32` (isolated `coop_10_4_test`) | ✅ **7 / 7 PASS** (`2.11s`) |
| `server/startup.test.js` | MariaDB `10.11.16` (isolated) | ✅ **PASS** (`7.30s`, double-run idempotent) |
| `server/id-card-print.test.js` | PDF unit tests | ✅ **4 / 4 PASS** (`6.74s`) |
| `server/membership-pdf.test.js` | PDF unit tests | ✅ **4 / 4 PASS** (`1.46s`) |
| 4 Optimized Routes on `10.4.32` | MariaDB `10.4.32` (isolated) | ✅ **4 / 4 `200 OK`** (`loans/diagnostics`, `member/loans`, `admin/transfers/reports`, `savings-reports/summary`) |
