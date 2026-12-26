import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import sharp from 'sharp';
import { query, queryOne } from '../db.js';
import { notFound } from '../lib/http.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOGO_CANDIDATES = [
  path.resolve(__dirname, '../../../public/Cslogo.webp'),
  path.resolve(process.cwd(), 'public/Cslogo.webp'),
  path.resolve(process.cwd(), '../public/Cslogo.webp'),
];

const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;
const MARGIN_X = 36;
const CONTENT_W = A4_WIDTH - MARGIN_X * 2;

const BLACK = rgb(17 / 255, 24 / 255, 39 / 255);
const MUTED = rgb(75 / 255, 85 / 255, 99 / 255);
const BORDER = rgb(156 / 255, 163 / 255, 175 / 255);
const RULE_BLUE = rgb(29 / 255, 101 / 255, 209 / 255);
const HEADER_BG = rgb(248 / 255, 250 / 255, 252 / 255);

const TERMS_AND_CONDITIONS = [
  '01. Eligibility. Borrower must meet the approved membership and loan eligibility requirements.',
  '02. Purpose. Funds shall be used for the sanctioned purpose; material changes require approval.',
  '03. Repayment. Pay instalments by the agreed dates using authorised channels; obtain receipts.',
  '04. Interest. Only the disclosed rate and calculation method apply. Upfront interest, if agreed, must not be charged again in instalments.',
  '05. Zero-interest facility. For a sanctioned zero-interest product the interest rate is 0%. Any separate lawful fee must be disclosed; eligibility and limits follow approved policy.',
  '06. Charges. Only lawful, disclosed and accepted charges and taxes may be collected.',
  '07. Late payment. Overdue charges apply only as expressly stated in the sanction letter and permitted by law; no undisclosed penalties.',
  '08. Guarantee. Guarantor liability is governed by the separately signed guarantee and its stated cap.',
  '09. Default. Missed payments or material breach may trigger written notice and lawful remedies, subject to applicable cure rights.',
  '10. Recovery. Recovery shall comply with law and bye-laws; harassment, threats and unauthorised seizure are prohibited.',
  '11. Savings adjustment. Set-off against eligible deposits requires lawful authority, applicable notice and agreed terms; protected funds are excluded.',
  '12. Prepayment. Early repayment is permitted under disclosed lawful terms; provide a settlement calculation and receipt.',
  '13. Information accuracy. Material false information may result in lawful cancellation before disbursement or recovery after notice.',
  '14. Contact updates. Borrower shall promptly notify changes in contact details and address.',
  '15. Death. Liability after death shall be handled under applicable law, estate limits, insurance and valid guarantee terms; relatives are not automatically liable.',
  '16. Restructuring. Any extension or revised schedule requires authorised written approval and consent where required.',
  '17. Closure. After all lawful dues are settled, issue closure confirmation and release security as applicable.',
  '18. Privacy. Use and retain member data only for authorised lending, compliance and recovery purposes, with appropriate safeguards.',
  '19. Disputes. Resolve complaints through the Society and competent statutory or other lawful dispute-resolution authority under applicable law and bye-laws.',
  '20. Acceptance. Borrower confirms understanding and voluntary acceptance; mandatory legal rights are not waived.',
];

async function loadLogoPng() {
  for (const p of LOGO_CANDIDATES) {
    try {
      const buf = await fs.readFile(p);
      return await sharp(buf)
        .resize(120, 120, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 0 } })
        .png()
        .toBuffer();
    } catch {
      /* try next */
    }
  }
  return null;
}

function clean(v) {
  if (v === null || v === undefined) return '';
  const s = String(v).replace(/\s+/g, ' ').trim();
  if (!s || s === 'null' || s === 'undefined' || s === 'NaN') return '';
  return s;
}

function formatINR(num) {
  if (num === null || num === undefined || num === '' || Number.isNaN(Number(num))) return '';
  return Number(num).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatDateStr(val) {
  if (!val) return '';
  if (val instanceof Date) {
    if (Number.isNaN(val.getTime())) return '';
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(val);
  }
  const s = String(val).trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return clean(val);
  const [y, m, d] = s.split('-');
  return `${d}/${m}/${y}`;
}

function maskId(val) {
  const s = clean(val);
  if (!s) return '';
  if (s.length <= 4) return s;
  return `${'*'.repeat(s.length - 4)}${s.slice(-4)}`;
}

function amountToIndianWords(amount) {
  const n = Math.floor(Number(amount || 0));
  if (!Number.isFinite(n) || n <= 0) return '';
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
    'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const twoDigits = (x) => (x < 20 ? ones[x] : `${tens[Math.floor(x / 10)]}${x % 10 ? ' ' + ones[x % 10] : ''}`);
  const threeDigits = (x) => {
    const h = Math.floor(x / 100);
    const rem = x % 100;
    return `${h ? ones[h] + ' Hundred' : ''}${h && rem ? ' ' : ''}${rem ? twoDigits(rem) : ''}`;
  };
  const parts = [];
  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const rest = n % 1000;
  if (crore) parts.push(`${twoDigits(crore)} Crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (rest) parts.push(threeDigits(rest));
  return parts.join(' ').trim();
}

function wrapLines(font, text, size, maxW) {
  const s = clean(text);
  if (!s) return [];
  const words = s.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (font.widthOfTextAtSize(next, size) <= maxW) {
      line = next;
    } else {
      if (line) lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export async function buildLoanDocumentationData(loanId, societyId, branchId = null) {
  const loan = await queryOne(
    `SELECT la.*, lp.name AS product_name, lp.code AS product_code,
            m.id AS m_id, m.member_number, m.full_name, m.guardian_name, m.date_of_birth,
            m.mobile, m.address, m.city, m.district, m.state, m.pincode, m.occupation,
            u.full_name AS decided_by_name
       FROM loan_applications la
       JOIN loan_products lp ON lp.id = la.product_id
       JOIN members m ON m.id = la.member_id
       LEFT JOIN users u ON u.id = la.decided_by
      WHERE la.id = ? AND la.society_id = ?
        AND (? IS NULL OR m.branch_id = ?)`,
    [loanId, societyId, branchId, branchId],
  );
  if (!loan) throw notFound('Loan application not found');

  const [society, kyc, savings, guarantors, schedules, disbursement, existingLoans] = await Promise.all([
    queryOne(`SELECT * FROM societies WHERE id = ?`, [societyId]),
    queryOne(`SELECT * FROM member_kyc WHERE member_id = ?`, [loan.m_id]),
    queryOne(
      `SELECT account_number FROM savings_accounts WHERE member_id = ? ORDER BY created_at ASC LIMIT 1`,
      [loan.m_id],
    ),
    query(
      `SELECT lg.*, gm.member_number AS g_member_number
         FROM loan_guarantors lg
         LEFT JOIN members gm ON gm.id = lg.member_id
        WHERE lg.application_id = ?
        ORDER BY lg.created_at ASC`,
      [loan.id],
    ),
    query(`SELECT * FROM loan_schedules WHERE application_id = ? ORDER BY installment_no ASC`, [loan.id]),
    queryOne(
      `SELECT * FROM loan_disbursements WHERE application_id = ? AND status = 'completed' ORDER BY created_at ASC LIMIT 1`,
      [loan.id],
    ),
    queryOne(
      `SELECT COUNT(*) AS cnt, COALESCE(SUM(COALESCE(disbursed_amount, approved_amount, requested_amount)), 0) AS total_amt
         FROM loan_applications
        WHERE member_id = ? AND id <> ? AND status IN ('approved', 'disbursed', 'active')`,
      [loan.m_id, loan.id],
    ),
  ]);

  const totalScheduleRepay = schedules.reduce((s, r) => s + Number(r.total_due || 0), 0);
  const firstEmi = schedules[0];
  const lastEmi = schedules[schedules.length - 1];
  const sanctioned = Number(loan.approved_amount ?? loan.requested_amount ?? 0);

  const fullAddress = [loan.address, loan.city, loan.district, loan.state, loan.pincode].map(clean).filter(Boolean).join(', ');
  const idRefs = [
    kyc?.aadhaar_number ? `Aadhaar: ${maskId(kyc.aadhaar_number)}` : '',
    kyc?.pan_number ? `PAN: ${maskId(kyc.pan_number)}` : '',
    kyc?.voter_id ? `Voter ID: ${maskId(kyc.voter_id)}` : '',
    kyc?.other_id_number ? `${clean(kyc.other_id_type) || 'ID'}: ${maskId(kyc.other_id_number)}` : '',
  ].filter(Boolean).join(' | ');

  const guarantorText = guarantors.length
    ? guarantors
        .map((g, idx) => {
          const ref = g.g_member_number ? ` (${g.g_member_number})` : '';
          const rel = g.relationship ? ` - ${g.relationship}` : '';
          const mob = g.mobile ? `, Mob: ${g.mobile}` : '';
          return `${idx + 1}. ${clean(g.full_name)}${ref}${rel}${mob}`;
        })
        .join('; ')
    : '';

  const tenureText = [
    loan.tenure_months ? `${loan.tenure_months} months` : '',
    loan.tenure_days ? `${loan.tenure_days} days` : '',
  ].filter(Boolean).join(' / ');

  return {
    society,
    memberId: clean(loan.member_number),
    loanRef: clean(loan.application_number),
    docDate: formatDateStr(loan.applied_date),
    memberNameLine: [clean(loan.full_name), loan.guardian_name ? `C/o ${clean(loan.guardian_name)}` : ''].filter(Boolean).join(' / '),
    savingsAccountNo: clean(savings?.account_number),
    dateOfBirth: formatDateStr(loan.date_of_birth),
    mobileNumber: clean(loan.mobile),
    address: fullAddress,
    occupation: clean(loan.occupation),
    incomeExpenses: '',
    existingObligations: Number(existingLoans?.cnt || 0) > 0
      ? `${existingLoans.cnt} active loan(s), INR ${formatINR(existingLoans.total_amt)}`
      : 'None recorded',
    requestedAmountStr: Number(loan.requested_amount || 0) > 0 ? `INR ${formatINR(loan.requested_amount)}` : '',
    loanTenureStr: tenureText,
    purpose: clean(loan.purpose),
    frequency: clean(loan.repayment_frequency).toUpperCase(),
    guarantorText,
    idProofRef: idRefs,
    // Page 2 - Sanction Letter (15 individual rows; no annual rate/method/processing fee/net disbursement)
    borrowerName: clean(loan.full_name),
    loanProductStr: `${clean(loan.product_name)} (${clean(loan.product_code)})`,
    sanctionRefStr: clean(loan.application_number),
    sanctionedPrincipal: sanctioned > 0 ? `INR ${formatINR(sanctioned)}` : '',
    totalRepaymentStr: totalScheduleRepay > 0 ? `INR ${formatINR(totalScheduleRepay)}` : 'As per schedule',
    repaymentFreqStr: clean(loan.repayment_frequency).toUpperCase(),
    instalmentAmountStr: firstEmi ? `INR ${formatINR(firstEmi.total_due)}` : '',
    disbursementDateStr: formatDateStr(loan.disbursed_date || disbursement?.txn_date),
    firstEmiDateStr: formatDateStr(loan.first_due_date || firstEmi?.due_date),
    maturityDateStr: formatDateStr(loan.maturity_date || lastEmi?.due_date),
    overdueCharges: Number(loan.late_penalty_rate || 0) > 0
      ? `${Number(loan.late_penalty_rate)}% p.a. on overdue instalment (as lawful)`
      : 'As per approved Society policy',
    approvalAuthorityStr: clean(loan.decided_by_name) || 'Authorised Sanctioning Authority',
    resolutionNumberStr: clean(loan.decision_remarks) || clean(loan.application_number),
    sanctionValidityStr: '30 days from sanction',
    // Page 2 - Loan Agreement (5 individual rows)
    agreementCity: clean(society?.city || 'Adilabad'),
    agreementDate: formatDateStr(loan.decided_at || loan.disbursed_date || loan.applied_date),
    borrowerContactSavings: [fullAddress, clean(loan.mobile), clean(savings?.account_number)].filter(Boolean).join(' / '),
    loanAccountNo: clean(loan.application_number),
    guaranteeRefStr: guarantors.length
      ? guarantors.map((g) => `${clean(g.full_name)}${g.g_member_number ? ` (${g.g_member_number})` : ''}`).join('; ')
      : '',
    // Page 3 - Demand Promissory Note
    dpnBorrowerName: clean(loan.full_name),
    dpnAmountNum: sanctioned > 0 ? formatINR(sanctioned) : '',
    dpnAmountWords: sanctioned > 0 ? amountToIndianWords(sanctioned) : '',
    dpnAddress: fullAddress,
  };
}

export async function generateLoanDocumentationPdf(dataOrNull, mode = 'blank') {
  const isBlank = mode === 'blank' || !dataOrNull;
  const d = isBlank ? {} : dataOrNull;
  const pdf = await PDFDocument.create();
  pdf.setTitle(isBlank ? 'Unity Loan Documentation (Blank)' : `Unity Loan Documentation - ${d.loanRef}`);
  pdf.setAuthor('Unity Mutually Aided Thrift & Credit Co-operative Society Ltd.');

  const fontRegular = await pdf.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const logoBuf = await loadLogoPng();
  const logoImg = logoBuf ? await pdf.embedPng(logoBuf) : null;

  function drawHeaderAndFooter(page, title, pageNum) {
    const topY = A4_HEIGHT - 28;
    if (logoImg) {
      page.drawImage(logoImg, { x: MARGIN_X, y: topY - 40, width: 42, height: 42 });
    }
    const textX = MARGIN_X + 52;
    const centerText = (txt, y, size, font, color = BLACK) => {
      const w = font.widthOfTextAtSize(txt, size);
      const x = textX + (CONTENT_W - 52 - w) / 2;
      page.drawText(txt, { x: Math.max(textX, x), y, size, font, color });
    };
    centerText('UNITY MUTUALLY AIDED THRIFT & CREDIT CO-OPERATIVE SOCIETY LTD', topY - 6, 10.5, fontBold, BLACK);
    centerText('Registered # TG/ADB/MACS/2026-10/CRDT | Telangana MACS Act, 1995', topY - 18, 7.5, fontRegular, BLACK);
    centerText('Head Office: # 2-3-99, Bokkalguda, Adilabad 504-001, Telangana. Website: www.unitycredit.in', topY - 28, 7.5, fontRegular, BLACK);
    centerText('Mobile: +91 94407 77484 | Email: support@unitycredit.in', topY - 38, 7.5, fontRegular, BLACK);

    const titleY = topY - 60;
    const tw = fontBold.widthOfTextAtSize(title, 11);
    page.drawText(title, { x: (A4_WIDTH - tw) / 2, y: titleY, size: 11, font: fontBold, color: BLACK });
    page.drawLine({ start: { x: MARGIN_X, y: titleY - 6 }, end: { x: A4_WIDTH - MARGIN_X, y: titleY - 6 }, thickness: 1.2, color: RULE_BLUE });

    // Meta line: Member ID / Loan reference / Date
    const metaY = titleY - 20;
    page.drawText(`Member ID: ${d.memberId || '__________________'}`, { x: MARGIN_X, y: metaY, size: 8.5, font: fontRegular, color: BLACK });
    page.drawText(`Loan reference: ${d.loanRef || '__________________'}`, { x: MARGIN_X + 185, y: metaY, size: 8.5, font: fontRegular, color: BLACK });
    page.drawText(`Date: ${d.docDate || '______________'}`, { x: MARGIN_X + 385, y: metaY, size: 8.5, font: fontRegular, color: BLACK });

    // Footer (exact required text, NO Draft for approval)
    const footerTxt = `UNITY • Confidential Member Record • Page ${pageNum}`;
    const fw = fontRegular.widthOfTextAtSize(footerTxt, 8);
    page.drawText(footerTxt, { x: (A4_WIDTH - fw) / 2, y: 24, size: 8, font: fontRegular, color: MUTED });

    return metaY - 16;
  }

  function drawKeyValueTable(page, startY, rows, leftColW = 195, rowFontSize = 7.8, minRowH = 17, lineSpacing = 9.5) {
    const rightColW = CONTENT_W - leftColW;
    let y = startY;
    for (const [label, value] of rows) {
      const lLines = wrapLines(fontRegular, label, rowFontSize, leftColW - 10);
      const vLines = wrapLines(fontBold, value || '', rowFontSize, rightColW - 10);
      const lineCount = Math.max(lLines.length, vLines.length, 1);
      const rowH = Math.max(minRowH, lineCount * lineSpacing + 6);

      page.drawRectangle({ x: MARGIN_X, y: y - rowH, width: leftColW, height: rowH, color: HEADER_BG, borderColor: BORDER, borderWidth: 0.6 });
      page.drawRectangle({ x: MARGIN_X + leftColW, y: y - rowH, width: rightColW, height: rowH, borderColor: BORDER, borderWidth: 0.6 });

      lLines.forEach((ln, idx) => {
        page.drawText(ln, { x: MARGIN_X + 5, y: y - 10.5 - idx * lineSpacing, size: rowFontSize, font: fontRegular, color: BLACK });
      });
      vLines.forEach((ln, idx) => {
        page.drawText(ln, { x: MARGIN_X + leftColW + 5, y: y - 10.5 - idx * lineSpacing, size: rowFontSize, font: fontBold, color: BLACK });
      });

      y -= rowH;
    }
    return y;
  }

  // ==================== PAGE 1: LOAN APPLICATION FORM ====================
  const p1 = pdf.addPage([A4_WIDTH, A4_HEIGHT]);
  let y1 = drawHeaderAndFooter(p1, 'LOAN APPLICATION FORM', 1);
  p1.drawText('To the authorised officer: I request a loan for the purpose stated below, subject to appraisal and approval.', {
    x: MARGIN_X,
    y: y1,
    size: 8.2,
    font: fontRegular,
    color: BLACK,
  });
  y1 -= 11;

  y1 = drawKeyValueTable(p1, y1, [
    ['Member name / father or spouse name', d.memberNameLine || ''],
    ['Membership ID', d.memberId || ''],
    ['Savings Account Number', d.savingsAccountNo || ''],
    ['Date of Birth', d.dateOfBirth || ''],
    ['Mobile Number', d.mobileNumber || ''],
    ['Residential address', d.address || ''],
    ['Occupation / employer / business', d.occupation || ''],
    ['Monthly income / monthly expenses', d.incomeExpenses || ''],
    ['Existing loans and monthly obligations', d.existingObligations || ''],
    ['Requested Loan Amount', d.requestedAmountStr || ''],
    ['Loan Tenure', d.loanTenureStr || ''],
    ['Loan purpose / business proposal reference', d.purpose || ''],
    ['Preferred frequency (daily / weekly / monthly)', d.frequency || ''],
    ['Proposed guarantor(s) / security', d.guarantorText || ''],
    ['Identity and address proof reference', d.idProofRef || ''],
  ], 195, 8.6, 28, 11.5);

  y1 -= 18;
  p1.drawText('Passport size photograph: attach on the application or identified annexure.', { x: MARGIN_X, y: y1, size: 9, font: fontRegular, color: BLACK });
  y1 -= 18;
  for (const ln of wrapLines(fontRegular, 'I declare that the information supplied is accurate and consent to necessary verification for loan appraisal. Application does not guarantee sanction.', 9, CONTENT_W)) {
    p1.drawText(ln, { x: MARGIN_X, y: y1, size: 9, font: fontRegular, color: BLACK });
    y1 -= 13;
  }
  y1 -= 22;
  p1.drawText('Borrower signature: _________________________', { x: MARGIN_X, y: y1, size: 9, font: fontRegular, color: BLACK });
  p1.drawText('Date: ___________________', { x: MARGIN_X + 270, y: y1, size: 9, font: fontRegular, color: BLACK });
  y1 -= 28;
  p1.drawText('Authorised officer: _________________________', { x: MARGIN_X, y: y1, size: 9, font: fontRegular, color: BLACK });
  p1.drawText('Society seal: ___________________', { x: MARGIN_X + 270, y: y1, size: 9, font: fontRegular, color: BLACK });

  // ==================== PAGE 2: LOAN SANCTION LETTER & AGREEMENT ====================
  const p2 = pdf.addPage([A4_WIDTH, A4_HEIGHT]);
  let y2 = drawHeaderAndFooter(p2, 'LOAN SANCTION LETTER & AGREEMENT', 2);

  const sanctionTo = `A. LOAN SANCTION LETTER — To: ${d.borrowerName || '_________________________________'} (Borrower). Your loan is approved subject to the terms below.`;
  for (const ln of wrapLines(fontBold, sanctionTo, 8.5, CONTENT_W)) {
    p2.drawText(ln, { x: MARGIN_X, y: y2, size: 8.5, font: fontBold, color: BLACK });
    y2 -= 11;
  }
  y2 -= 4;

  // Section A: Sanction Letter (15 individual rows; excludes annual rate, method, processing fee, net disbursement)
  y2 = drawKeyValueTable(p2, y2, [
    ['Loan Product', d.loanProductStr || ''],
    ['Sanction Reference Number', d.sanctionRefStr || ''],
    ['Sanctioned Loan Amount (INR)', d.sanctionedPrincipal || ''],
    ['Total Repayment Amount (INR)', d.totalRepaymentStr || ''],
    ['Loan Tenure', d.loanTenureStr || ''],
    ['Repayment Frequency', d.repaymentFreqStr || ''],
    ['Instalment Amount (INR)', d.instalmentAmountStr || ''],
    ['Disbursement Date', d.disbursementDateStr || ''],
    ['First EMI Date', d.firstEmiDateStr || ''],
    ['Maturity Date', d.maturityDateStr || ''],
    ['Overdue Charges and Calculation', d.overdueCharges || ''],
    ['Guarantor / Security / Guarantee Limits', d.guarantorText || ''],
    ['Approval Authority', d.approvalAuthorityStr || ''],
    ['Resolution Number', d.resolutionNumberStr || ''],
    ['Sanction Validity', d.sanctionValidityStr || ''],
  ], 195, 7.7, 19, 9.5);

  y2 -= 11;
  for (const ln of wrapLines(fontRegular, 'Conditions: verified KYC, signed agreement and required guarantees, approved repayment schedule and any lawful security documentation. No undisclosed deduction is permitted.', 7.7, CONTENT_W)) {
    p2.drawText(ln, { x: MARGIN_X, y: y2, size: 7.7, font: fontRegular, color: BLACK });
    y2 -= 9.8;
  }

  y2 -= 6;
  p2.drawText('B. LOAN AGREEMENT', { x: MARGIN_X, y: y2, size: 9, font: fontBold, color: BLACK });
  y2 -= 12;
  const agreeIntro = `Made at ${d.agreementCity || '______________________'} on ${d.agreementDate || '______________'} between Unity Mutually Aided Thrift & Credit Co-operative Society Ltd. (Society), acting through its authorised officer, and the Borrower named above. The sanction terms in Section A form part of this agreement.`;
  for (const ln of wrapLines(fontRegular, agreeIntro, 7.7, CONTENT_W)) {
    p2.drawText(ln, { x: MARGIN_X, y: y2, size: 7.7, font: fontRegular, color: BLACK });
    y2 -= 9.8;
  }
  y2 -= 5;

  y2 = drawKeyValueTable(p2, y2, [
    ['Borrower Address / Mobile / Savings Account', d.borrowerContactSavings || ''],
    ['Loan Account Number', d.loanAccountNo || ''],
    ['Sanctioned Loan Amount (INR)', d.sanctionedPrincipal || ''],
    ['Approved Loan Purpose', d.purpose || ''],
    ['Guarantee Reference Number', d.guaranteeRefStr || ''],
  ], 195, 7.7, 19, 9.5);

  y2 -= 11;
  for (const ln of wrapLines(fontRegular, 'The Society agrees to disburse the approved loan after satisfaction of the sanction conditions. The Borrower agrees to repay the contractual dues under the signed repayment schedule and page 3 terms. The sanction terms, repayment schedule and any signed guarantee are incorporated by reference. No blank financial term may be completed after signature without documented consent.', 7.6, CONTENT_W)) {
    p2.drawText(ln, { x: MARGIN_X, y: y2, size: 7.6, font: fontRegular, color: BLACK });
    y2 -= 9.6;
  }
  y2 -= 5;
  p2.drawText('Borrower confirms receipt of a copy and explanation in a language understood: ________________________.', { x: MARGIN_X, y: y2, size: 7.8, font: fontRegular, color: BLACK });
  y2 -= 18;
  p2.drawText('Borrower acceptance / signature: _________________________', { x: MARGIN_X, y: y2, size: 8.2, font: fontRegular, color: BLACK });
  p2.drawText('Date: ___________________', { x: MARGIN_X + 290, y: y2, size: 8.2, font: fontRegular, color: BLACK });
  y2 -= 18;
  p2.drawText('Authorised officer: _________________________', { x: MARGIN_X, y: y2, size: 8.2, font: fontRegular, color: BLACK });
  p2.drawText('Society seal: ___________________', { x: MARGIN_X + 290, y: y2, size: 8.2, font: fontRegular, color: BLACK });
  y2 -= 18;
  p2.drawText('Witness name: _________________________', { x: MARGIN_X, y: y2, size: 8.2, font: fontRegular, color: BLACK });
  p2.drawText('Signature: ___________________', { x: MARGIN_X + 290, y: y2, size: 8.2, font: fontRegular, color: BLACK });
  y2 -= 16;
  p2.drawText('Address: __________________________________________________________________________', { x: MARGIN_X, y: y2, size: 8.2, font: fontRegular, color: BLACK });

  // ==================== PAGE 3: TERMS & CONDITIONS + DPN ====================
  const p3 = pdf.addPage([A4_WIDTH, A4_HEIGHT]);
  let y3 = drawHeaderAndFooter(p3, 'TERMS AND CONDITIONS', 3);

  for (const tc of TERMS_AND_CONDITIONS) {
    for (const ln of wrapLines(fontRegular, tc, 7.8, CONTENT_W)) {
      p3.drawText(ln, { x: MARGIN_X, y: y3, size: 7.8, font: fontRegular, color: BLACK });
      y3 -= 10.2;
    }
    y3 -= 2.2;
  }

  y3 -= 12;
  p3.drawText('Borrower initials / signature: _____________________', { x: MARGIN_X, y: y3, size: 8.4, font: fontRegular, color: BLACK });
  p3.drawText('Date: _______________', { x: MARGIN_X + 290, y: y3, size: 8.4, font: fontRegular, color: BLACK });
  y3 -= 20;
  p3.drawText('Authorised officer: ___________________________', { x: MARGIN_X, y: y3, size: 8.4, font: fontRegular, color: BLACK });
  p3.drawText('Society seal: _______________', { x: MARGIN_X + 290, y: y3, size: 8.4, font: fontRegular, color: BLACK });

  y3 -= 14;
  p3.drawLine({ start: { x: MARGIN_X, y: y3 }, end: { x: A4_WIDTH - MARGIN_X, y: y3 }, thickness: 0.8, color: BORDER });
  y3 -= 14;
  const dpnTitle = 'DEMAND PROMISSORY NOTE';
  const dw = fontBold.widthOfTextAtSize(dpnTitle, 10);
  p3.drawText(dpnTitle, { x: (A4_WIDTH - dw) / 2, y: y3, size: 10, font: fontBold, color: BLACK });
  y3 -= 16;

  p3.drawText(`Execution location: ${d.agreementCity || '_____________________'}`, { x: MARGIN_X, y: y3, size: 8.2, font: fontRegular, color: BLACK });
  p3.drawText(`Date: ${d.docDate || '_____________________'}`, { x: MARGIN_X + 240, y: y3, size: 8.2, font: fontRegular, color: BLACK });
  y3 -= 15;

  const dpnText = `For value received, I, ${d.dpnBorrowerName || '______________________________________'}, unconditionally promise to pay on demand to Unity Mutually Aided Thrift & Credit Co-operative Society Ltd., or order, the sum of INR ${d.dpnAmountNum || '____________________'} (Rupees ${d.dpnAmountWords ? `${d.dpnAmountWords} only` : '______________________________________________ only'}).`;
  for (const ln of wrapLines(fontRegular, dpnText, 8.2, CONTENT_W)) {
    p3.drawText(ln, { x: MARGIN_X, y: y3, size: 8.2, font: fontRegular, color: BLACK });
    y3 -= 11.5;
  }
  y3 -= 4;
  const addrText = `Borrower address: ${d.dpnAddress || '________________________________________________________________________'}`;
  for (const ln of wrapLines(fontRegular, addrText, 8.2, CONTENT_W)) {
    p3.drawText(ln, { x: MARGIN_X, y: y3, size: 8.2, font: fontRegular, color: BLACK });
    y3 -= 11;
  }

  // Stamp / execution space box (empty, bottom right)
  const boxW = 145;
  const boxH = 52;
  const boxX = A4_WIDTH - MARGIN_X - boxW;
  const boxY = Math.max(46, y3 - boxH - 4);
  p3.drawRectangle({ x: boxX, y: boxY, width: boxW, height: boxH, borderColor: BLACK, borderWidth: 0.7 });
  p3.drawText('Stamp / execution space', { x: boxX + 22, y: boxY + boxH - 12, size: 7.5, font: fontRegular, color: BLACK });

  p3.drawText('Borrower signature: ______________________________', { x: MARGIN_X, y: boxY + 8, size: 8.2, font: fontRegular, color: BLACK });

  let instY = boxY - 12;
  for (const ln of wrapLines(fontRegular, 'Office instruction (not part of the promise): execute only after actual consideration and legal review of wording, stamping and execution requirements. Do not obtain signatures on an incomplete note.', 7, CONTENT_W)) {
    p3.drawText(ln, { x: MARGIN_X, y: instY, size: 7, font: fontRegular, color: MUTED });
    instY -= 9;
  }

  return Buffer.from(await pdf.save());
}
