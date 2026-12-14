import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import sharp from 'sharp';
import QRCode from 'qrcode';

// CR80 standard dimensions: 85.60 mm x 53.98 mm (1 mm = 2.83464567 pt)
const CR80_WIDTH = 242.65;
const CR80_HEIGHT = 153.01;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOGO_CANDIDATES = [
  path.resolve(__dirname, '../../../public/Cslogo.webp'),
  path.resolve(process.cwd(), 'public/Cslogo.webp'),
  path.resolve(process.cwd(), '../public/Cslogo.webp'),
];

const NAVY = rgb(15 / 255, 30 / 255, 74 / 255);
const PRIMARY_BLUE = rgb(0 / 255, 57 / 255, 168 / 255);
const LIGHT_BG = rgb(244 / 255, 247 / 255, 252 / 255);
const BORDER_BLUE = rgb(203 / 255, 213 / 255, 232 / 255);
const TEXT_DARK = rgb(25 / 255, 27 / 255, 35 / 255);
const TEXT_MUTED = rgb(75 / 255, 85 / 255, 105 / 255);
const WHITE = rgb(1, 1, 1);
const EMERALD_BG = rgb(209 / 255, 250 / 255, 229 / 255);
const EMERALD_TXT = rgb(6 / 255, 95 / 255, 70 / 255);

async function loadLogoPng() {
  for (const p of LOGO_CANDIDATES) {
    try {
      const buf = await fs.readFile(p);
      return await sharp(buf).resize(120, 120, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 0 } }).png().toBuffer();
    } catch {
      /* try next candidate */
    }
  }
  return null;
}

function decodeDataUrl(dataUrl) {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  const idx = dataUrl.indexOf(',');
  if (idx === -1) return null;
  return Buffer.from(dataUrl.slice(idx + 1), 'base64');
}

function formatShortDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function initialsOf(name) {
  return String(name || 'M')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'M';
}

function truncateText(font, text, size, maxWidth) {
  const s = String(text || '');
  if (font.widthOfTextAtSize(s, size) <= maxWidth) return s;
  let out = s;
  while (out.length > 1 && font.widthOfTextAtSize(out + '…', size) > maxWidth) {
    out = out.slice(0, -1);
  }
  return out + '…';
}

/**
 * Generates a high-resolution CR80 (85.60 x 53.98 mm) 2-page PDF (Front & Back).
 */
export async function generateIdCardPdfBuffer(payload) {
  const { member, card, society } = payload;
  if (!card) {
    throw new Error('ID card has not been generated for this member');
  }

  const pdf = await PDFDocument.create();
  pdf.setTitle(`Unity Credit ID Card - ${member.member_number}`);
  pdf.setAuthor(society.name);

  const fontRegular = await pdf.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold);

  const [logoBuf, photoRaw, sigRaw, qrPngBuf] = await Promise.all([
    loadLogoPng(),
    Promise.resolve(decodeDataUrl(member.photo_data_url)),
    Promise.resolve(decodeDataUrl(member.signature_data_url)),
    QRCode.toBuffer(card.verification_url, {
      type: 'png',
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 420,
      color: { dark: '#0F1E4A', light: '#FFFFFF' },
    }),
  ]);

  const logoImg = logoBuf ? await pdf.embedPng(logoBuf) : null;
  const qrImg = await pdf.embedPng(qrPngBuf);

  let photoImg = null;
  if (photoRaw) {
    try {
      const normalizedPhoto = await sharp(photoRaw)
        .rotate()
        .resize(180, 220, { fit: 'cover', position: 'attention' })
        .png()
        .toBuffer();
      photoImg = await pdf.embedPng(normalizedPhoto);
    } catch {
      photoImg = null;
    }
  }

  let sigImg = null;
  if (sigRaw) {
    try {
      const normalizedSig = await sharp(sigRaw)
        .rotate()
        .resize(200, 64, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 0 } })
        .png()
        .toBuffer();
      sigImg = await pdf.embedPng(normalizedSig);
    } catch {
      sigImg = null;
    }
  }

  // ==================== PAGE 1: FRONT ====================
  const front = pdf.addPage([CR80_WIDTH, CR80_HEIGHT]);

  // Background
  front.drawRectangle({ x: 0, y: 0, width: CR80_WIDTH, height: CR80_HEIGHT, color: WHITE });
  front.drawRectangle({ x: 0, y: 0, width: CR80_WIDTH, height: 14, color: LIGHT_BG });

  // Top Header Band
  const headerH = 34;
  front.drawRectangle({ x: 0, y: CR80_HEIGHT - headerH, width: CR80_WIDTH, height: headerH, color: NAVY });
  front.drawRectangle({ x: 0, y: CR80_HEIGHT - headerH, width: CR80_WIDTH, height: 2, color: PRIMARY_BLUE });

  if (logoImg) {
    front.drawRectangle({ x: 8, y: CR80_HEIGHT - 29, width: 24, height: 24, color: WHITE, borderColor: BORDER_BLUE, borderWidth: 0.5 });
    front.drawImage(logoImg, { x: 9.5, y: CR80_HEIGHT - 27.5, width: 21, height: 21 });
  }

  const titleX = logoImg ? 37 : 10;
  front.drawText('UNITY MUTUALLY AIDED THRIFT & CREDIT', {
    x: titleX,
    y: CR80_HEIGHT - 14,
    size: 7.2,
    font: fontBold,
    color: WHITE,
  });
  front.drawText('CO-OPERATIVE SOCIETY LTD.', {
    x: titleX,
    y: CR80_HEIGHT - 22.5,
    size: 6.4,
    font: fontBold,
    color: rgb(181 / 255, 196 / 255, 255 / 255),
  });
  front.drawText('MEMBERSHIP ID CARD', {
    x: titleX,
    y: CR80_HEIGHT - 30.5,
    size: 5.5,
    font: fontBold,
    color: rgb(209 / 255, 250 / 255, 229 / 255),
  });

  // Member Photo Box (Left)
  const photoX = 10;
  const photoY = 42;
  const photoW = 54;
  const photoH = 66;
  front.drawRectangle({
    x: photoX,
    y: photoY,
    width: photoW,
    height: photoH,
    color: LIGHT_BG,
    borderColor: BORDER_BLUE,
    borderWidth: 0.8,
  });
  if (photoImg) {
    front.drawImage(photoImg, { x: photoX + 0.5, y: photoY + 0.5, width: photoW - 1, height: photoH - 1 });
  } else {
    const ini = initialsOf(member.full_name);
    const iniW = fontBold.widthOfTextAtSize(ini, 16);
    front.drawText(ini, {
      x: photoX + (photoW - iniW) / 2,
      y: photoY + photoH / 2 - 5,
      size: 16,
      font: fontBold,
      color: PRIMARY_BLUE,
    });
  }

  // Status Pill below Photo
  const isActive = String(member.status || '').toLowerCase() === 'active';
  front.drawRectangle({
    x: photoX,
    y: 28,
    width: photoW,
    height: 11,
    color: isActive ? EMERALD_BG : LIGHT_BG,
    borderColor: isActive ? EMERALD_TXT : BORDER_BLUE,
    borderWidth: 0.4,
  });
  const statusLabel = String(member.status || 'ACTIVE').toUpperCase();
  const statusW = fontBold.widthOfTextAtSize(statusLabel, 5.5);
  front.drawText(statusLabel, {
    x: photoX + (photoW - statusW) / 2,
    y: 31.5,
    size: 5.5,
    font: fontBold,
    color: isActive ? EMERALD_TXT : TEXT_MUTED,
  });

  // Member Details (Right of Photo)
  const infoX = 72;
  const maxInfoW = CR80_WIDTH - infoX - 10;

  front.drawText('MEMBER NAME', { x: infoX, y: 103, size: 5.2, font: fontBold, color: TEXT_MUTED });
  const nameTxt = truncateText(fontBold, String(member.full_name || '').toUpperCase(), 8.8, maxInfoW);
  front.drawText(nameTxt, { x: infoX, y: 92.5, size: 8.8, font: fontBold, color: NAVY });

  front.drawText('MEMBERSHIP ID', { x: infoX, y: 80, size: 5.2, font: fontBold, color: TEXT_MUTED });
  front.drawText(String(member.member_number || ''), { x: infoX, y: 70, size: 8.5, font: fontBold, color: PRIMARY_BLUE });

  front.drawText('JOINING DATE', { x: infoX, y: 58, size: 5.2, font: fontBold, color: TEXT_MUTED });
  front.drawText(formatShortDate(member.joined_date), { x: infoX, y: 49.5, size: 7.2, font: fontBold, color: TEXT_DARK });

  front.drawText('BRANCH', { x: infoX + 76, y: 58, size: 5.2, font: fontBold, color: TEXT_MUTED });
  const branchTxt = truncateText(fontBold, member.branch_name || 'Main Branch', 7.2, maxInfoW - 76);
  front.drawText(branchTxt, { x: infoX + 76, y: 49.5, size: 7.2, font: fontBold, color: TEXT_DARK });

  // Signatures Row (Bottom)
  if (sigImg) {
    front.drawImage(sigImg, { x: 74, y: 24, width: 58, height: 18 });
  }
  front.drawLine({ start: { x: 72, y: 23 }, end: { x: 144, y: 23 }, thickness: 0.5, color: BORDER_BLUE });
  front.drawText('Member Signature', { x: 84, y: 16.5, size: 5, font: fontRegular, color: TEXT_MUTED });

  front.drawLine({ start: { x: 158, y: 23 }, end: { x: 232, y: 23 }, thickness: 0.5, color: BORDER_BLUE });
  front.drawText('Authorized Signatory', { x: 170, y: 16.5, size: 5, font: fontRegular, color: TEXT_MUTED });

  // Bottom Footer Strip
  front.drawText('www.unitycredit.in', { x: 10, y: 4.5, size: 5.5, font: fontBold, color: PRIMARY_BLUE });
  front.drawText(`Card v${card.card_version}`, { x: CR80_WIDTH - 34, y: 4.5, size: 5.5, font: fontRegular, color: TEXT_MUTED });

  // ==================== PAGE 2: BACK (QR VERIFICATION) ====================
  const back = pdf.addPage([CR80_WIDTH, CR80_HEIGHT]);
  back.drawRectangle({ x: 0, y: 0, width: CR80_WIDTH, height: CR80_HEIGHT, color: WHITE });

  // Top Header Band
  back.drawRectangle({ x: 0, y: CR80_HEIGHT - 22, width: CR80_WIDTH, height: 22, color: NAVY });
  back.drawText('OFFICIAL MEMBERSHIP VERIFICATION', {
    x: 10,
    y: CR80_HEIGHT - 14,
    size: 7.2,
    font: fontBold,
    color: WHITE,
  });

  // Large Quiet-Zone QR Box (Left)
  const qrSize = 82;
  const qrX = 12;
  const qrY = 34;
  back.drawRectangle({
    x: qrX - 3,
    y: qrY - 3,
    width: qrSize + 6,
    height: qrSize + 6,
    color: WHITE,
    borderColor: BORDER_BLUE,
    borderWidth: 0.8,
  });
  back.drawImage(qrImg, { x: qrX, y: qrY, width: qrSize, height: qrSize });

  // Back Details (Right of QR)
  const rx = 108;
  const rMaxW = CR80_WIDTH - rx - 10;
  back.drawText('SCAN TO VERIFY', { x: rx, y: 110, size: 6.5, font: fontBold, color: PRIMARY_BLUE });
  back.drawText('Scan this QR code with any mobile', { x: rx, y: 99, size: 6.2, font: fontRegular, color: TEXT_DARK });
  back.drawText('camera or Unity Staff QR Scanner', { x: rx, y: 90.5, size: 6.2, font: fontRegular, color: TEXT_DARK });
  back.drawText('to verify live membership status.', { x: rx, y: 82, size: 6.2, font: fontRegular, color: TEXT_DARK });

  back.drawText('CARD NUMBER', { x: rx, y: 66, size: 5.2, font: fontBold, color: TEXT_MUTED });
  back.drawText(String(card.card_number || member.member_number), { x: rx, y: 57, size: 7.5, font: fontBold, color: NAVY });

  if (society.address) {
    back.drawText('REGISTERED OFFICE', { x: rx, y: 45, size: 5.2, font: fontBold, color: TEXT_MUTED });
    const addr1 = truncateText(fontRegular, society.address, 5.5, rMaxW);
    back.drawText(addr1, { x: rx, y: 37, size: 5.5, font: fontRegular, color: TEXT_MUTED });
  }

  // Bottom Strip
  back.drawRectangle({ x: 0, y: 0, width: CR80_WIDTH, height: 18, color: LIGHT_BG });
  back.drawLine({ start: { x: 0, y: 18 }, end: { x: CR80_WIDTH, y: 18 }, thickness: 0.5, color: BORDER_BLUE });
  back.drawText('Official Website: www.unitycredit.in', { x: 10, y: 6.5, size: 6.2, font: fontBold, color: PRIMARY_BLUE });
  back.drawText('If found, please return to nearest branch', { x: CR80_WIDTH - 108, y: 6.5, size: 5.2, font: fontRegular, color: TEXT_MUTED });

  const bytes = await pdf.save();
  return Buffer.from(bytes);
}
