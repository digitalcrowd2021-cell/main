const walletStyles = String.raw`
/* ---------- Design tokens (matches your Tailwind palette) ---------- */
:root {
  --primary: #0B2454;
  --primary-hover: #182E5E;
  --on-primary: #FFFFFF;
  --primary-container: #DAE2FF;
  --secondary: #2563EB;
  --on-secondary: #FFFFFF;
  --secondary-container: #DBE1FF;
  --on-secondary-container: #002A78;
  --surface: #FFFFFF;
  --surface-canvas: #F4F7FC;
  --surface-container: #F1F5F9;
  --surface-container-low: #F8FAFC;
  --surface-container-high: #EAF1FF;
  --on-surface: #172B4D;
  --on-surface-variant: #475569;
  --outline: #64748B;
  --outline-variant: #E2E8F0;
  --success: #16A34A;
  --success-container: #DCFCE7;
  --on-success-container: #005320;
  --error: #DC2626;
  --error-container: #FFEDEA;
  --on-error-container: #93000B;
  --warning: #B36205;
  --warning-container: #FEF3C7;
  --on-warning-container: #78350F;
  --radius-sm: 6px;
  --radius: 8px;
  --radius-md: 12px;
  --radius-lg: 16px;
  --radius-full: 9999px;
  --font-display: "Plus Jakarta Sans", sans-serif;
  --font-body: "Inter", sans-serif;
}

* { box-sizing: border-box; }

.wallet-app {
  min-height: 100vh;
  background: var(--surface-canvas);
  color: var(--on-surface);
  font-family: var(--font-body);
  -webkit-font-smoothing: antialiased;
}

.material-symbols-outlined {
  display: inline-block;
  width: 1em; height: 1em;
  line-height: 1 !important;
  overflow: hidden;
  white-space: nowrap;
  vertical-align: middle;
  font-variation-settings: 'FILL' 0, 'wght' 400, 'GRAD' 0, 'opsz' 24;
}

/* ---------- Header ---------- */
.wallet-header {
  position: sticky; top: 0; z-index: 20;
  background: var(--surface);
  border-bottom: 1px solid var(--outline-variant);
  padding: 16px 32px;
}
.wallet-header__inner {
  max-width: 1280px; margin: 0 auto;
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 16px;
}
.wallet-header__title h1 {
  font-family: var(--font-display);
  font-size: 22px; line-height: 30px; font-weight: 700;
  letter-spacing: -0.25px; margin: 0;
}
.wallet-header__title p {
  font-size: 13px; line-height: 18px; color: var(--on-surface-variant); margin: 2px 0 0;
}
.wallet-header__actions { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.wallet-fy-badge {
  display: inline-flex; align-items: center; gap: 6px;
  padding: 6px 12px; border-radius: var(--radius-full);
  background: var(--surface-container-high); color: #001946;
  font-size: 12px; font-weight: 600; letter-spacing: 0.2px;
}

/* ---------- Main ---------- */
.wallet-main { padding: 24px 32px 48px; }
.wallet-container { max-width: 1280px; margin: 0 auto; display: flex; flex-direction: column; gap: 32px; }
.wallet-section__head {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 16px;
}
.wallet-section__head h2 {
  font-family: var(--font-display); font-size: 18px; line-height: 26px; font-weight: 600; margin: 0;
}
.wallet-muted { color: var(--on-surface-variant); font-size: 13px; line-height: 18px; }
.wallet-tabular { font-variant-numeric: tabular-nums; }

/* ---------- Buttons ---------- */
.btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 8px;
  padding: 10px 20px; border-radius: var(--radius);
  font-family: var(--font-body); font-size: 14px; font-weight: 600; line-height: 20px;
  cursor: pointer; border: 1px solid transparent; transition: background-color 120ms ease-out;
}
.btn:focus-visible { outline: none; box-shadow: 0 0 0 2px var(--secondary); }
.btn--primary { background: var(--primary); color: var(--on-primary); box-shadow: 0 1px 2px rgba(0,0,0,.05); }
.btn--primary:hover { background: var(--primary-hover); }
.btn--primary:disabled { opacity: .5; cursor: not-allowed; }
.btn--ghost { background: var(--surface); color: var(--on-surface); border-color: var(--outline-variant); }
.btn--ghost:hover { background: var(--surface-container-low); }
.btn--ghost:disabled { opacity: .5; cursor: not-allowed; }

/* ---------- Badges ---------- */
.badge {
  display: inline-flex; align-items: center; gap: 4px;
  padding: 2px 10px; border-radius: var(--radius-full);
  font-size: 12px; font-weight: 600; line-height: 16px; letter-spacing: 0.2px;
  white-space: nowrap;
}
.badge--success { background: var(--success-container); color: var(--on-success-container); }
.badge--warning { background: var(--warning-container); color: var(--on-warning-container); }
.badge--error { background: var(--error-container); color: var(--on-error-container); }
.badge--info { background: var(--secondary-container); color: var(--on-secondary-container); }
.badge--muted { background: var(--surface-container); color: var(--on-surface-variant); }

/* ---------- Wallet cards ---------- */
.wallet-cards { display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px; align-items: stretch; }
.wallet-card {
  background: var(--surface); border: 1px solid var(--outline-variant); border-radius: var(--radius-lg);
  padding: 24px; box-shadow: 0 1px 2px rgba(0,0,0,.05);
  display: flex; flex-direction: column; justify-content: space-between; gap: 16px; height: 100%;
}
.wallet-card--primary { background: var(--primary); color: var(--on-primary); border-color: var(--primary); }
.wallet-card header { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.wallet-card__label { font-size: 12px; font-weight: 600; letter-spacing: .2px; color: var(--on-surface-variant); margin: 0; }
.wallet-card--primary .wallet-card__label { color: var(--primary-container); }
.wallet-card__amount {
  font-family: var(--font-display); font-size: 28px; line-height: 36px; font-weight: 700;
  letter-spacing: -.5px; margin: 6px 0 0; font-variant-numeric: tabular-nums;
}
.wallet-card__icon {
  width: 44px; height: 44px; border-radius: var(--radius-md);
  display: flex; align-items: center; justify-content: center; flex-shrink: 0;
}
.wallet-card__icon--navy { background: var(--surface-container-high); color: var(--primary); }
.wallet-card__icon--blue { background: var(--secondary-container); color: var(--on-secondary-container); }
.wallet-card__icon--on-primary { background: var(--secondary); color: var(--on-secondary); }
.wallet-card footer {
  padding-top: 12px; border-top: 1px solid var(--outline-variant);
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  font-size: 13px; color: var(--on-surface-variant);
}
.wallet-card--primary footer { border-color: rgba(255,255,255,.15); color: var(--primary-container); }

/* ---------- Direction selector ---------- */
.direction-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 16px; }
.direction-card {
  background: var(--surface); border: 1px solid var(--outline-variant); border-radius: var(--radius-lg);
  padding: 20px; box-shadow: 0 1px 2px rgba(0,0,0,.05);
  display: grid; grid-template-columns: 1fr auto; grid-template-areas: "icons badge" "text text";
  row-gap: 12px; column-gap: 12px; text-align: left; cursor: pointer;
  transition: background-color 120ms ease-out, border-color 120ms ease-out;
  font-family: var(--font-body);
}
.direction-card:hover { background: var(--surface-container-low); }
.direction-card:focus-visible { outline: none; box-shadow: 0 0 0 2px var(--secondary); }
.direction-card--selected { border: 2px solid var(--secondary); padding: 19px; }
.direction-card__icons { grid-area: icons; display: flex; align-items: center; gap: 10px; }
.direction-card > .badge { grid-area: badge; }
.direction-card > div:last-child { grid-area: text; }
.direction-card h3 { font-size: 16px; font-weight: 600; margin: 0; color: var(--on-surface); }
.direction-card p { font-size: 13px; color: var(--on-surface-variant); margin: 2px 0 0; }
.direction-icon {
  width: 36px; height: 36px; border-radius: var(--radius);
  background: var(--surface-container-high); color: var(--primary);
  display: flex; align-items: center; justify-content: center;
}
.direction-icon--blue { background: var(--secondary-container); color: var(--on-secondary-container); }
.text-secondary { color: var(--secondary); }
.shrink-0 { flex-shrink: 0; }
.mt-0\.5 { margin-top: 2px; }
.text-\[14px\] { font-size: 14px; }
.text-\[16px\] { font-size: 16px; }
.text-\[18px\] { font-size: 18px; }
.text-\[20px\] { font-size: 20px; }
.text-\[24px\] { font-size: 24px; }
.text-\[28px\] { font-size: 28px; }
.text-\[40px\] { font-size: 40px; }

/* ---------- Form + Preview grid ---------- */
.wallet-grid { display: grid; grid-template-columns: 7fr 5fr; gap: 24px; align-items: start; }
.wallet-form-card, .wallet-preview-card {
  background: var(--surface); border: 1px solid var(--outline-variant); border-radius: var(--radius-lg);
  padding: 24px; box-shadow: 0 1px 2px rgba(0,0,0,.05);
  display: flex; flex-direction: column; gap: 24px;
}
.wallet-card__head {
  display: flex; align-items: center; justify-content: space-between; gap: 16px;
  border-bottom: 1px solid var(--outline-variant); padding-bottom: 16px;
}
.wallet-card__head h2 { font-family: var(--font-display); font-size: 18px; line-height: 26px; font-weight: 600; margin: 0; }
.wallet-card__head-inline { display: flex; align-items: center; gap: 10px; }
.wallet-card__head-inline .wallet-card__icon { width: 36px; height: 36px; border-radius: var(--radius); }

/* ---------- Form fields ---------- */
.wallet-form { display: flex; flex-direction: column; gap: 20px; }
.wallet-form__row { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
.field { display: flex; flex-direction: column; gap: 6px; }
.field > span { font-size: 12px; font-weight: 600; letter-spacing: .2px; color: var(--on-surface); }
.field input, .field select, .field textarea {
  width: 100%; border: 1px solid var(--outline-variant); border-radius: var(--radius);
  background: var(--surface); padding: 10px 14px;
  font-family: var(--font-body); font-size: 14px; line-height: 20px; color: var(--on-surface);
  font-variant-numeric: tabular-nums;
  transition: border-color 120ms ease-out, box-shadow 120ms ease-out;
}
.field input[readonly] { background: var(--surface-container-low); }
.field input:focus, .field select:focus, .field textarea:focus {
  outline: none; border-color: var(--secondary); box-shadow: 0 0 0 3px rgba(37,99,235,.15);
}
.field--accent { color: var(--primary) !important; font-weight: 600; }
.field--amount { font-family: var(--font-display); font-size: 16px; font-weight: 600; }
.field__error { font-size: 13px; color: var(--on-error-container); }
.wallet-form__footer {
  padding-top: 16px; border-top: 1px solid var(--outline-variant);
  display: flex; justify-content: flex-end; gap: 12px; flex-wrap: wrap;
}

/* ---------- Preview ---------- */
.preview-amount-box {
  padding: 16px; border-radius: var(--radius-md);
  background: rgba(234,241,255,.6); border: 1px solid var(--outline-variant);
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
}
.preview-amount {
  font-family: var(--font-display); font-size: 28px; line-height: 36px; font-weight: 700;
  letter-spacing: -.5px; color: var(--primary); margin: 2px 0 0; font-variant-numeric: tabular-nums;
}
.preview-list { display: flex; flex-direction: column; gap: 14px; margin: 0; }
.preview-list > div { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
.preview-list dt { font-size: 13px; color: var(--on-surface-variant); }
.preview-list dd { margin: 0; font-size: 12px; font-weight: 600; letter-spacing: .2px; color: var(--on-surface); text-align: right; }
.preview-divider { border-top: 1px solid var(--outline-variant); margin: 4px 0; }
.preview-neg { color: var(--on-error-container) !important; font-size: 14px !important; }
.preview-pos { color: var(--on-success-container) !important; font-size: 14px !important; }
.preview-total { font-family: var(--font-display); font-size: 16px !important; color: var(--primary) !important; }
.wallet-note {
  padding: 14px; border-radius: var(--radius-md);
  background: var(--surface-container-low); border: 1px solid var(--outline-variant);
  display: flex; align-items: flex-start; gap: 10px;
}
.wallet-note p { font-size: 13px; line-height: 18px; color: var(--on-surface-variant); margin: 0; }
.wallet-note strong { color: var(--on-surface); font-weight: 600; }

/* ---------- History filters ---------- */
.wallet-filter-card {
  background: var(--surface); border: 1px solid var(--outline-variant); border-radius: var(--radius-lg);
  padding: 20px; box-shadow: 0 1px 2px rgba(0,0,0,.05);
}
.wallet-filter-grid { display: grid; grid-template-columns: 5fr 3fr 2fr 2fr; gap: 16px; align-items: end; }
.wallet-search { position: relative; }
.wallet-search > .material-symbols-outlined {
  position: absolute; left: 12px; top: 50%; transform: translateY(-50%);
  color: var(--outline); pointer-events: none; font-size: 18px;
}
.wallet-search input { padding-left: 40px !important; }

/* ---------- Table ---------- */
.wallet-table-card {
  background: var(--surface); border: 1px solid var(--outline-variant); border-radius: var(--radius-lg);
  box-shadow: 0 1px 2px rgba(0,0,0,.05); overflow: hidden;
}
.wallet-table-card__head {
  padding: 16px 24px; border-bottom: 1px solid var(--outline-variant);
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px;
}
.wallet-table-card__head h2 { font-family: var(--font-display); font-size: 18px; font-weight: 600; margin: 0; }
.wallet-table-wrap { overflow-x: auto; }
.wallet-table { width: 100%; border-collapse: collapse; text-align: left; }
.wallet-table thead { background: var(--surface-container-low); border-bottom: 1px solid var(--outline-variant); }
.wallet-table th {
  padding: 14px 16px; font-size: 12px; font-weight: 600; letter-spacing: .2px;
  color: var(--on-surface-variant); white-space: nowrap;
}
.wallet-table td {
  padding: 14px 16px; font-size: 14px; line-height: 20px; color: var(--on-surface);
  white-space: nowrap; border-top: 1px solid var(--outline-variant);
  font-variant-numeric: tabular-nums;
}
.wallet-table tbody tr:first-child td { border-top: none; }
.wallet-table tbody tr:hover { background: var(--surface-container-low); }
.wallet-table__right { text-align: right; }
.wallet-table__id { color: var(--primary); font-weight: 600; }
.wallet-table__muted { color: var(--on-surface-variant); font-size: 13px; }
.wallet-table__amount { font-weight: 600; }
.wallet-table__empty { text-align: center; padding: 40px 16px !important; color: var(--on-surface-variant); }
.wallet-row-actions { display: inline-flex; gap: 4px; }
.wallet-row-actions button {
  background: transparent; border: none; cursor: pointer;
  padding: 6px; border-radius: var(--radius); color: var(--on-surface-variant);
  display: inline-flex; align-items: center; justify-content: center;
}
.wallet-row-actions button:hover { background: var(--surface-container-high); color: var(--primary); }
.wallet-row-actions button:focus-visible { outline: none; box-shadow: 0 0 0 2px var(--secondary); }

/* ---------- Pagination ---------- */
.wallet-pagination {
  padding: 16px 24px; border-top: 1px solid var(--outline-variant);
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
}
.wallet-pagination__info { font-size: 13px; color: var(--on-surface-variant); font-variant-numeric: tabular-nums; }

/* ---------- Voucher ---------- */
.voucher { display: flex; flex-direction: column; gap: 16px; }
.voucher__actions { display: flex; justify-content: flex-end; gap: 12px; }
.voucher__sheet {
  background: var(--surface); border: 1px solid var(--outline-variant); border-radius: var(--radius-lg);
  padding: 40px; box-shadow: 0 1px 2px rgba(0,0,0,.05);
  max-width: 900px; margin: 0 auto; width: 100%;
}
.voucher__head {
  display: flex; justify-content: space-between; gap: 24px; flex-wrap: wrap;
  border-bottom: 2px solid var(--primary); padding-bottom: 20px;
}
.voucher__head h1 { font-family: var(--font-display); font-size: 22px; font-weight: 700; margin: 0; }
.voucher__head p { font-size: 13px; color: var(--on-surface-variant); margin: 4px 0 0; max-width: 480px; }
.voucher__tag { text-align: right; }
.voucher__tag span { display: block; font-size: 12px; font-weight: 600; color: var(--on-surface-variant); letter-spacing: .2px; }
.voucher__tag strong { font-family: var(--font-display); font-size: 20px; color: var(--primary); }
.voucher__meta {
  display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px;
  padding: 20px 0; border-bottom: 1px solid var(--outline-variant);
}
.voucher__meta div { display: flex; flex-direction: column; gap: 2px; }
.voucher__meta span { font-size: 11px; font-weight: 600; letter-spacing: .4px; color: var(--on-surface-variant); text-transform: uppercase; }
.voucher__meta strong { font-size: 14px; font-weight: 600; color: var(--on-surface); }
.voucher__table { width: 100%; border-collapse: collapse; margin: 24px 0; }
.voucher__table th, .voucher__table td {
  padding: 12px 16px; border: 1px solid var(--outline-variant);
  font-size: 14px; text-align: left; vertical-align: top;
}
.voucher__table th { width: 220px; background: var(--surface-container-low); font-weight: 600; color: var(--on-surface); }
.voucher__table td { color: var(--on-surface); }
.voucher__table em { font-style: italic; color: var(--on-surface-variant); }
.voucher__amount { font-family: var(--font-display); font-size: 18px; font-weight: 700; color: var(--primary); }
.voucher__signatures {
  display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 40px;
}
.voucher__signatures div { border-top: 1px solid var(--on-surface); padding-top: 8px; }
.voucher__signatures span { display: block; font-size: 11px; font-weight: 600; color: var(--on-surface-variant); text-transform: uppercase; letter-spacing: .4px; }
.voucher__signatures strong { font-size: 13px; font-weight: 600; color: var(--on-surface); }
.voucher__foot { font-size: 12px; color: var(--on-surface-variant); margin: 32px 0 0; text-align: center; }

/* ---------- Modal ---------- */
.modal-backdrop {
  position: fixed; inset: 0; z-index: 50;
  background: rgba(11,36,84,.5);
  display: flex; align-items: center; justify-content: center; padding: 16px;
}
.modal {
  background: var(--surface); border-radius: var(--radius-lg);
  box-shadow: 0 20px 40px rgba(11,36,84,.25);
  max-width: 520px; width: 100%; max-height: 90vh; overflow-y: auto;
  padding: 24px;
}
.modal__head { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-bottom: 16px; }
.modal__head h2 { font-family: var(--font-display); font-size: 18px; font-weight: 600; margin: 0; }
.modal__close { background: transparent; border: none; cursor: pointer; padding: 4px; border-radius: var(--radius); color: var(--on-surface-variant); }
.modal__close:hover { background: var(--surface-container-high); }
.modal__body { display: flex; flex-direction: column; gap: 16px; }
.modal__summary {
  display: flex; flex-direction: column; gap: 10px;
  padding: 16px; border-radius: var(--radius-md);
  background: var(--surface-container-low); border: 1px solid var(--outline-variant);
  margin: 0;
}
.modal__summary > div { display: flex; justify-content: space-between; gap: 16px; }
.modal__summary dt { font-size: 13px; color: var(--on-surface-variant); }
.modal__summary dd { margin: 0; font-size: 13px; font-weight: 600; color: var(--on-surface); text-align: right; }
.modal__footer { display: flex; justify-content: flex-end; gap: 12px; margin-top: 20px; }
.modal__state { text-align: center; padding: 16px 0; display: flex; flex-direction: column; align-items: center; gap: 12px; }
.modal__state h2 { font-family: var(--font-display); font-size: 18px; font-weight: 600; margin: 0; }
.spinner {
  width: 40px; height: 40px; border-radius: 50%;
  border: 3px solid var(--surface-container-high); border-top-color: var(--secondary);
  animation: spin 700ms linear infinite;
}
@keyframes spin { to { transform: rotate(360deg); } }
.state-icon {
  width: 64px; height: 64px; border-radius: 50%;
  display: flex; align-items: center; justify-content: center;
}
.state-icon--success { background: var(--success-container); color: var(--success); }
.state-icon--error { background: var(--error-container); color: var(--error); }

/* ---------- Responsive ---------- */
@media (max-width: 1024px) {
  .wallet-cards { grid-template-columns: 1fr; }
  .wallet-grid { grid-template-columns: 1fr; }
  .wallet-filter-grid { grid-template-columns: 1fr 1fr; }
  .wallet-filter-grid__search { grid-column: 1 / -1; }
}
@media (max-width: 768px) {
  .wallet-header { padding: 12px 16px; }
  .wallet-main { padding: 16px 16px 32px; }
  .direction-grid { grid-template-columns: 1fr; }
  .wallet-form__row { grid-template-columns: 1fr; }
  .wallet-filter-grid { grid-template-columns: 1fr; }
  .voucher__sheet { padding: 24px; }
  .voucher__meta { grid-template-columns: 1fr 1fr; }
  .voucher__signatures { grid-template-columns: 1fr; }
  .wallet-pagination { flex-direction: column; align-items: stretch; text-align: center; }
}

/* ---------- Print (for voucher) ---------- */
@media print {
  .no-print, .wallet-header, .wallet-pagination { display: none !important; }
  .wallet-app { background: white; }
  .voucher__sheet { border: none; box-shadow: none; padding: 0; }
  body { background: white; }
}`;

export default function WalletStyles() {
  return <style>{walletStyles}</style>;
}
