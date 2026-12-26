/**
 * Centralized Official Unity Co-operative Society Stationery & Letterhead Service.
 * Used by ALL PDF downloads and Print documents (Loans, Savings, FD, Accounting, Members, CA/Auditor).
 * Contains only reusable society branding (logo, watermark, header, footer) — zero passbook-specific content.
 */

export type LetterheadSociety = {
  name?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  registration_number?: string | null;
  contact_number?: string | null;
};

export const DEFAULT_SOCIETY_NAME = "Unity Mutually Aided Thrift & Credit Co-operative Society Ltd.";
export const DEFAULT_REG_NO = "TG/ADB/MACS/2026-10/CRDT";
export const DEFAULT_CONTACT = "+91 94407 77484";

export function escHtml(value: unknown): string {
  return String(value ?? "").replace(/[&<>"]/g, (c) =>
    c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : "&quot;",
  );
}

export function getLogoUrl(): string {
  if (typeof window === "undefined") return "/pasbooklogo.jpeg";
  return `${window.location.origin}/pasbooklogo.jpeg`;
}

export function resolveSocietyMeta(society?: LetterheadSociety | null) {
  return {
    name: society?.name || DEFAULT_SOCIETY_NAME,
    location: [society?.address, society?.city, society?.state].filter(Boolean).join(", "),
    regNo: society?.registration_number || DEFAULT_REG_NO,
    contact: society?.contact_number || DEFAULT_CONTACT,
  };
}

export const LETTERHEAD_BASE_CSS = `
  @page { size: A4; margin: 12mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { font-family: ui-sans-serif, system-ui, sans-serif; color:#1c2333; font-size:11px; margin:0; position:relative; background:#ffffff; }
  .society { font-size:16px; font-weight:700; letter-spacing:.01em; color:#1c2333; }
  .sub { color:#5b6479; font-size:10px; }
  .doc-title { font-size:13px; font-weight:700; text-transform:uppercase; letter-spacing:.08em; color:#2c3a63; }
  header.lh-header { border-top:4px solid #2c3a63; border-bottom:2px solid #2c3a63; padding:10px 0 8px; margin-bottom:12px; display:flex; justify-content:space-between; align-items:flex-end; gap:16px; position:relative; z-index:1; }
  table { width:100%; border-collapse:collapse; margin-top:8px; position:relative; z-index:1; }
  thead { display: table-header-group; }
  tr { break-inside: avoid; page-break-inside: avoid; }
  th { background:#eef1f7; text-align:left; font-size:9.5px; text-transform:uppercase; letter-spacing:.04em; color:#2c3a63; }
  th, td { border:1px solid #d3d9e6; padding:5px 7px; }
  td.num, th.num { text-align:right; font-variant-numeric: tabular-nums; }
  tbody tr:nth-child(even) { background:rgba(250,251,253,0.85); }
  tfoot td { font-weight:700; background:#f2f5fa; }
  .grid { display:grid; grid-template-columns:repeat(2,1fr); gap:6px 24px; margin:10px 0; position:relative; z-index:1; }
  .field { display:flex; gap:6px; font-size:11px; }
  .field b { min-width:120px; color:#5b6479; font-weight:500; }
  .cards { display:flex; gap:10px; margin:10px 0; flex-wrap:wrap; position:relative; z-index:1; }
  .card { border:1px solid #d3d9e6; border-radius:6px; padding:8px 12px; min-width:150px; background:rgba(255,255,255,0.88); }
  .card span { display:block; font-size:9px; text-transform:uppercase; letter-spacing:.05em; color:#6b7488; }
  .card strong { font-size:14px; }
  footer.lh-footer { margin-top:14px; padding-top:8px; border-top:1px solid #d3d9e6; font-size:9px; color:#6b7488; display:flex; justify-content:space-between; position:relative; z-index:1; }
  .signs { margin-top:34px; display:flex; justify-content:space-between; font-size:10px; position:relative; z-index:1; }
  .signs div { text-align:center; border-top:1px solid #97a0b5; padding-top:4px; width:150px; }
  h3 { font-size:11.5px; margin:14px 0 2px; color:#2c3a63; text-transform:uppercase; letter-spacing:.05em; position:relative; z-index:1; }
  .brand { display:flex; align-items:center; gap:10px; }
  .logo { width:48px; height:48px; border-radius:8px; flex:0 0 auto; object-fit:contain; }
  .watermark { position:fixed; inset:0; display:flex; align-items:center; justify-content:center; z-index:0; pointer-events:none; }
  .watermark img { transform:rotate(-24deg); max-width:58%; max-height:58%; opacity:.065; object-fit:contain; }
  .lh-content { position:relative; z-index:1; }
  @media print { .watermark { display:flex !important; position:fixed !important; } }
`;

export function buildLetterheadWatermark(): string {
  return `<div class="watermark"><img src="${escHtml(getLogoUrl())}" alt="" /></div>`;
}

export function buildLetterheadHeader(
  society: LetterheadSociety | null | undefined,
  docTitle: string,
  rightSubtitle?: string,
  extraMetaHtml = "",
): string {
  const s = resolveSocietyMeta(society);
  return `${buildLetterheadWatermark()}
<header class="lh-header">
  <div class="brand">
    <img class="logo" src="${escHtml(getLogoUrl())}" alt="${escHtml(s.name)}" />
    <div>
      <div class="society">${escHtml(s.name)}</div>
      ${s.location ? `<div class="sub">${escHtml(s.location)}</div>` : ""}
      <div class="sub">Reg. No. ${escHtml(s.regNo)} &nbsp;&bull;&nbsp; ${escHtml(s.contact)}</div>
      ${extraMetaHtml}
    </div>
  </div>
  <div style="text-align:right">
    <div class="doc-title">${escHtml(docTitle)}</div>
    ${rightSubtitle ? `<div class="sub">${escHtml(rightSubtitle)}</div>` : ""}
  </div>
</header>`;
}

export function buildLetterheadFooter(society?: LetterheadSociety | null, leftNote = "Official Society Document"): string {
  const s = resolveSocietyMeta(society);
  const stamp = new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(new Date());
  return `<footer class="lh-footer">
  <span>${escHtml(s.name)} &mdash; ${escHtml(leftNote)}</span>
  <span>Generated ${escHtml(stamp)}</span>
</footer>`;
}

type CachedAssets = {
  logoDataUrl: string;
  watermarkDataUrl: string;
};

let cachedAssetsPromise: Promise<CachedAssets | null> | null = null;

/**
 * Loads /pasbooklogo.jpeg once and pre-renders a low-opacity watermark image
 * so jsPDF can stamp both the crisp header logo and subtle background watermark on every page.
 */
export function getLetterheadPdfAssets(): Promise<CachedAssets | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (cachedAssetsPromise) return cachedAssetsPromise;

  cachedAssetsPromise = new Promise<CachedAssets | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const logoCanvas = document.createElement("canvas");
        logoCanvas.width = img.naturalWidth || 200;
        logoCanvas.height = img.naturalHeight || 200;
        const lCtx = logoCanvas.getContext("2d");
        if (!lCtx) return resolve(null);
        lCtx.drawImage(img, 0, 0);
        const logoDataUrl = logoCanvas.toDataURL("image/jpeg", 0.92);

        const wmCanvas = document.createElement("canvas");
        wmCanvas.width = 400;
        wmCanvas.height = 400;
        const wCtx = wmCanvas.getContext("2d");
        if (!wCtx) return resolve({ logoDataUrl, watermarkDataUrl: logoDataUrl });
        wCtx.fillStyle = "#ffffff";
        wCtx.fillRect(0, 0, 400, 400);
        wCtx.globalAlpha = 0.065;
        wCtx.translate(200, 200);
        wCtx.rotate((-24 * Math.PI) / 180);
        const scale = Math.min(300 / (img.naturalWidth || 200), 300 / (img.naturalHeight || 200));
        const dw = (img.naturalWidth || 200) * scale;
        const dh = (img.naturalHeight || 200) * scale;
        wCtx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
        const watermarkDataUrl = wmCanvas.toDataURL("image/jpeg", 0.85);

        resolve({ logoDataUrl, watermarkDataUrl });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = getLogoUrl();
  });

  return cachedAssetsPromise;
}

export type CachedPdfFonts = {
  regularBase64: string;
  boldBase64: string;
};

let cachedFontsPromise: Promise<CachedPdfFonts | null> | null = null;

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/**
 * Loads local Unicode TTF fonts (/fonts/UnitySans-Regular.ttf & Bold)
 * so jsPDF embeds true ₹ (U+20B9) and Indian currency glyphs without WinAnsi corruption.
 */
export function getLetterheadPdfFonts(): Promise<CachedPdfFonts | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (cachedFontsPromise) return cachedFontsPromise;

  const origin = window.location.origin;
  cachedFontsPromise = Promise.all([
    fetch(`${origin}/fonts/UnitySans-Regular.ttf`).then((r) => (r.ok ? r.arrayBuffer() : null)),
    fetch(`${origin}/fonts/UnitySans-Bold.ttf`).then((r) => (r.ok ? r.arrayBuffer() : null)),
  ])
    .then(([regBuf, boldBuf]) => {
      if (!regBuf || !boldBuf) return null;
      return {
        regularBase64: arrayBufferToBase64(regBuf),
        boldBase64: arrayBufferToBase64(boldBuf),
      };
    })
    .catch(() => null);

  return cachedFontsPromise;
}

let cachedScriptFontPromise: Promise<string> | null = null;

/**
 * Loads Edwardian Script ITC Regular (/fonts/ITCEDSCR.TTF) for Share Certificates.
 * Throws explicitly if unavailable so another font is never silently substituted.
 */
export function getShareCertificateScriptFont(): Promise<string> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Edwardian Script ITC font can only be loaded in browser context."));
  }
  if (cachedScriptFontPromise) return cachedScriptFontPromise;

  const origin = window.location.origin;
  cachedScriptFontPromise = fetch(`${origin}/fonts/ITCEDSCR.TTF`)
    .then(async (r) => {
      if (!r.ok) {
        throw new Error(`Edwardian Script ITC font (ITCEDSCR.TTF) could not be loaded (HTTP ${r.status}).`);
      }
      const buf = await r.arrayBuffer();
      if (!buf || buf.byteLength === 0) {
        throw new Error("Edwardian Script ITC font (ITCEDSCR.TTF) is empty.");
      }
      return arrayBufferToBase64(buf);
    })
    .catch((err) => {
      cachedScriptFontPromise = null;
      throw err instanceof Error
        ? err
        : new Error("Edwardian Script ITC font (ITCEDSCR.TTF) is unavailable.");
    });

  return cachedScriptFontPromise;
}
