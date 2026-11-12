# Member Portal, KYC Rules & Loan Disbursement

Aligns the system with the updated specification. There is no OTP code anywhere in the app today, so nothing OTP-related has to be removed — the new member login will be mobile + password only, with no OTP surface introduced.

## 1. KYC & member registration rules

- Aadhaar becomes **mandatory** at registration (12 digits, validated client and server side, unique per society). Stored in the existing KYC record, always shown masked (XXXX XXXX 1234) except to staff with the KYC view permission.
- Mobile stays mandatory and becomes the member's login ID, so it must be **unique** across members.
- PAN stays optional; validated in format only when supplied.
- Registration form gains a **member portal password** field (set by staff at registration, hashed with bcrypt, never displayed or returned).
- Member status gains **blocked** alongside active/inactive; only `active` members may sign in to the portal.

## 2. Member login portal (new, separate from staff console)

- New public route `/member/login`: mobile number + password. No OTP field, button, timer or API.
- New public route `/member/forgot-password`: the member enters mobile + member number, the system verifies the pair and files a **password reset request** for staff. Staff approve and set a new password from the member's profile; the member is forced to change it on next login. (No email/SMS is involved.)
- New protected member area `/member/dashboard` with its own session (separate JWT audience from staff tokens), showing:
  - Profile and own KYC (Aadhaar masked, PAN masked)
  - Savings: account number, balance, recent transactions
  - RD: account number, installment amount, frequency, paid/pending installments, next installment date, balance, maturity date and amount
  - **No loan amounts or pending balances anywhere** — at most a neutral "contact the society for loan details" note
  - Change password
- Failed member logins are counted and lock the account temporarily, same policy as staff logins.

## 3. Loan lifecycle: approval separated from disbursement

- Approval no longer implies money moved. Approving records the sanction and generates the installment schedule, with **no cash/bank balance check**.
- New **Disbursement** action (permission `loans:disburse`): staff choose date, mode (cash/bank) and account; the system checks available cash/bank at that moment, posts the journal entry, and moves the loan to `disbursed`/active.
- Statuses supported end to end: pending → approved/rejected → disbursed → active → closed. The loans list and detail screens get the disbursement step, filters and badges.
- Repayment collection is only allowed on disbursed loans.

## 4. Daily collections and receipts

- Daily loan payment and daily savings collection screens already exist; both get a **printable receipt** generated immediately after posting (receipt number, member, account, amount, mode, collector, date) and stay linked in the ledger history.

## 5. Admin/staff additions

- Member profile gets: reset portal password, block/unblock account, view pending password-reset requests.
- Audit log entries added for member creation, KYC change, loan approval, rejection, disbursement, loan payment, savings and RD transactions, password resets and status changes.

## Technical notes

- MySQL schema changes (new migration file under `mysql-export/`, applied to the XAMPP database):
  - `members`: `password_hash`, `must_change_password`, `portal_failed_attempts`, `portal_locked_until`, unique index on `mobile`, status check widened for `blocked`.
  - `member_kyc`: `aadhaar_number` NOT NULL with a unique index.
  - `loan_applications`: `disbursed_at`, `disbursed_by`, `disbursement_mode`, `disbursement_account_id`, `disbursed_amount`.
  - New `member_password_resets` table (member_id, requested_at, status, handled_by).
  - New permission rows: `loans:disburse`, `members:reset_password`, `member_portal:view`.
- Express backend: new `member-auth.routes.js` and `member-portal.routes.js` with a `requireMemberAuth` middleware that scopes every query to `req.member.id`; loan endpoints are simply absent from the member router. New `loans/disburse` endpoint in the loan service posting the cash/bank journal.
- Frontend: new `src/routes/member/*` routes and a light member shell, reusing existing UI primitives; staff routes untouched apart from the disbursement action and member password/status controls.
- `src/components/ui/input-otp.tsx` (an unused shadcn primitive) is deleted so no OTP component exists in the codebase.
