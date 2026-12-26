import { isCollectionDay } from './deposit-progress.js';

export function clampScore(score, min = -100, max = 900) {
  const n = Number(score);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function addDaysIso(isoDate, days) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + Number(days));
  return d.toISOString().slice(0, 10);
}

export function diffDaysIso(fromIso, toIso) {
  const a = Date.parse(`${fromIso}T00:00:00Z`);
  const b = Date.parse(`${toIso}T00:00:00Z`);
  return Math.floor((b - a) / 86400000);
}

/**
 * Splits a 90-day initial observation window into three independent 30-day
 * leave periods so unused leaves never combine or roll over.
 */
export function splitObservationPeriods(startDate, cycleDays = 30, periodCount = 3) {
  const periods = [];
  for (let i = 0; i < periodCount; i++) {
    const start = addDaysIso(startDate, i * cycleDays);
    const end = addDaysIso(start, cycleDays - 1);
    periods.push({ periodIndex: i + 1, start, end });
  }
  return periods;
}

/**
 * Evaluates a single 30-day daily deposit period against society working days & holidays.
 * Multiple deposits on the same day count as 1 fulfilled day via depositDatesSet.
 */
export function evaluateDepositPeriod({
  periodStart,
  periodEnd,
  societySettings,
  activeDepositRanges,
  depositDatesSet,
  leavesAllowed = 10,
  penaltyPerDay = 1,
}) {
  let workingDaysCount = 0;
  let depositedDaysCount = 0;
  const missedDates = [];

  if (!activeDepositRanges || activeDepositRanges.length === 0) {
    return {
      periodStart,
      periodEnd,
      workingDaysCount: 0,
      depositedDaysCount: 0,
      leavesUsed: 0,
      excessMissedDays: 0,
      depositPenalty: 0,
      missedDates: [],
    };
  }

  const totalDays = diffDaysIso(periodStart, periodEnd) + 1;
  for (let offset = 0; offset < totalDays; offset++) {
    const day = addDaysIso(periodStart, offset);
    const hasActiveAccountOnDay = activeDepositRanges.some(
      (r) => r.opened_date <= day && (!r.closed_date || r.closed_date >= day) && (!r.maturity_date || r.maturity_date >= day),
    );
    if (!hasActiveAccountOnDay) continue;
    if (!isCollectionDay(day, societySettings)) continue;

    workingDaysCount++;
    if (depositDatesSet.has(day)) {
      depositedDaysCount++;
    } else {
      missedDates.push(day);
    }
  }

  const missedCount = missedDates.length;
  const leavesUsed = Math.min(missedCount, Math.max(0, Number(leavesAllowed)));
  const excessMissedDays = Math.max(0, missedCount - leavesUsed);
  const depositPenalty = excessMissedDays * Math.max(0, Number(penaltyPerDay));

  return {
    periodStart,
    periodEnd,
    workingDaysCount,
    depositedDaysCount,
    leavesUsed,
    excessMissedDays,
    depositPenalty,
    missedDates,
  };
}

/**
 * Multi-criteria loan eligibility evaluation (never relies on UCS score alone).
 */
export function evaluateMultiCriteriaEligibility({ profile, tier, metrics }) {
  const checks = [];
  const addCheck = (key, label, passed, actual, required) => {
    checks.push({ key, label, passed: Boolean(passed), actual, required });
  };

  const hasConfirmedAssessment =
    profile.assessment_status === 'assessed' || Number(metrics.confirmedAssessmentsCount || 0) > 0;
  addCheck(
    'assessment_completed',
    'UCS Assessment Completed (Official or Confirmed Manual)',
    hasConfirmedAssessment,
    profile.assessment_status === 'assessed' ? 'assessed' : hasConfirmedAssessment ? 'manual_confirmed' : 'observation_unassessed',
    'assessed or manual_confirmed',
  );
  addCheck(
    'score_range',
    'UCS Score Range',
    Number(profile.current_score) >= Number(tier.min_score) && Number(profile.current_score) <= Number(tier.max_score),
    Number(profile.current_score),
    `${tier.min_score} to ${tier.max_score}`,
  );
  addCheck(
    'membership_duration',
    'Minimum Membership Duration (days)',
    Number(metrics.membershipDays) >= Number(tier.min_membership_days),
    Number(metrics.membershipDays),
    Number(tier.min_membership_days),
  );
  addCheck(
    'savings_balance',
    'Minimum Savings Balance',
    Number(metrics.savingsBalance) >= Number(tier.min_savings_balance),
    Number(metrics.savingsBalance),
    Number(tier.min_savings_balance),
  );
  addCheck(
    'share_capital',
    'Minimum Share Capital',
    Number(metrics.shareCapital) >= Number(tier.min_share_capital),
    Number(metrics.shareCapital),
    Number(tier.min_share_capital),
  );
  addCheck(
    'deposit_discipline',
    'Max Missed Deposit Days (Last Cycle)',
    Number(metrics.lastMissedDepositDays) <= Number(tier.max_missed_deposit_days),
    Number(metrics.lastMissedDepositDays),
    `<= ${tier.max_missed_deposit_days}`,
  );
  addCheck(
    'emi_discipline',
    'Max Missed EMIs (Total)',
    Number(metrics.missedEmisCount) <= Number(tier.max_missed_emis),
    Number(metrics.missedEmisCount),
    `<= ${tier.max_missed_emis}`,
  );
  addCheck(
    'active_loans',
    'Max Active Loans',
    Number(metrics.activeLoansCount) <= Number(tier.max_active_loans),
    Number(metrics.activeLoansCount),
    `<= ${tier.max_active_loans}`,
  );
  addCheck(
    'confirmed_defaults',
    'Confirmed Loan Defaults',
    Boolean(tier.allow_confirmed_default) || Number(metrics.confirmedDefaultsCount) === 0,
    Number(metrics.confirmedDefaultsCount),
    tier.allow_confirmed_default ? 'Allowed' : '0',
  );
  if (tier.require_kyc_verified) {
    addCheck(
      'kyc_verified',
      'KYC Verification',
      metrics.kycStatus === 'verified',
      metrics.kycStatus || 'pending',
      'verified',
    );
  }

  const failedReasons = checks.filter((c) => !c.passed).map((c) => `${c.label} (${c.actual} vs ${c.required})`);
  return {
    passed: failedReasons.length === 0,
    checks,
    failedReasons,
  };
}
