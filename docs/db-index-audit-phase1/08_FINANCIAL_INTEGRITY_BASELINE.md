# 08 — Financial Integrity Baseline (Pre-Optimization)

**Captured:** `2026-12-30T12:59:20.653Z` | **Overall Status:** ✅ **BALANCED & CLEAN (0 discrepancies)**

> Captured read-only using the existing accounting logic before any Phase 2 changes.

## Record Counts
| Entity | Exact Count |
|---|---:|
| Members | 70 |
| Savings Accounts | 70 |
| Savings Transactions | 147 |
| Deposit Accounts | 1 |
| Deposit Transactions | 1 |
| Share Accounts | 70 |
| Share Transactions | 70 |
| Loan Applications | 11 |
| Loan Disbursements | 11 |
| Loan Repayments | 19 |
| Loan Schedules | 411 |
| Journal Entries | 310 |
| Journal Lines | 631 |
| Expenses | 2 |
| Membership Fees | 70 |

## Double-Entry Journal Balance
| Metric | Amount (₹) | Status |
|---|---:|---|
| Total Debit | ₹6,11,561.00 | — |
| Total Credit | ₹6,11,561.00 | — |
| **Debit − Credit Difference** | **₹0.00** | ✅ EXACT ZERO |
| Unbalanced Journal Entries | 0 | ✅ |
| Empty Journal Entries (no lines) | 0 | ✅ |

## Trial Balance by Account Type
| Account Type | Total Debit (₹) | Total Credit (₹) | Net Dr (₹) |
|---|---:|---:|---:|
| `asset` | ₹5,86,800.00 | ₹2,89,531.09 | ₹2,97,268.91 |
| `equity` | ₹0.00 | ₹66,900.00 | ₹-66,900.00 |
| `expense` | ₹10,236.00 | ₹0.00 | ₹10,236.00 |
| `income` | ₹0.00 | ₹7,000.00 | ₹-7,000.00 |
| `liability` | ₹14,525.00 | ₹2,48,129.91 | ₹-2,33,604.91 |

## Savings Balance Reconciliation
| Metric | Value | Status |
|---|---:|---|
| Total Savings Accounts | 70 | — |
| Sum of `savings_accounts.balance` | ₹1,41,900.00 | — |
| Sum of Non-Reversed Txns Net | ₹1,41,900.00 | ✅ EXACT MATCH |
| GL Account `2000` (Member Savings Deposits) | ₹1,41,900.00 | ✅ EXACT MATCH |
| Mismatched Savings Accounts | 0 | ✅ |

## Loan Portfolio Reconciliation
| Metric | Value | Status |
|---|---:|---|
| Total Loans (all `disbursed`) | 11 | — |
| Sum Approved Amount | ₹2,53,000.00 | — |
| Sum Disbursed Amount | ₹2,53,000.00 | ✅ EXACT MATCH |
| Remaining Undisbursed | ₹0.00 | ✅ |
| Total Non-Reversed Repayments (Principal) | ₹22,710.00 | — |
| Expected Principal Outstanding (`disbursed − repaid`) | ₹2,30,290.00 | — |
| GL Account `1200` (Loans to Members) | ₹2,30,290.00 | ✅ EXACT MATCH |
| GL Account `2410` (Unearned Loan Interest) | ₹11,704.91 (Cr) | Recorded |

> **Schema Note:** `loan_schedules.outstanding` stores the **scheduled running loan principal balance after each installment** (e.g., `9898.99 → 9797.98 → 9696.97`), not the individual unpaid installment amount. Do not `SUM(loan_schedules.outstanding)` as total loan outstanding.

## Duplicate Reference Checks
- `membership_numbers`: **0** duplicates ✅
- `savings_account_numbers`: **0** duplicates ✅
- `deposit_account_numbers`: **0** duplicates ✅
- `share_account_numbers`: **0** duplicates ✅
- `journal_voucher_numbers`: **0** duplicates ✅
- `expense_voucher_numbers`: **0** duplicates ✅
- `savings_txn_numbers`: **0** duplicates ✅
- `savings_receipt_numbers`: **0** duplicates ✅
- `deposit_txn_numbers`: **0** duplicates ✅
- `share_txn_numbers`: **0** duplicates ✅
- `loan_repayment_txn_numbers`: **0** duplicates ✅
- `loan_application_numbers`: **0** duplicates ✅

## Orphaned Record Checks
- `journal_lines_no_entry`: **0** orphans ✅
- `journal_lines_no_account`: **0** orphans ✅
- `savings_txns_no_account`: **0** orphans ✅
- `savings_accounts_no_member`: **0** orphans ✅
- `loan_repayments_no_loan`: **0** orphans ✅
- `loan_schedules_no_loan`: **0** orphans ✅
- `loan_disbursements_no_loan`: **0** orphans ✅
- `expenses_no_account`: **0** orphans ✅
- `expenses_no_journal`: **0** orphans ✅
- `deposit_txns_no_account`: **0** orphans ✅
- `share_txns_no_account`: **0** orphans ✅
