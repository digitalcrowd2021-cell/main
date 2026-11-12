# Member Portal & Split Login Update

Adds a proper member-facing portal on top of the existing MySQL + Express + TanStack app. Nothing in the staff portal, database logic, loan/savings/RD calculations, reports or permissions is removed — this is additive.

## 1. Main landing page (`/`)

Rework the existing landing page into a two-door entry screen:

- **Member Login** card — "Access your personal savings, RD and loan information" → `/member/login`
- **Staff Login** card — "Access administration, members, loans, collections and reports" → `/auth`

Visually distinct cards (accent vs neutral), hover lift and subtle entrance motion using the existing motion primitives, fully responsive from 320px up. The existing marketing/feature section stays below.

## 2. Member login page

Refresh `/member/login`: society logo + name, "Member Login" heading, mobile number field, password field with a show/hide toggle, sign-in button, "Forgot password?" and "Back to main login" links. Mobile-first layout (full-width card, large tap targets). Authentication stays exactly mobile number + password — no OTP anywhere.

## 3. Member portal shell and navigation

New member layout route wrapping all `/member/*` pages except login/forgot-password:

- Header: society logo, society name, member avatar, name, member number, profile menu, Sign Out.
- Desktop: compact left sidebar — Dashboard, My Profile, Savings, RD Account, Loan Details, Payment History, Settings.
- Mobile: bottom navigation bar (5 primary items) plus a sheet menu for the rest. No desktop sidebar squeezed onto phones.
- Route guard: no member token → redirect to `/member/login`. Staff tokens are a separate storage key and are never accepted by member endpoints; member tokens are rejected by staff endpoints (already enforced by the token `typ` check).

## 4. Member pages

- **Dashboard** — welcome header, three summary cards (Savings balance, RD amount, Loan details link), loan repayment progress card with bar, recent payments list, skeleton loaders and empty states.
- **Savings** — account number, balance, transaction list with receipt numbers, responsive card layout on mobile.
- **RD Account** — account number, installment amount, installments paid/pending, next installment date, maturity date and value, progress bar.
- **Loan Details** — loan account number, type, start date, status, installment amount, frequency, total/paid/pending installments, total paid, last and next payment date, progress indicator.
- **Payment History** — paginated, date-filterable table (horizontally scrollable / card layout on mobile) with date, receipt number, installment amount, status.
- **My Profile** — profile photo, name, member number, mobile, address, date of birth, masked Aadhaar/PAN, KYC status, nominees. Read-only.
- **Settings** — change portal password (existing endpoint).

## 5. Loan privacy

Member loan endpoints return only installment-level data. Sanctioned/original loan amount and outstanding balance are never selected in the member query, so they cannot leak through the API. Staff views keep full amounts unchanged.

## 6. Member profile photo

- Staff: upload / replace / remove a member photo from the member detail page, with client-side crop-to-square and resize before upload.
- Storage: image stored on the API server (local disk under `server/uploads/members/`, path saved to the existing `members.photo_url` column). Served through an authenticated endpoint, not a guessable public URL.
- Member portal shows the photo in header and profile; a clean initials avatar is the fallback.

## 7. Sign out (member and staff)

Cancel in-flight queries → clear the React Query cache → clear the auth token and any cached portal keys from localStorage/sessionStorage → redirect with history replace to the main login page → force a page reload so no protected state survives the browser Back button.

## 8. Responsive and UX polish

All member screens verified at 320/375/390/414/430px, tablet portrait/landscape and 1366/1440/1920px. No horizontal scroll, no cut-off text, no tiny targets. Loading skeletons, empty states, error states, toast notifications and confirmation dialogs throughout, in the existing professional design system (no new colour scheme).

## Technical notes

- **Backend (`server/`)**: extend `member-portal.routes.js` with `GET /member/loans` (privacy-filtered summary from `loan_applications` + `loan_schedules`) and `GET /member/loan-payments` (paginated `loan_repayments`, receipt number, amount, date, status). Add `POST/DELETE /members/:id/photo` (multer, disk storage, permission-gated) and an authenticated `GET /members/:id/photo`. Add `photo_url` to the member portal `/me` response.
- **Frontend**: new routes `src/routes/member/{profile,savings,rd,loan,payment-history,settings}.tsx` plus a `member/route.tsx` layout with guard; extend `src/lib/member-api.ts` with the new calls; new `MemberAvatar` and `MemberShell` components.
- **Database**: no schema change needed — `members.photo_url` already exists. All installment figures come from the backend; nothing is computed client-side.
