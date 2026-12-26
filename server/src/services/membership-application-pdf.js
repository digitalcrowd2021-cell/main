import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { query, queryOne } from '../db.js';
import { notFound } from '../lib/http.js';

const TEMPLATE_PATH = path.resolve(process.cwd(), 'assets', 'Membership Form.pdf');
const TEMPLATE_PATH_ALT = path.resolve(process.cwd(), 'server', 'assets', 'Membership Form.pdf');
const UPLOAD_DIR = path.resolve(process.cwd(), 'uploads', 'members');
const UPLOAD_DIR_ALT = path.resolve(process.cwd(), 'server', 'uploads', 'members');

let cachedTemplateBytes = null;

async function getTemplateBytes() {
  if (cachedTemplateBytes) return cachedTemplateBytes;
  for (const p of [TEMPLATE_PATH, TEMPLATE_PATH_ALT]) {
    try {
      cachedTemplateBytes = await fs.readFile(p);
      return cachedTemplateBytes;
    } catch {
      // try next path
    }
  }
  throw new Error('Membership Form.pdf master template not found on server');
}

async function readMemberPhotoBuffer(photoPath) {
  if (!photoPath) return null;
  const fileName = path.basename(String(photoPath));
  for (const dir of [UPLOAD_DIR, UPLOAD_DIR_ALT]) {
    try {
      return await fs.readFile(path.join(dir, fileName));
    } catch {
      // try next dir
    }
  }
  return null;
}

function cleanText(val) {
  if (val === null || val === undefined) return '';
  const s = String(val).replace(/\s+/g, ' ').trim();
  if (!s || s === 'null' || s === 'undefined' || s === 'NaN') return '';
  return s;
}

function toIsoDateOnly(val) {
  if (!val) return '';
  if (val instanceof Date) {
    if (Number.isNaN(val.getTime())) return '';
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(val);
  }
  const s = String(val).trim();
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : '';
}

function formatDateDMY(val) {
  const iso = toIsoDateOnly(val);
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

function calcAgeAtDate(dobVal, refVal) {
  const dobIso = toIsoDateOnly(dobVal);
  if (!dobIso) return '';
  const refIso = toIsoDateOnly(refVal) || toIsoDateOnly(new Date());
  const [dy, dm, dd] = dobIso.split('-').map(Number);
  const [ry, rm, rd] = refIso.split('-').map(Number);
  let age = ry - dy;
  if (rm < dm || (rm === dm && rd < dd)) age -= 1;
  return age >= 0 && age <= 130 ? String(age) : '';
}

function lastFourDigits(val) {
  const digits = String(val ?? '').replace(/\s+/g, '');
  if (!digits) return '';
  return digits.length <= 4 ? digits : digits.slice(-4);
}

function wrapText(font, text, fontSize, maxWidth, maxLines = 2) {
  let remaining = cleanText(text);
  const lines = [];
  while (remaining && lines.length < maxLines) {
    let end = 0;
    while (end < remaining.length &&
      font.widthOfTextAtSize(remaining.slice(0, end + 1), fontSize) <= maxWidth) end++;
    if (end < remaining.length) {
      const space = remaining.lastIndexOf(' ', end);
      if (space > 0) end = space;
    }
    lines.push(remaining.slice(0, end));
    remaining = remaining.slice(end).trimStart();
  }
  if (remaining) {
    if (fontSize > 7) return wrapText(font, text, fontSize - 0.5, maxWidth, maxLines);
    const last = lines.pop();
    lines.push(fitText(font, last + ' ' + remaining, maxWidth, fontSize, fontSize).text);
  }
  return { lines, fontSize };
}

function fitText(font, text, maxWidth, startSize = 9.5, minSize = 7) {
  const clean = cleanText(text);
  if (!clean) return { text: '', size: startSize };
  let size = startSize;
  while (size > minSize && font.widthOfTextAtSize(clean, size) > maxWidth) {
    size = Math.max(minSize, size - 0.5);
  }
  if (font.widthOfTextAtSize(clean, size) <= maxWidth) return { text: clean, size };
  let out = clean;
  while (out.length && font.widthOfTextAtSize(out + '...', size) > maxWidth) {
    out = out.slice(0, -1);
  }
  return { text: out.trimEnd() + '...', size };
}

/** Fetch read-only member application payload + missing field diagnostics (never mutates data). */
export async function getMemberApplicationData(memberId, { canRevealPan = false } = {}) {
  const member = await queryOne(
    `SELECT id, society_id, member_number, full_name, guardian_name, date_of_birth, gender,
            mobile, email, address, city, district, state, pincode, occupation,
            status, joined_date, photo_url, remarks, created_at
       FROM members
      WHERE id = ? AND deleted_at IS NULL
      LIMIT 1`,
    [memberId],
  );
  if (!member) throw notFound('Member not found');

  const [kyc, nominee, paidFee, shareAccounts] = await Promise.all([
    queryOne(
      `SELECT aadhaar_number, pan_number, voter_id, other_id_type, other_id_number, kyc_status
         FROM member_kyc WHERE member_id = ? LIMIT 1`,
      [memberId],
    ),
    queryOne(
      `SELECT full_name, relationship, date_of_birth, address, mobile
         FROM member_nominees WHERE member_id = ? ORDER BY created_at ASC LIMIT 1`,
      [memberId],
    ),
    queryOne(
      `SELECT fee_amount, receipt_number, collection_date, payment_mode
         FROM membership_fees
        WHERE member_id = ? AND payment_status = 'paid'
        ORDER BY collection_date DESC, created_at DESC LIMIT 1`,
      [memberId],
    ),
    query(
      `SELECT shares_count, total_amount,
              (SELECT certificate_number FROM share_certificates c
                WHERE c.share_account_id = share_accounts.id AND c.member_id = share_accounts.member_id
                  AND c.status = 'active' ORDER BY issued_date, created_at, id LIMIT 1) AS certificate_number
         FROM share_accounts
        WHERE member_id = ? AND status = 'active'
        ORDER BY opened_date ASC, created_at ASC`,
      [memberId],
    ),
  ]);

  const applicationDate = toIsoDateOnly(member.joined_date) || toIsoDateOnly(member.created_at);
  const totalShares = (shareAccounts || []).reduce((s, a) => s + Number(a.shares_count ?? 0), 0);
  const totalShareAmount = (shareAccounts || []).reduce((s, a) => s + Number(a.total_amount ?? 0), 0);
  const shareCertNo = cleanText(shareAccounts.find(a => a.certificate_number)?.certificate_number);

  let kycSummary = '';
  if (cleanText(kyc?.aadhaar_number)) {
    kycSummary = `Aadhaar **** ${lastFourDigits(kyc.aadhaar_number)}`;
  } else if (cleanText(kyc?.other_id_type) && cleanText(kyc?.other_id_number)) {
    kycSummary = `${cleanText(kyc.other_id_type)} **** ${lastFourDigits(kyc.other_id_number)}`;
  } else if (cleanText(kyc?.voter_id)) {
    kycSummary = `Voter ID **** ${lastFourDigits(kyc.voter_id)}`;
  }

  let panValue = '';
  if (cleanText(kyc?.pan_number)) {
    const rawPan = cleanText(kyc.pan_number).toUpperCase();
    panValue = canRevealPan ? rawPan : `******${lastFourDigits(rawPan)}`;
  }

  const cityDistrictPin = [cleanText(member.city), cleanText(member.district), cleanText(member.pincode)]
    .filter(Boolean)
    .join(', ');

  const nomineeAge = nominee ? calcAgeAtDate(nominee.date_of_birth, applicationDate) : '';

  const missingFields = [];
  if (!cleanText(member.guardian_name)) missingFields.push("Father's / Spouse's Name");
  if (!toIsoDateOnly(member.date_of_birth)) missingFields.push('Date of Birth');
  if (!cleanText(member.occupation)) missingFields.push('Occupation');
  if (!cleanText(member.address)) missingFields.push('Residential Address');
  if (!cleanText(member.city)) missingFields.push('City');
  if (!cleanText(member.district)) missingFields.push('District');
  if (!cleanText(member.pincode)) missingFields.push('PIN Code');
  if (!cleanText(member.photo_url)) missingFields.push('Passport Photograph');
  if (!kycSummary) missingFields.push('Aadhaar / Official ID');
  if (!panValue) missingFields.push('PAN Number');
  if (!nominee || !cleanText(nominee.full_name)) {
    missingFields.push('Nominee Details');
  } else {
    if (!nomineeAge) missingFields.push('Nominee Date of Birth / Age');
    if (!cleanText(nominee.address)) missingFields.push('Nominee Address');
    if (!cleanText(nominee.mobile)) missingFields.push('Nominee Mobile');
  }
  if (!paidFee) missingFields.push('Paid Membership Fee Record');
  if (totalShares <= 0) missingFields.push('Share Capital Record');

  return {
    member,
    applicationNumber: '', // Not invented if not stored separately
    applicationDate,
    approvalDate: member.status === 'active' ? toIsoDateOnly(member.joined_date) : '',
    cityDistrictPin,
    kycSummary,
    panValue,
    nominee: nominee
      ? {
          fullName: cleanText(nominee.full_name),
          relationship: cleanText(nominee.relationship),
          address: cleanText(nominee.address),
          mobile: cleanText(nominee.mobile),
          age: nomineeAge,
        }
      : null,
    membershipFee: paidFee
      ? {
          amount: Number(paidFee.fee_amount ?? 0),
          receiptNumber: cleanText(paidFee.receipt_number),
        }
      : null,
    shareCapital: {
      totalAmount: totalShareAmount,
      sharesCount: totalShares,
      certificateNumber: shareCertNo,
    },
    missingFields,
  };
}

/** Overlay member data + photograph onto the 2-page master Membership Form.pdf template. */
export async function generateMembershipApplicationPdf(memberId, { canRevealPan = false } = {}) {
  const [templateBytes, appData] = await Promise.all([
    getTemplateBytes(),
    getMemberApplicationData(memberId, { canRevealPan }),
  ]);

  return renderMembershipApplicationPdf(templateBytes, appData);
}

export async function renderMembershipApplicationPdf(templateBytes, appData) {
  const pdfDoc = await PDFDocument.load(templateBytes);
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.07, 0.12, 0.28); // crisp dark navy

  const pages = pdfDoc.getPages();
  const page1 = pages[0];
  const page2 = pages[1];

  const drawSingle = (page, text, x, y, maxW, size = 9.5, useBold = false) => {
    const f = useBold ? fontBold : font;
    const fitted = fitText(f, text, maxW, size, 6.8);
    if (!fitted.text) return;
    page.drawText(fitted.text, { x, y, size: fitted.size, font: f, color: ink });
  };

  const drawWrapped = (page, text, x, yTop, maxW, lineHeight = 10, size = 9, maxLines = 2) => {
    const { lines, fontSize } = wrapText(font, text, size, maxW, maxLines);
    lines.forEach((line, idx) => {
      page.drawText(line, { x, y: yTop - idx * lineHeight, size: fontSize, font, color: ink });
    });
  };

  const m = appData.member;

  // --- PAGE 1 ---
  // Passport photograph in top-right box (cover placeholder text + preserve aspect ratio)
  if (cleanText(m.photo_url)) {
    const photo = await readMemberPhotoBuffer(m.photo_url);
    if (photo) {
      try {
        const png = await sharp(photo, { limitInputPixels: 64000000 })
          .rotate()
          .resize(350, 292, { fit: 'inside', withoutEnlargement: true })
          .png()
          .toBuffer();
        const img = await pdfDoc.embedPng(png);
        const boxX = 471;
        const boxY = 669;
        const boxW = 84;
        const boxH = 70;
        // Cover "PASSPORT SIZE PHOTO" placeholder text cleanly inside box border
        page1.drawRectangle({
          x: boxX - 2,
          y: boxY - 2,
          width: boxW + 4,
          height: boxH + 4,
          color: rgb(1, 1, 1),
        });
        const dims = img.scaleToFit(boxW, boxH);
        const drawX = boxX + (boxW - dims.width) / 2;
        const drawY = boxY + (boxH - dims.height) / 2;
        page1.drawImage(img, { x: drawX, y: drawY, width: dims.width, height: dims.height });
      } catch {
        // Leave original empty photo box if image bytes are corrupt/unsupported
      }
    }
  }

  // Application No & Date
  drawSingle(page1, appData.applicationNumber, 122, 687, 120, 9.5, true);
  drawSingle(page1, formatDateDMY(appData.applicationDate), 336, 687, 108, 9.5);

  // Row 1: Full name & Date of birth
  drawWrapped(page1, m.full_name, 132, 643, 190, 9.5, 9.5, 2);
  const dobDmy = formatDateDMY(m.date_of_birth);
  if (dobDmy) {
    const [dd, mm, yyyy] = dobDmy.split('/');
    drawSingle(page1, dd, 394, 633, 20, 9);
    drawSingle(page1, mm, 423, 633, 20, 9);
    drawSingle(page1, yyyy, 452, 633, 34, 9);
  }

  // Row 2: Father's / spouse's name & Occupation
  drawSingle(page1, m.guardian_name, 148, 602, 175, 9.5);
  drawSingle(page1, m.occupation, 389, 602, 150, 9.5);

  // Row 3: Residential address & City / District / PIN
  drawWrapped(page1, m.address, 128, 563, 196, 9.5, 8.5, 2);
  drawWrapped(page1, appData.cityDistrictPin, 417, 563, 124, 9.5, 8.5, 2);

  // Row 4: Mobile & Mobile 2
  drawSingle(page1, m.mobile, 108, 523, 180, 9.5);

  // Row 5: Aadhaar last 4 & PAN
  drawSingle(page1, appData.kycSummary, 265, 482, 62, 8);
  drawSingle(page1, appData.panValue, 416, 482, 124, 9);

  // Row 6: Nominee
  if (appData.nominee) {
    drawSingle(page1, appData.nominee.fullName, 110, 450, 214, 9.5);
    drawSingle(page1, appData.nominee.relationship, 426, 450, 114, 9.5);
    drawWrapped(page1, appData.nominee.address, 86, 433, 238, 9, 8.5, 1);
    drawSingle(page1, appData.nominee.age ? `${appData.nominee.age} yrs` : '', 362, 433, 80, 9);
    drawSingle(page1, appData.nominee.mobile, 114, 416, 180, 9);
  }

  // The master has a blank fee slot. Never infer payment from the form.
  if (appData.membershipFee) {
    const amount = appData.membershipFee.amount;
    drawSingle(page1, 'Rs. ' + amount.toFixed(2), 420.91, 408.72, 118, 8.75, true);
  }

  // Row 7: Share Amount & Number of shares
  if (appData.shareCapital.totalAmount > 0) {
    drawSingle(page1, `Rs. ${appData.shareCapital.totalAmount.toFixed(2)}`, 110, 379, 180, 9);
  }
  if (appData.shareCapital.sharesCount > 0) {
    drawSingle(page1, String(appData.shareCapital.sharesCount), 466, 379, 74, 9);
  }

  // Office Use Only
  drawSingle(page1, formatDateDMY(appData.approvalDate), 106, 138, 135, 9);
  drawSingle(page1, m.member_number, 340, 143, 180, 9.5, true);
  drawSingle(page1, appData.shareCapital.certificateNumber, 132, 106, 110, 8.5);
  drawWrapped(page1, m.remarks, 312, 106, 225, 9, 8.5, 1);

  // --- PAGE 2 ---
  if (page2) {
    drawSingle(page2, m.full_name, 78, 494, 175, 9.5, true);
  }

  const pdfBytes = await pdfDoc.save();
  return { pdfBytes: Buffer.from(pdfBytes), metadata: appData };
}
