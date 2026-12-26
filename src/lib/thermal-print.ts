import { amountInWords, formatDate } from "@/lib/format";
import type { LoanRepaymentReceiptData, PrintSociety } from "@/lib/print";
import {
  isUnityReceiptNativeAvailable,
  printReceiptPdfNative,
  saveReceiptPdfNative,
  shareReceiptPdfNative,
} from "@/lib/unity-receipt-native";

export type LaserPaperSize = "A4" | "A5";
export type ReceiptPaperSize = "58mm" | LaserPaperSize;

export type ThermalReceiptData = {
  receiptNumber: string;
  txnNumber?: string | null;
  txnDate: string | Date;
  txnType: string;
  paymentMode?: string | null;
  amount: number;
  previousBalance?: number | null;
  newBalance: number;
  accountNumber: string;
  memberNumber: string;
  memberName: string;
  narration?: string | null;
  copyLabel?: "MEMBER COPY" | "OFFICE COPY";
  loanAccountNumber?: string | null;
  productName?: string | null;
  principalComponent?: number | null;
  interestComponent?: number | null;
  penaltyComponent?: number | null;
  roundOffComponent?: number | null;
  collectorName?: string | null;
  voucherNumber?: string | null;
  referenceNo?: string | null;
  memberMobile?: string | null;
  hideBalance?: boolean;
};

export function loanReceiptToThermal(
  r: LoanRepaymentReceiptData,
  options?: { hideBalance?: boolean },
): ThermalReceiptData {
  return {
    receiptNumber: r.receipt_number,
    txnNumber: r.txn_number,
    txnDate: r.created_at || r.txn_date,
    txnType: "loan_repayment",
    paymentMode: r.payment_mode,
    amount: Number(r.amount ?? 0),
    previousBalance: r.previous_outstanding != null ? Number(r.previous_outstanding) : null,
    newBalance: Number(r.outstanding_after ?? 0),
    accountNumber: r.application_number,
    loanAccountNumber: r.application_number,
    productName: r.product_name ?? null,
    principalComponent: Number(r.principal_component ?? 0),
    interestComponent: Number(r.interest_component ?? 0),
    penaltyComponent: Number(r.penalty_component ?? 0),
    roundOffComponent: Number(r.round_off_component ?? 0),
    collectorName: r.collector_name ?? null,
    voucherNumber: r.voucher_number ?? null,
    referenceNo: r.reference_no ?? null,
    memberMobile: r.member_mobile ?? null,
    memberNumber: r.member_number,
    memberName: r.member_name,
    narration: r.narration ?? null,
    hideBalance: options?.hideBalance ?? (r.outstanding_after == null && r.previous_outstanding == null),
  };
}

export type PairedBluetoothPrinter = {
  name: string;
  address: string;
};

type UnityPrinterApi = {
  hasBluetoothPermission: () => boolean;
  requestBluetoothPermission: () => void;
  getPairedPrinters: () => string;
  getSavedPrinter: () => string;
  saveDefaultPrinter: (address: string, name: string) => void;
  printEscPosBase64: (macAddress: string, base64Bytes: string) => void;
};

function getUnityPrinter(): UnityPrinterApi | null {
  if (typeof window === "undefined") return null;
  return ((window as unknown as { UnityPrinter?: UnityPrinterApi }).UnityPrinter) ?? null;
}

export function isAndroidNativePrinterAvailable(): boolean {
  return !!getUnityPrinter();
}

export function isWebBluetoothSupported(): boolean {
  return typeof navigator !== "undefined" && "bluetooth" in navigator;
}

export function isWebSerialSupported(): boolean {
  return typeof navigator !== "undefined" && "serial" in navigator;
}

function escHtml(value: unknown): string {
  return String(value ?? "").replace(/[&<>"]/g, (c) =>
    c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : "&quot;",
  );
}

function formatInrPlain(amount: number): string {
  const num = Number(amount || 0);
  return `Rs. ${num.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatInrSymbol(amount: number): string {
  const num = Number(amount || 0);
  return `₹${num.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function getReceiptHeading(txnType: string): { title: string; amountLabel: string; signLabel: string } {
  const t = txnType.toLowerCase();
  if (t === "loan_repayment" || t === "repayment") {
    return { title: "LOAN PAYMENT RECEIPT", amountLabel: "AMOUNT PAID:", signLabel: "Member Sign" };
  }
  if (t === "share_purchase" || t === "share" || t === "shares") {
    return { title: "SHARE PAYMENT RECEIPT", amountLabel: "SHARE VALUE:", signLabel: "Member Sign" };
  }
  if (t === "membership_fee") {
    return { title: "MEMBERSHIP FEE RECEIPT", amountLabel: "AMOUNT:", signLabel: "Member Sign" };
  }
  if (t === "deposit") {
    return { title: "CASH DEPOSIT RECEIPT", amountLabel: "DEPOSITED:", signLabel: "Member Sign" };
  }
  if (t === "withdrawal") {
    return { title: "CASH WITHDRAWAL RECEIPT", amountLabel: "WITHDRAWN:", signLabel: "Receiver Sign" };
  }
  if (t === "interest") {
    return { title: "INTEREST CREDIT RECEIPT", amountLabel: "CREDITED:", signLabel: "Member Sign" };
  }
  if (t === "transfer_out" || t === "transfer_in") {
    return { title: "ACCOUNT TRANSFER RECEIPT", amountLabel: "AMOUNT:", signLabel: "Member Sign" };
  }
  return { title: "TRANSACTION RECEIPT", amountLabel: "AMOUNT:", signLabel: "Member Sign" };
}

function resolveSocietyMeta(society: PrintSociety | null | undefined) {
  return {
    name: society?.name?.trim() || "Unity Mutually Aided Thrift & Credit Co-operative Society Ltd.",
    regNo: society?.registration_number?.trim() || "TG/ADB/MACS/2026-10/CRDT",
    phone: society?.contact_number?.trim() || "+91 94407 77484",
  };
}

function formatReceiptTimestamp(value: string | Date): string {
  const isDateOnly = typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.trim());
  const d = isDateOnly
    ? new Date(`${String(value).trim()}T00:00:00+05:30`)
    : value instanceof Date
      ? value
      : new Date(value);
  if (Number.isNaN(d.getTime())) return String(value ?? "");
  const datePart = formatDate(d);
  if (isDateOnly) return datePart;
  const timePart = d.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  });
  return `${datePart} ${timePart}`;
}

/** Opens the 58mm HTML receipt sized cleanly for the LD0801 USB / Windows driver or Android print spooler. */
export function printThermalReceiptUsb(
  society: PrintSociety | null | undefined,
  data: ThermalReceiptData,
): void {
  if (typeof window === "undefined") return;
  const meta = resolveSocietyMeta(society);
  const heading = getReceiptHeading(data.txnType);
  const copyTag = data.copyLabel ?? "MEMBER COPY";
  const logoSrc = `${window.location.origin}/Cslogo.webp`;
  const fallbackLogo = `${window.location.origin}/pasbooklogo.jpeg`;

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escHtml(heading.title)} - ${escHtml(data.receiptNumber)}</title>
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
      font-size: 10.5px;
      line-height: 1.32;
    }
    .center { text-align: center; }
    .logo-wrap { margin-bottom: 4px; text-align: center; }
    .logo-wrap img {
      width: 46px;
      height: 46px;
      object-fit: contain;
      filter: grayscale(100%) contrast(170%);
    }
    .soc-name { font-size: 11.5px; font-weight: 800; text-transform: uppercase; line-height: 1.2; }
    .soc-sub { font-size: 9.5px; margin-top: 2px; }
    .double-hr { border-top: 2px solid #000; border-bottom: 1px solid #000; height: 4px; margin: 5px 0; }
    .dash-hr { border-top: 1px dashed #000; margin: 5px 0; }
    .doc-title { font-size: 11.5px; font-weight: 800; letter-spacing: 0.3px; }
    .copy-tag { font-size: 9.5px; font-weight: 700; margin-top: 1px; }
    .kv { display: flex; justify-content: space-between; gap: 6px; margin: 1.5px 0; }
    .kv .k { white-space: nowrap; }
    .kv .v { font-weight: 700; text-align: right; word-break: break-word; }
    .amt-row { font-size: 12.5px; font-weight: 800; margin: 3px 0; }
    .bal-row { font-size: 11.5px; font-weight: 800; }
    .signs { display: flex; justify-content: space-between; margin-top: 16px; font-size: 9.5px; }
    .signs div { border-top: 1px solid #000; padding-top: 2px; min-width: 21mm; text-align: center; }
    .footer { text-align: center; font-size: 9.5px; margin-top: 4px; }
  </style>
</head>
<body>
  <div class="logo-wrap">
    <img src="${escHtml(logoSrc)}" onerror="this.onerror=null;this.src='${escHtml(fallbackLogo)}';" alt="Logo" />
  </div>
  <div class="center">
    <div class="soc-name">${escHtml(meta.name)}</div>
    <div class="soc-sub">Reg: ${escHtml(meta.regNo)}</div>
    <div class="soc-sub">Tel: ${escHtml(meta.phone)}</div>
  </div>
  <div class="double-hr"></div>
  <div class="center">
    <div class="doc-title">${escHtml(heading.title)}</div>
    <div class="copy-tag">[ ${escHtml(copyTag)} ]</div>
  </div>
  <div class="dash-hr"></div>

  <div class="kv"><span class="k">Receipt No:</span><span class="v">${escHtml(data.receiptNumber)}</span></div>
  <div class="kv"><span class="k">Date:</span><span class="v">${escHtml(formatReceiptTimestamp(data.txnDate))}</span></div>
  ${data.txnNumber ? `<div class="kv"><span class="k">Txn ID:</span><span class="v">${escHtml(data.txnNumber)}</span></div>` : ""}
  <div class="dash-hr"></div>

  <div class="kv"><span class="k">Member No:</span><span class="v">${escHtml(data.memberNumber)}</span></div>
  <div class="kv"><span class="k">Name:</span><span class="v">${escHtml(data.memberName)}</span></div>
  <div class="kv"><span class="k">${data.loanAccountNumber ? "Loan A/c:" : "A/c No:"}</span><span class="v">${escHtml(data.accountNumber)}</span></div>
  ${data.productName ? `<div class="kv"><span class="k">Product:</span><span class="v">${escHtml(data.productName)}</span></div>` : ""}
  <div class="kv"><span class="k">Mode:</span><span class="v">${escHtml((data.paymentMode || "cash").toUpperCase())}${data.referenceNo ? ` (${escHtml(data.referenceNo)})` : ""}</span></div>
  <div class="dash-hr"></div>

  ${
    !data.hideBalance && data.previousBalance != null
      ? `<div class="kv"><span class="k">${data.loanAccountNumber ? "Prev. Outst.:" : "Prev. Bal:"}</span><span class="v">${escHtml(formatInrSymbol(data.previousBalance))}</span></div>`
      : ""
  }
  ${
    data.principalComponent != null
      ? `<div class="kv"><span class="k">Principal:</span><span class="v">${escHtml(formatInrSymbol(data.principalComponent))}</span></div>`
      : ""
  }
  ${
    data.interestComponent != null
      ? `<div class="kv"><span class="k">Interest:</span><span class="v">${escHtml(formatInrSymbol(data.interestComponent))}</span></div>`
      : ""
  }
  ${
    data.penaltyComponent != null && Number(data.penaltyComponent) > 0
      ? `<div class="kv"><span class="k">Penalty:</span><span class="v">${escHtml(formatInrSymbol(data.penaltyComponent))}</span></div>`
      : ""
  }
  ${
    data.roundOffComponent != null && Number(data.roundOffComponent) !== 0
      ? `<div class="kv"><span class="k">Round-Off:</span><span class="v">${escHtml(formatInrSymbol(data.roundOffComponent))}</span></div>`
      : ""
  }
  <div class="kv amt-row"><span class="k">${escHtml(heading.amountLabel)}</span><span class="v">${escHtml(formatInrSymbol(data.amount))}</span></div>
  ${
    !data.hideBalance
      ? `<div class="kv bal-row"><span class="k">${data.loanAccountNumber ? "REM. OUTST.:" : "NEW BAL:"}</span><span class="v">${escHtml(formatInrSymbol(data.newBalance))}</span></div>`
      : ""
  }
  ${data.collectorName ? `<div class="kv"><span class="k">Collected By:</span><span class="v">${escHtml(data.collectorName)}</span></div>` : ""}
  ${data.narration ? `<div class="dash-hr"></div><div style="font-size:9.5px;"><b>Note:</b> ${escHtml(data.narration)}</div>` : ""}
  <div class="dash-hr"></div>

  <div class="signs">
    <div>${escHtml(heading.signLabel)}</div>
    <div>Cashier Sign</div>
  </div>
  <div class="dash-hr"></div>
  <div class="footer">
    ${data.txnType.toLowerCase() === "withdrawal" ? "Please count cash before leaving" : "Thank you for choosing Unity Society"}
    <div>* Computer Generated Receipt *</div>
  </div>

</body>
</html>`;

  const w = window.open("", "_blank", "width=360,height=680");
  if (!w) {
    throw new Error("Pop-up blocked. Please allow pop-ups to open the print dialog.");
  }
  w.document.write(html);
  w.document.close();
  // Start printing from the opener even when inline scripts are blocked.
  const logo = w.document.images[0];
  const print = () => {
    if (!w.closed) w.print();
  };
  const ready = logo?.decode().catch(() => {}) ?? Promise.resolve();
  void Promise.race([ready, new Promise(resolve => setTimeout(resolve, 1500))]).then(print);
}

/** Converts the society logo image into a 1-bit ESC/POS GS v 0 raster command for LD0801 (96x96 monochrome). */
async function loadLogoEscPosRaster(): Promise<number[]> {
  if (typeof window === "undefined") return [];
  const tryLoad = (src: string) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("logo_load_failed"));
      img.src = src;
    });

  let img: HTMLImageElement;
  try {
    img = await tryLoad(`${window.location.origin}/Cslogo.webp`);
  } catch {
    try {
      img = await tryLoad(`${window.location.origin}/pasbooklogo.jpeg`);
    } catch {
      return [];
    }
  }

  const width = 96; // multiple of 8 (12 bytes per row)
  const height = 96;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return [];

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  const imgData = ctx.getImageData(0, 0, width, height).data;
  const bytesPerRow = width / 8;
  const raster: number[] = [0x1d, 0x76, 0x30, 0x00, bytesPerRow & 0xff, (bytesPerRow >> 8) & 0xff, height & 0xff, (height >> 8) & 0xff];

  for (let y = 0; y < height; y++) {
    for (let xByte = 0; xByte < bytesPerRow; xByte++) {
      let b = 0;
      for (let bit = 0; bit < 8; bit++) {
        const x = xByte * 8 + bit;
        const idx = (y * width + x) * 4;
        const alpha = imgData[idx + 3] ?? 255;
        const r = imgData[idx] ?? 255;
        const g = imgData[idx + 1] ?? 255;
        const bl = imgData[idx + 2] ?? 255;
        const lum = alpha < 128 ? 255 : 0.299 * r + 0.587 * g + 0.114 * bl;
        if (lum < 175) {
          b |= 1 << (7 - bit);
        }
      }
      raster.push(b);
    }
  }
  return raster;
}

const COLS = 32; // Standard character width on 58mm LD0801 thermal paper

function padKvLine(left: string, right: string): string {
  const l = left.trim();
  const r = right.trim();
  if (l.length + r.length + 1 <= COLS) {
    return l + " ".repeat(COLS - l.length - r.length) + r;
  }
  const maxLeft = Math.max(8, COLS - r.length - 1);
  return `${l.slice(0, maxLeft)} ${r.slice(0, COLS - maxLeft - 1)}`;
}

function wrapText(text: string, width = COLS): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let curr = "";
  for (const w of words) {
    if (!curr) {
      curr = w;
    } else if (curr.length + 1 + w.length <= width) {
      curr += " " + w;
    } else {
      lines.push(curr);
      curr = w;
    }
  }
  if (curr) lines.push(curr);
  return lines.length ? lines : [""];
}

function encodeAscii(str: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    out.push(code >= 0x20 && code <= 0x7e ? code : code === 0x0a ? 0x0a : 0x20);
  }
  return out;
}

/** Builds raw 32-column ESC/POS byte payload (with monochrome society logo) for LD0801. */
export async function buildEscPosReceiptBytes(
  society: PrintSociety | null | undefined,
  data: ThermalReceiptData,
): Promise<Uint8Array> {
  const meta = resolveSocietyMeta(society);
  const heading = getReceiptHeading(data.txnType);
  const copyTag = `[ ${data.copyLabel ?? "MEMBER COPY"} ]`;
  const logoRaster = await loadLogoEscPosRaster();

  const bytes: number[] = [];
  const push = (...arr: number[]) => bytes.push(...arr);
  const line = (s = "") => push(...encodeAscii(s + "\n"));
  const center = () => push(0x1b, 0x61, 0x01);
  const left = () => push(0x1b, 0x61, 0x00);
  const boldOn = () => push(0x1b, 0x45, 0x01);
  const boldOff = () => push(0x1b, 0x45, 0x00);

  // Initialize printer
  push(0x1b, 0x40);

  // Logo + Society header
  center();
  if (logoRaster.length > 0) {
    push(...logoRaster);
    line("");
  }
  boldOn();
  for (const l of wrapText(meta.name.toUpperCase())) line(l);
  boldOff();
  line(`Reg: ${meta.regNo}`);
  line(`Tel: ${meta.phone}`);
  line("================================");

  boldOn();
  line(heading.title);
  boldOff();
  line(copyTag);
  line("--------------------------------");

  left();
  line(padKvLine("Receipt No:", data.receiptNumber));
  line(padKvLine("Date:", formatReceiptTimestamp(data.txnDate)));
  if (data.txnNumber) line(padKvLine("Txn ID:", data.txnNumber));
  line("--------------------------------");

  line(padKvLine("Member No:", data.memberNumber));
  line(padKvLine("Name:", data.memberName));
  line(padKvLine(data.loanAccountNumber ? "Loan A/c:" : "A/c No:", data.accountNumber));
  if (data.productName) line(padKvLine("Product:", data.productName));
  line(padKvLine("Mode:", (data.paymentMode || "cash").toUpperCase()));
  line("--------------------------------");

  if (!data.hideBalance && data.previousBalance != null) {
    line(padKvLine(data.loanAccountNumber ? "Prev. Outst.:" : "Prev. Bal:", formatInrPlain(data.previousBalance)));
  }
  if (data.principalComponent != null) {
    line(padKvLine("Principal:", formatInrPlain(data.principalComponent)));
  }
  if (data.interestComponent != null) {
    line(padKvLine("Interest:", formatInrPlain(data.interestComponent)));
  }
  if (data.penaltyComponent != null && Number(data.penaltyComponent) > 0) {
    line(padKvLine("Penalty:", formatInrPlain(data.penaltyComponent)));
  }
  if (data.roundOffComponent != null && Number(data.roundOffComponent) !== 0) {
    line(padKvLine("Round-Off:", formatInrPlain(data.roundOffComponent)));
  }
  boldOn();
  line(padKvLine(heading.amountLabel, formatInrPlain(data.amount)));
  if (!data.hideBalance) {
    line(padKvLine(data.loanAccountNumber ? "REM. OUTST.:" : "NEW BAL:", formatInrPlain(data.newBalance)));
  }
  boldOff();
  if (data.collectorName) {
    line(padKvLine("Collected By:", data.collectorName));
  }

  if (data.narration) {
    line("--------------------------------");
    for (const l of wrapText(`Note: ${data.narration}`)) line(l);
  }

  line("--------------------------------");
  line("");
  line("");
  line(padKvLine(heading.signLabel, "Cashier Sign"));
  line("--------------------------------");

  center();
  if (data.txnType.toLowerCase() === "withdrawal") {
    line("Count cash before leaving");
  } else {
    for (const l of wrapText("Thank you for choosing Unity Society")) line(l);
  }
  line("* Computer Generated Receipt *");

  // Feed paper cleanly past tear bar
  push(0x1b, 0x64, 0x04);

  return new Uint8Array(bytes);
}

function uint8ToBase64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]!);
  }
  return btoa(bin);
}

/** Reads paired Android Bluetooth printers via UnityPrinter bridge. */
export function getAndroidPairedPrinters(): {
  ok: boolean;
  error?: string | undefined;
  printers: PairedBluetoothPrinter[];
  saved?: PairedBluetoothPrinter | undefined;
} {
  const api = getUnityPrinter();
  if (!api) return { ok: false, error: "not_android_apk", printers: [] };
  if (!api.hasBluetoothPermission()) {
    api.requestBluetoothPermission();
    return { ok: false, error: "permission_requested", printers: [] };
  }
  try {
    const res = JSON.parse(api.getPairedPrinters()) as {
      ok: boolean;
      error?: string;
      printers?: PairedBluetoothPrinter[];
    };
    const savedRaw = JSON.parse(api.getSavedPrinter()) as { address?: string; name?: string };
    return {
      ok: !!res.ok,
      error: res.error,
      printers: res.printers ?? [],
      saved: savedRaw.address ? { address: savedRaw.address, name: savedRaw.name || savedRaw.address } : undefined,
    };
  } catch {
    return { ok: false, error: "parse_error", printers: [] };
  }
}

export function saveDefaultAndroidPrinter(printer: PairedBluetoothPrinter): void {
  const api = getUnityPrinter();
  if (api) api.saveDefaultPrinter(printer.address, printer.name);
}

/** Sends ESC/POS receipt over Android Bluetooth SPP (classic LD0801) or Web Bluetooth (Chrome). */
export async function printThermalReceiptBluetooth(
  society: PrintSociety | null | undefined,
  data: ThermalReceiptData,
  macAddress?: string,
): Promise<{ ok: boolean; message: string }> {
  const escPos = await buildEscPosReceiptBytes(society, data);
  const api = getUnityPrinter();

  if (api) {
    let targetMac = macAddress;
    if (!targetMac) {
      const info = getAndroidPairedPrinters();
      if (!info.ok) {
        return {
          ok: false,
          message:
            info.error === "permission_requested"
              ? "Please allow Nearby Devices permission and tap Bluetooth Print again."
              : info.error === "bluetooth_disabled"
                ? "Please turn ON Bluetooth and pair your LD0801 printer first."
                : "No Bluetooth printer ready.",
        };
      }
      targetMac =
        info.saved?.address ||
        info.printers.find((p) => /ld0801|seznik|printer|pos|mpt|rp/i.test(p.name))?.address ||
        info.printers[0]?.address;
    }

    if (!targetMac) {
      return { ok: false, message: "No paired Bluetooth printer found. Pair LD0801 in phone Bluetooth settings first." };
    }

    return new Promise((resolve) => {
      const timeout = setTimeout(() => {
        window.removeEventListener("unityPrintResult", onResult as EventListener);
        resolve({ ok: false, message: "Printer timed out. Ensure LD0801 is powered ON and in range." });
      }, 15000);

      function onResult(ev: CustomEvent<{ ok: boolean; message: string }>) {
        clearTimeout(timeout);
        window.removeEventListener("unityPrintResult", onResult as EventListener);
        resolve(ev.detail ?? { ok: false, message: "Unknown printer response" });
      }

      window.addEventListener("unityPrintResult", onResult as EventListener);
      api.printEscPosBase64(targetMac!, uint8ToBase64(escPos));
    });
  }

  // Fallback for Chrome / Edge Web Bluetooth BLE thermal printers
  if (!isWebBluetoothSupported()) {
    throw new Error("Bluetooth direct printing requires Android APK or Chrome/Edge with Web Bluetooth enabled.");
  }

  type BleDevice = {
    gatt?: {
      connect: () => Promise<{
        getPrimaryServices: () => Promise<
          Array<{
            getCharacteristics: () => Promise<
              Array<{ properties: { write?: boolean; writeWithoutResponse?: boolean }; writeValue: (v: BufferSource) => Promise<void> }>
            >;
          }>
        >;
      }>;
    };
    name?: string;
  };

  const btNav = navigator as unknown as { bluetooth: { requestDevice: (opts: unknown) => Promise<BleDevice> } };
  const device = await btNav.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: [
      "000018f0-0000-1000-8000-00805f9b34fb",
      "0000fff0-0000-1000-8000-00805f9b34fb",
      "0000ffe0-0000-1000-8000-00805f9b34fb",
      "49535343-fe7d-4ae5-8fa9-9fafd205e455",
      "e7810a71-73ae-499d-8c15-faa9aef0c3f2",
    ],
  });

  const server = await device.gatt?.connect();
  if (!server) throw new Error("Unable to connect to Bluetooth printer GATT server.");

  const services = await server.getPrimaryServices();
  let writableChar: { properties: { write?: boolean; writeWithoutResponse?: boolean }; writeValue: (v: BufferSource) => Promise<void> } | null = null;
  for (const svc of services) {
    const chars = await svc.getCharacteristics();
    for (const ch of chars) {
      if (ch.properties.writeWithoutResponse || ch.properties.write) {
        writableChar = ch;
        break;
      }
    }
    if (writableChar) break;
  }

  if (!writableChar) {
    throw new Error("No writable print characteristic found on Bluetooth device. Use Android APK SPP mode for LD0801.");
  }

  const chunk = 100;
  for (let i = 0; i < escPos.length; i += chunk) {
    await writableChar.writeValue(escPos.slice(i, i + chunk));
    await new Promise((r) => setTimeout(r, 20));
  }
  return { ok: true, message: `Printed via Bluetooth to ${device.name || "LD0801"}` };
}

/** Direct USB Serial ESC/POS printing in Chrome / Edge Desktop without a print dialog. */
export async function printThermalReceiptUsbSerial(
  society: PrintSociety | null | undefined,
  data: ThermalReceiptData,
): Promise<{ ok: boolean; message: string }> {
  if (!isWebSerialSupported()) {
    throw new Error("Direct USB Serial requires Chrome or Edge on desktop. Use USB System Print instead.");
  }
  const escPos = await buildEscPosReceiptBytes(society, data);
  const serNav = navigator as unknown as {
    serial: {
      requestPort: () => Promise<{
        open: (opts: { baudRate: number }) => Promise<void>;
        writable: WritableStream<Uint8Array>;
        close: () => Promise<void>;
      }>;
    };
  };
  const port = await serNav.serial.requestPort();
  await port.open({ baudRate: 9600 });
  const writer = port.writable.getWriter();
  try {
    await writer.write(escPos);
  } finally {
    writer.releaseLock();
    await port.close();
  }
  return { ok: true, message: "Printed via USB Serial ESC/POS" };
}

function buildLaserReceiptHtml(
  society: PrintSociety | null | undefined,
  data: ThermalReceiptData,
  paperSize: LaserPaperSize,
): string {
  const meta = resolveSocietyMeta(society);
  const heading = getReceiptHeading(data.txnType);
  const copyTag = data.copyLabel ?? "MEMBER COPY";
  const logoSrc = typeof window !== "undefined" ? `${window.location.origin}/Cslogo.webp` : "/Cslogo.webp";
  const fallbackLogo = typeof window !== "undefined" ? `${window.location.origin}/pasbooklogo.jpeg` : "/pasbooklogo.jpeg";
  const isA5 = paperSize === "A5";

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escHtml(heading.title)} - ${escHtml(data.receiptNumber)}</title>
  <style>
    @page { size: ${paperSize} portrait; margin: ${isA5 ? "10mm" : "14mm"}; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body {
      margin: 0 auto;
      padding: 0;
      max-width: ${isA5 ? "128mm" : "180mm"};
      color: #0f172a;
      background: #ffffff;
      font-family: "Inter", "Segoe UI", Arial, sans-serif;
      font-size: ${isA5 ? "11px" : "12.5px"};
      line-height: 1.45;
    }
    .sheet {
      border: 1.5px solid #cbd5e1;
      border-radius: 8px;
      padding: ${isA5 ? "14px 16px" : "20px 24px"};
    }
    .header {
      display: flex;
      align-items: center;
      gap: 14px;
      border-bottom: 2px solid #0f2357;
      padding-bottom: 10px;
    }
    .header img { width: ${isA5 ? "46px" : "56px"}; height: ${isA5 ? "46px" : "56px"}; object-fit: contain; }
    .soc-name { font-size: ${isA5 ? "14px" : "17px"}; font-weight: 800; color: #0f2357; text-transform: uppercase; line-height: 1.2; }
    .soc-sub { font-size: ${isA5 ? "10px" : "11.5px"}; color: #475569; margin-top: 2px; }
    .title-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin: 12px 0;
      padding: 6px 10px;
      background: #f1f5f9;
      border-radius: 6px;
    }
    .doc-title { font-size: ${isA5 ? "12.5px" : "14px"}; font-weight: 800; color: #0f2357; }
    .copy-pill { font-size: 10px; font-weight: 700; padding: 2px 8px; border: 1px solid #94a3b8; border-radius: 999px; color: #1e293b; }
    .grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px 16px;
      margin-bottom: 12px;
    }
    .field { border-bottom: 1px dashed #e2e8f0; padding-bottom: 4px; }
    .field b { display: block; font-size: 10px; text-transform: uppercase; color: #64748b; }
    .field span { font-weight: 600; color: #0f172a; }
    .summary {
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 10px 12px;
      background: #f8fafc;
      margin-bottom: 10px;
    }
    .s-row { display: flex; justify-content: space-between; padding: 3px 0; }
    .s-row.total { border-top: 1.5px solid #0f2357; margin-top: 4px; padding-top: 6px; font-size: ${isA5 ? "13px" : "15px"}; font-weight: 800; color: #0f2357; }
    .words { font-size: ${isA5 ? "10.5px" : "11.5px"}; padding: 6px 10px; background: #f8fafc; border-left: 3px solid #1d4ed8; margin-bottom: 16px; }
    .signs { display: flex; justify-content: space-between; margin-top: ${isA5 ? "28px" : "40px"}; font-size: 11px; }
    .signs div { border-top: 1px solid #334155; padding-top: 4px; min-width: 110px; text-align: center; }
    .foot { margin-top: 12px; border-top: 1px dashed #cbd5e1; padding-top: 6px; text-align: center; font-size: 10px; color: #64748b; }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <img src="${escHtml(logoSrc)}" onerror="this.onerror=null;this.src='${escHtml(fallbackLogo)}';" alt="Logo" />
      <div>
        <div class="soc-name">${escHtml(meta.name)}</div>
        <div class="soc-sub">Reg No: ${escHtml(meta.regNo)} · Tel: ${escHtml(meta.phone)}</div>
      </div>
    </div>
    <div class="title-bar">
      <span class="doc-title">${escHtml(heading.title)}</span>
      <span class="copy-pill">${escHtml(copyTag)}</span>
    </div>
    <div class="grid">
      <div class="field"><b>Receipt No</b><span>${escHtml(data.receiptNumber)}</span></div>
      <div class="field"><b>Date & Time</b><span>${escHtml(formatReceiptTimestamp(data.txnDate))}</span></div>
      ${data.txnNumber ? `<div class="field"><b>Transaction ID</b><span>${escHtml(data.txnNumber)}</span></div>` : ""}
      ${data.voucherNumber ? `<div class="field"><b>Voucher No</b><span>${escHtml(data.voucherNumber)}</span></div>` : ""}
      <div class="field"><b>Member Name</b><span>${escHtml(data.memberName)}</span></div>
      <div class="field"><b>Member ID</b><span>${escHtml(data.memberNumber)}</span></div>
      <div class="field"><b>${data.loanAccountNumber ? "Loan Account No" : "Account No"}</b><span>${escHtml(data.accountNumber)}</span></div>
      <div class="field"><b>Payment Mode</b><span style="text-transform:uppercase">${escHtml(data.paymentMode || "cash")}${data.referenceNo ? ` (${escHtml(data.referenceNo)})` : ""}</span></div>
      ${data.productName ? `<div class="field"><b>Product</b><span>${escHtml(data.productName)}</span></div>` : ""}
      ${data.collectorName ? `<div class="field"><b>Collected By</b><span>${escHtml(data.collectorName)}</span></div>` : ""}
    </div>
    <div class="summary">
      ${!data.hideBalance && data.previousBalance != null ? `<div class="s-row"><span>${data.loanAccountNumber ? "Previous Outstanding" : "Previous Balance"}</span><strong>${escHtml(formatInrSymbol(data.previousBalance))}</strong></div>` : ""}
      ${data.principalComponent != null ? `<div class="s-row"><span>Principal Paid</span><strong>${escHtml(formatInrSymbol(data.principalComponent))}</strong></div>` : ""}
      ${data.interestComponent != null ? `<div class="s-row"><span>Interest Paid</span><strong>${escHtml(formatInrSymbol(data.interestComponent))}</strong></div>` : ""}
      ${data.penaltyComponent != null && Number(data.penaltyComponent) > 0 ? `<div class="s-row"><span>Penalty / Charges</span><strong>${escHtml(formatInrSymbol(data.penaltyComponent))}</strong></div>` : ""}
      ${data.roundOffComponent != null && Number(data.roundOffComponent) !== 0 ? `<div class="s-row"><span>Round-Off</span><strong>${escHtml(formatInrSymbol(data.roundOffComponent))}</strong></div>` : ""}
      <div class="s-row total"><span>${escHtml(heading.amountLabel.replace(/:$/, ""))}</span><span>${escHtml(formatInrSymbol(data.amount))}</span></div>
      ${!data.hideBalance ? `<div class="s-row"><span>${data.loanAccountNumber ? "Remaining Outstanding" : "New Balance"}</span><strong>${escHtml(formatInrSymbol(data.newBalance))}</strong></div>` : ""}
    </div>
    <div class="words"><b>Amount in Words:</b> ${escHtml(amountInWords(data.amount))}</div>
    ${data.narration ? `<div style="font-size:11px;margin-bottom:8px;"><b>Remarks:</b> ${escHtml(data.narration)}</div>` : ""}
    <div class="signs">
      <div>${escHtml(heading.signLabel)}</div>
      <div>Authorized Signatory</div>
    </div>
    <div class="foot">
      ${data.txnType.toLowerCase() === "withdrawal" ? "Please count cash before leaving." : "Thank you for choosing Unity Society"} · Computer Generated Receipt
    </div>
  </div>
</body>
</html>`;
}

export async function generateThermalReceiptPdf(
  society: PrintSociety | null | undefined,
  data: ThermalReceiptData,
  paperSize: ReceiptPaperSize = "A4",
): Promise<{ blob: Blob; base64: string; filename: string }> {
  const { jsPDF } = await import("jspdf");
  const meta = resolveSocietyMeta(society);
  const heading = getReceiptHeading(data.txnType);
  const copyTag = data.copyLabel ?? "MEMBER COPY";
  const safeReceipt = String(data.receiptNumber || "receipt").replace(/[^a-z0-9_-]/gi, "-");
  const filename = `Receipt-${safeReceipt}.pdf`;

  if (paperSize === "58mm") {
    const doc = new jsPDF({ unit: "mm", format: [58, 130] });
    let y = 7;
    const cx = 29;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    const socLines = doc.splitTextToSize(meta.name.toUpperCase(), 52) as string[];
    doc.text(socLines, cx, y, { align: "center" });
    y += socLines.length * 3.6 + 1;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.5);
    doc.text(`Reg: ${meta.regNo}`, cx, y, { align: "center" });
    y += 3;
    doc.text(`Tel: ${meta.phone}`, cx, y, { align: "center" });
    y += 3;
    doc.line(3, y, 55, y);
    y += 4;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.text(heading.title, cx, y, { align: "center" });
    y += 3.5;
    doc.setFontSize(6.5);
    doc.text(`[ ${copyTag} ]`, cx, y, { align: "center" });
    y += 3;
    doc.line(3, y, 55, y);
    y += 4;

    const kv = (k: string, v: string, bold = false) => {
      doc.setFont("helvetica", bold ? "bold" : "normal");
      doc.setFontSize(bold ? 7.5 : 6.8);
      doc.text(k, 3, y);
      doc.text(String(v).slice(0, 26), 55, y, { align: "right" });
      y += 3.6;
    };

    kv("Receipt No:", data.receiptNumber, true);
    kv("Date:", formatReceiptTimestamp(data.txnDate));
    if (data.txnNumber) kv("Txn ID:", data.txnNumber);
    kv("Member No:", data.memberNumber);
    kv("Name:", data.memberName);
    kv(data.loanAccountNumber ? "Loan A/c:" : "A/c No:", data.accountNumber);
    kv("Mode:", (data.paymentMode || "cash").toUpperCase());
    doc.line(3, y - 1, 55, y - 1);
    y += 2;
    if (!data.hideBalance && data.previousBalance != null) {
      kv(data.loanAccountNumber ? "Prev. Outst.:" : "Prev. Bal:", formatInrPlain(data.previousBalance));
    }
    if (data.principalComponent != null) kv("Principal:", formatInrPlain(data.principalComponent));
    if (data.interestComponent != null) kv("Interest:", formatInrPlain(data.interestComponent));
    if (data.penaltyComponent != null && Number(data.penaltyComponent) > 0) {
      kv("Penalty:", formatInrPlain(data.penaltyComponent));
    }
    kv(heading.amountLabel, formatInrPlain(data.amount), true);
    if (!data.hideBalance) {
      kv(data.loanAccountNumber ? "REM. OUTST.:" : "NEW BAL:", formatInrPlain(data.newBalance), true);
    }
    if (data.narration) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(6.5);
      const noteLines = doc.splitTextToSize(`Note: ${data.narration}`, 52) as string[];
      doc.text(noteLines, 3, y);
      y += noteLines.length * 3;
    }
    y += 3;
    doc.line(3, y, 55, y);
    y += 4;
    doc.setFontSize(6.5);
    doc.text("* Computer Generated Receipt *", cx, y, { align: "center" });

    const blob = doc.output("blob");
    const dataUri = doc.output("datauristring");
    const base64 = dataUri.split(",")[1] ?? "";
    return { blob, base64, filename };
  }

  const isA5 = paperSize === "A5";
  const doc = new jsPDF({ unit: "mm", format: isA5 ? "a5" : "a4", orientation: "portrait" });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = isA5 ? 12 : 16;
  const contentW = pageW - margin * 2;
  let y = margin + 4;

  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(margin - 2, margin - 2, contentW + 4, isA5 ? 150 : 170, 2, 2);

  doc.setTextColor(15, 35, 87);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(isA5 ? 11.5 : 14);
  const titleLines = doc.splitTextToSize(meta.name.toUpperCase(), contentW) as string[];
  doc.text(titleLines, pageW / 2, y, { align: "center" });
  y += titleLines.length * (isA5 ? 4.8 : 5.8);

  doc.setTextColor(71, 85, 105);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(isA5 ? 8 : 9);
  doc.text(`Reg No: ${meta.regNo}  |  Tel: ${meta.phone}`, pageW / 2, y, { align: "center" });
  y += 4;

  doc.setDrawColor(15, 35, 87);
  doc.setLineWidth(0.5);
  doc.line(margin, y, pageW - margin, y);
  y += 6;

  doc.setFillColor(241, 245, 249);
  doc.rect(margin, y - 4, contentW, 8, "F");
  doc.setTextColor(15, 35, 87);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(isA5 ? 10 : 11.5);
  doc.text(heading.title, margin + 2, y + 1.5);
  doc.setFontSize(8);
  doc.text(`[ ${copyTag} ]`, pageW - margin - 2, y + 1.5, { align: "right" });
  y += 10;

  doc.setTextColor(15, 23, 42);
  const row = (label: string, val: string, bold = false) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(isA5 ? 8.5 : 9.5);
    doc.setTextColor(100, 116, 139);
    doc.text(label, margin + 2, y);
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setTextColor(15, 23, 42);
    doc.text(String(val), pageW - margin - 2, y, { align: "right" });
    y += isA5 ? 5.2 : 6;
  };

  row("Receipt Number", data.receiptNumber, true);
  row("Date & Time", formatReceiptTimestamp(data.txnDate));
  if (data.txnNumber) row("Transaction ID", data.txnNumber);
  if (data.voucherNumber) row("Voucher No", data.voucherNumber);
  row("Member Name", data.memberName, true);
  row("Member ID", data.memberNumber);
  row(data.loanAccountNumber ? "Loan Account No" : "Account No", data.accountNumber);
  if (data.productName) row("Product", data.productName);
  row("Payment Mode", `${(data.paymentMode || "cash").toUpperCase()}${data.referenceNo ? ` (${data.referenceNo})` : ""}`);
  if (data.collectorName) row("Collected By", data.collectorName);

  y += 1;
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.line(margin, y, pageW - margin, y);
  y += 5;

  if (!data.hideBalance && data.previousBalance != null) {
    row(data.loanAccountNumber ? "Previous Outstanding" : "Previous Balance", formatInrPlain(data.previousBalance));
  }
  if (data.principalComponent != null) row("Principal Paid", formatInrPlain(data.principalComponent));
  if (data.interestComponent != null) row("Interest Paid", formatInrPlain(data.interestComponent));
  if (data.penaltyComponent != null && Number(data.penaltyComponent) > 0) {
    row("Penalty / Charges", formatInrPlain(data.penaltyComponent));
  }
  if (data.roundOffComponent != null && Number(data.roundOffComponent) !== 0) {
    row("Round-Off", formatInrPlain(data.roundOffComponent));
  }
  row(heading.amountLabel.replace(/:$/, ""), formatInrPlain(data.amount), true);
  if (!data.hideBalance) {
    row(data.loanAccountNumber ? "Remaining Outstanding" : "New Balance", formatInrPlain(data.newBalance), true);
  }

  y += 2;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(isA5 ? 8 : 8.8);
  const words = doc.splitTextToSize(`Amount in Words: ${amountInWords(data.amount)}`, contentW - 4) as string[];
  doc.text(words, margin + 2, y);
  y += words.length * 4 + 2;

  if (data.narration) {
    const notes = doc.splitTextToSize(`Remarks: ${data.narration}`, contentW - 4) as string[];
    doc.text(notes, margin + 2, y);
    y += notes.length * 4 + 2;
  }

  y += 10;
  doc.setDrawColor(148, 163, 184);
  doc.line(margin + 2, y, margin + 45, y);
  doc.line(pageW - margin - 45, y, pageW - margin - 2, y);
  y += 4;
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(heading.signLabel, margin + 23, y, { align: "center" });
  doc.text("Authorized Signatory", pageW - margin - 23, y, { align: "center" });
  y += 8;
  doc.text("Thank you for choosing Unity Society · Computer Generated Receipt", pageW / 2, y, {
    align: "center",
  });

  const blob = doc.output("blob");
  const dataUri = doc.output("datauristring");
  const base64 = dataUri.split(",")[1] ?? "";
  return { blob, base64, filename };
}

/** Prints a properly aligned A4 or A5 receipt through the OS/Android system print dialog (Laser, Inkjet, or Bluetooth-enabled normal printers). */
export async function printReceiptLaser(
  society: PrintSociety | null | undefined,
  data: ThermalReceiptData,
  paperSize: LaserPaperSize = "A4",
): Promise<void> {
  if (typeof window === "undefined") return;
  if (isUnityReceiptNativeAvailable()) {
    const { base64, filename } = await generateThermalReceiptPdf(society, data, paperSize);
    await printReceiptPdfNative({ base64, filename, paperSize });
    return;
  }

  const html = buildLaserReceiptHtml(society, data, paperSize);
  const w = window.open("", "_blank", paperSize === "A5" ? "width=620,height=840" : "width=820,height=980");
  if (w) {
    w.document.write(html);
    w.document.close();
    const logo = w.document.images[0];
    const ready = logo?.decode().catch(() => {}) ?? Promise.resolve();
    void Promise.race([ready, new Promise((resolve) => setTimeout(resolve, 1200))]).then(() => {
      if (!w.closed) w.print();
    });
    return;
  }

  const iframe = document.createElement("iframe");
  iframe.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";
  iframe.setAttribute("aria-hidden", "true");
  document.body.appendChild(iframe);
  const doc = iframe.contentDocument;
  if (doc) {
    doc.open();
    doc.write(html);
    doc.close();
    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => iframe.remove(), 2500);
    }, 250);
  } else {
    iframe.remove();
    throw new Error("Could not open system print dialog.");
  }
}

export async function downloadReceiptPdf(
  society: PrintSociety | null | undefined,
  data: ThermalReceiptData,
  paperSize: ReceiptPaperSize = "A4",
): Promise<string> {
  const { blob, base64, filename } = await generateThermalReceiptPdf(society, data, paperSize);
  if (isUnityReceiptNativeAvailable()) {
    await saveReceiptPdfNative({ base64, filename });
    return filename;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return filename;
}

export async function shareReceiptPdf(
  society: PrintSociety | null | undefined,
  data: ThermalReceiptData,
  paperSize: ReceiptPaperSize = "A4",
): Promise<"shared" | "downloaded"> {
  const { blob, base64, filename } = await generateThermalReceiptPdf(society, data, paperSize);
  const heading = getReceiptHeading(data.txnType);
  const title = `${heading.title} - ${data.receiptNumber}`;
  const text = `Unity Co-operative Society Receipt ${data.receiptNumber} for ${formatInrSymbol(data.amount)}`;

  if (isUnityReceiptNativeAvailable()) {
    await shareReceiptPdfNative({ base64, filename, title, text });
    return "shared";
  }

  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    const file = new File([blob], filename, { type: "application/pdf" });
    if (typeof navigator.canShare !== "function" || navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title, text });
        return "shared";
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          throw err;
        }
      }
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return "downloaded";
}
