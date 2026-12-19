# Print, PDF and exports

| Document | Result | Evidence and remaining work |
|---|---|---|
| Single ID | WORKING for PDF generation | Media boxes for side selections, card width, front-only print response, PDF iframe and download. Width 85.35 mm and height 53.98 mm in id-card-pdf.js 9–10. |
| Multiple IDs | PARTIALLY WORKING | A4 layout bounds for 1–10, crop margins, image embedding, front/back placement and partial sheets passed. Paired default requires Other layouts before Custom. Browser suite failed at line 188 until a temporary test selected that control. |
| Membership application | PARTIALLY WORKING | PNG, JPEG, WebP and absent photo fixtures passed. Physical letterhead, watermark and clipping unverified. |
| Savings and deposits | NOT VERIFIED | Check printed passbooks, receipts for deposits and withdrawals, corrected IDs, balance continuity, certificates and repeated page headers. |
| Shares and loans | NOT VERIFIED | Validate share certificates, EMI schedules, collections, amounts in words and foreclosure receipts. |
| Reports | NOT VERIFIED | Reconcile print, PDF, CSV and Excel totals against scoped queries including more than one page and the UC-11 and UC-26 limits. |
| Thermal | NOT VERIFIED | src/lib/thermal-print.ts 105–123 defines a 58 mm layout. Test actual spooler, long names, clipping, margins, logo and receipt number on hardware. |

The additional browser run checked custom limit 11 rejection, member picker, two selected members, preview canvas, page navigation, download and print handoff. No physical printer was used. Confirm scaling at 100%, duplex registration, QR readability, logo, photo, signature and text legibility with measured output. Missing print or export signals in the page inventory may indicate shared components.
