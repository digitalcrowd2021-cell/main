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
  const amount = Number(fromPaise(toPaise(value ?? 0)));
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatNumber(value: number | null | undefined): string {
  return new Intl.NumberFormat("en-IN").format(value ?? 0);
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
  const d = typeof value === "string" ? new Date(value) : value;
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

export function amountInWords(value: string | number): string {
  const units = [
    "Zero","One","Two","Three","Four","Five","Six","Seven","Eight","Nine","Ten","Eleven","Twelve",
    "Thirteen","Fourteen","Fifteen","Sixteen","Seventeen","Eighteen","Nineteen",
  ];
  const tens = ["","","Twenty","Thirty","Forty","Fifty","Sixty","Seventy","Eighty","Ninety"];

  const two = (n: number): string =>
    n < 20 ? units[n]! : `${tens[Math.floor(n / 10)]!}${n % 10 ? " " + units[n % 10]! : ""}`;

  const paise = toPaise(value);
  const rupees = Number(paise / 100n);
  const fraction = Number(paise % 100n);

  const parts: string[] = [];
  const push = (n: number, label: string) => {
    if (n > 0) parts.push(`${two(n)} ${label}`.trim());
  };
  push(Math.floor(rupees / 10000000), "Crore");
  push(Math.floor((rupees % 10000000) / 100000), "Lakh");
  push(Math.floor((rupees % 100000) / 1000), "Thousand");
  push(Math.floor((rupees % 1000) / 100), "Hundred");
  const last = rupees % 100;
  if (last > 0) parts.push(two(last));
  if (parts.length === 0) parts.push("Zero");

  const rupeeWords = `${parts.join(" ")} Rupees`;
  return fraction > 0 ? `${rupeeWords} and ${two(fraction)} Paise Only` : `${rupeeWords} Only`;
}
