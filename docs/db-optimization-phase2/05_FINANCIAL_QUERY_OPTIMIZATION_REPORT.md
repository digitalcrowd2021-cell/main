# 05 — Financial Query Optimization Report

## Verified Financial Bottlenecks Tested in Isolation
| Query | Table / Scope | Production Size Result | Scaled Synthetic Result | Output Match |
|---|---|---|---|---|
| **Trial Balance (`Q12`)** | `journal_lines` + `journal_entries` + `account_heads` | `9.75 → 12.02 ms` (tiny 631 rows; covering index chosen) | **`1083.47 → 336.21 ms` (`+69.0%` faster, 3.22x!)** | ✅ Identical SHA-256 |
| **Liquid Balance (`Q13`)** | `account_heads` + `journal_lines` + `journal_entries` (`NOT EXISTS`) | `6.36 ms` (`IDX02` NOT chosen by optimizer) | `9.44 → 9.40 ms` (`IDX02` NOT chosen) | ✅ Identical SHA-256 |
| **Cash & Bank Book (`Q14`)** | `journal_lines` + `journal_entries` range | `8.21 ms` (Phase 1 baseline) | Benefits from `IDX01` covering index | ✅ Identical formulas |
| **Savings Daily/Ledger (`Q22`)** | `savings_transactions` | `0.94 ms` (`IDX08` NOT chosen) | `2.42 → 2.43 ms` (`IDX08` NOT chosen) | ✅ Identical |
| **Loan Repayments (`Q10/Q11`)** | `loan_repayments` | `0.40–0.65 ms` (`IDX05/IDX06` NOT chosen) | `IDX05` 26% slower, `IDX06` 15.8% slower | ✅ Identical |

## Key Findings
- **`journal_lines.ix_jl_entry_account_cover (entry_id, account_id, debit, credit)`** is the **#1 highest-impact financial index** — cutting Trial Balance execution from **`1.08 s` down to `0.34 s`** at 20,000 journal lines!
- All debit/credit totals, opening/closing balances, savings balances, loan outstanding amounts, unearned interest, date ranges, and rounding rules remain **100% identical**.
- No financial calculation formulas were modified.
