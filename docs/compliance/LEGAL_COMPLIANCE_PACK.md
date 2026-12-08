# Unity Credit – Legal & Regulatory Compliance Pack

> **IMPORTANT:** This document provides structured policy templates and review checklists for Unity Mutually Aided Thrift & Credit Co-operative Society Ltd. **Software readiness does not constitute legal or regulatory approval.** Live member-to-member transfers must remain disabled (`fund_transfer_settings.is_enabled = 0`) until authorised society representatives obtain formal legal sign-off and any required regulatory clearance.

---

## 1. Legal Review Checklist
- [ ] Verify Society Registration Certificate (`TG/ADB/MACS/2026-10/CRDT`) and active status under applicable Co-operative Societies Act (Telangana MACS Act).
- [ ] Review Society Bylaws regarding permitted member savings account operations and internal member-to-member book transfers.
- [ ] Confirm legal classification of member savings balances (member deposits / society liabilities under Account Head `2000`).
- [ ] Obtain written legal opinion on **RBI / Payment and Settlement Systems Act (PSS Act)** applicability and whether closed-loop internal book transfers within a single MACS require RBI authorisation or qualify for an explicit statutory exemption.
- [ ] Verify compliance with **Digital Personal Data Protection Act (DPDPA)** and IT Act reasonable security practices (consent, purpose limitation, data masking, encryption at rest/in transit).
- [ ] Approve Member Terms & Conditions, Privacy Disclosure, Transaction Dispute Policy, and Reversal/Refund Policy via Board Resolution.
- [ ] Record documentary approval references and expiry dates in the Admin Compliance Dashboard.

## 2. Society Operating Policy (Internal Book Transfers)
- Internal transfers move balances strictly between active savings accounts (`SB-*`) of active members within Unity Mutually Aided Thrift & Credit Co-operative Society Ltd.
- No external bank rails, third-party wallets, or inter-institution clearing are performed by this module.
- Every transfer posts atomically to the double-entry General Ledger (`2000 Member Savings Deposits` and `4100 Fees and Charges`).

## 3. Internal Transfer Limits & Fee Policy
- Default policy (configurable by authorised Society Admin in `fund_transfer_settings`):
  - Minimum per transaction: ₹1.00
  - Maximum per transaction: ₹50,000.00
  - Daily limit: ₹1,00,000.00 (max 10 transactions/day)
  - Monthly limit: ₹5,00,000.00 (max 100 transactions/month)
  - Transaction charge: ₹0.00 (configurable flat or percentage)
  - Mandatory 6-digit Argon2id MPIN authorization (locked for 15 minutes after 5 failed attempts).
  - High-risk threshold for dual-admin reversal approval: ₹25,000.00.

## 4. Member Terms & Conditions
1. **Eligibility:** Only active members with active savings accounts and a configured 6-digit MPIN may initiate or receive internal transfers.
2. **Authorization:** Transfers require explicit recipient verification (name + masked account number) and 6-digit MPIN confirmation.
3. **Finality:** Completed transfers take effect immediately in the society ledger. Reversals are only processed through formal dispute investigation and authorised society approval.
4. **Security:** Members must never share their login password or 6-digit MPIN with any person, including society staff.

## 5. Privacy & Data Disclosure Notice
- Recipient lookup displays only the recipient's registered full name and masked account number (`SB-****XXX`).
- Aadhaar, PAN, full account numbers, balances, and MPIN hashes are never exposed during recipient lookup or in notifications.
- Consent timestamps, IP addresses, and security logs are retained for statutory audit and fraud prevention.

## 6. Transaction Dispute, Reversal & Refund Policy
- Members may report an issue on any completed transfer via the Member Portal (`Transfer History -> Dispute`), which places the transfer under `UNDER_REVIEW`.
- Authorised society administrators investigate disputes and, where justified, execute a compensating reversal (`REVERSED`) that posts a balanced contra journal entry (`reverseJournal`) without deleting original records.
- High-risk reversals (at or above the configured threshold) require dual approval from two distinct authorised administrators.
- Record retention: All financial, journal, consent, and audit records are retained for a minimum of 8 years in accordance with cooperative audit standards.

## 7. Written Sign-Off Tracking
| Deliverable | Approving Authority | Approval Reference | Date | Expiry |
|---|---|---|---|---|
| Board Resolution & Bylaws Review | Managing Committee | *Pending* | — | — |
| Legal & RBI Regulatory Opinion | Legal Counsel | *Pending* | — | — |
| Data Protection & Terms Approval | Society Secretary / Compliance Officer | *Pending* | — | — |
