import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import sharp from 'sharp';
import { amountInWords } from './amount-in-words.js';

const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOGO_CANDIDATES = [
  path.resolve(__dirname, '../../../public/Cslogo.webp'),
  path.resolve(process.cwd(), 'public/Cslogo.webp'),
  path.resolve(process.cwd(), '../public/Cslogo.webp'),
];

const NAVY = rgb(15 / 255, 30 / 255, 74 / 255);
const PRIMARY_BLUE = rgb(0 / 255, 57 / 255, 168 / 255);
const LIGHT_BG = rgb(244 / 255, 247 / 255, 252 / 255);
const BORDER = rgb(203 / 255, 213 / 255, 232 / 255);
const TEXT_DARK = rgb(25 / 255, 27 / 255, 35 / 255);
const TEXT_MUTED = rgb(75 / 255, 85 / 255, 105 / 255);
const WHITE = rgb(1, 1, 1);

async function loadLogoPng(opacity = 1) {
  for (const p of LOGO_CANDIDATES) {
    try {
      const buf = await fs.readFile(p);
      let img = sharp(buf).resize(240, 240, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 0 } });
      if (opacity < 1) {
        img = img.ensureAlpha().composite([
          {
            input: Buffer.from([255, 255, 255, Math.round(opacity * 255)]),
            raw: { width: 1, height: 1, channels: 4 },
            tile: true,
            blend: 'dest-in',
          },
        ]);
      }
      return await img.png().toBuffer();
    } catch {
      /* try next */
    }
  }
  return null;
}

function formatInr(val) {
  const n = Number(val || 0);
  const abs = Math.abs(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${n < 0 ? '-' : ''}Rs. ${abs}`;
}

function formatDateDisplay(val) {
  if (!val) return '—';
  const d =
    typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val.trim())
      ? new Date(`${val.trim()}T00:00:00+05:30`)
      : new Date(val);
  if (Number.isNaN(d.getTime())) return String(val).slice(0, 10);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
}

export async function generateContraVoucherPdfBuffer(transfer) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Contra Voucher ${transfer.contra_voucher_number}`);
  const page = pdf.addPage([A4_WIDTH, A4_HEIGHT]);

  const fontRegular = await pdf.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold);

  const [logoBuf, watermarkBuf] = await Promise.all([loadLogoPng(1), loadLogoPng(0.08)]);
  const logoImg = logoBuf ? await pdf.embedPng(logoBuf) : null;
  const watermarkImg = watermarkBuf ? await pdf.embedPng(watermarkBuf) : null;

  // Watermark centered behind content
  if (watermarkImg) {
    page.drawImage(watermarkImg, {
      x: (A4_WIDTH - 240) / 2,
      y: (A4_HEIGHT - 240) / 2,
      width: 240,
      height: 240,
    });
  }

  const margin = 40;
  const contentW = A4_WIDTH - margin * 2;
  let y = A4_HEIGHT - 44;

  // Outer Frame
  page.drawRectangle({
    x: margin - 10,
    y: 44,
    width: contentW + 20,
    height: A4_HEIGHT - 84,
    borderColor: BORDER,
    borderWidth: 1,
  });

  // Letterhead Header
  page.drawRectangle({ x: margin - 10, y: y - 72, width: contentW + 20, height: 76, color: NAVY });
  if (logoImg) {
    page.drawRectangle({ x: margin, y: y - 60, width: 52, height: 52, color: WHITE, borderColor: BORDER, borderWidth: 0.5 });
    page.drawImage(logoImg, { x: margin + 3, y: y - 57, width: 46, height: 46 });
  }

  const headerX = logoImg ? margin + 64 : margin;
  const societyName = transfer.society_name || 'UNITY MUTUALLY AIDED THRIFT & CREDIT CO-OPERATIVE SOCIETY LTD.';
  page.drawText(societyName, { x: headerX, y: y - 22, size: 11, font: fontBold, color: WHITE });
  if (transfer.society_reg_no) {
    page.drawText(`Reg. No: ${transfer.society_reg_no}`, {
      x: headerX,
      y: y - 36,
      size: 8.5,
      font: fontRegular,
      color: rgb(181 / 255, 196 / 255, 255 / 255),
    });
  }
  const addr = [transfer.society_address, transfer.society_city, transfer.society_state, transfer.society_pincode]
    .filter(Boolean)
    .join(', ');
  if (addr) {
    page.drawText(addr.slice(0, 92), {
      x: headerX,
      y: y - 50,
      size: 8,
      font: fontRegular,
      color: rgb(220 / 255, 226 / 255, 255 / 255),
    });
  }
  page.drawText('www.unitycredit.in', {
    x: headerX,
    y: y - 63,
    size: 8,
    font: fontBold,
    color: rgb(209 / 255, 250 / 255, 229 / 255),
  });

  y -= 98;

  // Title Banner
  page.drawRectangle({ x: margin, y: y - 28, width: contentW, height: 28, color: LIGHT_BG, borderColor: BORDER, borderWidth: 0.8 });
  page.drawText('CONTRA VOUCHER (INTERNAL CASH & BANK TRANSFER)', {
    x: margin + 12,
    y: y - 18,
    size: 11,
    font: fontBold,
    color: NAVY,
  });
  const statusTxt = String(transfer.status || 'posted').toUpperCase();
  page.drawText(`STATUS: ${statusTxt}`, {
    x: A4_WIDTH - margin - 105,
    y: y - 18,
    size: 9.5,
    font: fontBold,
    color: statusTxt === 'REVERSED' ? rgb(186 / 255, 26 / 255, 26 / 255) : PRIMARY_BLUE,
  });

  y -= 48;

  // Voucher Metadata Grid
  const direction = transfer.transfer_type === 'wallet_to_bank' ? 'Wallet to Bank Transfer' : 'Bank to Wallet Transfer';
  const metaRows = [
    ['Contra Voucher No:', transfer.contra_voucher_number, 'Transaction Date:', formatDateDisplay(transfer.transaction_date)],
    ['Transfer Number:', transfer.transfer_number, 'Journal Voucher:', transfer.journal_voucher_number || '—'],
    ['Transfer Direction:', direction, 'Bank Reference:', transfer.bank_reference || '—'],
    ['Source Account:', `${transfer.source_code} - ${transfer.source_name}`, 'Destination Account:', `${transfer.destination_code} - ${transfer.destination_name}`],
  ];

  for (const [l1, v1, l2, v2] of metaRows) {
    page.drawText(l1, { x: margin, y, size: 9, font: fontBold, color: TEXT_MUTED });
    page.drawText(String(v1 || '—'), { x: margin + 105, y, size: 9.5, font: fontBold, color: TEXT_DARK });
    page.drawText(l2, { x: margin + 275, y, size: 9, font: fontBold, color: TEXT_MUTED });
    page.drawText(String(v2 || '—'), { x: margin + 375, y, size: 9.5, font: fontBold, color: TEXT_DARK });
    y -= 20;
  }

  y -= 10;

  // Accounting Entry Table
  const col1 = margin;
  const col2 = margin + 295;
  const col3 = margin + 405;
  const rowH = 26;

  page.drawRectangle({ x: margin, y: y - rowH, width: contentW, height: rowH, color: NAVY });
  page.drawText('Account Head / Particulars', { x: col1 + 10, y: y - 17, size: 9.5, font: fontBold, color: WHITE });
  page.drawText('Debit', { x: col2 + 30, y: y - 17, size: 9.5, font: fontBold, color: WHITE });
  page.drawText('Credit', { x: col3 + 30, y: y - 17, size: 9.5, font: fontBold, color: WHITE });
  y -= rowH;

  const amtStr = formatInr(transfer.amount);
  const zeroStr = formatInr(0);

  // Row 1: Debit Destination Account
  page.drawRectangle({ x: margin, y: y - rowH, width: contentW, height: rowH, borderColor: BORDER, borderWidth: 0.6 });
  page.drawText(`${transfer.destination_code} · ${transfer.destination_name} (Dr.)`, {
    x: col1 + 10,
    y: y - 17,
    size: 9.5,
    font: fontRegular,
    color: TEXT_DARK,
  });
  page.drawText(amtStr, { x: col2 + 12, y: y - 17, size: 9.5, font: fontBold, color: TEXT_DARK });
  page.drawText(zeroStr, { x: col3 + 12, y: y - 17, size: 9.5, font: fontRegular, color: TEXT_MUTED });
  y -= rowH;

  // Row 2: Credit Source Account
  page.drawRectangle({ x: margin, y: y - rowH, width: contentW, height: rowH, borderColor: BORDER, borderWidth: 0.6 });
  page.drawText(`${transfer.source_code} · ${transfer.source_name} (Cr.)`, {
    x: col1 + 10,
    y: y - 17,
    size: 9.5,
    font: fontRegular,
    color: TEXT_DARK,
  });
  page.drawText(zeroStr, { x: col2 + 12, y: y - 17, size: 9.5, font: fontRegular, color: TEXT_MUTED });
  page.drawText(amtStr, { x: col3 + 12, y: y - 17, size: 9.5, font: fontBold, color: TEXT_DARK });
  y -= rowH;

  // Total Row
  page.drawRectangle({ x: margin, y: y - rowH, width: contentW, height: rowH, color: LIGHT_BG, borderColor: BORDER, borderWidth: 0.8 });
  page.drawText('TOTAL', { x: col1 + 10, y: y - 17, size: 9.5, font: fontBold, color: NAVY });
  page.drawText(amtStr, { x: col2 + 12, y: y - 17, size: 9.5, font: fontBold, color: NAVY });
  page.drawText(amtStr, { x: col3 + 12, y: y - 17, size: 9.5, font: fontBold, color: NAVY });
  y -= 42;

  // Amount in Words & Narration
  page.drawText('Amount in Words:', { x: margin, y, size: 9, font: fontBold, color: TEXT_MUTED });
  page.drawText(amountInWords(transfer.amount), { x: margin + 95, y, size: 9.5, font: fontBold, color: NAVY });
  y -= 22;

  page.drawText('Narration / Remarks:', { x: margin, y, size: 9, font: fontBold, color: TEXT_MUTED });
  page.drawText(String(transfer.narration || `${direction} recorded via Unity Credit Wallet`).slice(0, 88), {
    x: margin + 105,
    y,
    size: 9.5,
    font: fontRegular,
    color: TEXT_DARK,
  });

  if (transfer.status === 'reversed') {
    y -= 24;
    page.drawText('Reversal Details:', { x: margin, y, size: 9, font: fontBold, color: rgb(186 / 255, 26 / 255, 26 / 255) });
    page.drawText(
      `Reversed (${transfer.reversal_voucher_number || 'JV'}): ${transfer.reversal_reason || 'Authorized reversal'}`,
      { x: margin + 105, y, size: 9, font: fontRegular, color: rgb(186 / 255, 26 / 255, 26 / 255) },
    );
  }

  // Signatory Section
  const sigY = 120;
  const sigW = (contentW - 40) / 3;
  const sigs = [
    ['Prepared By', transfer.created_by_name || 'Staff'],
    ['Verified By', 'Accountant'],
    ['Authorized Signatory', 'Unity Co-operative Society'],
  ];
  sigs.forEach(([label, sub], idx) => {
    const sx = margin + idx * (sigW + 20);
    page.drawLine({ start: { x: sx, y: sigY + 18 }, end: { x: sx + sigW, y: sigY + 18 }, thickness: 0.7, color: BORDER });
    page.drawText(label, { x: sx, y: sigY + 4, size: 8.5, font: fontBold, color: NAVY });
    page.drawText(sub, { x: sx, y: sigY - 8, size: 7.5, font: fontRegular, color: TEXT_MUTED });
  });

  // Footer
  page.drawText(`Generated on ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} · Official Contra Voucher`, {
    x: margin,
    y: 58,
    size: 7.5,
    font: fontRegular,
    color: TEXT_MUTED,
  });

  const bytes = await pdf.save();
  return Buffer.from(bytes);
}
