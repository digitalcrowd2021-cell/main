import { amountInWords, computeLoanMaturityDate, formatCurrency, formatDate, formatDateTime, formatLoanTenure, formatNumber, todayIstIso } from "@/lib/format";
import {
  LETTERHEAD_BASE_CSS,
  buildLetterheadHeader,
  getLetterheadPdfAssets,
  getLetterheadPdfFonts,
  getShareCertificateScriptFont,
  resolveSocietyMeta,
  type LetterheadSociety,
} from "@/lib/letterhead";

function esc(value: unknown): string {
  return String(value ?? "").replace(/[&<>"]/g, (c) =>
    c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : "&quot;",
  );
}

const BASE_CSS = LETTERHEAD_BASE_CSS;

function buildHtml(title: string, body: string, extraCss = "", autoPrint = false) {
  return `<!doctype html><html><head><meta charset="utf-8"/><title>${esc(title)}</title>
<style>* { -webkit-print-color-adjust: exact; print-color-adjust: exact; }${BASE_CSS}${extraCss}</style></head><body>${body}
${autoPrint ? "<script>window.onload=()=>window.print();</script>" : ""}</body></html>`;
}

function open(title: string, body: string, extraCss = "") {
  const html = buildHtml(title, body, extraCss, true);
  const w = window.open("", "_blank", "width=1024,height=768");
  if (w) {
    w.document.write(html);
    w.document.close();
    return;
  }
  // Popup-blocker / mobile WebView fallback using hidden iframe
  const iframe = document.createElement("iframe");
  iframe.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";
  iframe.setAttribute("aria-hidden", "true");
  document.body.appendChild(iframe);
  const doc = iframe.contentDocument;
  if (doc) {
    doc.open();
    doc.write(buildHtml(title, body, extraCss, false));
    doc.close();
    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => iframe.remove(), 2500);
    }, 300);
  } else {
    iframe.remove();
  }
}

/**
 * Renders any printable HTML body in an isolated off-screen iframe (plain hex CSS, zero Tailwind oklch)
 * and downloads a crisp multi-page A4 PDF via jsPDF + html2canvas.
 */
async function downloadHtmlAsPdf(filename: string, title: string, body: string, extraCss = "") {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas"), import("jspdf")]);

  const pdfCss = `
    html { background: #ffffff; margin: 0; padding: 0; }
    body { width: 794px; margin: 0; padding: 38px 42px; background: #ffffff; position: relative; }
    .watermark { position: absolute; inset: 0; z-index: 0; display: flex; align-items: center; justify-content: center; pointer-events: none; }
    .watermark ~ * { position: relative; z-index: 1; }
  `;

  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.left = "-10000px";
  iframe.style.top = "0";
  iframe.style.width = "794px";
  iframe.style.height = "1123px";
  iframe.style.border = "0";
  iframe.setAttribute("aria-hidden", "true");
  document.body.appendChild(iframe);

  try {
    const doc = iframe.contentDocument;
    if (!doc) throw new Error("Unable to initialize PDF renderer");
    doc.open();
    doc.write(buildHtml(title, body, `${pdfCss}${extraCss}`, false));
    doc.close();

    // Wait for fonts and embedded images (society logo + watermark) to finish loading.
    await new Promise<void>((resolve) => setTimeout(resolve, 120));
    const imgs = Array.from(doc.images);
    await Promise.all(
      imgs.map((img) =>
        img.complete
          ? Promise.resolve()
          : new Promise<void>((res) => {
              img.addEventListener("load", () => res(), { once: true });
              img.addEventListener("error", () => res(), { once: true });
            }),
      ),
    );

    const contentHeight = Math.max(doc.body.scrollHeight, doc.documentElement.scrollHeight);
    iframe.style.height = `${contentHeight}px`;

    const canvas = await html2canvas(doc.body, {
      scale: contentHeight > 6000 ? 1 : 2,
      useCORS: true,
      backgroundColor: "#ffffff",
      width: 794,
      windowWidth: 794,
      scrollX: 0,
      scrollY: 0,
      x: 0,
      y: 0,
    });

    const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
    const pageWidth = 210;
    const pageHeight = 297;
    const imgWidth = pageWidth;
    const imgHeight = (canvas.height * imgWidth) / canvas.width;
    const imgData = canvas.toDataURL("image/png");

    let heightLeft = imgHeight;
    let position = 0;

    pdf.addImage(imgData, "PNG", 0, position, imgWidth, imgHeight, undefined, "FAST");
    heightLeft -= pageHeight;

    while (heightLeft > 1.5) {
      position -= pageHeight;
      pdf.addPage();
      pdf.addImage(imgData, "PNG", 0, position, imgWidth, imgHeight, undefined, "FAST");
      heightLeft -= pageHeight;
    }

    const totalPages = pdf.getNumberOfPages();
    for (let p = 1; p <= totalPages; p++) {
      pdf.setPage(p);
      pdf.setFontSize(8);
      pdf.setTextColor(107, 116, 136);
      pdf.text(`Page ${p} of ${totalPages}`, pageWidth - 12, pageHeight - 5, { align: "right" });
    }

    const safeName = filename.replace(/[^a-zA-Z0-9._-]+/g, "-");
    pdf.save(safeName.endsWith(".pdf") ? safeName : `${safeName}.pdf`);
  } finally {
    document.body.removeChild(iframe);
  }
}

export type PrintSociety = LetterheadSociety;

function header(society: PrintSociety | null | undefined, docTitle: string, right?: string) {
  return buildLetterheadHeader(society, docTitle, right);
}

function footerBlock() {
  return `<footer><span>Computer generated document</span><span>Printed on ${esc(
    formatDate(new Date()),
  )}</span></footer>`;
}

function openStandalone(title: string, html: string) {
  const doc = `<!doctype html><html><head><meta charset="utf-8"/><title>${esc(title)}</title>${html}
<script>window.onload=()=>window.print();</script></body></html>`;
  const w = window.open("", "_blank", "width=1180,height=820");
  if (!w) return;
  w.document.write(doc);
  w.document.close();
}

const ONES = [
  "",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

/** Whole-number to Indian-system words (used for the share count on certificates). */
function countInWords(n: number): string {
  const value = Math.floor(Math.abs(Number(n) || 0));
  if (value === 0) return "Zero";
  const below1000 = (x: number): string => {
    if (x < 20) return ONES[x]!;
    if (x < 100) return `${TENS[Math.floor(x / 10)]}${x % 10 ? ` ${ONES[x % 10]}` : ""}`;
    return `${ONES[Math.floor(x / 100)]} Hundred${x % 100 ? ` ${below1000(x % 100)}` : ""}`;
  };
  const parts: string[] = [];
  const crore = Math.floor(value / 10000000);
  const lakh = Math.floor((value % 10000000) / 100000);
  const thousand = Math.floor((value % 100000) / 1000);
  const rest = value % 1000;
  if (crore) parts.push(`${below1000(crore)} Crore`);
  if (lakh) parts.push(`${below1000(lakh)} Lakh`);
  if (thousand) parts.push(`${below1000(thousand)} Thousand`);
  if (rest) parts.push(below1000(rest));
  return parts.join(" ");
}

/** Printable share certificate — UNITY society ornamental design (A4 landscape). */
export type PrintableShareCertificateItem = {
  cert: {
    certificate_number: string;
    issued_date: string;
    shares_count: number;
    shares_from: number;
    shares_to: number;
    face_value: number | string;
    total_value: number | string;
    status: string;
  };
  member: {
    member_number: string;
    full_name: string;
    guardian_name?: string | null;
    address?: string | null;
    city?: string | null;
  };
};

const A4_WIDTH_MM = 210;
const A4_HEIGHT_MM = 297;
const HALF_A4_HEIGHT_MM = 148.5;
const CERT_SIDE_MARGIN_MM = 5;
const CERT_VERT_MARGIN_MM = 6;
const CERT_NATURAL_W = 1536;
const CERT_NATURAL_H = 1038;

/**
 * Dynamically compute exact Half-A4 certificate dimensions and centered coordinates
 * preserving natural aspect ratio with equal left/right margins (minimum 5 mm).
 */
export function computeHalfA4CertificateLayout(natW = CERT_NATURAL_W, natH = CERT_NATURAL_H) {
  const maxW = A4_WIDTH_MM - CERT_SIDE_MARGIN_MM * 2; // 200 mm
  const maxH = HALF_A4_HEIGHT_MM - CERT_VERT_MARGIN_MM * 2; // 136.5 mm
  const scale = Math.min(maxW / natW, maxH / natH);
  const certW = Number((natW * scale).toFixed(3));
  const certH = Number((natH * scale).toFixed(3));
  const x = Number(((A4_WIDTH_MM - certW) / 2).toFixed(3));
  const yUpper = Number(((HALF_A4_HEIGHT_MM - certH) / 2).toFixed(3));
  const yLower = Number((HALF_A4_HEIGHT_MM + (HALF_A4_HEIGHT_MM - certH) / 2).toFixed(3));
  return { certW, certH, x, yUpper, yLower, halfH: HALF_A4_HEIGHT_MM };
}

function resolveAutoScriptFontSizePt(text: string, basePt: number, minPt: number, softLimitChars: number, stepPerChar: number): number {
  const len = String(text || "").trim().length;
  if (len <= softLimitChars) return basePt;
  return Number(Math.max(minPt, basePt - (len - softLimitChars) * stepPerChar).toFixed(2));
}

function formatIstDmyParts(value: string | Date | null | undefined): { dd: string; mm: string; yyyy: string } {
  if (!value) return { dd: "", mm: "", yyyy: "" };
  const d =
    typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())
      ? new Date(`${value.trim()}T00:00:00+05:30`)
      : typeof value === "string"
        ? new Date(value)
        : value;
  if (Number.isNaN(d.getTime())) return { dd: "", mm: "", yyyy: "" };
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).formatToParts(d);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return { dd: map["day"] ?? "", mm: map["month"] ?? "", yyyy: map["year"] ?? "" };
}

function buildShareCertificateSlotHtml(item: PrintableShareCertificateItem, bg: string, certW: number, certH: number): string {
  const { cert, member } = item;
  const { dd, mm, yyyy } = formatIstDmyParts(cert.issued_date);
  const faceValue = Number(cert.face_value);
  const faceValueStr = Number.isFinite(faceValue)
    ? (Number.isInteger(faceValue) ? `${faceValue}/-` : `${faceValue.toFixed(2)}/-`)
    : "";
  const totalValue = Number(cert.total_value);
  const totalValueStr = Number.isFinite(totalValue)
    ? (Number.isInteger(totalValue) ? `${formatNumber(totalValue)}/-` : `${formatCurrency(totalValue).replace(/^₹\s*/, "")}/-`)
    : "";

  const memberName = String(member.full_name ?? "");
  const guardianName = String(member.guardian_name ?? "");
  const nameSizePt = resolveAutoScriptFontSizePt(memberName, 22, 13, 22, 0.45);
  const fatherSizePt = resolveAutoScriptFontSizePt(guardianName, 17, 11, 26, 0.35);

  return `<div class="cert-frame" style="width:${certW}mm;height:${certH}mm;">
    <img class="bg" src="${esc(bg)}" alt="Share certificate" />
    <div class="v" style="left:23.4%; top:48.0%">${esc(cert.certificate_number)}</div>
    <div class="v" style="left:68.3%; top:48.0%">${esc(dd)}</div>
    <div class="v" style="left:72.5%; top:48.0%">${esc(mm)}</div>
    <div class="v" style="left:77.8%; top:48.0%">${esc(yyyy)}</div>
    <div class="v name" style="left:45.0%; top:52.4%; font-size:${nameSizePt}pt;">${esc(memberName)}</div>
    <div class="v father" style="left:42.4%; top:56.6%; font-size:${fatherSizePt}pt;">${esc(guardianName)}</div>
    <div class="v" style="left:32.3%; top:64.4%">${esc(cert.shares_count)}</div>
    <div class="v sm" style="left:55.4%; top:64.4%">${esc(countInWords(cert.shares_count))} Only</div>
    <div class="v equity" style="left:28.0%; top:68.1%">${esc(faceValueStr)}</div>
    <div class="v sm" style="left:21.0%; top:71.7%">${esc(cert.shares_from)} &nbsp;to&nbsp; ${esc(cert.shares_to)}</div>
    <div class="v total" style="left:15.8%; top:83.5%">${esc(totalValueStr)}</div>
</div>`;
}

export function buildBulkShareCertificatesHtml(items: PrintableShareCertificateItem[]): string {
  const origin = window.location.origin;
  const bg = `${origin}/share-certificate1.jpg`;
  const scriptFontUrl = `${origin}/fonts/ITCEDSCR.TTF`;
  const { certW, certH } = computeHalfA4CertificateLayout();

  const css = `<style>
  @font-face {
    font-family: 'Edwardian Script ITC';
    src: url('${esc(scriptFontUrl)}') format('truetype');
    font-weight: 400;
    font-style: normal;
    font-display: block;
  }
  @page { size: A4 portrait; margin: 0; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  html, body { margin:0; padding:0; background:#fff; width:210mm; }
  .a4-page { position:relative; width:210mm; height:297mm; overflow:hidden; page-break-after:always; background:#fff; }
  .a4-page:last-child { page-break-after:auto; }
  .half-slot { position:relative; width:210mm; height:148.5mm; display:flex; align-items:center; justify-content:center; overflow:hidden; }
  .cut-line { position:absolute; left:5mm; right:5mm; top:148.5mm; border-top:1px dashed #94a3b8; pointer-events:none; z-index:20; }
  .cut-line::after { content:"✂ Cut along guideline (148.5 mm)"; position:absolute; right:2mm; top:-7px; background:#fff; padding:0 4px; font:600 7.5px/1 sans-serif; color:#64748b; }
  .cert-frame { position:relative; overflow:hidden; font-family: "Times New Roman", Georgia, serif; color:#0f2350; }
  .cert-frame img.bg { position:absolute; inset:0; width:100%; height:100%; display:block; object-fit:fill; }
  .v { position:absolute; transform:translate(-50%,-100%); white-space:nowrap; font-weight:700; font-size:9.5px; letter-spacing:.01em; line-height:1; text-align:center; }
  .v.sm { font-size:8.8px; font-weight:600; }
  .v.name {
    font-family: 'Edwardian Script ITC', cursive;
    font-weight: 400;
    font-style: normal;
    color: #800000;
    text-align: center;
    letter-spacing: 0;
  }
  .v.father {
    font-family: 'Edwardian Script ITC', cursive;
    font-weight: 400;
    font-style: normal;
    color: #14532D;
    text-align: center;
    letter-spacing: 0;
  }
  .v.equity { font-weight:700; color:#0f2350; font-size:9.5px; }
  .v.total { font-family: "Times New Roman", Georgia, serif; font-weight:700; color:#ffd700; font-size:11px; letter-spacing:.03em; }
</style></head><body>`;

  const pages: string[] = [];
  for (let i = 0; i < items.length; i += 2) {
    const topItem = items[i]!;
    const bottomItem = items[i + 1] ?? null;
    pages.push(`<div class="a4-page">
  <div class="half-slot">${buildShareCertificateSlotHtml(topItem, bg, certW, certH)}</div>
  <div class="cut-line"></div>
  <div class="half-slot">${bottomItem ? buildShareCertificateSlotHtml(bottomItem, bg, certW, certH) : ""}</div>
</div>`);
  }

  return `${css}${pages.join("\n")}`;
}

export function printBulkShareCertificates(items: PrintableShareCertificateItem[], title = "Share Certificates") {
  if (items.length === 0) return;
  openStandalone(title, buildBulkShareCertificatesHtml(items));
}

export async function downloadBulkShareCertificatesPdf(items: PrintableShareCertificateItem[], filename = "share-certificates.pdf") {
  if (items.length === 0) return;
  const [{ jsPDF }, fonts, scriptFontBase64] = await Promise.all([
    import("jspdf"),
    getLetterheadPdfFonts(),
    getShareCertificateScriptFont(),
  ]);
  const bgUrl = `${window.location.origin}/share-certificate1.jpg`;
  const resp = await fetch(bgUrl);
  const blob = await resp.blob();
  const { bgDataUrl, natW, natH } = await new Promise<{ bgDataUrl: string; natW: number; natH: number }>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      const probe = new Image();
      probe.onload = () => resolve({ bgDataUrl: dataUrl, natW: probe.naturalWidth || CERT_NATURAL_W, natH: probe.naturalHeight || CERT_NATURAL_H });
      probe.onerror = () => resolve({ bgDataUrl: dataUrl, natW: CERT_NATURAL_W, natH: CERT_NATURAL_H });
      probe.src = dataUrl;
    };
    reader.onerror = () => reject(new Error("Failed to read share certificate template"));
    reader.readAsDataURL(blob);
  });

  const { certW, certH, x, yUpper, yLower, halfH } = computeHalfA4CertificateLayout(natW, natH);

  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
  const fontFamily = fonts ? "UnitySans" : "helvetica";
  if (fonts) {
    pdf.addFileToVFS("UnitySans-Regular.ttf", fonts.regularBase64);
    pdf.addFont("UnitySans-Regular.ttf", "UnitySans", "normal");
    pdf.addFileToVFS("UnitySans-Bold.ttf", fonts.boldBase64);
    pdf.addFont("UnitySans-Bold.ttf", "UnitySans", "bold");
  }

  // Embed Edwardian Script ITC Regular (400) directly — never silently substitute
  pdf.addFileToVFS("ITCEDSCR.TTF", scriptFontBase64);
  pdf.addFont("ITCEDSCR.TTF", "EdwardianScriptITC", "normal");

  const fitScriptFontSize = (text: string, initialPt: number, minPt: number, maxTextWidthMm: number): number => {
    let size = initialPt;
    pdf.setFont("EdwardianScriptITC", "normal");
    pdf.setFontSize(size);
    while (size > minPt && pdf.getTextWidth(text) > maxTextWidthMm) {
      size = Number((size - 0.5).toFixed(2));
      pdf.setFontSize(size);
    }
    return size;
  };

  const drawSlot = (item: PrintableShareCertificateItem, y0: number) => {
    pdf.addImage(bgDataUrl, "JPEG", x, y0, certW, certH, "share_cert_bg", "FAST");

    const { cert, member } = item;
    const { dd, mm, yyyy } = formatIstDmyParts(cert.issued_date);
    const faceValue = Number(cert.face_value);
    const faceValueStr = Number.isFinite(faceValue)
      ? (Number.isInteger(faceValue) ? `${faceValue}/-` : `${faceValue.toFixed(2)}/-`)
      : "";
    const totalValue = Number(cert.total_value);
    const totalValueStr = Number.isFinite(totalValue)
      ? (Number.isInteger(totalValue) ? `${formatNumber(totalValue)}/-` : `${formatCurrency(totalValue).replace(/^₹\s*/, "")}/-`)
      : "";

    const px = (pct: number) => x + (pct / 100) * certW;
    const py = (pct: number) => y0 + (pct / 100) * certH;

    pdf.setFont(fontFamily, "bold");
    pdf.setFontSize(7.5);
    pdf.setTextColor(15, 35, 80);
    pdf.text(String(cert.certificate_number), px(23.4), py(47.4), { align: "center" });
    pdf.text(dd, px(68.3), py(47.4), { align: "center" });
    pdf.text(mm, px(72.5), py(47.4), { align: "center" });
    pdf.text(yyyy, px(77.8), py(47.4), { align: "center" });

    // Member Name: Edwardian Script ITC Regular 400, Dark Maroon (#800000), Centered
    const memberName = String(member.full_name || "");
    const memberFontPt = fitScriptFontSize(memberName, 22, 12, certW * 0.56);
    pdf.setFont("EdwardianScriptITC", "normal");
    pdf.setFontSize(memberFontPt);
    pdf.setTextColor(128, 0, 0);
    pdf.text(memberName, px(45.0), py(51.8), { align: "center" });

    // Father / Husband Name: Edwardian Script ITC Regular 400, Dark Green (#14532D), Centered
    const guardianName = String(member.guardian_name || "");
    const guardianFontPt = fitScriptFontSize(guardianName, 17, 10, certW * 0.56);
    pdf.setFont("EdwardianScriptITC", "normal");
    pdf.setFontSize(guardianFontPt);
    pdf.setTextColor(20, 83, 45);
    pdf.text(guardianName, px(42.4), py(56.0), { align: "center" });

    pdf.setFont(fontFamily, "bold");
    pdf.setFontSize(7.5);
    pdf.setTextColor(15, 35, 80);
    pdf.text(String(cert.shares_count), px(32.3), py(63.8), { align: "center" });
    pdf.text(`${countInWords(cert.shares_count)} Only`, px(55.4), py(63.8), { align: "center" });
    pdf.text(faceValueStr, px(28.0), py(67.5), { align: "center" });
    pdf.text(`${cert.shares_from} to ${cert.shares_to}`, px(21.0), py(71.1), { align: "center" });

    pdf.setFontSize(8.5);
    pdf.setTextColor(255, 215, 0);
    pdf.text(totalValueStr, px(15.8), py(82.9), { align: "center" });
  };

  for (let i = 0; i < items.length; i += 2) {
    if (i > 0) pdf.addPage();
    drawSlot(items[i]!, yUpper);

    // Light cutting guideline at exact 148.5 mm
    pdf.setDrawColor(148, 163, 184);
    pdf.setLineWidth(0.25);
    pdf.setLineDashPattern([2, 2], 0);
    pdf.line(CERT_SIDE_MARGIN_MM, halfH, A4_WIDTH_MM - CERT_SIDE_MARGIN_MM, halfH);
    pdf.setLineDashPattern([], 0);

    if (items[i + 1]) {
      drawSlot(items[i + 1]!, yLower);
    }
  }

  pdf.save(filename);
}

export function printShareCertificate(
  _society: PrintSociety | null | undefined,
  cert: PrintableShareCertificateItem["cert"],
  member: PrintableShareCertificateItem["member"],
) {
  printBulkShareCertificates([{ cert, member }], `Share Certificate ${cert.certificate_number}`);
}

/** Printable savings passbook / statement. */
export function printSavingsStatement(
  society: PrintSociety | null | undefined,
  account: { account_number: string; interest_rate: number | string; opened_date: string; status: string },
  member: { member_number: string; full_name: string; mobile?: string | null; address?: string | null },
  period: { label: string; from: string; to: string },
  summary: { opening: number; credits: number; debits: number; closing: number },
  rows: Array<{
    txn_date: string;
    txn_type: string;
    receipt_number: string;
    txn_number: string;
    narration: string | null;
    amount: number | string;
    balance_after: number | string;
  }>,
) {
  const isCredit = (t: string) =>
    ["deposit", "interest", "transfer_in", "reversal_credit", "adjustment_credit", "principal_correction_credit"].includes(t);
  const body = `
${header(society, "Savings Passbook / Statement", `${period.label} · ${formatDate(period.from)} – ${formatDate(period.to)}`)}
<div class="grid">
  <div class="field"><b>Member</b><span>${esc(member.full_name)} (${esc(member.member_number)})</span></div>
  <div class="field"><b>Account No.</b><span>${esc(account.account_number)}</span></div>
  <div class="field"><b>Mobile</b><span>${esc(member.mobile ?? "—")}</span></div>
  <div class="field"><b>Interest rate</b><span>${esc(account.interest_rate)}% p.a.</span></div>
  <div class="field"><b>Opened on</b><span>${esc(formatDate(account.opened_date))}</span></div>
  <div class="field"><b>Status</b><span>${esc(account.status)}</span></div>
</div>
<div class="cards">
  <div class="card"><span>Opening</span><strong>${esc(formatCurrency(summary.opening))}</strong></div>
  <div class="card"><span>Total credits</span><strong>${esc(formatCurrency(summary.credits))}</strong></div>
  <div class="card"><span>Total debits</span><strong>${esc(formatCurrency(summary.debits))}</strong></div>
  <div class="card"><span>Closing balance</span><strong>${esc(formatCurrency(summary.closing))}</strong></div>
</div>
<table>
  <thead><tr><th>Date</th><th>Receipt</th><th>Particulars</th><th class="num">Withdrawal</th><th class="num">Deposit</th><th class="num">Balance</th></tr></thead>
  <tbody>${rows
    .map(
      (r) => `<tr>
      <td>${esc(formatDate(r.txn_date))}</td>
      <td>${esc(r.receipt_number || r.txn_number)}</td>
      <td>${esc(r.narration ?? r.txn_type.replace("_", " "))}</td>
      <td class="num">${isCredit(r.txn_type) ? "" : esc(formatCurrency(r.amount))}</td>
      <td class="num">${isCredit(r.txn_type) ? esc(formatCurrency(r.amount)) : ""}</td>
      <td class="num">${esc(formatCurrency(r.balance_after))}</td></tr>`,
    )
    .join("")}</tbody>
  <tfoot><tr><td colspan="3">Totals</td><td class="num">${esc(formatCurrency(summary.debits))}</td><td class="num">${esc(
    formatCurrency(summary.credits),
  )}</td><td class="num">${esc(formatCurrency(summary.closing))}</td></tr></tfoot>
</table>
<div class="signs"><div>Cashier</div><div>Accountant</div><div>Secretary</div></div>
${footerBlock()}`;
  open(`Statement ${account.account_number}`, body);
}

function buildLoanScheduleBody(
  society: PrintSociety | null | undefined,
  application: {
    application_number: string;
    status: string;
    requested_amount: number | string;
    approved_amount: number | string | null;
    disbursed_amount?: number | string | null;
    remaining_disbursement_amount?: number | string | null;
    interest_rate: number | string;
    interest_method: string;
    tenure_months: number;
    tenure_days?: number;
    maturity_date?: string | null;
    disbursed_date?: string | null;
    applied_date: string;
    repayment_frequency?: string;
    interest_period?: string;
    day_count_convention?: string;
    purpose?: string | null;
  },
  member: { member_number: string; full_name: string; mobile?: string | null; address?: string | null },
  product: { code: string; name: string } | null,
  guarantors: Array<{ full_name: string; relationship: string | null; mobile: string | null }>,
  schedule: Array<{
    installment_no: number;
    due_date: string;
    opening_principal?: number | string;
    principal: number | string;
    interest: number | string;
    total_due: number | string;
    paid_amount?: number | string;
    outstanding: number | string;
    status?: string;
  }>,
  disbursements: Array<{
    disbursement_number: string;
    txn_date: string;
    amount: number | string;
    gross_amount?: number | string;
    upfront_interest_amount?: number | string;
    net_disbursement_amount?: number | string;
    payment_mode: string;
    status: string;
    reference_no?: string | null;
    remarks?: string | null;
  }> = [],
  options: {
    showPrincipal?: boolean;
    showInterest?: boolean;
    bannerText?: string;
    isCalculator?: boolean;
    isProvisional?: boolean;
    upfrontInterest?: number;
    applicableCharges?: number;
    netDisbursement?: number;
    proposedDisbursementDate?: string;
  } = {},
) {
  const showPrincipal = options.showPrincipal ?? true;
  const showInterest = options.showInterest ?? true;
  const isCalculator = Boolean(options.isCalculator);
  const isProvisional = Boolean(options.isProvisional);
  const resolvedBanner =
    options.bannerText ||
    (isCalculator
      ? "Estimated Instalment Schedule – For Illustration Only"
      : isProvisional
        ? "Provisional Instalment Schedule – Loan Not Yet Disbursed"
        : "");
  const totals = schedule.reduce(
    (a, r) => ({
      p: a.p + Number(r.principal),
      i: a.i + Number(r.interest),
      t: a.t + Number(r.total_due),
      paid: a.paid + Number(r.paid_amount ?? 0),
    }),
    { p: 0, i: 0, t: 0, paid: 0 },
  );
  const totalOutstanding = Math.max(0, totals.t - totals.paid);
  const todayStr = todayIstIso();
  const overdueCount = schedule.filter(
    (r) => r.status !== "paid" && String(r.due_date).slice(0, 10) < todayStr && Number(r.total_due) > Number(r.paid_amount ?? 0),
  ).length;
  const requestedAmt = Number(application.requested_amount ?? 0);
  const approvedAmt = application.approved_amount != null ? Number(application.approved_amount) : null;
  const disbursedAmt =
    disbursements.length > 0
      ? disbursements.reduce((sum, d) => (d.status === "completed" ? sum + Number(d.amount) : sum), 0)
      : Number(application.disbursed_amount ?? 0);
  const remainingAmt =
    approvedAmt != null
      ? Number(application.remaining_disbursement_amount ?? Math.max(0, approvedAmt - disbursedAmt))
      : null;
  const upfrontInt = Number(options.upfrontInterest ?? 0);
  const applicableCharges = Number(options.applicableCharges ?? 0);
  const netDisbAmt = options.netDisbursement != null ? Number(options.netDisbursement) : Math.max(0, (approvedAmt ?? requestedAmt) - upfrontInt - applicableCharges);
  const proposedDate = options.proposedDisbursementDate || application.disbursed_date || application.applied_date;

  return `
${header(
  society,
  isCalculator ? "Estimated EMI & Instalment Schedule" : "Loan Statement & Repayment Schedule",
  isCalculator ? `Illustration Only · Generated ${formatDate(todayStr)}` : `Application ${application.application_number}`,
)}
${resolvedBanner ? `<div style="margin:6px 0 10px;padding:7px 11px;border:1px solid #d97706;background:#fffbeb;color:#92400e;border-radius:6px;font-size:12px;font-weight:700;text-align:center;">${esc(resolvedBanner)}</div>` : ""}
${
  isCalculator || isProvisional
    ? `<div class="cards">
  <div class="card"><span>Loan / Sanctioned Amount</span><strong>${esc(formatCurrency(approvedAmt ?? requestedAmt))}</strong></div>
  <div class="card"><span>Upfront Interest Deduction</span><strong>${esc(formatCurrency(upfrontInt))}</strong></div>
  <div class="card" style="border-left:4px solid #059669;"><span>Net Disbursement</span><strong>${esc(formatCurrency(netDisbAmt))}</strong></div>
  <div class="card"><span>Total Repayment</span><strong>${esc(formatCurrency(totals.t))}</strong></div>
</div>`
    : `<div class="cards">
  <div class="card"><span>Requested Loan</span><strong>${esc(formatCurrency(requestedAmt))}</strong></div>
  <div class="card"><span>Approved Loan</span><strong>${esc(approvedAmt != null ? formatCurrency(approvedAmt) : "Pending")}</strong></div>
  <div class="card" style="border-left:4px solid #059669;"><span>Disbursed Loan (Actual)</span><strong>${esc(formatCurrency(disbursedAmt))}</strong></div>
  <div class="card"><span>Remaining Disbursement</span><strong>${esc(remainingAmt != null ? formatCurrency(remainingAmt) : "—")}</strong></div>
</div>`
}
<div class="grid">
  <div class="field"><b>Borrower</b><span>${esc(isCalculator ? "Illustration / Pre-Application" : `${member.full_name} (${member.member_number})`)}</span></div>
  <div class="field"><b>Product</b><span>${esc(product ? `${product.code} — ${product.name}` : "—")}</span></div>
  ${showInterest ? `<div class="field"><b>Interest</b><span>${esc(application.interest_rate)}% (${esc(application.interest_period ?? "annual")} · ${esc(application.interest_method)} · ${esc((application.day_count_convention ?? "actual_365").replace("_", "/").toUpperCase())})</span></div>` : `<div class="field"><b>Total Repayment</b><span>${esc(formatCurrency(totals.t))}</span></div>`}
  <div class="field"><b>Tenure & Frequency</b><span>${esc(formatLoanTenure(application.tenure_months, application.tenure_days))} · ${esc((application.repayment_frequency ?? "monthly").toUpperCase())}</span></div>
  <div class="field"><b>${isCalculator || isProvisional ? "Proposed Disbursement" : "Disbursed Date"}</b><span>${esc(formatDate(proposedDate))}</span></div>
  <div class="field"><b>Maturity Date</b><span>${esc(formatDate(application.maturity_date || computeLoanMaturityDate(proposedDate, application.tenure_months, application.tenure_days)))}</span></div>
  ${applicableCharges > 0 ? `<div class="field"><b>Applicable Charges</b><span>${esc(formatCurrency(applicableCharges))}</span></div>` : `<div class="field"><b>Total Paid / Outstanding</b><span>${esc(formatCurrency(totals.paid))} / ${esc(formatCurrency(totalOutstanding))}</span></div>`}
  <div class="field"><b>${isCalculator || isProvisional ? "Instalments" : "Overdue Installments"}</b><span>${isCalculator || isProvisional ? schedule.length : overdueCount}</span></div>
  <div class="field" style="grid-column:span 2"><b>Total Repayment in Words</b><span>${esc(amountInWords(totals.t))}</span></div>
  <div class="field"><b>Generated Date</b><span>${esc(formatDate(todayStr))}</span></div>
  <div class="field"><b>Status</b><span>${esc(isCalculator ? "ESTIMATED (NOT DISBURSED)" : isProvisional ? "PROVISIONAL (NOT DISBURSED)" : application.status.replace(/_/g, " ").toUpperCase())}</span></div>
  <div class="field"><b>Purpose</b><span>${esc(application.purpose ?? "—")}</span></div>
</div>
${
  disbursements.length > 0
    ? `<h3>Disbursement transactions</h3><table><thead><tr><th>Disbursement No.</th><th>Date</th><th>Mode</th><th>Status</th><th>Reference</th><th class="num">Gross</th><th class="num">Upfront Int.</th><th class="num">Net Paid</th></tr></thead><tbody>${disbursements
        .map(
          (d) => {
            const g = Number(d.gross_amount || d.amount || 0);
            const u = Number(d.upfront_interest_amount ?? 0);
            const n = u > 0 ? Number(d.net_disbursement_amount ?? (g - u)) : g;
            return `<tr><td>${esc(d.disbursement_number)}</td><td>${esc(formatDate(d.txn_date))}</td><td style="text-transform:capitalize">${esc(d.payment_mode)}</td><td style="text-transform:capitalize">${esc(d.status)}</td><td>${esc(d.reference_no || d.remarks || "—")}</td><td class="num">${esc(formatCurrency(g))}</td><td class="num">${esc(formatCurrency(u))}</td><td class="num">${esc(formatCurrency(n))}</td></tr>`;
          },
        )
        .join("")}</tbody><tfoot><tr><td colspan="7">Total Disbursed (Completed only)</td><td class="num">${esc(formatCurrency(disbursedAmt))}</td></tr></tfoot></table>`
    : ""
}
${
  guarantors.length > 0
    ? `<h3>Guarantors</h3><table><thead><tr><th>Name</th><th>Relationship</th><th>Mobile</th></tr></thead><tbody>${guarantors
        .map(
          (g) =>
            `<tr><td>${esc(g.full_name)}</td><td>${esc(g.relationship ?? "—")}</td><td>${esc(g.mobile ?? "—")}</td></tr>`,
        )
        .join("")}</tbody></table>`
    : ""
}
<h3>Instalment schedule</h3>
<table>
  <thead><tr><th>EMI No.</th><th>EMI Date</th><th class="num">Opening Balance</th><th class="num">Principal</th>${showInterest ? '<th class="num">Interest</th>' : ""}<th class="num">EMI Amount</th><th class="num">Paid Amount</th><th class="num">Closing Balance</th><th>Status</th></tr></thead>
  <tbody>${schedule
    .map(
      (r) => {
        const opening = r.opening_principal != null ? Number(r.opening_principal) : Number(r.outstanding) + Number(r.principal);
        const paid = Number(r.paid_amount ?? 0);
        const totalDue = Number(r.total_due ?? 0);
        const rowStatus =
          r.status === "paid" || (totalDue > 0 && paid >= totalDue - 0.01)
            ? "Paid"
            : String(r.due_date ?? "").slice(0, 10) < todayStr && paid < totalDue - 0.01
              ? "Overdue"
              : paid > 0
                ? "Partial"
                : "Upcoming";
        return `<tr><td>${r.installment_no}</td><td>${esc(formatDate(r.due_date))}</td>
      <td class="num">${esc(formatCurrency(opening))}</td>
      <td class="num">${esc(formatCurrency(r.principal))}</td>
      ${showInterest ? `<td class="num">${esc(formatCurrency(r.interest))}</td>` : ""}
      <td class="num">${esc(formatCurrency(r.total_due))}</td>
      <td class="num">${esc(formatCurrency(r.paid_amount ?? 0))}</td>
      <td class="num">${esc(formatCurrency(r.outstanding))}</td>
      <td>${esc(rowStatus)}</td></tr>`;
      },
    )
    .join("")}</tbody>
  <tfoot><tr><td colspan="3">Totals</td><td class="num">${esc(formatCurrency(totals.p))}</td>${showInterest ? `<td class="num">${esc(formatCurrency(totals.i))}</td>` : ""}<td class="num">${esc(formatCurrency(totals.t))}</td><td class="num">${esc(formatCurrency(totals.paid))}</td><td class="num">${esc(formatCurrency(totalOutstanding))}</td><td></td></tr></tfoot>
</table>
<div class="signs"><div>Borrower</div><div>Guarantor</div><div>Secretary</div></div>
${footerBlock()}`;
}

/** Printable loan sanction & disbursement statement with full instalment schedule. */
export function printLoanSchedule(
  society: PrintSociety | null | undefined,
  application: Parameters<typeof buildLoanScheduleBody>[1],
  member: Parameters<typeof buildLoanScheduleBody>[2],
  product: Parameters<typeof buildLoanScheduleBody>[3],
  guarantors: Parameters<typeof buildLoanScheduleBody>[4],
  schedule: Parameters<typeof buildLoanScheduleBody>[5],
  disbursements: Parameters<typeof buildLoanScheduleBody>[6] = [],
  options: Parameters<typeof buildLoanScheduleBody>[7] = {},
) {
  const body = buildLoanScheduleBody(society, application, member, product, guarantors, schedule, disbursements, options);
  open(options?.isCalculator ? "Estimated EMI Schedule" : `Loan ${application.application_number}`, body);
}

/** Direct A4 PDF download for loan statement & instalment schedule using jsPDF + UnitySans TTF. */
export async function downloadLoanSchedulePdf(
  society: PrintSociety | null | undefined,
  application: Parameters<typeof buildLoanScheduleBody>[1],
  member: Parameters<typeof buildLoanScheduleBody>[2],
  product: Parameters<typeof buildLoanScheduleBody>[3],
  _guarantors: Parameters<typeof buildLoanScheduleBody>[4],
  schedule: Parameters<typeof buildLoanScheduleBody>[5],
  disbursements: Parameters<typeof buildLoanScheduleBody>[6] = [],
  options: Parameters<typeof buildLoanScheduleBody>[7] = {},
) {
  const [{ jsPDF }, assets, fonts] = await Promise.all([
    import("jspdf"),
    getLetterheadPdfAssets(),
    getLetterheadPdfFonts(),
  ]);
  const s = resolveSocietyMeta(society);
  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
  const fontFamily = fonts ? "UnitySans" : "helvetica";
  if (fonts) {
    pdf.addFileToVFS("UnitySans-Regular.ttf", fonts.regularBase64);
    pdf.addFont("UnitySans-Regular.ttf", "UnitySans", "normal");
    pdf.addFileToVFS("UnitySans-Bold.ttf", fonts.boldBase64);
    pdf.addFont("UnitySans-Bold.ttf", "UnitySans", "bold");
  }

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 12;
  const usableW = pageWidth - margin * 2;
  const todayIso = todayIstIso();
  const deriveRowStatus = (r: { status?: string; due_date: string; total_due: number | string; paid_amount?: number | string }) => {
    const paid = Number(r.paid_amount ?? 0);
    const totalDue = Number(r.total_due ?? 0);
    if (r.status === "paid" || (totalDue > 0 && paid >= totalDue - 0.01)) return "Paid";
    if (String(r.due_date ?? "").slice(0, 10) < todayIso && paid < totalDue - 0.01) return "Overdue";
    if (paid > 0) return "Partial";
    return "Upcoming";
  };

  const totals = schedule.reduce(
    (a, r) => ({
      p: a.p + Number(r.principal),
      i: a.i + Number(r.interest),
      t: a.t + Number(r.total_due),
      paid: a.paid + Number(r.paid_amount ?? 0),
    }),
    { p: 0, i: 0, t: 0, paid: 0 },
  );
  const totalOutstanding = Math.max(0, totals.t - totals.paid);
  const disbursedAmt =
    disbursements.length > 0
      ? disbursements.reduce((sum, d) => (d.status === "completed" ? sum + Number(d.amount) : sum), 0)
      : Number(application.disbursed_amount ?? 0);
  const disbDate = application.disbursed_date || disbursements[0]?.txn_date || application.applied_date;
  const firstDue = schedule[0]?.due_date || null;
  const matDate =
    application.maturity_date ||
    computeLoanMaturityDate(disbDate, application.tenure_months, application.tenure_days);

  const showInterest = options.showInterest ?? true;
  const cols: Array<{ header: string; width: number; right?: boolean }> = showInterest
    ? [
        { header: "EMI No.", width: 11 },
        { header: "EMI Date", width: 22 },
        { header: "Opening", width: 24, right: true },
        { header: "Principal", width: 22, right: true },
        { header: "Interest", width: 20, right: true },
        { header: "EMI Amt", width: 22, right: true },
        { header: "Paid", width: 20, right: true },
        { header: "Closing", width: 25, right: true },
        { header: "Status", width: usableW - (11 + 22 + 24 + 22 + 20 + 22 + 20 + 25) },
      ]
    : [
        { header: "EMI No.", width: 12 },
        { header: "EMI Date", width: 24 },
        { header: "Opening", width: 27, right: true },
        { header: "Principal", width: 25, right: true },
        { header: "EMI Amt", width: 25, right: true },
        { header: "Paid", width: 23, right: true },
        { header: "Closing", width: 28, right: true },
        { header: "Status", width: usableW - (12 + 24 + 27 + 25 + 25 + 23 + 28) },
      ];

  const drawPageChrome = (isFirst: boolean) => {
    pdf.setFillColor(44, 58, 99);
    pdf.rect(0, 0, pageWidth, 3, "F");
    pdf.setDrawColor(226, 232, 240);
    pdf.setLineWidth(0.25);
    pdf.rect(6, 6, pageWidth - 12, pageHeight - 12, "S");
    if (assets?.watermarkDataUrl) {
      const wmSize = 95;
      pdf.addImage(assets.watermarkDataUrl, "JPEG", (pageWidth - wmSize) / 2, (pageHeight - wmSize) / 2, wmSize, wmSize, "unity_wm", "FAST");
    }

    let y = isFirst ? 11 : 9.5;
    if (assets?.logoDataUrl) {
      const sz = isFirst ? 12 : 8.5;
      pdf.addImage(assets.logoDataUrl, "JPEG", margin, y, sz, sz, "unity_logo", "FAST");
    }
    const tx = assets?.logoDataUrl ? margin + (isFirst ? 14.5 : 10.5) : margin;
    const rightBlockReserve = isFirst ? 64 : 58;
    const maxLeftW = Math.max(55, pageWidth - margin - tx - rightBlockReserve);

    pdf.setFont(fontFamily, "bold");
    pdf.setFontSize(isFirst ? 10.5 : 9);
    pdf.setTextColor(28, 35, 51);
    const nameLines: string[] = pdf.splitTextToSize(s.name, maxLeftW);
    const nameStartY = y + (isFirst ? 3.8 : 3.3);
    pdf.text(nameLines, tx, nameStartY);

    const lineStep = isFirst ? 4.3 : 3.5;
    const subStartY = nameStartY + (nameLines.length - 1) * lineStep + (isFirst ? 4.2 : 3.5);
    pdf.setFont(fontFamily, "normal");
    pdf.setFontSize(isFirst ? 7.5 : 6.8);
    pdf.setTextColor(91, 100, 121);
    const metaText = `Reg. No. ${s.regNo}  |  ${s.contact}`;
    const metaLines: string[] = pdf.splitTextToSize(metaText, maxLeftW);
    pdf.text(metaLines, tx, subStartY);
    const leftBottomY = subStartY + (metaLines.length - 1) * 3.3 + 2.5;

    pdf.setFont(fontFamily, "bold");
    pdf.setFontSize(isFirst ? 10 : 8.5);
    pdf.setTextColor(44, 58, 99);
    pdf.text(options?.isCalculator ? "ESTIMATED EMI & SCHEDULE" : "LOAN STATEMENT & SCHEDULE", pageWidth - margin, y + (isFirst ? 3.8 : 3.3), { align: "right" });
    pdf.setFont(fontFamily, "normal");
    pdf.setFontSize(isFirst ? 8 : 7.2);
    pdf.setTextColor(91, 100, 121);
    pdf.text(
      options?.isCalculator ? `Illustration Only · ${formatDate(todayIso)}` : `Account: ${application.application_number}`,
      pageWidth - margin,
      y + (isFirst ? 8.2 : 7.0),
      { align: "right" },
    );

    y = Math.max(y + (isFirst ? 13 : 9.5), leftBottomY);
    pdf.setDrawColor(44, 58, 99);
    pdf.setLineWidth(0.5);
    pdf.line(margin, y, pageWidth - margin, y);
    y += isFirst ? 4 : 3;

    if (isFirst) {
      const pdfBanner =
        options?.bannerText ||
        (options?.isCalculator
          ? "Estimated Instalment Schedule – For Illustration Only"
          : options?.isProvisional
            ? "Provisional Instalment Schedule – Loan Not Yet Disbursed"
            : "");
      if (pdfBanner) {
        pdf.setFillColor(255, 251, 235);
        pdf.setDrawColor(217, 119, 6);
        pdf.setLineWidth(0.25);
        pdf.rect(margin, y, usableW, 6, "FD");
        pdf.setFont(fontFamily, "bold");
        pdf.setFontSize(7.8);
        pdf.setTextColor(146, 64, 14);
        pdf.text(pdfBanner, pageWidth / 2, y + 4.1, { align: "center" });
        y += 7.5;
      }
      const proposedDt = options?.proposedDisbursementDate || disbDate;
      const upfrontIntVal = Number(options?.upfrontInterest ?? 0);
      const netDisbVal =
        options?.netDisbursement != null
          ? Number(options.netDisbursement)
          : options?.isCalculator || options?.isProvisional
            ? Math.max(0, Number(application.approved_amount ?? application.requested_amount) - upfrontIntVal - Number(options?.applicableCharges ?? 0))
            : disbursedAmt;
      const summary: Array<[string, string, string, string]> = [
        [
          "Borrower",
          options?.isCalculator ? "Illustration Only" : `${member.full_name} (${member.member_number})`,
          "Loan Product",
          product ? `${product.code} — ${product.name}` : "—",
        ],
        [
          "Sanctioned",
          formatCurrency(application.approved_amount ?? application.requested_amount),
          options?.isCalculator || options?.isProvisional ? "Net Disbursed" : "Disbursed",
          formatCurrency(netDisbVal),
        ],
        ...(upfrontIntVal > 0 || options?.isCalculator || options?.isProvisional
          ? ([
              [
                "Upfront Int.",
                formatCurrency(upfrontIntVal),
                "Total Repay",
                formatCurrency(totals.t),
              ],
            ] as Array<[string, string, string, string]>)
          : []),
        [
          showInterest ? "Interest" : "Total Repay",
          showInterest ? `${application.interest_rate}% (${application.interest_method})` : formatCurrency(totals.t),
          "Tenure",
          `${formatLoanTenure(application.tenure_months, application.tenure_days)} (${(application.repayment_frequency ?? "monthly").toUpperCase()})`,
        ],
        [
          options?.isCalculator || options?.isProvisional ? "Proposed Disb." : "Disbursed Date",
          formatDate(proposedDt),
          "First EMI Date",
          firstDue ? formatDate(firstDue) : "—",
        ],
        ["Maturity Date", formatDate(matDate), "Generated", formatDate(todayIso)],
      ];
      const halfW = usableW / 2;
      for (const [l1, v1, l2, v2] of summary) {
        pdf.setFont(fontFamily, "normal");
        pdf.setFontSize(8);
        pdf.setTextColor(91, 100, 121);
        pdf.text(`${l1}:`, margin, y);
        pdf.text(`${l2}:`, margin + halfW, y);
        pdf.setFont(fontFamily, "bold");
        pdf.setTextColor(28, 35, 51);
        pdf.text(String(v1), margin + 26, y);
        pdf.text(String(v2), margin + halfW + 26, y);
        y += 4.8;
      }
      y += 1.5;
    }

    // Table Header
    const headerH = 6.5;
    pdf.setFillColor(238, 241, 247);
    pdf.rect(margin, y, usableW, headerH, "F");
    pdf.setFont(fontFamily, "bold");
    pdf.setFontSize(7);
    pdf.setTextColor(44, 58, 99);
    let cx = margin;
    for (const c of cols) {
      if (c.right) pdf.text(c.header, cx + c.width - 1.2, y + 4.4, { align: "right" });
      else pdf.text(c.header, cx + 1.2, y + 4.4);
      cx += c.width;
    }
    return y + headerH;
  };

  let y = drawPageChrome(true);
  const rowH = 5.2;
  pdf.setFont(fontFamily, "normal");
  pdf.setFontSize(7);

  schedule.forEach((r, idx) => {
    if (y + rowH > pageHeight - 15) {
      pdf.addPage();
      y = drawPageChrome(false);
    }
    if (idx % 2 === 1) {
      pdf.setFillColor(250, 251, 253);
      pdf.rect(margin, y, usableW, rowH, "F");
    }
    pdf.setDrawColor(211, 217, 230);
    pdf.setLineWidth(0.15);
    pdf.rect(margin, y, usableW, rowH, "S");

    const opening = r.opening_principal != null ? Number(r.opening_principal) : Number(r.outstanding) + Number(r.principal);
    const vals: string[] = showInterest
      ? [
          String(r.installment_no),
          formatDate(r.due_date),
          formatCurrency(opening),
          formatCurrency(r.principal),
          formatCurrency(r.interest),
          formatCurrency(r.total_due),
          formatCurrency(r.paid_amount ?? 0),
          formatCurrency(r.outstanding),
          deriveRowStatus(r),
        ]
      : [
          String(r.installment_no),
          formatDate(r.due_date),
          formatCurrency(opening),
          formatCurrency(r.principal),
          formatCurrency(r.total_due),
          formatCurrency(r.paid_amount ?? 0),
          formatCurrency(r.outstanding),
          deriveRowStatus(r),
        ];

    pdf.setFont(fontFamily, "normal");
    pdf.setFontSize(7);
    pdf.setTextColor(28, 35, 51);
    let cx = margin;
    cols.forEach((c, ci) => {
      if (c.right) pdf.text(vals[ci] ?? "", cx + c.width - 1.2, y + 3.6, { align: "right" });
      else pdf.text(vals[ci] ?? "", cx + 1.2, y + 3.6);
      cx += c.width;
    });
    y += rowH;
  });

  // Totals row + Amount in Words kept together
  const wordsText = `Total Repayment in Words: ${amountInWords(totals.t)}`;
  const wordsLines: string[] = pdf.splitTextToSize(wordsText, usableW);
  if (y + 11 + wordsLines.length * 4 > pageHeight - 15) {
    pdf.addPage();
    y = drawPageChrome(false);
  }
  pdf.setFillColor(238, 241, 247);
  pdf.rect(margin, y, usableW, 6.5, "F");
  pdf.setDrawColor(211, 217, 230);
  pdf.rect(margin, y, usableW, 6.5, "S");
  pdf.setFont(fontFamily, "bold");
  pdf.setFontSize(7);
  pdf.setTextColor(28, 35, 51);
  const totVals: string[] = showInterest
    ? [
        "Totals",
        "",
        "",
        formatCurrency(totals.p),
        formatCurrency(totals.i),
        formatCurrency(totals.t),
        formatCurrency(totals.paid),
        formatCurrency(totalOutstanding),
        "",
      ]
    : [
        "Totals",
        "",
        "",
        formatCurrency(totals.p),
        formatCurrency(totals.t),
        formatCurrency(totals.paid),
        formatCurrency(totalOutstanding),
        "",
      ];
  let cx = margin;
  cols.forEach((c, ci) => {
    if (c.right && totVals[ci]) pdf.text(totVals[ci], cx + c.width - 1.2, y + 4.4, { align: "right" });
    else if (totVals[ci]) pdf.text(totVals[ci], cx + 1.2, y + 4.4);
    cx += c.width;
  });
  y += 9.5;

  pdf.setFont(fontFamily, "bold");
  pdf.setFontSize(8);
  pdf.text(wordsLines, margin, y);

  const totalPages = pdf.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    pdf.setPage(p);
    pdf.setDrawColor(211, 217, 230);
    pdf.line(margin, pageHeight - 11, pageWidth - margin, pageHeight - 11);
    pdf.setFont(fontFamily, "normal");
    pdf.setFontSize(7.5);
    pdf.setTextColor(107, 116, 136);
    pdf.text(`${s.name} — Official Loan Schedule`, margin, pageHeight - 7);
    pdf.text(`Page ${p} of ${totalPages}`, pageWidth - margin, pageHeight - 7, { align: "right" });
  }

  const safeAppNo = String(application.application_number || "LOAN").replace(/[^a-zA-Z0-9._-]+/g, "-");
  pdf.save(`UnityCredit_LoanSchedule_${safeAppNo}.pdf`);
}

/** Printable official loan disbursement receipt reflecting exact disbursed vs approved/requested amounts. */
function buildLoanDisbursementReceiptBody(
  society: PrintSociety | null | undefined,
  application: {
    application_number: string;
    requested_amount: number | string;
    approved_amount: number | string | null;
    disbursed_amount: number | string;
    remaining_disbursement_amount: number | string | null;
    interest_rate: number | string;
    tenure_months: number;
  },
  member: { member_number: string; full_name: string; mobile?: string | null; address?: string | null },
  product: { code: string; name: string } | null,
  disbursement: {
    disbursement_number: string;
    txn_date: string;
    amount: number | string;
    gross_amount?: number | string;
    upfront_interest_enabled?: number | boolean;
    upfront_interest_amount?: number | string;
    net_disbursement_amount?: number | string;
    upfront_interest_ref?: string | null;
    interest_period_days?: number | null;
    payment_mode: string;
    status: string;
    reference_no?: string | null;
    remarks?: string | null;
  },
) {
  const approvedAmt = application.approved_amount != null ? Number(application.approved_amount) : 0;
  const disbursedTotal = Number(application.disbursed_amount ?? 0);
  const remainingAmt = Number(
    application.remaining_disbursement_amount ?? Math.max(0, approvedAmt - disbursedTotal),
  );
  const grossAmt = Number(disbursement.gross_amount || disbursement.amount || 0);
  const upfrontInt = Number(disbursement.upfront_interest_amount ?? 0);
  const netPaid = upfrontInt > 0 ? Number(disbursement.net_disbursement_amount ?? (grossAmt - upfrontInt)) : grossAmt;
  const body = `
${header(society, "Loan Disbursement Receipt", `Voucher ${disbursement.disbursement_number}`)}
<div class="grid">
  <div class="field"><b>Borrower</b><span>${esc(member.full_name)} (${esc(member.member_number)})</span></div>
  <div class="field"><b>Disbursement Date</b><span>${esc(formatDate(disbursement.txn_date))}</span></div>
  <div class="field"><b>Loan Application</b><span>${esc(application.application_number)}</span></div>
  <div class="field"><b>Loan Product</b><span>${esc(product ? `${product.code} — ${product.name}` : "—")}</span></div>
  <div class="field"><b>Interest Rate</b><span>${esc(application.interest_rate)}% p.a.</span></div>
  <div class="field"><b>Payment Mode</b><span style="text-transform:capitalize">${esc(disbursement.payment_mode)}</span></div>
  <div class="field"><b>Disbursement Status</b><span style="text-transform:capitalize">${esc(disbursement.status)}</span></div>
  <div class="field"><b>Reference / UTR</b><span>${esc(disbursement.reference_no || "—")}</span></div>
  ${upfrontInt > 0 ? `<div class="field"><b>Interest Period</b><span>${disbursement.interest_period_days ?? 30} days</span></div>` : ""}
  ${upfrontInt > 0 ? `<div class="field"><b>Upfront Interest Ref</b><span>${esc(disbursement.upfront_interest_ref || "—")}</span></div>` : ""}
  <div class="field" style="grid-column:span 2"><b>Remarks</b><span>${esc(disbursement.remarks || "—")}</span></div>
</div>
<div class="cards" style="margin-top:14px;">
  <div class="card"><span>Approved Loan Amount</span><strong>${esc(formatCurrency(approvedAmt))}</strong></div>
  <div class="card"><span>Gross Disbursed</span><strong>${esc(formatCurrency(grossAmt))}</strong></div>
  ${upfrontInt > 0 ? `<div class="card"><span>Interest Deducted</span><strong>${esc(formatCurrency(upfrontInt))}</strong></div>` : ""}
  <div class="card" style="border-left:4px solid #059669;"><span>Net Amount Disbursed</span><strong>${esc(formatCurrency(netPaid))}</strong></div>
  <div class="card"><span>Total Disbursed to Date</span><strong>${esc(formatCurrency(disbursedTotal))}</strong></div>
  <div class="card"><span>Remaining Disbursement</span><strong>${esc(formatCurrency(remainingAmt))}</strong></div>
</div>
<div style="margin-top:10px;padding:8px 12px;border:1px solid #cbd5e1;border-radius:6px;background:#f8fafc;font-size:12px;">
  <b>Amount in Words:</b> ${esc(amountInWords(netPaid))}
</div>
<div class="signs" style="margin-top:46px;"><div>Borrower Signature</div><div>Cashier / Accountant</div><div>Authorized Signatory</div></div>
${footerBlock()}`;
  return body;
}

/** Printable official loan disbursement receipt reflecting exact disbursed vs approved/requested amounts. */
export function printLoanDisbursementReceipt(
  society: PrintSociety | null | undefined,
  application: Parameters<typeof buildLoanDisbursementReceiptBody>[1],
  member: Parameters<typeof buildLoanDisbursementReceiptBody>[2],
  product: Parameters<typeof buildLoanDisbursementReceiptBody>[3],
  disbursement: Parameters<typeof buildLoanDisbursementReceiptBody>[4],
) {
  const body = buildLoanDisbursementReceiptBody(society, application, member, product, disbursement);
  open(`Disbursement Receipt ${disbursement.disbursement_number}`, body);
}

/** Direct A4 PDF download for loan disbursement receipt. */
export async function downloadLoanDisbursementReceiptPdf(
  society: PrintSociety | null | undefined,
  application: Parameters<typeof buildLoanDisbursementReceiptBody>[1],
  member: Parameters<typeof buildLoanDisbursementReceiptBody>[2],
  product: Parameters<typeof buildLoanDisbursementReceiptBody>[3],
  disbursement: Parameters<typeof buildLoanDisbursementReceiptBody>[4],
) {
  const body = buildLoanDisbursementReceiptBody(society, application, member, product, disbursement);
  await downloadHtmlAsPdf(
    `Unity_Disbursement_Receipt_${disbursement.disbursement_number}.pdf`,
    `Disbursement Receipt ${disbursement.disbursement_number}`,
    body,
  );
}

/** Printable consolidated member ledger page. */
export function printMemberLedger(
  society: PrintSociety | null | undefined,
  member: {
    member_number: string;
    full_name: string;
    guardian_name?: string | null;
    mobile?: string | null;
    address?: string | null;
    city?: string | null;
  },
  period: { label: string; from: string; to: string },
  rows: Array<{
    date: string;
    section: string;
    particulars: string;
    reference: string;
    debit: number;
    credit: number;
    balance: number;
  }>,
  totals: { debit: number; credit: number; shareValue: number; savingsBalance: number; loanOutstanding: number },
) {
  const body = `
${header(society, "Member Ledger", `${period.label} · ${formatDate(period.from)} – ${formatDate(period.to)}`)}
<div class="grid">
  <div class="field"><b>Member</b><span>${esc(member.full_name)} (${esc(member.member_number)})</span></div>
  <div class="field"><b>Guardian</b><span>${esc(member.guardian_name ?? "—")}</span></div>
  <div class="field"><b>Mobile</b><span>${esc(member.mobile ?? "—")}</span></div>
  <div class="field"><b>Address</b><span>${esc([member.address, member.city].filter(Boolean).join(", ") || "—")}</span></div>
</div>
<div class="cards">
  <div class="card"><span>Share capital</span><strong>${esc(formatCurrency(totals.shareValue))}</strong></div>
  <div class="card"><span>Savings balance</span><strong>${esc(formatCurrency(totals.savingsBalance))}</strong></div>
  <div class="card"><span>Loan outstanding</span><strong>${esc(formatCurrency(totals.loanOutstanding))}</strong></div>
</div>
<table>
  <thead><tr><th>Date</th><th>Section</th><th>Particulars</th><th>Reference</th><th class="num">Debit</th><th class="num">Credit</th><th class="num">Balance</th></tr></thead>
  <tbody>${rows
    .map(
      (r) => `<tr><td>${esc(formatDate(r.date))}</td><td>${esc(r.section)}</td><td>${esc(r.particulars)}</td>
      <td>${esc(r.reference)}</td><td class="num">${r.debit ? esc(formatCurrency(r.debit)) : ""}</td>
      <td class="num">${r.credit ? esc(formatCurrency(r.credit)) : ""}</td>
      <td class="num">${esc(formatCurrency(r.balance))}</td></tr>`,
    )
    .join("")}</tbody>
  <tfoot><tr><td colspan="4">Totals</td><td class="num">${esc(formatCurrency(totals.debit))}</td><td class="num">${esc(
    formatCurrency(totals.credit),
  )}</td><td></td></tr></tfoot>
</table>
${footerBlock()}`;
  open(`Ledger ${member.member_number}`, body);
}

export type PrintableExpenseVoucher = {
  expense_number?: string | null | undefined;
  voucher_number: string;
  expense_date: string;
  account_code?: string | null | undefined;
  account_name: string;
  expense_category?: string | null | undefined;
  amount: number | string;
  payment_mode: string;
  payment_instrument?: string | null | undefined;
  paid_to?: string | null | undefined;
  reference_no?: string | null | undefined;
  remarks?: string | null | undefined;
  created_by_name?: string | null | undefined;
  updated_by_name?: string | null | undefined;
  is_reversed?: boolean | undefined;
  is_revised?: boolean | undefined;
  is_superseded?: boolean | undefined;
  revision_count?: number | undefined;
  reversal_reason?: string | null | undefined;
};

function buildExpenseVoucherBody(
  society: PrintSociety | null | undefined,
  expense: PrintableExpenseVoucher,
) {
  const amt = Number(expense.amount);
  const words = countInWords(amt);
  const isRev = !!expense.is_reversed;
  const isSuperseded = !!expense.is_superseded;
  const isRevised = !!expense.is_revised;
  const isBank = expense.payment_mode === "bank";
  const voucherTitle = isBank ? "Bank Payment Voucher (BPV)" : "Cash Payment Voucher (CPV)";
  const sourceLabel = isBank ? "Bank Account (1010)" : "Cash in Hand (1000)";
  const modeLabel = (expense.payment_instrument || expense.payment_mode || "").toUpperCase();

  return `
${header(society, voucherTitle, `Voucher ${expense.voucher_number}${expense.expense_number ? ` · Expense ${expense.expense_number}` : ""}`)}
${
  isRev
    ? `<div style="background:#fee2e2; border:1px solid #f87171; color:#991b1b; padding:8px 12px; border-radius:6px; margin-bottom:12px; font-weight:600;">
        CANCELLED / REVERSED VOUCHER${expense.reversal_reason ? ` — Reason: ${esc(expense.reversal_reason)}` : ""}
      </div>`
    : isSuperseded
      ? `<div style="background:#fef3c7; border:1px solid #f59e0b; color:#92400e; padding:8px 12px; border-radius:6px; margin-bottom:12px; font-weight:600;">
          SUPERSEDED HISTORICAL VOUCHER — Replaced by a newer revision
        </div>`
      : isRevised
        ? `<div style="background:#eff6ff; border:1px solid #60a5fa; color:#1e40af; padding:8px 12px; border-radius:6px; margin-bottom:12px; font-weight:600;">
            REVISED VOUCHER (Revision #${expense.revision_count ?? 2})
          </div>`
        : ""
}
<div class="grid">
  <div class="field"><b>Voucher No.</b><span><strong>${esc(expense.voucher_number)}</strong></span></div>
  <div class="field"><b>Expense ID</b><span>${esc(expense.expense_number || expense.voucher_number)}</span></div>
  <div class="field"><b>Expense Date</b><span>${esc(formatDate(expense.expense_date))}</span></div>
  <div class="field"><b>Payment Source</b><span>${esc(sourceLabel)}</span></div>
  <div class="field"><b>Expense Account Head</b><span>${esc(expense.account_name)}${expense.account_code ? ` (${esc(expense.account_code)})` : ""}</span></div>
  <div class="field"><b>Payment Mode</b><span>${esc(modeLabel)}</span></div>
  <div class="field"><b>Payee / Paid To</b><span>${esc(expense.paid_to || "—")}</span></div>
  <div class="field"><b>Transaction / Bill Ref</b><span>${esc(expense.reference_no || "—")}</span></div>
  <div class="field"><b>Prepared By</b><span>${esc(expense.created_by_name || "Authorized Staff")}</span></div>
  <div class="field"><b>Description / Remarks</b><span>${esc(expense.remarks || "—")}</span></div>
</div>

<div class="cards" style="margin: 16px 0;">
  <div class="card" style="min-width: 200px; border-color: #2c3a63; background: #f8fafc;">
    <span>Amount Paid</span>
    <strong style="font-size: 18px; color: #1e293b;">${esc(formatCurrency(amt))}</strong>
  </div>
  <div class="card" style="flex: 1; min-width: 260px;">
    <span>Amount in Words</span>
    <strong style="font-size: 13px; font-weight: 500; color: #334155;">Rupees ${esc(words)} Only</strong>
  </div>
</div>

<table>
  <thead>
    <tr>
      <th>Particulars / Description</th>
      <th>Account Head</th>
      <th>Payment Source</th>
      <th>Ref No.</th>
      <th class="num">Amount</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>${esc(expense.remarks || `Expense: ${expense.account_name}`)}</td>
      <td>${esc(expense.account_name)}${expense.account_code ? ` [${esc(expense.account_code)}]` : ""}</td>
      <td>${esc(sourceLabel)} (${esc(modeLabel)})</td>
      <td>${esc(expense.reference_no || "—")}</td>
      <td class="num">${esc(formatCurrency(amt))}</td>
    </tr>
  </tbody>
  <tfoot>
    <tr>
      <td colspan="4">Total</td>
      <td class="num">${esc(formatCurrency(amt))}</td>
    </tr>
  </tfoot>
</table>

<div class="signs" style="margin-top: 48px;">
  <div>Prepared By</div>
  <div>Verified By</div>
  <div>Authorized By</div>
  <div>Receiver's Signature</div>
</div>
${footerBlock()}`;
}

/** Printable expense payment voucher (CPV/BPV) with society branding, account particulars and signatures. */
export function printExpenseVoucher(
  society: PrintSociety | null | undefined,
  expense: PrintableExpenseVoucher,
) {
  open(`Voucher ${expense.voucher_number}`, buildExpenseVoucherBody(society, expense));
}

export async function downloadExpenseVoucherPdf(
  society: PrintSociety | null | undefined,
  expense: PrintableExpenseVoucher,
) {
  const filename = `${expense.voucher_number.replace(/[^A-Za-z0-9_-]/g, "_")}.pdf`;
  await downloadHtmlAsPdf(filename, `Voucher ${expense.voucher_number}`, buildExpenseVoucherBody(society, expense));
}

export type WalletPrintData = {
  date: string;
  balances: {
    cash_available: number;
    bank_available: number;
    total_available: number;
  };
  today: {
    credit: { total: number; cash: number; bank: number };
    expenditure: { total: number; cash: number; bank: number };
    net: number;
  };
  transactions: Array<{
    voucher_number: string;
    narration: string;
    account_code: string;
    account_name: string;
    in_amount: number;
    out_amount: number;
  }>;
};

export function printWalletSummary(society: PrintSociety | null | undefined, data: WalletPrintData) {
  const rowsHtml =
    data.transactions.length === 0
      ? `<tr><td colspan="5" style="text-align:center; padding: 16px; color:#6b7488;">No cash or bank transactions on this date.</td></tr>`
      : data.transactions
          .map(
            (t) => `
    <tr>
      <td>${esc(t.voucher_number)}</td>
      <td>${esc(t.account_name)} (${esc(t.account_code)})</td>
      <td>${esc(t.narration)}</td>
      <td class="num">${t.in_amount > 0 ? esc(formatCurrency(t.in_amount)) : "—"}</td>
      <td class="num">${t.out_amount > 0 ? esc(formatCurrency(t.out_amount)) : "—"}</td>
    </tr>`,
          )
          .join("");

  const body = `
${header(society, "Cash & Bank Wallet Summary", `Date: ${formatDate(data.date)}`)}

<div class="cards" style="margin-top: 14px;">
  <div class="card" style="border-left: 4px solid #059669;">
    <span>Cash Available (1000)</span>
    <strong>${esc(formatCurrency(data.balances.cash_available))}</strong>
  </div>
  <div class="card" style="border-left: 4px solid #2563eb;">
    <span>Bank Available (1010)</span>
    <strong>${esc(formatCurrency(data.balances.bank_available))}</strong>
  </div>
  <div class="card" style="border-left: 4px solid #7c3aed; background: #faf5ff;">
    <span>Total Available</span>
    <strong style="color: #6b21a8;">${esc(formatCurrency(data.balances.total_available))}</strong>
  </div>
</div>

<h3 style="margin-top: 18px;">Daily Summary — ${esc(formatDate(data.date))}</h3>
<div class="cards" style="margin-top: 8px;">
  <div class="card">
    <span>Today's Total Credit (In)</span>
    <strong style="color: #059669;">${esc(formatCurrency(data.today.credit.total))}</strong>
    <div style="font-size: 8.5px; color: #64748b; margin-top: 4px;">
      Cash: ${esc(formatCurrency(data.today.credit.cash))} | Bank: ${esc(formatCurrency(data.today.credit.bank))}
    </div>
  </div>
  <div class="card">
    <span>Today's Total Out (Expenditure)</span>
    <strong style="color: #dc2626;">${esc(formatCurrency(data.today.expenditure.total))}</strong>
    <div style="font-size: 8.5px; color: #64748b; margin-top: 4px;">
      Cash: ${esc(formatCurrency(data.today.expenditure.cash))} | Bank: ${esc(formatCurrency(data.today.expenditure.bank))}
    </div>
  </div>
  <div class="card" style="background: #f8fafc;">
    <span>Net for the Day</span>
    <strong style="color: ${data.today.net >= 0 ? "#059669" : "#dc2626"};">
      ${esc(formatCurrency(data.today.net))}
    </strong>
  </div>
</div>

<h3 style="margin-top: 20px;">Transactions on ${esc(formatDate(data.date))}</h3>
<table>
  <thead>
    <tr>
      <th>Voucher No.</th>
      <th>Account</th>
      <th>Narration</th>
      <th class="num">In (Debit)</th>
      <th class="num">Out (Credit)</th>
    </tr>
  </thead>
  <tbody>
    ${rowsHtml}
  </tbody>
  <tfoot>
    <tr>
      <td colspan="3">Total Day Transactions</td>
      <td class="num">${esc(formatCurrency(data.today.credit.total))}</td>
      <td class="num">${esc(formatCurrency(data.today.expenditure.total))}</td>
    </tr>
  </tfoot>
</table>

<div class="signs" style="margin-top: 48px;">
  <div>Cashier / Staff</div>
  <div>Accountant</div>
  <div>Secretary / Manager</div>
</div>
${footerBlock()}`;

  open(`Wallet Summary - ${data.date}`, body);
}

export type LoanRepaymentReceiptData = {
  id?: string;
  receipt_number: string;
  txn_number: string;
  voucher_number?: string | null;
  txn_date: string;
  created_at?: string | null;
  amount: number | string;
  principal_component: number | string;
  interest_component: number | string;
  penalty_component?: number | string;
  round_off_component?: number | string;
  previous_outstanding?: number | string | null;
  outstanding_after?: number | string | null;
  payment_mode: string;
  reference_no?: string | null;
  narration?: string | null;
  collector_id?: string | null;
  collector_name?: string | null;
  member_name: string;
  member_number: string;
  member_mobile?: string | null;
  application_number: string;
  product_name?: string | null;
  sanctioned_amount?: number | string | null;
  disbursed_amount?: number | string | null;
  society?: PrintSociety | null;
};

function buildLoanRepaymentReceiptBody(
  society: PrintSociety | null | undefined,
  r: LoanRepaymentReceiptData,
) {
  const effectiveSociety = r.society ?? society;
  const amt = Number(r.amount ?? 0);
  const prin = Number(r.principal_component ?? 0);
  const intr = Number(r.interest_component ?? 0);
  const pen = Number(r.penalty_component ?? 0);
  const roundOff = Number(r.round_off_component ?? 0);
  const dateTimeStr =
    r.txn_date
      ? (r.created_at && todayIstIso(new Date(r.created_at)) === String(r.txn_date).slice(0, 10)
          ? formatDateTime(r.created_at)
          : formatDate(r.txn_date))
      : formatDateTime(r.created_at);

  return `
${header(effectiveSociety, "Loan Repayment Receipt", `Receipt ${r.receipt_number}`)}
<div class="grid">
  <div class="field"><b>Receipt Number</b><span>${esc(r.receipt_number)}</span></div>
  <div class="field"><b>Transaction ID</b><span>${esc(r.txn_number)}</span></div>
  <div class="field"><b>Accounting Voucher</b><span>${esc(r.voucher_number || "—")}</span></div>
  <div class="field"><b>Collection Date & Time</b><span>${esc(dateTimeStr)}</span></div>
  <div class="field"><b>Member Name</b><span>${esc(r.member_name)}</span></div>
  <div class="field"><b>Member ID</b><span>${esc(r.member_number)}</span></div>
  <div class="field"><b>Loan Account No.</b><span>${esc(r.application_number)}</span></div>
  <div class="field"><b>Loan Product</b><span>${esc(r.product_name || "—")}</span></div>
  ${r.sanctioned_amount != null ? `<div class="field"><b>Sanctioned Amount</b><span>${esc(formatCurrency(r.sanctioned_amount))}</span></div>` : ""}
  ${r.disbursed_amount != null ? `<div class="field"><b>Total Disbursed</b><span>${esc(formatCurrency(r.disbursed_amount))}</span></div>` : ""}
  <div class="field"><b>Payment Mode</b><span style="text-transform:capitalize">${esc(r.payment_mode)}${r.reference_no ? ` (${esc(r.reference_no)})` : ""}</span></div>
  <div class="field"><b>Collected By</b><span>${esc(r.collector_name || "Staff")}</span></div>
  <div class="field" style="grid-column:span 2"><b>Remarks</b><span>${esc(r.narration || "—")}</span></div>
</div>
<div class="cards" style="margin-top:12px;">
  <div class="card" style="border-left:4px solid #059669;"><span>Amount Received</span><strong>${esc(formatCurrency(amt))}</strong></div>
  <div class="card"><span>Principal Paid</span><strong>${esc(formatCurrency(prin))}</strong></div>
  <div class="card"><span>Interest Paid</span><strong>${esc(formatCurrency(intr))}</strong></div>
  ${roundOff !== 0 ? `<div class="card"><span>Round-Off</span><strong>${esc(formatCurrency(roundOff))}</strong></div>` : ""}
  ${pen > 0 ? `<div class="card"><span>Penalty / Charges</span><strong>${esc(formatCurrency(pen))}</strong></div>` : ""}
  ${r.previous_outstanding != null ? `<div class="card"><span>Previous Outstanding</span><strong>${esc(formatCurrency(r.previous_outstanding))}</strong></div>` : ""}
  ${r.outstanding_after != null ? `<div class="card"><span>Remaining Outstanding</span><strong>${esc(formatCurrency(r.outstanding_after))}</strong></div>` : ""}
</div>
<div style="margin-top:10px;padding:8px 12px;border:1px solid #cbd5e1;border-radius:6px;background:#f8fafc;font-size:12px;">
  <b>Amount in Words:</b> ${esc(amountInWords(amt))}
</div>
<div class="signs" style="margin-top:46px;"><div>Member Signature</div><div>Collector (${esc(r.collector_name || "Staff")})</div><div>Authorized Signatory</div></div>
${footerBlock()}`;
}

function buildLoanThermalReceiptHtml(society: PrintSociety | null | undefined, r: LoanRepaymentReceiptData): string {
  const effectiveSociety = r.society ?? society;
  const s = resolveSocietyMeta(effectiveSociety);
  const amt = Number(r.amount ?? 0);
  const prin = Number(r.principal_component ?? 0);
  const intr = Number(r.interest_component ?? 0);
  const pen = Number(r.penalty_component ?? 0);
  const roundOff = Number(r.round_off_component ?? 0);
  const dateTimeStr =
    r.txn_date
      ? (r.created_at && todayIstIso(new Date(r.created_at)) === String(r.txn_date).slice(0, 10)
          ? formatDateTime(r.created_at)
          : formatDate(r.txn_date))
      : formatDateTime(r.created_at);

  return `<!doctype html><html><head><meta charset="utf-8"/>
<title>Loan Payment Receipt ${esc(r.receipt_number)}</title>
<style>
  @page { size: 58mm auto; margin: 1.5mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body {
    margin: 0 auto;
    padding: 2mm 1.5mm 6mm;
    width: 54mm;
    max-width: 100%;
    color: #000000;
    background: #ffffff;
    font-family: "Courier New", Courier, ui-monospace, monospace;
    font-size: 10px;
    line-height: 1.32;
  }
  .c { text-align: center; }
  .b { font-weight: 800; }
  .hr { border-top: 1px dashed #000; margin: 4px 0; }
  .sec { font-weight: 800; font-size: 9.5px; text-transform: uppercase; margin: 3px 0 2px; }
  .kv { display: flex; justify-content: space-between; gap: 4px; margin: 1px 0; }
  .kv span:last-child { font-weight: 700; text-align: right; word-break: break-word; }
  .big { font-size: 11px; font-weight: 800; }
  .sig { margin-top: 16px; border-top: 1px solid #000; padding-top: 2px; text-align: center; font-size: 9px; }
</style></head><body>
  <div class="c b" style="font-size:11.5px;">UNITY CREDIT</div>
  <div class="c" style="font-size:9px;">CO-OPERATIVE SOCIETY</div>
  <div class="c" style="font-size:8.5px;">Reg: ${esc(s.regNo)}</div>
  <div class="hr"></div>
  <div class="c b" style="font-size:10.5px;">LOAN PAYMENT RECEIPT</div>
  <div class="hr"></div>
  <div class="kv"><span>Receipt No:</span><span>${esc(r.receipt_number)}</span></div>
  <div class="kv"><span>Txn ID:</span><span>${esc(r.txn_number)}</span></div>
  <div class="kv"><span>Date &amp; Time:</span><span>${esc(dateTimeStr)}</span></div>
  <div class="hr"></div>
  <div class="sec">MEMBER DETAILS</div>
  <div class="kv"><span>Member Name:</span><span>${esc(r.member_name)}</span></div>
  <div class="kv"><span>Member ID:</span><span>${esc(r.member_number)}</span></div>
  <div class="kv"><span>Mobile No:</span><span>${esc(r.member_mobile || "—")}</span></div>
  <div class="hr"></div>
  <div class="sec">LOAN DETAILS</div>
  <div class="kv"><span>Loan A/c No:</span><span>${esc(r.application_number)}</span></div>
  <div class="kv"><span>Loan Product:</span><span>${esc(r.product_name || "—")}</span></div>
  <div class="kv"><span>Sanctioned:</span><span>${esc(r.sanctioned_amount != null ? formatCurrency(r.sanctioned_amount) : "—")}</span></div>
  <div class="kv"><span>Disbursed:</span><span>${esc(r.disbursed_amount != null ? formatCurrency(r.disbursed_amount) : "—")}</span></div>
  <div class="hr"></div>
  <div class="sec">PAYMENT DETAILS</div>
  <div class="kv big"><span>Amt Received:</span><span>${esc(formatCurrency(amt))}</span></div>
  <div class="kv"><span>Principal Paid:</span><span>${esc(formatCurrency(prin))}</span></div>
  <div class="kv"><span>Interest Paid:</span><span>${esc(formatCurrency(intr))}</span></div>
  ${roundOff !== 0 ? `<div class="kv"><span>Round-Off:</span><span>${esc(formatCurrency(roundOff))}</span></div>` : ""}
  <div class="kv"><span>Penalty/Chg:</span><span>${esc(formatCurrency(pen))}</span></div>
  <div class="kv"><span>Mode:</span><span style="text-transform:uppercase">${esc(r.payment_mode)}</span></div>
  ${r.reference_no ? `<div class="kv"><span>Ref No:</span><span>${esc(r.reference_no)}</span></div>` : ""}
  <div class="hr"></div>
  <div class="kv"><span>Prev Outst.:</span><span>${esc(r.previous_outstanding != null ? formatCurrency(r.previous_outstanding) : "—")}</span></div>
  <div class="kv b"><span>Collected:</span><span>${esc(formatCurrency(amt))}</span></div>
  <div class="kv b"><span>Rem. Outst.:</span><span>${esc(r.outstanding_after != null ? formatCurrency(r.outstanding_after) : "—")}</span></div>
  <div class="hr"></div>
  <div class="kv"><span>Collected By:</span><span>${esc(r.collector_name || "Staff")}</span></div>
  ${r.collector_id ? `<div class="kv"><span>Staff ID:</span><span>${esc(String(r.collector_id).slice(0, 8))}</span></div>` : ""}
  <div class="c b" style="margin-top:6px;">THANK YOU!</div>
  <div class="c" style="font-size:9.5px;">UNITY CREDIT</div>
  <div class="hr"></div>
  <div class="sig">Authorized Signature</div>
  <script>window.onload=function(){setTimeout(function(){window.print();},180);};</script>
</body></html>`;
}

export function printLoanRepaymentReceipt(
  society: PrintSociety | null | undefined,
  r: LoanRepaymentReceiptData,
) {
  const html = buildLoanThermalReceiptHtml(society, r);
  const w = window.open("", "_blank", "width=340,height=640");
  if (w) {
    w.document.write(html);
    w.document.close();
    return;
  }
  const iframe = document.createElement("iframe");
  iframe.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";
  iframe.setAttribute("aria-hidden", "true");
  document.body.appendChild(iframe);
  const doc = iframe.contentDocument;
  if (doc) {
    doc.open();
    doc.write(html.replace(/<script>[\s\S]*?<\/script>/i, ""));
    doc.close();
    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => iframe.remove(), 2500);
    }, 250);
  } else {
    iframe.remove();
  }
}

export async function downloadLoanRepaymentReceiptPdf(
  society: PrintSociety | null | undefined,
  r: LoanRepaymentReceiptData,
) {
  const [{ jsPDF }, fonts] = await Promise.all([
    import("jspdf"),
    getLetterheadPdfFonts(),
  ]);
  const effectiveSociety = r.society ?? society;
  const s = resolveSocietyMeta(effectiveSociety);

  const dateTimeStr =
    r.txn_date
      ? (r.created_at && todayIstIso(new Date(r.created_at)) === String(r.txn_date).slice(0, 10)
          ? formatDateTime(r.created_at)
          : formatDate(r.txn_date))
      : formatDateTime(r.created_at);
  const amt = Number(r.amount ?? 0);
  const prin = Number(r.principal_component ?? 0);
  const intr = Number(r.interest_component ?? 0);
  const pen = Number(r.penalty_component ?? 0);
  const roundOff = Number(r.round_off_component ?? 0);

  const lines: Array<{ kind: "center" | "kv" | "hr" | "sec" | "sig"; left?: string; right?: string; bold?: boolean; size?: number }> = [
    { kind: "center", left: "UNITY CREDIT", bold: true, size: 10 },
    { kind: "center", left: "CO-OPERATIVE SOCIETY", size: 7.5 },
    { kind: "center", left: `Reg: ${s.regNo}`, size: 6.5 },
    { kind: "hr" },
    { kind: "center", left: "LOAN PAYMENT RECEIPT", bold: true, size: 8.5 },
    { kind: "hr" },
    { kind: "kv", left: "Receipt No:", right: r.receipt_number, bold: true },
    { kind: "kv", left: "Txn ID:", right: r.txn_number },
    { kind: "kv", left: "Date & Time:", right: dateTimeStr },
    { kind: "hr" },
    { kind: "sec", left: "MEMBER DETAILS" },
    { kind: "kv", left: "Name:", right: r.member_name, bold: true },
    { kind: "kv", left: "Member ID:", right: r.member_number },
    { kind: "kv", left: "Mobile:", right: r.member_mobile || "—" },
    { kind: "hr" },
    { kind: "sec", left: "LOAN DETAILS" },
    { kind: "kv", left: "Loan A/c:", right: r.application_number, bold: true },
    { kind: "kv", left: "Product:", right: r.product_name || "—" },
    { kind: "kv", left: "Sanctioned:", right: r.sanctioned_amount != null ? formatCurrency(r.sanctioned_amount) : "—" },
    { kind: "kv", left: "Disbursed:", right: r.disbursed_amount != null ? formatCurrency(r.disbursed_amount) : "—" },
    { kind: "hr" },
    { kind: "sec", left: "PAYMENT DETAILS" },
    { kind: "kv", left: "Amt Received:", right: formatCurrency(amt), bold: true, size: 8.5 },
    { kind: "kv", left: "Principal Paid:", right: formatCurrency(prin) },
    { kind: "kv", left: "Interest Paid:", right: formatCurrency(intr) },
    ...(roundOff !== 0 ? [{ kind: "kv" as const, left: "Round-Off:", right: formatCurrency(roundOff) }] : []),
    { kind: "kv", left: "Penalty/Chg:", right: formatCurrency(pen) },
    { kind: "kv", left: "Mode:", right: String(r.payment_mode).toUpperCase() },
  ];
  if (r.reference_no) lines.push({ kind: "kv", left: "Ref No:", right: r.reference_no });
  lines.push(
    { kind: "hr" },
    { kind: "kv", left: "Prev Outst.:", right: r.previous_outstanding != null ? formatCurrency(r.previous_outstanding) : "—" },
    { kind: "kv", left: "Collected:", right: formatCurrency(amt), bold: true },
    { kind: "kv", left: "Rem. Outst.:", right: r.outstanding_after != null ? formatCurrency(r.outstanding_after) : "—", bold: true },
    { kind: "hr" },
    { kind: "kv", left: "Collected By:", right: r.collector_name || "Staff" },
  );
  if (r.collector_id) lines.push({ kind: "kv", left: "Staff ID:", right: String(r.collector_id).slice(0, 8) });
  lines.push(
    { kind: "center", left: "THANK YOU!", bold: true, size: 8 },
    { kind: "center", left: "UNITY CREDIT", size: 7.5 },
    { kind: "hr" },
    { kind: "sig", left: "Authorized Signature" },
  );

  // Calculate dynamic 58mm receipt height
  const totalHeightMm = Math.max(120, 12 + lines.length * 4.2 + 12);
  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: [58, totalHeightMm], compress: true });
  const fontFamily = fonts ? "UnitySans" : "helvetica";
  if (fonts) {
    pdf.addFileToVFS("UnitySans-Regular.ttf", fonts.regularBase64);
    pdf.addFont("UnitySans-Regular.ttf", "UnitySans", "normal");
    pdf.addFileToVFS("UnitySans-Bold.ttf", fonts.boldBase64);
    pdf.addFont("UnitySans-Bold.ttf", "UnitySans", "bold");
  }

  const pageW = 58;
  const margin = 3;
  let y = 6;
  pdf.setTextColor(0, 0, 0);

  for (const item of lines) {
    if (item.kind === "hr") {
      pdf.setDrawColor(0, 0, 0);
      pdf.setLineWidth(0.2);
      pdf.line(margin, y, pageW - margin, y);
      y += 2.8;
      continue;
    }
    if (item.kind === "sig") {
      y += 7;
      pdf.setDrawColor(0, 0, 0);
      pdf.setLineWidth(0.25);
      pdf.line(12, y, pageW - 12, y);
      y += 3.5;
      pdf.setFont(fontFamily, "normal");
      pdf.setFontSize(7);
      pdf.text(item.left || "Authorized Signature", pageW / 2, y, { align: "center" });
      y += 4;
      continue;
    }
    if (item.kind === "center") {
      pdf.setFont(fontFamily, item.bold ? "bold" : "normal");
      pdf.setFontSize(item.size ?? 8);
      pdf.text(item.left || "", pageW / 2, y, { align: "center" });
      y += 4;
      continue;
    }
    if (item.kind === "sec") {
      pdf.setFont(fontFamily, "bold");
      pdf.setFontSize(7.5);
      pdf.text(item.left || "", margin, y);
      y += 3.8;
      continue;
    }
    // kv
    pdf.setFont(fontFamily, item.bold ? "bold" : "normal");
    pdf.setFontSize(item.size ?? 7.5);
    pdf.text(item.left || "", margin, y);
    pdf.setFont(fontFamily, "bold");
    const rightStr = String(item.right ?? "");
    const wrapped = pdf.splitTextToSize(rightStr, pageW - margin * 2 - 21) as string[];
    if (wrapped.length <= 1) {
      pdf.text(wrapped[0] ?? "", pageW - margin, y, { align: "right" });
      y += 4;
    } else {
      wrapped.forEach((line, idx) => {
        pdf.text(line, pageW - margin, y + idx * 3.5, { align: "right" });
      });
      y += wrapped.length * 3.5 + 0.5;
    }
  }

  const safeReceipt = String(r.receipt_number || "RECEIPT").replace(/[^a-zA-Z0-9._-]+/g, "-");
  pdf.save(`UnityCredit_LoanReceipt_${safeReceipt}.pdf`);
}

