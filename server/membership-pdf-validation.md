# Membership application PDF validation

14 December 2026

## Data checks

Read-only queries covered all 20 undeleted members in the configured database. All 20 generated in memory with two pages. Strict zlib decompression passed on every Flate stream. No member PDFs were saved. No member, balance or accounting updates were performed.

| Field | Result |
| --- | --- |
| Name, membership number, joining date, DOB, address, city, PIN, primary mobile and masked official ID | Present for all 20 |
| Guardian, occupation, district | Missing for 1, 6 and 1 respectively |
| PAN | Missing for 19. Existing masking permissions retained |
| Nominee | 16 missing. All four recorded nominees have names and relationships. All four lack DOB for age calculation, address and mobile |
| Photo | No linked photos. One local JPG matched no member ID and was left alone |
| Membership fee | One paid record for INR 100.00. The other 19 forms leave the fee blank. Latest paid record selected by collection and creation dates |
| Shares and certificate | One member has active shares and an active certificate. The certificate field now uses the issued certificate number. 19 have no active shares |
| Remarks | Empty for all 20 |
| Application number, secondary mobile and introducer details | No corresponding membership fields found. Left blank |
| Dates and signatures | Existing application and active-member approval dates use joining date for this dataset. No separate approval date verified. Acknowledgment date, signatures and witness fields remain for completion at signing |

## PDF and viewer checks

The two incomplete Flate streams in the master ended at a sync flush. Recompression retained their clipping and transformation instructions. The two hardcoded fee text runs were removed. Existing field coordinates and both A4 page boxes (595.44 by 841.68 points) were retained.

| Check | Result |
| --- | --- |
| Synthetic fixtures | PNG, JPEG and WebP retrieved from temporary member upload paths. A 3:4 image measured 52.5 by 70 points centered in the existing 84 by 70 box. Missing photo preserved the placeholder |
| Text overflow | A long multiword name and address with 150 consecutive W characters stayed within the fields. Excess text is marked with an ellipsis. Page two retains the single-line name limit |
| Fee control | INR 275.50 appeared on paid fixtures. Unpaid fixture had no amount. No hardcoded One Hundred text remained |
| MuPDF and PDFium | Both pages rendered in all four fixtures |
| Chrome desktop and Adobe Acrobat | Both pages visually checked in each viewer with synthetic data |
| Android | Both pages visually checked in Google Drive PDF Viewer on an emulator. Android PdfRenderer rendered both in display and print modes |
| Browser actions | With synthetic responses, the application fetch helper supplied the Chrome iframe preview. Download helper produced a byte-identical file. Print helper opened Chrome desktop print preview. Headless Chrome crashed during print invocation |
 
The browser tests used mocked HTTP responses to avoid creating audit entries. Authenticated end-to-end delivery, physical printer output and a live linked member photo remain unverified. Android coverage is limited to the tested emulator and viewer.

Run the four regression cases from the server directory with `node --test membership-pdf.test.js`. Deploy the updated template alongside the service, install locked dependencies including sharp and restart the API to refresh cached template bytes.
