/**
 * Decimal-safe money handling and display helpers.
 * Monetary values travel as strings (numeric from Postgres) and are only ever
 * converted to Number for display, never for accumulation.
 */

/** Add money amounts using integer paise arithmetic. */
export function addMoney(...values: Array<string | number>): string {
  const paise = values.reduce<bigint>((acc, v) => acc + toPaise(v), 0n);
  return fromPaise(paise);
}

export function toPaise(value: string | number): bigint {
  const s = String(value ?? "0").trim();
  const negative = s.startsWith("-");
  const clean = s.replace(/[^0-9.]/g, "");
  const [whole = "0", frac = ""] = clean.split(".");
  const paise = BigInt(whole || "0") * 100n + BigInt((frac + "00").slice(0, 2) || "0");
  return negative ? -paise : paise;
}

export function fromPaise(paise: bigint): string {
  const negative = paise < 0n;
  const abs = negative ? -paise : paise;
  const whole = abs / 100n;
  const frac = (abs % 100n).toString().padStart(2, "0");
  return `${negative ? "-" : ""}${whole}.${frac}`;
}

export function formatCurrency(value: string | number | null | undefined): string {
  const raw = fromPaise(toPaise(value ?? 0));
  const negative = raw.startsWith("-");
  const [intPart = "0", decPart = "00"] = (negative ? raw.slice(1) : raw).split(".");
  const last3 = intPart.slice(-3);
  const rest = intPart.slice(0, -3);
  const grouped = rest ? `${rest.replace(/\B(?=(\d{2})+(?!\d))/g, ",")},${last3}` : last3;
  return `${negative ? "-" : ""}₹${grouped}.${decPart}`;
}

export function formatNumber(value: number | null | undefined): string {
  return new Intl.NumberFormat("en-IN").format(value ?? 0);
}

export function todayIstIso(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map["year"]}-${map["month"]}-${map["day"]}`;
}

export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d =
    typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())
      ? new Date(`${value.trim()}T00:00:00+05:30`)
      : typeof value === "string"
        ? new Date(value)
        : value;
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(d);
}

export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d =
    typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())
      ? new Date(`${value.trim()}T00:00:00+05:30`)
      : typeof value === "string"
        ? new Date(value)
        : value;
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  }).format(d);
}

/** Mask all but the last 4 characters of a sensitive identifier. */
export function maskId(value: string | null | undefined): string {
  if (!value) return "—";
  const clean = value.replace(/\s/g, "");
  if (clean.length <= 4) return "•".repeat(clean.length);
  return `${"•".repeat(Math.max(clean.length - 4, 4))}${clean.slice(-4)}`;
}

export function initials(name: string | null | undefined): string {
  if (!name) return "?";
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

export function amountInWords(value: string | number | null | undefined): string {
  const units = [
    "Zero","One","Two","Three","Four","Five","Six","Seven","Eight","Nine","Ten","Eleven","Twelve",
    "Thirteen","Fourteen","Fifteen","Sixteen","Seventeen","Eighteen","Nineteen",
  ];
  const tens = ["","","Twenty","Thirty","Forty","Fifty","Sixty","Seventy","Eighty","Ninety"];

  const two = (n: number): string =>
    n < 20 ? units[n]! : `${tens[Math.floor(n / 10)]!}${n % 10 ? "-" + units[n % 10]! : ""}`;

  const intWords = (num: number): string => {
    if (num === 0) return "Zero";
    const parts: string[] = [];
    const crore = Math.floor(num / 10000000);
    if (crore > 0) parts.push(`${crore >= 100 ? intWords(crore) : two(crore)} Crore`);
    const lakh = Math.floor((num % 10000000) / 100000);
    if (lakh > 0) parts.push(`${two(lakh)} Lakh`);
    const thousand = Math.floor((num % 100000) / 1000);
    if (thousand > 0) parts.push(`${two(thousand)} Thousand`);
    const hundred = Math.floor((num % 1000) / 100);
    if (hundred > 0) parts.push(`${units[hundred]!} Hundred`);
    const last = num % 100;
    if (last > 0) parts.push(two(last));
    return parts.join(" ");
  };

  if (value === null || value === undefined || value === "") return "Rupees Zero Only.";
  const raw = String(value).replace(/,/g, "").trim();
  if (!raw || raw === "-" || raw === ".") return "Rupees Zero Only.";
  const neg = raw.startsWith("-");
  const paiseAbs = toPaise(raw);
  const rupees = Number(paiseAbs / 100n);
  const fraction = Number(paiseAbs % 100n);
  const prefix = neg && paiseAbs > 0n ? "Minus " : "";
  const rupeeWords = `${prefix}Rupees ${intWords(rupees)}`;
  return fraction > 0 ? `${rupeeWords} and ${two(fraction)} Paise Only.` : `${rupeeWords} Only.`;
}

export function formatLoanTenure(months?: number | null, days?: number | null): string {
  const m = Math.max(0, Math.round(Number(months ?? 0)));
  const d = Math.max(0, Math.round(Number(days ?? 0)));
  const parts: string[] = [];
  if (m > 0) parts.push(`${m} ${m === 1 ? "month" : "months"}`);
  if (d > 0) parts.push(`${d} ${d === 1 ? "day" : "days"}`);
  return parts.length > 0 ? parts.join(" ") : "—";
}

export function computeLoanMaturityDate(startDateIso: string, months?: number | null, days?: number | null): string {
  if (!startDateIso) return "";
  const [y, m, d] = startDateIso.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return "";
  const dt = new Date(Date.UTC(y, m - 1, d));
  const addM = Math.max(0, Math.round(Number(months ?? 0)));
  const addD = Math.max(0, Math.round(Number(days ?? 0)));
  if (addM > 0) {
    const targetMonth = dt.getUTCMonth() + addM;
    const origDay = dt.getUTCDate();
    dt.setUTCMonth(targetMonth, 1);
    const maxDay = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)).getUTCDate();
    dt.setUTCDate(Math.min(origDay, maxDay));
  }
  if (addD > 0) {
    dt.setUTCDate(dt.getUTCDate() + addD);
  }
  return dt.toISOString().slice(0, 10);
}
