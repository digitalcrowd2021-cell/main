import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PDFDocument, StandardFonts, rgb, PrintScaling, Duplex } from 'pdf-lib';
import sharp from 'sharp';
import QRCode from 'qrcode';

const mm = (length) => (length * 72) / 25.4;
const CARD_WIDTH = 85.35;
const CARD_HEIGHT = 53.98;
const CR80_WIDTH = mm(CARD_WIDTH);
const CR80_HEIGHT = mm(CARD_HEIGHT);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOGO_CANDIDATES = [
  path.resolve(__dirname, '../../../public/Cslogo.webp'),
  path.resolve(process.cwd(), 'public/Cslogo.webp'),
  path.resolve(process.cwd(), '../public/Cslogo.webp'),
];
const STAMP_CANDIDATES = [
  path.resolve(__dirname, '../../../public/society-stamp.png'),
  path.resolve(process.cwd(), 'public/society-stamp.png'),
  path.resolve(process.cwd(), '../public/society-stamp.png'),
];

const NAVY = rgb(8 / 255, 39 / 255, 100 / 255);
const PRIMARY_BLUE = rgb(29 / 255, 101 / 255, 209 / 255);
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
      return await sharp(buf)
        .resize(120, 120, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 0 } })
        .png()
        .toBuffer();
    } catch {
      /* try next candidate */
    }
  }
  return null;
}

async function loadStampPng() {
  for (const p of STAMP_CANDIDATES) {
    try {
      return await fs.readFile(p);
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
  const d =
    typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())
      ? new Date(`${value.trim()}T00:00:00+05:30`)
      : new Date(value);
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
}

function initialsOf(name) {
  return (
    String(name || 'M')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('') || 'M'
  );
}

function truncateText(font, text, size, maxWidth) {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  if (font.widthOfTextAtSize(s, size) <= maxWidth) return s;
  let out = s;
  while (out.length > 1 && font.widthOfTextAtSize(out + '…', size) > maxWidth) {
    out = out.slice(0, -1);
  }
  return out + '…';
}

function wrapText(font, text, size, maxWidth, maxLines = 2) {
  const words = String(text || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const lines = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  return lines;
}

// Single and A4 output use the very same native-sized PDF pages.
async function renderCard(payload, sides, logoBuf, stampBuf) {
  const { member, card, society } = payload;
  if (!card) {
    throw new Error('ID card has not been generated for this member');
  }

  const pdf = await PDFDocument.create();
  pdf.setTitle(`Unity Credit ID Card - ${member.member_number}`);
  pdf.setAuthor(society.name);

  const fontRegular = await pdf.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold);

  pdf.catalog.getOrCreateViewerPreferences().setPrintScaling(PrintScaling.None);
  if (sides !== 'back') {
    await drawFront();
  }
  if (sides !== 'front') {
    await drawBack();
  }
  return pdf;

  async function drawFront() {
    const photoRaw = decodeDataUrl(member.photo_data_url);
    const sigRaw = decodeDataUrl(member.signature_data_url);

    const logoImg = logoBuf ? await pdf.embedPng(logoBuf) : null;
    const stampImg = stampBuf ? await pdf.embedPng(stampBuf) : null;

    let photoImg = null;
    if (photoRaw) {
      try {
        const normalizedPhoto = await sharp(photoRaw)
          .rotate()
          .resize(318, 390, { fit: 'contain', background: '#ffffff' })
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
      const boxSize = 24;
      const boxX = 16;
      const boxY = CR80_HEIGHT - 28;
      front.drawRectangle({
        x: boxX,
        y: boxY,
        width: boxSize,
        height: boxSize,
        color: WHITE,
        borderColor: BORDER_BLUE,
        borderWidth: 0.5,
      });
      const imgSize = 21;
      const imgOffset = (boxSize - imgSize) / 2;
      front.drawImage(logoImg, { x: boxX + imgOffset, y: boxY + imgOffset, width: imgSize, height: imgSize });
    }

    const headerLeft = logoImg ? 44 : 10;
    const headerRight = CR80_WIDTH - 10;
    const headerCenter = (headerLeft + headerRight) / 2;

    const drawCenteredTitle = (text, size, y) => {
      const textWidth = fontBold.widthOfTextAtSize(text, size);
      front.drawText(text, {
        x: headerCenter - textWidth / 2,
        y: CR80_HEIGHT - y,
        size,
        font: fontBold,
        color: WHITE,
      });
    };

    drawCenteredTitle('UNITY MUTUALLY AIDED THRIFT & CREDIT', 7.2, 12.0);
    drawCenteredTitle('CO-OPERATIVE SOCIETY LTD.', 6.6, 20.5);
    drawCenteredTitle('MEMBERSHIP ID CARD', 5.8, 29.0);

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
    front.drawText(truncateText(fontBold, member.member_number, 8.5, maxInfoW), {
      x: infoX,
      y: 70,
      size: 8.5,
      font: fontBold,
      color: PRIMARY_BLUE,
    });

    front.drawText('JOINING DATE', { x: infoX, y: 58, size: 5.2, font: fontBold, color: TEXT_MUTED });
    front.drawText(formatShortDate(member.joined_date), {
      x: infoX,
      y: 49.5,
      size: 7.2,
      font: fontBold,
      color: TEXT_DARK,
    });

    front.drawText('BRANCH', { x: infoX + 76, y: 58, size: 5.2, font: fontBold, color: TEXT_MUTED });
    const branchTxt = truncateText(fontBold, member.branch_name || 'Main Branch', 7.2, maxInfoW - 76);
    front.drawText(branchTxt, { x: infoX + 76, y: 49.5, size: 7.2, font: fontBold, color: TEXT_DARK });

    // Signature & Society Stamp Row (Bottom)
    if (sigImg) {
      front.drawImage(sigImg, { x: 74, y: 24, width: 58, height: 18 });
    }
    front.drawLine({ start: { x: 72, y: 23 }, end: { x: 148, y: 23 }, thickness: 0.5, color: BORDER_BLUE });
    front.drawText('Member Signature', { x: 86, y: 16.5, size: 5, font: fontRegular, color: TEXT_MUTED });

    if (stampImg) {
      front.drawImage(stampImg, { x: 158, y: 15.5, width: 32, height: 32 });
    }

    // Bottom Footer Strip
    front.drawText('www.unitycredit.in', { x: 10, y: 4.5, size: 5.5, font: fontBold, color: PRIMARY_BLUE });
  }

  async function drawBack() {
    const qrImg = await pdf.embedPng(
      decodeDataUrl(card.qr_data_url) ??
        (await QRCode.toBuffer(card.verification_url, {
          margin: 4,
          scale: 12,
          errorCorrectionLevel: 'M',
          color: { dark: '#0F1E4A', light: '#FFFFFF' },
        })),
    );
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
    back.drawText('SCAN TO VERIFY OR PAY', { x: rx, y: 115, size: 6.5, font: fontBold, color: PRIMARY_BLUE });
    back.drawText('Use a camera to verify membership.', {
      x: rx,
      y: 105,
      size: 6.0,
      font: fontRegular,
      color: TEXT_DARK,
    });
    back.drawText('Members can use Scan & Pay', {
      x: rx,
      y: 97,
      size: 6.0,
      font: fontRegular,
      color: TEXT_DARK,
    });
    back.drawText('in the Unity Credit member portal.', {
      x: rx,
      y: 89,
      size: 6.0,
      font: fontRegular,
      color: TEXT_DARK,
    });

    back.drawText('CARD NUMBER', { x: rx, y: 76, size: 5.2, font: fontBold, color: TEXT_MUTED });
    back.drawText(truncateText(fontBold, card.card_number || member.member_number, 7.5, rMaxW), {
      x: rx,
      y: 67,
      size: 7.5,
      font: fontBold,
      color: NAVY,
    });

    if (society.address) {
      back.drawText('REGISTERED OFFICE', { x: rx, y: 55, size: 5.2, font: fontBold, color: TEXT_MUTED });
      const addrLines = wrapText(fontRegular, society.address, 5.2, rMaxW, 2);
      addrLines.forEach((line, idx) => {
        back.drawText(line, { x: rx, y: 47 - idx * 7.2, size: 5.2, font: fontRegular, color: TEXT_MUTED });
      });
      const phoneY = addrLines.length > 1 ? 30.5 : 37.5;
      back.drawText('Ph: +91 94407 77484', { x: rx, y: phoneY, size: 5.8, font: fontBold, color: TEXT_DARK });
    } else {
      back.drawText('OFFICE CONTACT', { x: rx, y: 55, size: 5.2, font: fontBold, color: TEXT_MUTED });
      back.drawText('+91 94407 77484', { x: rx, y: 46, size: 5.8, font: fontBold, color: TEXT_DARK });
    }

    // Bottom Strip
    back.drawRectangle({ x: 0, y: 0, width: CR80_WIDTH, height: 18, color: LIGHT_BG });
    back.drawLine({ start: { x: 0, y: 18 }, end: { x: CR80_WIDTH, y: 18 }, thickness: 0.5, color: BORDER_BLUE });
    back.drawText('Official Website: www.unitycredit.in', {
      x: 10,
      y: 6.5,
      size: 6.2,
      font: fontBold,
      color: PRIMARY_BLUE,
    });
    back.drawText('If found, please return to nearest branch', {
      x: CR80_WIDTH - 108,
      y: 6.5,
      size: 5.2,
      font: fontRegular,
      color: TEXT_MUTED,
    });
  }
}

export async function generateIdCardPdfBuffer(payload, sides = 'both') {
  const [logo, stamp] = await Promise.all([loadLogoPng(), loadStampPng()]);
  const pdf = await renderCard(payload, sides, logo, stamp);
  return Buffer.from(await pdf.save());
}

const A4 = { width: 210, height: 297 };
const safeMargin = 6,
  mark = 1.2;
const separateGaps = { gapX: 5, gapY: 3 };
const pairedGaps = { gapX: 6, gapY: 10 };
export const MEMBERS_PER_SHEET = 4;

export function sheetPosition(perPage, index, mirror = null, { gapX, gapY } = separateGaps) {
  const cols = perPage === 1 ? 1 : 2;
  const rows = Math.ceil(perPage / cols);
  const left = (A4.width - cols * CARD_WIDTH - (cols - 1) * gapX) / 2;
  const bottom = (A4.height - rows * CARD_HEIGHT - (rows - 1) * gapY) / 2;
  if (
    !Number.isInteger(perPage) ||
    perPage < 1 ||
    index < 0 ||
    index >= perPage ||
    Math.min(left, bottom) < safeMargin + mark
  ) {
    throw new RangeError('Cards do not fit inside A4 print margins');
  }
  const x = left + (index % cols) * (CARD_WIDTH + gapX);
  const y = bottom + (rows - 1 - Math.floor(index / cols)) * (CARD_HEIGHT + gapY);
  return {
    x: mm(mirror === 'long' ? A4.width - x - CARD_WIDTH : x),
    y: mm(mirror === 'short' ? A4.height - y - CARD_HEIGHT : y),
  };
}

function drawCropMarks(page, origin) {
  for (const dx of [-1, 1])
    for (const dy of [-1, 1]) {
      const x = origin.x + (dx > 0 ? CR80_WIDTH : 0);
      const y = origin.y + (dy > 0 ? CR80_HEIGHT : 0);
      for (const [sx, sy] of [
        [dx, 0],
        [0, dy],
      ]) {
        const point = (distance) => ({ x: x + sx * mm(distance), y: y + sy * mm(distance) });
        page.drawLine({ start: point(0.25), end: point(mark), thickness: 0.3, color: TEXT_MUTED });
      }
    }
}

export async function generateIdCardSheets(ids, loadCard, options = {}) {
  const { perPage = MEMBERS_PER_SHEET, sides = 'both', flip = 'long', guides = true } = options;
  const paired = options.layout === 'paired' ||
    (options.layout == null && perPage === MEMBERS_PER_SHEET && sides === 'both');
  if (paired && (perPage !== MEMBERS_PER_SHEET || sides !== 'both')) {
    throw new RangeError('Side-by-side printing requires both sides and four members per sheet');
  }
  if (!Number.isInteger(perPage) || perPage < 1 || perPage > 10) throw new RangeError('Invalid cards per page');
  const pdf = await PDFDocument.create();
  const prefs = pdf.catalog.getOrCreateViewerPreferences();
  prefs.setPrintScaling(PrintScaling.None);
  if (paired) prefs.setDuplex(Duplex.Simplex);
  else if (sides === 'both') prefs.setDuplex(flip === 'long' ? Duplex.DuplexFlipLongEdge : Duplex.DuplexFlipShortEdge);
  const [logo, stamp] = await Promise.all([loadLogoPng(), loadStampPng()]);
  const sequence = sides === 'both' ? ['front', 'back'] : [sides];
  for (let offset = 0; offset < ids.length; offset += perPage) {
    const pages = Array.from({ length: paired ? 1 : sequence.length }, () => pdf.addPage([mm(A4.width), mm(A4.height)]));
    for (let i = 0; i < perPage && offset + i < ids.length; i++) {
      const card = await renderCard(await loadCard(ids[offset + i]), sides, logo, stamp);
      // Materialize the fonts, photo, signature and QR XObjects before copying pages.
      await card.flush();
      const embedded = await pdf.embedPages(card.getPages());
      for (const [side, face] of embedded.entries()) {
        // Keep all eight slots even on a partial sheet. The same row always
        // holds one member's front on the left and their back on the right.
        const page = pages[paired ? 0 : side];
        const position = paired
          ? sheetPosition(MEMBERS_PER_SHEET * 2, i * 2 + side, null, pairedGaps)
          : sheetPosition(perPage, i, sequence[side] === 'back' ? flip : null);
        page.drawPage(face, position);
        if (guides) drawCropMarks(page, position);
      }
    }
  }
  return Buffer.from(await pdf.save());
}
