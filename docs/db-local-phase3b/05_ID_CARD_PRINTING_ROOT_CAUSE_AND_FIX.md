# 05 — ID Card Printing Root Cause & Fix Report

**Status:** ✅ **FIXED — 4/4 ID Card Tests & 4/4 Membership PDF Tests PASS**

## Root Cause Analysis
- Failing test: `server/id-card-print.test.js:56` (`Expected 3, received 4`).
- Inspected `server/src/lib/id-card-pdf.js` lines `145-146` and `304-312`.
- **Finding:** **NOT a printing defect** — it was an **outdated test expectation**. The front of the ID card legitimately embeds **4** PNG images:
  1. Society Logo (`logoImg`, `21×21` top-left header box)
  2. Member Photograph (`photoImg`, `53×65` left box)
  3. Member Signature (`sigImg`, `58×18` above signature line)
  4. **Official Society Stamp (`stampImg`, `32×32` bottom-right beside signature)** — added after the original test was written.
- Back card continues to embed **1** QR code image (verified in test #4).

## Fix Applied
- Updated `server/id-card-print.test.js:36-57` to assert **4** non-empty embedded images on the front page and renamed the test to `'bulk fronts preserve the logo, stamp, photograph and signature'`.
- **Zero changes** made to `id-card-pdf.js`, card dimensions (`85.35 × 53.98 mm`), layout, print options, or UI/UX.

## Re-Run Verification
- `node --test server/id-card-print.test.js`: **4 / 4 PASS**
- `node --test server/membership-pdf.test.js`: **4 / 4 PASS**
