/** Financial-year helpers (Indian societies default to 1 April – 31 March). */

export type FinancialYear = { start: string; end: string; label: string };

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function parseIsoParts(value: string): { year: number; month: number; day: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]) - 1;
  const day = Number(m[3]);
  if (!Number.isFinite(year) || month < 0 || month > 11 || day < 1 || day > 31) return null;
  return { year, month, day };
}

/**
 * Resolve the financial year containing `on`, honouring the society's configured
 * FY start month/day when present (falls back to 1 April).
 */
export function financialYearFor(
  on: Date | string = new Date(),
  configuredStart?: string | null,
): FinancialYear {
  const date = typeof on === "string" ? (() => {
    const p = parseIsoParts(on);
    return p ? new Date(p.year, p.month, p.day) : new Date(on);
  })() : on;
  const parsedStart = configuredStart ? parseIsoParts(configuredStart) : null;
  const startMonth = parsedStart ? parsedStart.month : 3; // April
  const startDay = parsedStart ? parsedStart.day : 1;

  const year = date.getFullYear();
  const thisYearStart = new Date(year, startMonth, startDay);
  const startYear = date >= thisYearStart ? year : year - 1;

  const start = `${startYear}-${pad(startMonth + 1)}-${pad(startDay)}`;
  const endDate = new Date(startYear + 1, startMonth, startDay);
  endDate.setDate(endDate.getDate() - 1);
  const end = `${endDate.getFullYear()}-${pad(endDate.getMonth() + 1)}-${pad(endDate.getDate())}`;

  return { start, end, label: `FY ${startYear}-${String(startYear + 1).slice(-2)}` };
}

/** The last `count` financial years, most recent first. */
export function recentFinancialYears(count = 5, configuredStart?: string | null): FinancialYear[] {
  const out: FinancialYear[] = [];
  const now = new Date();
  for (let i = 0; i < count; i++) {
    const d = new Date(now.getFullYear() - i, now.getMonth(), now.getDate());
    out.push(financialYearFor(d, configuredStart));
  }
  return out;
}
