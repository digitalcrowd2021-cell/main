import fs from 'node:fs/promises';
import path from 'node:path';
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
  const ext = path.extname(fileName).slice(1).toLowerCase();
  for (const dir of [UPLOAD_DIR, UPLOAD_DIR_ALT]) {
    try {
      const buf = await fs.readFile(path.join(dir, fileName));
      return { buffer: buf, ext };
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
    return val.toISOString().slice(0, 10);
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
  const refIso = toIsoDateOnly(refVal) || new Date().toISOString().slice(0, 10);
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
  const clean = cleanText(text);
  if (!clean) return [];
  const words = clean.split(' ');
  const lines = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  } else if (current && lines.length === maxLines) {
    let last = lines[maxLines - 1];
    while (last.length > 3 && font.widthOfTextAtSize(`${last}...`, fontSize) > maxWidth) {
      last = last.slice(0, -1);
    }
    lines[maxLines - 1] = `${last}...`;
  }
  return lines;
}

function fitText(font, text, maxWidth, startSize = 9.5, minSize = 7) {
  const clean = cleanText(text);
  if (!clean) return { text: '', size: startSize };
  let size = startSize;
  while (size > minSize && font.widthOfTextAtSize(clean, size) > maxWidth) {
    size -= 0.5;
  }
  let out = clean;
  while (out.length > 3 && font.widthOfTextAtSize(out, size) > maxWidth) {
    out = out.slice(0, -1);
  }
  return { text: out, size };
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
      `SELECT account_number, shares_count, share_value, total_amount
         FROM share_accounts
        WHERE member_id = ? AND status = 'active'
        ORDER BY opened_date ASC, created_at ASC`,
      [memberId],
    ),
  ]);

  const applicationDate = toIsoDateOnly(member.joined_date) || toIsoDateOnly(member.created_at);
  const totalShares = (shareAccounts || []).reduce((s, a) => s + Number(a.shares_count ?? 0), 0);
  const totalShareAmount = (shareAccounts || []).reduce((s, a) => s + Number(a.total_amount ?? 0), 0);
  const shareCertNo = cleanText(shareAccounts?.[0]?.account_number);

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

  const pdfDoc = await PDFDocument.load(templateBytes);
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.08, 0.11, 0.2);

  const pages = pdfDoc.getPages();
  const page1 = pages[0];
  const page2 = pages[1];

  const drawSingle = (page, text, x, y, maxW, size = 9.5, useBold = false) => {
    const f = useBold ? fontBold : font;
    const fitted = fitText(f, text, maxW, size, 7);
    if (!fitted.text) return;
    page.drawText(fitted.text, { x, y, size: fitted.size, font: f, color: ink });
  };

  const drawWrapped = (page, text, x, yTop, maxW, lineHeight = 10.5, size = 9, maxLines = 2) => {
    const lines = wrapText(font, text, size, maxW, maxLines);
    lines.forEach((line, idx) => {
      page.drawText(line, { x, y: yTop - idx * lineHeight, size, font, color: ink });
    });
  };

  const m = appData.member;

  // --- PAGE 1 ---
  // Passport photograph in top-right box (preserving aspect ratio)
  if (cleanText(m.photo_url)) {
    const photo = await readMemberPhotoBuffer(m.photo_url);
    if (photo && (photo.ext === 'jpg' || photo.ext === 'jpeg' || photo.ext === 'png')) {
      try {
        const img =
          photo.ext === 'png'
            ? await pdfDoc.embedPng(photo.buffer)
            : await pdfDoc.embedJpg(photo.buffer);
        const boxX = 471;
        const boxY = 669;
        const boxW = 84;
        const boxH = 70;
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
  drawSingle(page1, appData.applicationNumber, 122, 688, 120, 9.5, true);
  drawSingle(page1, formatDateDMY(appData.applicationDate), 336, 688, 108, 9.5);

  // Row 1: Full name & Date of birth
  drawWrapped(page1, m.full_name, 134, 636, 190, 10, 9, 2);
  const dobDmy = formatDateDMY(m.date_of_birth);
  if (dobDmy) {
    const [dd, mm, yyyy] = dobDmy.split('/');
    drawSingle(page1, dd, 395, 631, 20, 9);
    drawSingle(page1, mm, 424, 631, 20, 9);
    drawSingle(page1, yyyy, 453, 631, 34, 9);
  }

  // Row 2: Father's / spouse's name & Occupation
  drawSingle(page1, m.guardian_name, 148, 601, 175, 9);
  drawSingle(page1, m.occupation, 390, 601, 150, 9);

  // Row 3: Residential address & City / District / PIN
  drawWrapped(page1, m.address, 128, 565, 196, 10, 8.5, 2);
  drawWrapped(page1, appData.cityDistrictPin, 418, 565, 124, 10, 8.5, 2);

  // Row 4: Mobile & Mobile 2
  drawSingle(page1, m.mobile, 108, 520, 180, 9.5);

  // Row 5: Aadhaar last 4 & PAN
  drawSingle(page1, appData.kycSummary, 252, 479, 75, 8);
  drawSingle(page1, appData.panValue, 416, 479, 124, 9);

  // Row 6: Nominee
  if (appData.nominee) {
    drawSingle(page1, appData.nominee.fullName, 110, 446, 214, 9);
    drawSingle(page1, appData.nominee.relationship, 424, 446, 116, 9);
    drawSingle(page1, appData.nominee.address, 86, 429, 238, 8.5);
    drawSingle(page1, appData.nominee.age ? `${appData.nominee.age} yrs` : '', 362, 429, 80, 9);
    drawSingle(page1, appData.nominee.mobile, 114, 412, 180, 9);
  }

  // Row 7: Share Amount & Number of shares
  if (appData.shareCapital.totalAmount > 0) {
    drawSingle(page1, `Rs. ${appData.shareCapital.totalAmount.toFixed(2)}`, 110, 376, 180, 9);
  }
  if (appData.shareCapital.sharesCount > 0) {
    drawSingle(page1, String(appData.shareCapital.sharesCount), 460, 376, 80, 9);
  }

  // Office Use Only
  drawSingle(page1, formatDateDMY(appData.approvalDate), 106, 136, 135, 9);
  drawSingle(page1, m.member_number, 340, 142, 180, 9.5, true);
  drawSingle(page1, appData.shareCapital.certificateNumber, 132, 104, 110, 8.5);
  drawSingle(page1, m.remarks, 312, 104, 225, 8.5);

  // --- PAGE 2 ---
  if (page2) {
    drawSingle(page2, m.full_name, 78, 494, 175, 9.5, true);
  }

  const pdfBytes = await pdfDoc.save();
  return { pdfBytes: Buffer.from(pdfBytes), metadata: appData };
}
