/** Financial-year helpers (Indian societies default to 1 April – 31 March). */

export type FinancialYear = { start: string; end: string; label: string };

function pad(n: number) {
  return String(n).padStart(2, "0");
}

/**
 * Resolve the financial year containing `on`, honouring the society's configured
 * FY start month/day when present (falls back to 1 April).
 */
export function financialYearFor(
  on: Date | string = new Date(),
  configuredStart?: string | null,
): FinancialYear {
  const date = typeof on === "string" ? new Date(on) : on;
  const base = configuredStart ? new Date(configuredStart) : null;
  const startMonth = base && !Number.isNaN(base.getTime()) ? base.getMonth() : 3; // April
  const startDay = base && !Number.isNaN(base.getTime()) ? base.getDate() : 1;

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
