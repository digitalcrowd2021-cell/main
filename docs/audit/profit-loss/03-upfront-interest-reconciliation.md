# 03. Upfront Interest Reconciliation

**Severity:** Critical  
**Affected Source Files:** `server/src/services/loans.js` (`disburseLoan`), `server/src/routes/ca-audit.routes.js` (`/profit-loss`)  
**Affected Database Tables:** `loan_applications`, `loan_disbursements`, `loan_repayments`, `journal_entries`, `journal_lines`

---

## Reconciliation of `2410 – Unearned Loan Interest` (`₹2,756.17`)

Every loan with upfront interest in `cooperative_society` was inspected:

| Loan Account | Status | Sanctioned | Rate & Method | Tenure | Disb. Date | Upfront Days | Calculated & Deducted Upfront Int. | Net Disbursed | Principal Repaid | Interest Recognized (`4000`) | Remaining in `2410` | Disb. Voucher |
|---|---|---:|---|---|---|---:|---:|---:|---:|---:|---:|---|
| `LA/000001` (`LDB-000001`) | `closed` | ₹5,000.00 | 12% `flat` | 30d (`daily`) | `2026-12-18` | 30 | **₹49.32** | ₹4,950.68 | ₹5,000.00 | ₹0.00 | **₹49.32** | `JV/000005` |
| `LA/000002` (`LDB-000002`) | `closed` | ₹50,000.00 | 14% `reducing` | 24m (`monthly`) | `2026-12-19` | 100 | **₹1,917.81** | ₹48,082.19 | ₹50,000.00 | ₹0.00 | **₹1,917.81** | `JV/000011` |
| `LA/000003` (`LDB-000003`) | `closed` | ₹10,000.00 | 12% `flat` | 270d (`daily`) | `2026-12-19` | 240 | **₹789.04** | ₹9,210.96 | ₹10,000.00 | ₹0.00 | **₹789.04** | `JV/000012` |
| **TOTAL** | **All Closed** | **₹65,000.00** | — | — | — | — | **₹2,756.17** | **₹62,243.83** | **₹65,000.00** | **₹0.00** | **₹2,756.17** | — |

---

## Proof of `₹2,756.17` Origin

1. **Exact Match to Actual Upfront Deductions:**  
   `₹49.32 + ₹1,917.81 + ₹789.04 = ₹2,756.17`.  
   It is **100% actual cash upfront interest deducted** from loan disbursements and credited to `2410` (`interest_destination_code = '2410'`). It is **not** estimated future interest and **not** an incorrect disbursement posting.
2. **Journal Entries Crediting `2410`:**
   - `JV/000005` (`2026-12-18`, `LDB-000001`): Dr `1200` `₹5,000.00` / Cr `1000` `₹4,950.68` / Cr `2410` `₹49.32`
   - `JV/000011` (`2026-12-19`, `LDB-000002`): Dr `1200` `₹50,000.00` / Cr `1000` `₹48,082.19` / Cr `2410` `₹1,917.81`
   - `JV/000012` (`2026-12-19`, `LDB-000003`): Dr `1200` `₹10,000.00` / Cr `1000` `₹9,210.96` / Cr `2410` `₹789.04`
3. **Why `2410` Remains `₹2,756.17` Despite All 3 Loans Being Closed:**
   - On `2026-12-21`, all three loans were repaid in full (`LRC-000001` / `JV/000017` `₹10,000`, `LRC-000002` / `JV/000018` `₹50,000`, `LRC-000003` / `JV/000019` `₹5,000`), setting `interest_component = 0` and closing all 3 loans (`status = 'closed'`).
   - Because there is **no recognition entry** (`Dr 2410 / Cr 4000`) on repayment or loan closure, `₹2,756.17` remains trapped in `2410` as unrecognized earned interest!

---

## Financial Impact & Recommended Correction

- **Financial Impact:** `4000 – Interest Income on Loans` is understated by **`₹2,756.17`**, and `2410 – Unearned Loan Interest` is overstated by **`₹2,756.17`** (for closed loans with zero remaining principal).
- **Recommended Correction (Phase 2):** Implement automatic `Dr 2410 / Cr 4000` recognition on loan closure / early settlement / time-accrual, and post an audited backfill recognition journal for `LA/000001`, `LA/000002`, and `LA/000003` (if approved).
