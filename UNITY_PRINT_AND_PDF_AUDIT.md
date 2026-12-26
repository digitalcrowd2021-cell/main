# UNITY_PRINT_AND_PDF_AUDIT.md

**Audit Date:** 2026-12-26

## 1. Code & Export Consistency Verification
- **CA Audit Savings Reports (`ca-audit.tsx`)**: Web table, Excel/CSV, PDF (`formattedCols`), and Print (`doExport`) now share the exact same `exportRows` (`statements` + `totalRow`) and 11 columns (`Member No`, `Name`, `Account`, `Opening`, `Deposits`, `Transfer In`, `Transfer Out`, `Withdrawals`, `Credit Adj.`, `Debit Adj./Chg`, `Interest`, `Closing`) — **PASS**.
- **Production Build Verification**: `jspdf`, `html2canvas`, `pdf-lib`, `pdfjs-dist`, `thermal-receipt-dialog.tsx`, `id-card-pdf.js`, `loan-documentation-pdf.js`, `membership-application-pdf.js`, and `contra-voucher-pdf.js` compiled with zero TypeScript or bundler errors — **PASS**.

## 2. Physical Hardware & Browser Print Dialog
- **LD0801 58mm Bluetooth / USB Thermal Printer**: Physical hardware print output — **NOT TESTED** (no physical printer attached in this environment).
- **A4/A5 Laser/Duplex Print Dialog**: Physical paper alignment — **NOT TESTED** (requires browser print preview / physical printer).
