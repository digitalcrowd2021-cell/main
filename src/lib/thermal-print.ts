import { formatDate } from "@/lib/format";
import type { PrintSociety } from "@/lib/print";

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
};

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
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return String(value ?? "");
  const datePart = formatDate(d);
  const now = new Date();
  const timeSource = String(value).includes("T") || value instanceof Date ? d : now;
  const timePart = timeSource.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true });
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
  <div class="kv"><span class="k">A/c No:</span><span class="v">${escHtml(data.accountNumber)}</span></div>
  <div class="kv"><span class="k">Mode:</span><span class="v">${escHtml((data.paymentMode || "cash").toUpperCase())}</span></div>
  <div class="dash-hr"></div>

  ${
    data.previousBalance != null
      ? `<div class="kv"><span class="k">Prev. Bal:</span><span class="v">${escHtml(formatInrSymbol(data.previousBalance))}</span></div>`
      : ""
  }
  <div class="kv amt-row"><span class="k">${escHtml(heading.amountLabel)}</span><span class="v">${escHtml(formatInrSymbol(data.amount))}</span></div>
  <div class="kv bal-row"><span class="k">NEW BAL:</span><span class="v">${escHtml(formatInrSymbol(data.newBalance))}</span></div>
  ${data.narration ? `<div class="dash-hr"></div><div style="font-size:9.5px;"><b>Note:</b> ${escHtml(data.narration)}</div>` : ""}
  <div class="dash-hr"></div>

  <div class="signs">
    <div>${escHtml(heading.signLabel)}</div>
    <div>Cashier Sign</div>
  </div>
  <div class="dash-hr"></div>
  <div class="footer">
    ${data.txnType.toLowerCase() === "withdrawal" ? "Please count cash before leaving" : "Thank you for banking with us!"}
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
  line(padKvLine("A/c No:", data.accountNumber));
  line(padKvLine("Mode:", (data.paymentMode || "cash").toUpperCase()));
  line("--------------------------------");

  if (data.previousBalance != null) {
    line(padKvLine("Prev. Bal:", formatInrPlain(data.previousBalance)));
  }
  boldOn();
  line(padKvLine(heading.amountLabel, formatInrPlain(data.amount)));
  line(padKvLine("NEW BAL:", formatInrPlain(data.newBalance)));
  boldOff();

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
  line(data.txnType.toLowerCase() === "withdrawal" ? "Count cash before leaving" : "Thank you for banking with us!");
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
