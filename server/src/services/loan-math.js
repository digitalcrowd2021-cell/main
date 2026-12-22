import { addMonths, today } from '../lib/util.js';

/** Convert rupee amount to integer paise (BigInt) without floating-point drift. */
export function toPaise(val) {
  const s = String(val ?? '0').trim();
  const neg = s.startsWith('-');
  const clean = s.replace(/[^0-9.]/g, '');
  const [whole = '0', frac = ''] = clean.split('.');
  const p = BigInt(whole || '0') * 100n + BigInt((frac + '00').slice(0, 2) || '0');
  return neg ? -p : p;
}

/** Convert BigInt paise back to 2-decimal Number. */
export function fromPaise(p) {
  const neg = p < 0n;
  const abs = neg ? -p : p;
  const whole = abs / 100n;
  const frac = (abs % 100n).toString().padStart(2, '0');
  return Number(`${neg ? '-' : ''}${whole}.${frac}`);
}

/** Half-up integer division for BigInt paise. */
export function divRoundHalfUp(num, den) {
  if (den <= 0n) throw new Error('Division by non-positive denominator');
  const neg = num < 0n;
  const abs = neg ? -num : num;
  const q = (abs + den / 2n) / den;
  return neg ? -q : q;
}

/**
 * Ceiling rounding to the next whole rupee (100 paise) using exact BigInt arithmetic.
 * Whole rupee amounts (remainder === 0n) are never increased.
 */
export function ceilRupeePaise(paise) {
  if (paise <= 0n) return 0n;
  const rem = paise % 100n;
  if (rem === 0n) return paise;
  return paise - rem + 100n;
}

/**
 * Apply centralized EMI Ceiling Rounding to an already-calculated schedule.
 * Preserves principal and interest components untouched and prevents double-rounding.
 */
export function applyEmiRoundingToScheduleRows(rows, roundingConfig = null) {
  const safeRows = Array.isArray(rows) ? rows : [];
  if (safeRows.length === 0) {
    return {
      rows: [],
      roundingEnabled: Boolean(roundingConfig?.enabled),
      roundingTreatment: roundingConfig?.treatment || 'adjust_final_installment',
      totalOriginalRepayment: 0,
      totalRoundOff: 0,
      totalFinalRepayment: 0,
    };
  }

  let originalTotalP = 0n;
  for (const r of safeRows) {
    originalTotalP += toPaise(r.original_total_due ?? r.total_due);
  }

  if (!roundingConfig?.enabled) {
    const mapped = safeRows.map((r) => {
      const orig = r.original_total_due != null ? Number(r.original_total_due) : Number(r.total_due);
      return {
        ...r,
        original_total_due: orig,
        round_off_amount: 0,
        total_due: orig,
      };
    });
    return {
      rows: mapped,
      roundingEnabled: false,
      roundingTreatment: roundingConfig?.treatment || 'adjust_final_installment',
      totalOriginalRepayment: fromPaise(originalTotalP),
      totalRoundOff: 0,
      totalFinalRepayment: fromPaise(originalTotalP),
    };
  }

  const treatment =
    roundingConfig.treatment === 'recognize_gain' ? 'recognize_gain' : 'adjust_final_installment';
  const mapped = [];
  let accRoundedP = 0n;
  let totalRoundOffP = 0n;

  for (let i = 0; i < safeRows.length; i += 1) {
    const r = safeRows[i];
    const origP = toPaise(r.original_total_due ?? r.total_due);
    let finalP;
    if (treatment === 'recognize_gain') {
      finalP = ceilRupeePaise(origP);
    } else {
      // Adjust final installment to preserve original contractual repayment total
      if (i < safeRows.length - 1) {
        finalP = ceilRupeePaise(origP);
        accRoundedP += finalP;
      } else {
        const targetFinalP = originalTotalP - accRoundedP;
        finalP = targetFinalP >= 0n ? targetFinalP : 0n;
      }
    }
    const diffP = finalP - origP;
    totalRoundOffP += diffP;
    mapped.push({
      ...r,
      original_total_due: fromPaise(origP),
      round_off_amount: fromPaise(diffP),
      total_due: fromPaise(finalP),
    });
  }

  return {
    rows: mapped,
    roundingEnabled: true,
    roundingTreatment: treatment,
    totalOriginalRepayment: fromPaise(originalTotalP),
    totalRoundOff: fromPaise(totalRoundOffP),
    totalFinalRepayment: fromPaise(originalTotalP + totalRoundOffP),
  };
}

export function toIsoDate(val) {
  if (!val) return null;
  if (val instanceof Date) {
    if (Number.isNaN(val.getTime())) return null;
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, '0');
    const d = String(val.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const s = String(val).trim();
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null;
}

export function addDaysIso(isoDate, days) {
  const safe = toIsoDate(isoDate) || today();
  const [y, m, d] = safe.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export function daysBetweenIso(fromIso, toIso) {
  const f = toIsoDate(fromIso) || today();
  const t = toIsoDate(toIso) || f;
  const a = new Date(`${f}T00:00:00Z`).getTime();
  const b = new Date(`${t}T00:00:00Z`).getTime();
  return Math.max(0, Math.round((b - a) / 86_400_000));
}

function alignWeekday(isoDate, weekday) {
  if (weekday == null || weekday < 0 || weekday > 6) return isoDate;
  const dt = new Date(`${isoDate.slice(0, 10)}T00:00:00Z`);
  const diff = (Number(weekday) - dt.getUTCDay() + 7) % 7;
  return addDaysIso(isoDate, diff);
}

function alignDayOfMonth(isoDate, dayOfMonth) {
  if (dayOfMonth == null || dayOfMonth < 1 || dayOfMonth > 28) return isoDate;
  const [y, m] = isoDate.slice(0, 10).split('-').map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const d = Math.min(Number(dayOfMonth), lastDay);
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** Compute maturity date from startDate + tenureMonths + tenureDays. */
export function computeMaturityDate(startDate, tenureMonths = 0, tenureDays = 0) {
  const start = toIsoDate(startDate) || today();
  const months = Math.max(0, Math.round(Number(tenureMonths || 0)));
  const days = Math.max(0, Math.round(Number(tenureDays || 0)));
  const afterMonths = months > 0 ? addMonths(start, months) : start;
  return days > 0 ? addDaysIso(afterMonths, days) : afterMonths;
}

/**
 * Generate scheduled due dates for daily, weekly, or monthly frequencies.
 * Supports flexible tenure: months only, days only, or both.
 * Monthly first installment defaults to startDate + 30 calendar days.
 */
export function generateDueDates({
  startDate,
  firstDueDate,
  tenureMonths = 0,
  tenureDays = 0,
  frequency,
  weekday = null,
  dayOfMonth = null,
}) {
  const start = toIsoDate(startDate) || today();
  const months = Math.max(0, Math.round(Number(tenureMonths || 0)));
  const days = Math.max(0, Math.round(Number(tenureDays || 0)));
  if (months === 0 && days === 0) {
    throw new Error('Loan tenure must be at least 1 month or 1 day.');
  }
  const endDate = computeMaturityDate(start, months, days);
  const safeFirstDue = toIsoDate(firstDueDate);
  const warnings = [];

  if (frequency === 'daily') {
    const first = safeFirstDue || addDaysIso(start, 2);
    if (first <= start) {
      throw new Error(`First EMI date (${first}) must be after disbursement date (${start}).`);
    }
    if (first > endDate) {
      throw new Error(`First EMI date (${first}) cannot be after maturity date (${endDate}).`);
    }
    const dates = [];
    for (let i = 0; ; i += 1) {
      const dt = addDaysIso(first, i);
      if (dt > endDate) break;
      dates.push(dt);
    }
    const tenureSpanDays = daysBetweenIso(start, endDate);
    if (dates.length < tenureSpanDays) {
      warnings.push(
        `Daily EMI starts +2 days after disbursement (${first}); ${dates.length} installments fit on or before maturity (${endDate}) within the ${tenureSpanDays}-day tenure.`,
      );
    }
    return { startDate: start, endDate, dates, warnings };
  }

  if (frequency === 'weekly') {
    const baseFirst = safeFirstDue || addDaysIso(start, 7);
    const first = alignWeekday(baseFirst, weekday);
    if (first <= start) {
      throw new Error(`First EMI date (${first}) must be after disbursement date (${start}).`);
    }
    if (first > endDate) {
      throw new Error(`First EMI date (${first}) cannot be after maturity date (${endDate}).`);
    }
    const dates = [];
    for (let i = 0; ; i += 1) {
      const dt = addDaysIso(first, i * 7);
      if (dt > endDate) break;
      dates.push(dt);
    }
    if (dates.length > 0 && dates[dates.length - 1] < endDate) {
      warnings.push(
        `Final weekly EMI (${dates[dates.length - 1]}) settles remaining principal on or before maturity (${endDate}).`,
      );
    }
    return { startDate: start, endDate, dates, warnings };
  }

  // monthly: first due date = 1 calendar month after disbursement (clamped for 29/30/31)
  const dates = [];
  if (months > 0) {
    const baseFirst = safeFirstDue || addMonths(start, 1);
    const first = alignDayOfMonth(baseFirst, dayOfMonth);
    if (first <= start) {
      throw new Error(`First EMI date (${first}) must be after disbursement date (${start}).`);
    }
    if (first > endDate) {
      throw new Error(`First EMI date (${first}) cannot be after maturity date (${endDate}).`);
    }
    const useStartAnchor = !safeFirstDue && !dayOfMonth;
    for (let i = 0; i < months; i += 1) {
      const dt = useStartAnchor ? addMonths(start, i + 1) : addMonths(first, i);
      const aligned = dayOfMonth ? alignDayOfMonth(dt, dayOfMonth) : dt;
      if (aligned > endDate) {
        warnings.push(`Installment ${i + 1} (${aligned}) would exceed maturity (${endDate}) and was omitted.`);
        break;
      }
      dates.push(aligned);
    }
    if (days > 0) {
      const lastScheduled = dates[dates.length - 1];
      const finalDue = lastScheduled ? addDaysIso(lastScheduled, days) : endDate;
      const clampedFinal = finalDue > endDate ? endDate : finalDue;
      if (clampedFinal > start && (!lastScheduled || clampedFinal > lastScheduled)) {
        dates.push(clampedFinal);
      }
    }
  } else if (days > 0) {
    // Days-only tenure with monthly frequency: generate monthly EMIs while <= maturity, then final settlement at maturity
    const baseFirst = safeFirstDue || addMonths(start, 1);
    const first = alignDayOfMonth(baseFirst, dayOfMonth);
    if (first <= start) {
      throw new Error(`First EMI date (${first}) must be after disbursement date (${start}).`);
    }
    if (first <= endDate) {
      const useStartAnchor = !safeFirstDue && !dayOfMonth;
      for (let i = 0; ; i += 1) {
        const dt = useStartAnchor ? addMonths(start, i + 1) : addMonths(first, i);
        const aligned = dayOfMonth ? alignDayOfMonth(dt, dayOfMonth) : dt;
        if (aligned > endDate) break;
        dates.push(aligned);
      }
      const lastScheduled = dates[dates.length - 1];
      if (lastScheduled && lastScheduled < endDate) {
        dates.push(endDate);
        warnings.push(
          `Final monthly settlement EMI (${endDate}) closes remaining balance at maturity after ${dates.length - 1} monthly installments.`,
        );
      }
    } else {
      // Tenure shorter than 1 month: single maturity settlement
      dates.push(endDate);
      warnings.push(`Tenure (${days} days) is shorter than 1 month; single settlement scheduled at maturity (${endDate}).`);
    }
  }
  if (dates.length === 0) {
    throw new Error(`No valid EMI dates fit between disbursement (${start}) and maturity (${endDate}).`);
  }
  return { startDate: start, endDate, dates, warnings };
}

/**
 * Decimal-safe (BigInt paise) loan schedule generator.
 * Uses Actual/365 (or Actual/360) day-count convention:
 *   Period Interest = Opening Principal * Annual Rate * Actual Days / DayCountBasis
 */
export function buildScheduleRows({
  principalAmount,
  annualRate,
  interestMethod = 'reducing',
  interestPeriod = 'annual',
  dayCountConvention = 'actual_365',
  tenureMonths = 0,
  tenureDays = 0,
  frequency = 'monthly',
  startDate,
  firstDueDate,
  weekday = null,
  dayOfMonth = null,
  interestCollectionPolicy = 'periodic',
  upfrontDays = 0,
  roundingConfig = null,
}) {
  const totalPrincipalP = toPaise(principalAmount);
  if (totalPrincipalP <= 0n) {
    return { rows: [], totalPrincipal: 0, totalInterest: 0, totalRepayment: 0, installmentCount: 0, effectiveAnnualRate: 0, maturityDate: null, firstEmiDate: null, warnings: [] };
  }

  // Always treat rate as Annual % unless explicitly 'monthly'; never multiply an annual rate by 365.
  const rawRate = Number(annualRate || 0);
  const effectiveAnnualRate = interestPeriod === 'monthly' ? rawRate * 12 : rawRate;
  if (effectiveAnnualRate > 100) {
    throw new Error(`Invalid effective annual interest rate (${effectiveAnnualRate}%). Rate must be annual % p.a.`);
  }
  const annualRateBps = BigInt(Math.round(effectiveAnnualRate * 100));
  const dayBasis = dayCountConvention === 'actual_360' ? 360n : 365n;

  const { startDate: accrualStart, endDate: maturityDate, dates, warnings } = generateDueDates({
    startDate,
    firstDueDate,
    tenureMonths,
    tenureDays,
    frequency,
    weekday,
    dayOfMonth,
  });

  const policy = interestCollectionPolicy || 'periodic';
  const isUpfrontOnly = policy === 'upfront_only';
  const isUpfrontAndPeriodic = policy === 'upfront_and_periodic';
  const totalTermDaysNum = Math.max(1, daysBetweenIso(accrualStart, maturityDate));
  const safeUpfrontDays = isUpfrontAndPeriodic ? Math.max(0, Math.round(Number(upfrontDays || 0))) : 0;
  if (isUpfrontAndPeriodic && safeUpfrontDays > totalTermDaysNum) {
    throw new Error(`Upfront interest period (${safeUpfrontDays} days) cannot exceed total loan tenure (${totalTermDaysNum} days).`);
  }
  const upfrontCoveredUntil = safeUpfrontDays > 0 ? addDaysIso(accrualStart, safeUpfrontDays) : null;

  const n = BigInt(dates.length);
  const basePrincipalPerInst = totalPrincipalP / n;

  // For flat interest, compute total interest over the configured tenure minus any upfront-covered days
  const billableFlatDays = BigInt(Math.max(0, totalTermDaysNum - safeUpfrontDays));
  const totalFlatInterestP =
    !isUpfrontOnly && interestMethod === 'flat' && billableFlatDays > 0n
      ? divRoundHalfUp(totalPrincipalP * annualRateBps * billableFlatDays, 10000n * dayBasis)
      : 0n;
  const flatIntPerInst = interestMethod === 'flat' ? totalFlatInterestP / n : 0n;

  let outstandingP = totalPrincipalP;
  let prevDate = accrualStart;
  let sumPrincipalP = 0n;
  let sumInterestP = 0n;
  const rows = [];

  for (let i = 0; i < dates.length; i += 1) {
    const dueDate = dates[i];
    const actualDays = Math.max(1, daysBetweenIso(prevDate, dueDate));
    const openingP = outstandingP;

    const principalP = i === dates.length - 1 ? openingP : basePrincipalPerInst;
    let interestP = 0n;
    if (!isUpfrontOnly) {
      if (interestMethod === 'flat') {
        interestP = i === dates.length - 1 ? totalFlatInterestP - flatIntPerInst * BigInt(i) : flatIntPerInst;
      } else {
        // Reducing balance: Opening Principal * Annual Rate * Billable Days / DayCountBasis
        let billableDays = actualDays;
        if (upfrontCoveredUntil) {
          if (dueDate <= upfrontCoveredUntil) {
            billableDays = 0;
          } else if (prevDate < upfrontCoveredUntil) {
            billableDays = Math.max(0, daysBetweenIso(upfrontCoveredUntil, dueDate));
          }
        }
        interestP =
          billableDays > 0
            ? divRoundHalfUp(openingP * annualRateBps * BigInt(billableDays), 10000n * dayBasis)
            : 0n;
      }
    }

    const totalDueP = principalP + interestP;
    const closingP = openingP - principalP;

    sumPrincipalP += principalP;
    sumInterestP += interestP;
    outstandingP = closingP;
    prevDate = dueDate;

    rows.push({
      installment_no: i + 1,
      due_date: dueDate,
      actual_days: actualDays,
      opening_principal: fromPaise(openingP),
      principal: fromPaise(principalP),
      interest: fromPaise(interestP),
      total_due: fromPaise(totalDueP),
      outstanding: fromPaise(closingP),
    });
  }

  const rounded = applyEmiRoundingToScheduleRows(rows, roundingConfig);

  return {
    rows: rounded.rows,
    installmentCount: rounded.rows.length,
    effectiveAnnualRate,
    maturityDate,
    firstEmiDate: rounded.rows[0]?.due_date ?? null,
    warnings,
    totalPrincipal: fromPaise(sumPrincipalP),
    totalInterest: fromPaise(sumInterestP),
    originalTotalRepayment: rounded.totalOriginalRepayment,
    totalRoundOff: rounded.totalRoundOff,
    totalRepayment: rounded.totalFinalRepayment,
    roundingEnabled: rounded.roundingEnabled,
    roundingTreatment: rounded.roundingTreatment,
  };
}

/**
 * Decimal-safe upfront interest calculation:
 *   Interest = Principal * Annual Rate * Days / (100 * DayCountBasis)
 *   Net Disbursement = Principal - Interest
 */
export function computeUpfrontInterest({
  principalAmount,
  annualRate,
  days,
  dayCountConvention = 'actual_365',
}) {
  const grossP = toPaise(principalAmount);
  const periodDays = Math.max(0, Math.round(Number(days || 0)));
  const rate = Number(annualRate || 0);
  if (grossP <= 0n || periodDays <= 0 || rate <= 0) {
    return {
      grossAmount: fromPaise(grossP),
      upfrontInterest: 0,
      netDisbursement: fromPaise(grossP),
      days: periodDays,
      annualRate: rate,
      dayCountConvention,
    };
  }
  const annualRateBps = BigInt(Math.round(rate * 100));
  const dayBasis = dayCountConvention === 'actual_360' ? 360n : 365n;
  const interestP = divRoundHalfUp(grossP * annualRateBps * BigInt(periodDays), 10000n * dayBasis);
  if (interestP >= grossP) {
    throw new Error('Upfront interest deduction cannot equal or exceed gross disbursement amount');
  }
  return {
    grossAmount: fromPaise(grossP),
    upfrontInterest: fromPaise(interestP),
    netDisbursement: fromPaise(grossP - interestP),
    days: periodDays,
    annualRate: rate,
    dayCountConvention,
  };
}
