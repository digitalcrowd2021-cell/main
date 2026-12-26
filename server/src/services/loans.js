import { badRequest, notFound } from '../lib/http.js';
import { addMonths, cashOrBankCode, money, newId, orNull, today } from '../lib/util.js';
import { assertPeriodUnlocked, nextSeriesNumber, postJournal, reverseJournal, writeAudit } from './core.js';
import { dispatchMemberEventNotification } from './notifications.js';
import { notifyStaffLoanRepayment, notifyStaffLoanReversal } from './staff-emi-notifications.js';
import { resolveEffectiveRoundingPolicy } from './emi-rounding.js';
import { addDaysIso, buildScheduleRows, computeMaturityDate, computeUpfrontInterest, daysBetweenIso, generateDueDates, toIsoDate } from './loan-math.js';
import { amountInWords } from '../lib/amount-in-words.js';

/** create_loan_application() */
export async function createLoanApplication(tx, actor, payload, ip) {
  const member = await tx.queryOne('SELECT society_id FROM members WHERE id = ?', [payload.member_id]);
  if (!member) throw notFound('Member not found');
  const societyId = member.society_id;

  const product = await tx.queryOne('SELECT * FROM loan_products WHERE id = ?', [payload.product_id]);
  if (!product) throw notFound('Loan product not found');
  if (product.max_amount != null && Number(payload.requested_amount) > Number(product.max_amount)) {
    throw badRequest(`Requested amount exceeds product maximum of ${product.max_amount}`);
  }

  const tenureMonths = Math.max(0, Math.round(Number(payload.tenure_months ?? product.tenure_months ?? 0)));
  const tenureDays = Math.max(0, Math.round(Number(payload.tenure_days ?? product.tenure_days ?? 0)));
  if (tenureMonths === 0 && tenureDays === 0) {
    throw badRequest('Loan tenure must be at least 1 month or 1 day');
  }
  if (product.max_tenure_months != null && tenureMonths > Number(product.max_tenure_months)) {
    throw badRequest(`Tenure months (${tenureMonths}) exceeds product maximum of ${product.max_tenure_months} months`);
  }
  if (product.max_tenure_days != null && tenureDays > Number(product.max_tenure_days)) {
    throw badRequest(`Tenure days (${tenureDays}) exceeds product maximum of ${product.max_tenure_days} days`);
  }

  const frequency = payload.repayment_frequency || product.repayment_frequency || 'monthly';
  const interestMethod = payload.interest_method || product.interest_method || 'reducing';
  const interestPeriod = 'annual';
  const appliedDate = payload.applied_date || today();
  const maturityDate = computeMaturityDate(appliedDate, tenureMonths, tenureDays);
  const processingFee =
    payload.processing_fee_amount != null
      ? money(payload.processing_fee_amount)
      : money((money(payload.requested_amount) * Number(product.processing_fee_rate ?? 0)) / 100);
  const latePenaltyRate = Number(payload.late_penalty_rate ?? product.late_penalty_rate ?? 0);

  const applicationNumber = await nextSeriesNumber(tx, societyId, 'loan_app');
  const applicationId = newId();
  await tx.execute(
    `INSERT INTO loan_applications (id, society_id, member_id, product_id, application_number, requested_amount,
        tenure_months, tenure_days, maturity_date, interest_rate, interest_method, repayment_frequency, interest_period, repayment_weekday,
        repayment_day_of_month, processing_fee_amount, late_penalty_rate, purpose, status, applied_date, first_due_date, created_by)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      applicationId,
      societyId,
      payload.member_id,
      product.id,
      applicationNumber,
      money(payload.requested_amount),
      tenureMonths,
      tenureDays,
      maturityDate,
      Number(payload.interest_rate ?? product.interest_rate),
      interestMethod,
      frequency,
      interestPeriod,
      payload.repayment_weekday ?? null,
      payload.repayment_day_of_month ?? null,
      processingFee,
      latePenaltyRate,
      orNull(payload.purpose),
      payload.status || 'submitted',
      appliedDate,
      orNull(payload.first_due_date),
      actor.id,
    ],
  );

  for (const g of Array.isArray(payload.guarantors) ? payload.guarantors : []) {
    await tx.execute(
      `INSERT INTO loan_guarantors (id, application_id, member_id, full_name, relationship, mobile, address)
       VALUES (?,?,?,?,?,?,?)`,
      [newId(), applicationId, orNull(g.member_id), g.full_name, orNull(g.relationship), orNull(g.mobile), orNull(g.address)],
    );
  }

  for (const d of Array.isArray(payload.documents) ? payload.documents : []) {
    await tx.execute(
      `INSERT INTO loan_documents (id, application_id, doc_type, party, reference, is_received, remarks, uploaded_by)
       VALUES (?,?,?,?,?,?,?,?)`,
      [newId(), applicationId, d.doc_type, d.party || 'borrower', orNull(d.reference), d.is_received ? 1 : 0, orNull(d.remarks), actor.id],
    );
  }

  await writeAudit(tx, actor, {
    action: 'create',
    module: 'loans',
    recordId: applicationId,
    description: `Loan application ${applicationNumber}`,
    newValue: payload,
    ip,
  });

  return { id: applicationId, application_number: applicationNumber };
}

function computeDueDate(firstDue, frequency, indexZeroBased) {
  const { dates } = generateDueDates({
    startDate: firstDue,
    firstDueDate: firstDue,
    tenureMonths: Math.max(1, indexZeroBased + 1),
    frequency,
  });
  return dates[indexZeroBased] || addMonths(firstDue, indexZeroBased);
}

/** Snapshot existing schedule into loan_schedule_revisions before regenerating. */
async function snapshotScheduleRevision(tx, app, reason, actorId) {
  const existing = await tx.query(
    `SELECT installment_no, due_date, opening_principal, principal, interest, total_due, outstanding, paid_amount, status
       FROM loan_schedules WHERE application_id = ? ORDER BY installment_no ASC`,
    [app.id],
  );
  if (existing.length === 0) return;
  const revRow = await tx.queryOne(
    `SELECT COALESCE(MAX(revision_no), 0) AS max_rev FROM loan_schedule_revisions WHERE application_id = ?`,
    [app.id],
  );
  await tx.execute(
    `INSERT INTO loan_schedule_revisions (id, application_id, revision_no, reason, previous_terms_json, previous_schedule_json, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      newId(),
      app.id,
      Number(revRow?.max_rev ?? 0) + 1,
      reason,
      JSON.stringify({
        approved_amount: app.approved_amount,
        disbursed_amount: app.disbursed_amount,
        interest_rate: app.interest_rate,
        interest_method: app.interest_method,
        interest_period: app.interest_period,
        day_count_convention: app.day_count_convention || 'actual_365',
        repayment_frequency: app.repayment_frequency,
      }),
      JSON.stringify(existing),
      actorId ?? null,
    ],
  );
}

/** Build or rebuild repayment schedule using decimal-safe Actual/365 math. */
async function rebuildLoanSchedule(tx, app, principalAmount, startDate, firstDueDate, revisionReason = null, actorId = null) {
  const amount = money(principalAmount);
  if (amount <= 0) return 0;

  const existingPaid = await tx.queryOne(
    `SELECT COALESCE(SUM(paid_amount), 0) AS total_paid FROM loan_schedules WHERE application_id = ?`,
    [app.id],
  );
  if (Number(existingPaid?.total_paid ?? 0) > 0) {
    return 0;
  }

  if (revisionReason) {
    await snapshotScheduleRevision(tx, app, revisionReason, actorId);
  }

  await tx.execute('DELETE FROM loan_schedules WHERE application_id = ?', [app.id]);

  const rawPeriod = app.interest_period || 'annual';
  const safePeriod = rawPeriod === 'monthly' && Number(app.interest_rate) * 12 <= 60 ? 'monthly' : 'annual';

  const upfrontRow = await tx.queryOne(
    `SELECT COALESCE(MAX(interest_period_days), 0) AS upfront_days
       FROM loan_disbursements
      WHERE application_id = ? AND status = 'completed' AND upfront_interest_enabled = 1`,
    [app.id],
  );
  const policy = app.interest_collection_policy || 'periodic';
  const upfrontDays = policy === 'upfront_and_periodic' ? Number(upfrontRow?.upfront_days ?? 0) : 0;

  const roundingConfig = app.emi_rounding_enabled
    ? {
        enabled: true,
        rounding_method: app.emi_rounding_method || 'ceil_rupee',
        treatment: app.emi_rounding_treatment || 'adjust_final_installment',
      }
    : null;

  const sched = buildScheduleRows({
    principalAmount: amount,
    annualRate: Number(app.interest_rate),
    interestMethod: app.interest_method || 'reducing',
    interestPeriod: safePeriod,
    dayCountConvention: app.day_count_convention || 'actual_365',
    tenureMonths: Number(app.tenure_months || 0),
    tenureDays: Number(app.tenure_days || 0),
    frequency: app.repayment_frequency || 'monthly',
    startDate: startDate || app.disbursed_date || today(),
    firstDueDate: firstDueDate || app.first_due_date || null,
    weekday: app.repayment_weekday ?? null,
    dayOfMonth: app.repayment_day_of_month ?? null,
    interestCollectionPolicy: policy,
    upfrontDays,
    roundingConfig,
  });

  for (const r of sched.rows) {
    await tx.execute(
      `INSERT INTO loan_schedules (id, application_id, installment_no, due_date, actual_days, opening_principal, principal, interest, original_total_due, round_off_amount, total_due, outstanding)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      [newId(), app.id, r.installment_no, r.due_date, r.actual_days, r.opening_principal, r.principal, r.interest, r.original_total_due ?? r.total_due, r.round_off_amount ?? 0, r.total_due, r.outstanding],
    );
  }
  return sched.installmentCount;
}

export function previewLoanSchedule(params) {
  return buildScheduleRows(params);
}

/**
 * Idempotently transfer any unrecognized upfront loan interest from Liability 2410
 * to Income 4000 when a loan is repaid/closed.
 */
export async function recognizeUpfrontInterestForLoan(tx, actor, app, entryDate, ip = null) {
  const disbRow = await tx.queryOne(
    `SELECT COALESCE(SUM(upfront_interest_amount), 0) AS total_upfront
       FROM loan_disbursements
      WHERE application_id = ?
        AND status = 'completed'
        AND upfront_interest_enabled = 1
        AND upfront_interest_amount > 0
        AND interest_destination_code = '2410'`,
    [app.id],
  );
  const totalUpfront = money(disbRow?.total_upfront ?? 0);
  if (totalUpfront <= 0) return { recognized: 0, journal_entry_id: null };

  const refId = `UIR-REC-${app.application_number}`;
  const recRow = await tx.queryOne(
    `SELECT COALESCE(SUM(jl.debit), 0) AS already_recognized
       FROM journal_lines jl
       JOIN journal_entries je ON je.id = jl.entry_id
       JOIN account_heads ah ON ah.id = jl.account_id
      WHERE je.society_id = ?
        AND ah.society_id = ?
        AND ah.code = '2410'
        AND je.module = 'loan_interest_recognition'
        AND je.reference_id = ?
        AND je.is_reversal = 0
        AND NOT EXISTS (SELECT 1 FROM journal_entries rev WHERE rev.reversal_of = je.id)`,
    [app.society_id, app.society_id, refId],
  );
  const alreadyRecognized = money(recRow?.already_recognized ?? 0);
  const remaining = money(totalUpfront - alreadyRecognized);
  if (remaining <= 0) return { recognized: 0, journal_entry_id: null };

  const recDate = toIsoDate(entryDate) || today();
  const journalId = await postJournal(tx, actor?.id ?? null, {
    societyId: app.society_id,
    entryDate: recDate,
    narration: `Earned upfront loan interest recognized on closure (${app.application_number})`,
    module: 'loan_interest_recognition',
    referenceId: refId,
    lines: [
      {
        code: '2410',
        debit: remaining,
        credit: 0,
        member_id: app.member_id,
        narration: `Recognize unearned upfront interest (${app.application_number})`,
      },
      {
        code: '4000',
        debit: 0,
        credit: remaining,
        member_id: app.member_id,
        narration: `Earned loan interest on closure (${app.application_number})`,
      },
    ],
  });

  if (actor?.id) {
    await writeAudit(tx, actor, {
      action: 'recognize_interest',
      module: 'loans',
      recordId: app.id,
      description: `Recognized ₹${remaining.toFixed(2)} upfront interest (2410 -> 4000) on closure of ${app.application_number}`,
      newValue: { application_number: app.application_number, amount: remaining, journal_entry_id: journalId },
      ip,
    });
  }

  return { recognized: remaining, journal_entry_id: journalId };
}

/**
 * Read-only EMI & pre-disbursement schedule calculation strictly reusing Unity's
 * buildScheduleRows and computeUpfrontInterest decimal-safe math.
 */
export function calculateEmiSchedulePreview({
  principalAmount,
  annualRate,
  interestMethod = 'reducing',
  interestPeriod = 'annual',
  dayCountConvention = 'actual_365',
  tenureMonths = 0,
  tenureDays = 0,
  frequency = 'monthly',
  startDate,
  firstDueDate = null,
  weekday = null,
  dayOfMonth = null,
  interestCollectionPolicy = 'periodic',
  upfrontDays = null,
  applicableCharges = 0,
  roundingConfig = null,
}) {
  const start = toIsoDate(startDate) || today();
  const months = Math.max(0, Math.round(Number(tenureMonths || 0)));
  const days = Math.max(0, Math.round(Number(tenureDays || 0)));
  if (months === 0 && days === 0) {
    throw badRequest('Loan tenure must be at least 1 month or 1 day.');
  }

  const principal = money(principalAmount);
  if (!Number.isFinite(principal) || principal <= 0) {
    throw badRequest('Loan amount must be greater than zero.');
  }

  const rate = Number(annualRate || 0);
  if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
    throw badRequest('Annual interest rate must be between 0% and 100%.');
  }

  const policy = interestCollectionPolicy || 'periodic';
  const maturityDate = computeMaturityDate(start, months, days);
  const totalTenureDays = Math.max(1, daysBetweenIso(start, maturityDate));
  const resolvedUpfrontDays =
    policy === 'upfront_only'
      ? Math.max(1, Math.round(Number(upfrontDays || totalTenureDays)))
      : policy === 'upfront_and_periodic'
        ? Math.max(0, Math.round(Number(upfrontDays || 0)))
        : 0;

  let upfrontCalc = {
    grossAmount: principal,
    upfrontInterest: 0,
    netDisbursement: principal,
    days: 0,
    annualRate: rate,
    dayCountConvention,
  };
  if (policy !== 'periodic' && resolvedUpfrontDays > 0 && rate > 0) {
    upfrontCalc = computeUpfrontInterest({
      principalAmount: principal,
      annualRate: rate,
      days: resolvedUpfrontDays,
      dayCountConvention,
    });
  }

  const schedule = buildScheduleRows({
    principalAmount: principal,
    annualRate: rate,
    interestMethod,
    interestPeriod,
    dayCountConvention,
    tenureMonths: months,
    tenureDays: days,
    frequency,
    startDate: start,
    firstDueDate,
    weekday,
    dayOfMonth,
    interestCollectionPolicy: policy,
    upfrontDays: policy === 'upfront_and_periodic' ? resolvedUpfrontDays : 0,
    roundingConfig,
  });

  const charges = money(Math.max(0, Number(applicableCharges || 0)));
  const upfrontInterestDeduction = money(upfrontCalc.upfrontInterest);
  const netDisbursementAmount = money(Math.max(0, principal - upfrontInterestDeduction - charges));
  const totalPeriodicInterest = money(schedule.totalInterest);
  const totalInterest = money(upfrontInterestDeduction + totalPeriodicInterest);
  const totalRepayableAmount = money(schedule.totalRepayment);
  const originalTotalRepayableAmount = money(schedule.originalTotalRepayment ?? schedule.totalRepayment);
  const totalRoundOffAmount = money(schedule.totalRoundOff ?? 0);
  const rows = schedule.rows || [];
  const regularInstalmentAmount = rows.length > 0 ? money(rows[0].total_due) : 0;
  const originalRegularInstalmentAmount = rows.length > 0 ? money(rows[0].original_total_due ?? rows[0].total_due) : 0;
  const roundOffPerInstalment = rows.length > 0 ? money(rows[0].round_off_amount ?? 0) : 0;
  const finalInstalmentAmount = rows.length > 0 ? money(rows[rows.length - 1].total_due) : 0;
  const originalFinalInstalmentAmount = rows.length > 0 ? money(rows[rows.length - 1].original_total_due ?? rows[rows.length - 1].total_due) : 0;
  const hasDifferentFinalInstalment =
    rows.length > 1 && Math.abs(regularInstalmentAmount - finalInstalmentAmount) >= 0.01;

  return {
    ...schedule,
    proposedDisbursementDate: start,
    totalTenureDays,
    upfrontInterestDays: resolvedUpfrontDays,
    interestCollectionPolicy: policy,
    interestMethod,
    dayCountConvention,
    repaymentFrequency: frequency,
    loanAmount: principal,
    annualRate: rate,
    tenureMonths: months,
    tenureDays: days,
    upfrontInterestDeduction,
    applicableCharges: charges,
    netDisbursementAmount,
    totalPeriodicInterest,
    totalInterest,
    originalTotalRepayableAmount,
    totalRoundOffAmount,
    totalRepayableAmount,
    originalRegularInstalmentAmount,
    regularInstalmentAmount,
    roundOffPerInstalment,
    originalFinalInstalmentAmount,
    finalInstalmentAmount,
    hasDifferentFinalInstalment,
    roundingEnabled: Boolean(schedule.roundingEnabled),
    roundingTreatment: schedule.roundingTreatment || 'adjust_final_installment',
  };
}

/** Confirm approved loan terms & interest before disbursement (Module 6). */
export async function confirmLoanTerms(tx, actor, payload, ip) {
  const app = await tx.queryOne('SELECT * FROM loan_applications WHERE id = ? FOR UPDATE', [payload.application_id]);
  if (!app) throw notFound('Loan application not found');
  if (!['approved', 'partially_disbursed', 'disbursed'].includes(app.status)) {
    throw badRequest('Only approved loans can have their terms confirmed');
  }
  if (app.terms_confirmed_at) {
    return { ok: true, already_confirmed: true, terms_confirmed_at: app.terms_confirmed_at };
  }

  await tx.execute(
    `UPDATE loan_applications SET terms_confirmed_at = NOW(6), terms_confirmed_by = ? WHERE id = ?`,
    [actor.id, app.id],
  );

  await writeAudit(tx, actor, {
    action: 'confirm_terms',
    module: 'loans',
    recordId: app.id,
    description: `Confirmed interest & repayment terms for loan ${app.application_number}`,
    newValue: {
      approved_amount: app.approved_amount,
      interest_rate: app.interest_rate,
      interest_method: app.interest_method,
      repayment_frequency: app.repayment_frequency,
      interest_period: app.interest_period,
    },
    ip,
  });

  return { ok: true, terms_confirmed_at: new Date().toISOString() };
}

/** decide_loan_application(): approve (without activating schedule until disbursed), reject or send back for review. */
export async function decideLoanApplication(tx, actor, payload, ip) {
  const decision = payload.decision;
  const app = await tx.queryOne('SELECT * FROM loan_applications WHERE id = ? FOR UPDATE', [payload.application_id]);
  if (!app) throw notFound('Application not found');
  if (['approved', 'partially_disbursed', 'rejected', 'disbursed', 'closed', 'cancelled'].includes(app.status)) {
    throw badRequest(`Application already ${app.status}`);
  }

  if (decision === 'reject') {
    await tx.execute(
      `UPDATE loan_applications SET status = 'rejected', decided_by = ?, decided_at = NOW(6), decision_remarks = ? WHERE id = ?`,
      [actor.id, orNull(payload.remarks), app.id],
    );
    tx.onCommit(() => {
      void dispatchMemberEventNotification({
        memberId: app.member_id,
        eventType: 'loan_rejected',
        title: 'Loan Application Rejected',
        message: `Your loan application ${app.application_number} was not approved. Please contact the society office.`,
        idempotencyBase: `loan_rej:${app.id}`,
        deepLink: '/member/loan',
      });
    });
    return { status: 'rejected' };
  }
  if (decision === 'review') {
    await tx.execute(
      `UPDATE loan_applications SET status = 'under_review', decision_remarks = ? WHERE id = ?`,
      [orNull(payload.remarks), app.id],
    );
    return { status: 'under_review' };
  }
  if (decision !== 'approve') throw badRequest(`Unknown decision ${decision}`);

  const amount = money(payload.approved_amount ?? app.requested_amount);
  const frequency = payload.repayment_frequency || app.repayment_frequency || 'monthly';
  const interestPeriod = payload.interest_period || app.interest_period || 'annual';
  // Do not anchor first_due_date to approval date; leave null until actual disbursement unless explicitly specified.
  const firstDue = orNull(payload.first_due_date) || orNull(app.first_due_date) || null;

  const roundingPolicy = await resolveEffectiveRoundingPolicy(app.society_id, app.product_id, today());

  await tx.execute(
    `UPDATE loan_applications
        SET status = 'approved',
            approved_amount = ?,
            repayment_frequency = ?,
            interest_period = ?,
            disbursed_amount = 0,
            remaining_disbursement_amount = ?,
            decided_by = ?,
            decided_at = NOW(6),
            decision_remarks = ?,
            first_due_date = ?,
            emi_rounding_enabled = ?,
            emi_rounding_method = ?,
            emi_rounding_treatment = ?,
            emi_round_off_account_code = ?,
            emi_rounding_snapshot_json = ?
      WHERE id = ?`,
    [
      amount,
      frequency,
      interestPeriod,
      amount,
      actor.id,
      orNull(payload.remarks),
      firstDue,
      roundingPolicy.enabled ? 1 : 0,
      roundingPolicy.rounding_method,
      roundingPolicy.treatment,
      roundingPolicy.round_off_account_code,
      JSON.stringify(roundingPolicy),
      app.id,
    ],
  );

  await tx.execute('DELETE FROM loan_schedules WHERE application_id = ?', [app.id]);

  await writeAudit(tx, actor, {
    action: 'approve',
    module: 'loans',
    recordId: app.id,
    description: `Approved loan ${app.application_number}`,
    newValue: payload,
    ip,
  });

  tx.onCommit(() => {
    void dispatchMemberEventNotification({
      memberId: app.member_id,
      eventType: 'loan_approved',
      title: 'Loan Application Approved',
      message: `Your loan application ${app.application_number} for ₹${Number(amount).toFixed(2)} has been approved.`,
      idempotencyBase: `loan_app:${app.id}`,
      deepLink: '/member/loan',
    });
  });

  return { status: 'approved', approved_amount: amount, installments: 0 };
}

/** Compute FIFO repayment allocation without mutating state (shared by preview & posting). */
export function computeRepaymentAllocation(schedules, amount, penaltyInput = 0, roundingTreatment = 'adjust_final_installment') {
  let remaining = money(amount - penaltyInput);
  let principalTotal = 0;
  let interestTotal = 0;
  let roundOffTotal = 0;
  let installmentsCovered = 0;
  let totalScheduledPrincipalBefore = 0;
  let totalScheduledInterestBefore = 0;
  let totalScheduledRoundOffBefore = 0;

  const isGainMode = roundingTreatment === 'recognize_gain';

  for (const schedule of schedules) {
    const due = money(Number(schedule.total_due) - Number(schedule.paid_amount));
    if (due <= 0) continue;
    const origTotal = Number(schedule.original_total_due ?? schedule.total_due);
    const prevPaid = Number(schedule.paid_amount || 0);
    if (isGainMode && Number(schedule.round_off_amount || 0) > 0 && Number(schedule.total_due) > origTotal) {
      const dueContractual = money(Math.max(0, origTotal - prevPaid));
      const dueRoundOff = money(Math.max(0, due - dueContractual));
      const prinRatio = origTotal > 0 ? Number(schedule.principal) / origTotal : 1;
      const duePrin = money(dueContractual * prinRatio);
      const dueInt = money(dueContractual - duePrin);
      totalScheduledPrincipalBefore = money(totalScheduledPrincipalBefore + duePrin);
      totalScheduledInterestBefore = money(totalScheduledInterestBefore + dueInt);
      totalScheduledRoundOffBefore = money(totalScheduledRoundOffBefore + dueRoundOff);
    } else {
      const schedPrinRatio = Number(schedule.total_due) > 0 ? Number(schedule.principal) / Number(schedule.total_due) : 1;
      const duePrin = money(due * schedPrinRatio);
      const dueInt = money(due - duePrin);
      totalScheduledPrincipalBefore = money(totalScheduledPrincipalBefore + duePrin);
      totalScheduledInterestBefore = money(totalScheduledInterestBefore + dueInt);
    }
  }

  const allocations = [];
  for (const schedule of schedules) {
    if (remaining <= 0) break;
    const due = money(Number(schedule.total_due) - Number(schedule.paid_amount));
    if (due <= 0) continue;
    const applied = money(Math.min(remaining, due));
    const origTotal = Number(schedule.original_total_due ?? schedule.total_due);
    const prevPaid = Number(schedule.paid_amount || 0);

    let principal = 0;
    let interest = 0;
    let roundOff = 0;

    if (isGainMode && Number(schedule.round_off_amount || 0) > 0 && Number(schedule.total_due) > origTotal) {
      const dueContractual = money(Math.max(0, origTotal - prevPaid));
      const contractualApplied = money(Math.min(applied, dueContractual));
      roundOff = money(Math.max(0, applied - contractualApplied));
      const prinRatio = origTotal > 0 ? Number(schedule.principal) / origTotal : 1;
      principal = money(contractualApplied * prinRatio);
      interest = money(contractualApplied - principal);
    } else {
      principal = Number(schedule.total_due) > 0 ? money(applied * (Number(schedule.principal) / Number(schedule.total_due))) : applied;
      interest = money(applied - principal);
    }

    principalTotal = money(principalTotal + principal);
    interestTotal = money(interestTotal + interest);
    roundOffTotal = money(roundOffTotal + roundOff);
    const paid = money(prevPaid + applied);
    if (paid >= Number(schedule.total_due)) installmentsCovered += 1;
    allocations.push({
      schedule_id: schedule.id,
      paid,
      status: paid >= Number(schedule.total_due) ? 'paid' : 'partial',
    });
    remaining = money(remaining - applied);
  }

  if (remaining > 0) principalTotal = money(principalTotal + remaining);

  const remainingPrincipal = money(Math.max(0, totalScheduledPrincipalBefore - principalTotal));
  const remainingInterest = money(Math.max(0, totalScheduledInterestBefore - interestTotal));
  const remainingRoundOff = money(Math.max(0, totalScheduledRoundOffBefore - roundOffTotal));
  const totalOutstandingBefore = money(totalScheduledPrincipalBefore + totalScheduledInterestBefore + totalScheduledRoundOffBefore);
  const remainingOutstanding = money(Math.max(0, totalOutstandingBefore - (amount - penaltyInput)));

  return {
    principalTotal,
    interestTotal,
    roundOffTotal,
    penaltyTotal: penaltyInput,
    installmentsCovered,
    totalOutstandingBefore,
    remainingPrincipal,
    remainingInterest,
    remainingRoundOff,
    remainingOutstanding,
    allocations,
  };
}

/** record_loan_repayment(): FIFO allocation across unpaid schedules + double-entry posting. */
export async function recordLoanRepayment(tx, actor, payload, ip) {
  const amount = money(payload.amount);
  const penaltyInput = money(payload.penalty_component ?? 0);
  const mode = payload.payment_mode || 'cash';
  const date = payload.txn_date || today();
  if (!Number.isFinite(amount) || amount <= 0) throw badRequest('Amount must be greater than zero');
  if (penaltyInput < 0 || penaltyInput > amount) throw badRequest('Invalid penalty component');

  const idem = payload.idempotency_key?.trim() || null;
  if (idem) {
    const existing = await tx.queryOne(
      `SELECT id, txn_number, receipt_number, principal_component, interest_component, penalty_component, amount, payment_mode, txn_date
         FROM loan_repayments
        WHERE application_id = ? AND idempotency_key = ? AND is_reversed = 0`,
      [payload.application_id, idem],
    );
    if (existing) {
      return {
        id: existing.id,
        txn_number: existing.txn_number,
        receipt_number: existing.receipt_number,
        principal_component: money(existing.principal_component),
        interest_component: money(existing.interest_component),
        penalty_component: money(existing.penalty_component),
        amount: money(existing.amount),
        payment_mode: existing.payment_mode,
        txn_date: existing.txn_date,
        idempotent: true,
      };
    }
  }

  const app = await tx.queryOne('SELECT * FROM loan_applications WHERE id = ? FOR UPDATE', [payload.application_id]);
  if (!app) throw notFound('Loan application not found');
  if (!['partially_disbursed', 'disbursed', 'active'].includes(app.status)) {
    throw badRequest('Collections can only be recorded on a disbursed loan');
  }

  const schedules = await tx.query(
    `SELECT * FROM loan_schedules WHERE application_id = ? AND status <> 'paid' ORDER BY installment_no FOR UPDATE`,
    [app.id],
  );

  const roundingTreatment = app.emi_rounding_enabled
    ? (app.emi_rounding_treatment || 'adjust_final_installment')
    : 'none';
  const roundOffCode = app.emi_round_off_account_code || '4400';

  const alloc = computeRepaymentAllocation(schedules, amount, penaltyInput, roundingTreatment);
  if (alloc.totalOutstandingBefore > 0 && money(amount - penaltyInput) > money(alloc.totalOutstandingBefore + 0.01)) {
    throw badRequest(
      `Collection amount (${money(amount - penaltyInput).toFixed(2)}) exceeds remaining loan outstanding (${alloc.totalOutstandingBefore.toFixed(2)})`,
    );
  }

  for (const a of alloc.allocations) {
    await tx.execute('UPDATE loan_schedules SET paid_amount = ?, status = ? WHERE id = ?', [
      a.paid,
      a.status,
      a.schedule_id,
    ]);
  }

  const principalTotal = alloc.principalTotal;
  const interestTotal = alloc.interestTotal;
  const roundOffTotal = money(alloc.roundOffTotal || 0);

  const txnNumber = await nextSeriesNumber(tx, app.society_id, 'loan_repayment');
  const receiptNumber = await nextSeriesNumber(tx, app.society_id, 'receipt');
  const jLines = [{ code: cashOrBankCode(mode), debit: amount, credit: 0 }];
  if (principalTotal > 0) jLines.push({ code: '1200', credit: principalTotal, debit: 0, member_id: app.member_id });
  if (interestTotal > 0) jLines.push({ code: '4000', credit: interestTotal, debit: 0, member_id: app.member_id });
  if (roundOffTotal > 0) jLines.push({ code: roundOffCode, credit: roundOffTotal, debit: 0, member_id: app.member_id, narration: `EMI Round-Off Gain (${txnNumber})` });
  if (penaltyInput > 0) jLines.push({ code: '4300', credit: penaltyInput, debit: 0, member_id: app.member_id });

  const journalId = await postJournal(tx, actor.id, {
    societyId: app.society_id,
    entryDate: date,
    narration: payload.narration || (payload.reference_no ? `Loan repayment (${payload.reference_no})` : 'Loan repayment collection'),
    module: 'loans',
    referenceId: txnNumber,
    lines: jLines,
  });

  const txnId = newId();
  await tx.execute(
    `INSERT INTO loan_repayments (id, society_id, application_id, member_id, schedule_id, receipt_number, txn_number,
        amount, principal_component, interest_component, penalty_component, round_off_component, round_off_account_code, round_off_treatment,
        payment_mode, txn_date, narration, reference_no, idempotency_key, journal_entry_id, created_by)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      txnId,
      app.society_id,
      app.id,
      app.member_id,
      orNull(payload.schedule_id),
      receiptNumber,
      txnNumber,
      amount,
      principalTotal,
      interestTotal,
      penaltyInput,
      roundOffTotal,
      roundOffTotal > 0 ? roundOffCode : null,
      app.emi_rounding_enabled ? roundingTreatment : null,
      mode,
      date,
      orNull(payload.narration),
      orNull(payload.reference_no),
      idem,
      journalId,
      actor.id,
    ],
  );

  const open = await tx.queryOne(
    `SELECT COUNT(*) AS c FROM loan_schedules WHERE application_id = ? AND status <> 'paid'`,
    [app.id],
  );
  const isClosed = Number(open.c) === 0;
  if (isClosed) {
    await tx.execute(`UPDATE loan_applications SET status = 'closed' WHERE id = ?`, [app.id]);
    await recognizeUpfrontInterestForLoan(tx, actor, app, date, ip);
  }

  await writeAudit(tx, actor, {
    action: 'create',
    module: 'loans',
    recordId: txnId,
    description: `Loan repayment ${txnNumber} / receipt ${receiptNumber}`,
    newValue: payload,
    ip,
  });

  tx.onCommit(() => {
    const hasPartialRemaining = alloc.allocations.some((a) => a.status === 'partial');
    void notifyStaffLoanRepayment({
      societyId: app.society_id,
      repaymentId: txnId,
      loanId: app.id,
      memberId: app.member_id,
      applicationNumber: app.application_number,
      receiptNumber,
      amount,
      hasPartialRemaining,
      remainingLoanOutstanding: alloc.remainingOutstanding,
    }).catch(() => {});
    void dispatchMemberEventNotification({
      memberId: app.member_id,
      eventType: 'emi_paid',
      title: 'EMI Payment Successful',
      message: `EMI payment of ₹${Number(amount).toFixed(2)} received for Loan ${app.application_number}. Receipt: ${receiptNumber}.`,
      idempotencyBase: `emi_paid:${txnId}`,
      deepLink: '/member/payment-history',
    });
    if (isClosed) {
      void dispatchMemberEventNotification({
        memberId: app.member_id,
        eventType: 'loan_fully_repaid',
        title: 'Loan Fully Repaid',
        message: `Congratulations! Your Loan ${app.application_number} has been fully repaid.`,
        idempotencyBase: `loan_repaid:${app.id}`,
        deepLink: '/member/loan',
      });
      void dispatchMemberEventNotification({
        memberId: app.member_id,
        eventType: 'loan_closed',
        title: 'Loan Account Closed',
        message: `Your Loan account ${app.application_number} is now closed.`,
        idempotencyBase: `loan_closed:${app.id}`,
        deepLink: '/member/loan',
      });
    }
  });

  return {
    id: txnId,
    txn_number: txnNumber,
    receipt_number: receiptNumber,
    principal_component: principalTotal,
    interest_component: interestTotal,
    penalty_component: penaltyInput,
    round_off_component: roundOffTotal,
    amount,
    payment_mode: mode,
    txn_date: date,
    outstanding_after: alloc.remainingOutstanding,
  };
}

/** Reverse a loan repayment: unwind schedule allocations and contra-post the journal. */
export async function reverseLoanRepayment(tx, actor, payload, ip) {
  const reason = payload.reason?.trim();
  if (!reason) throw badRequest('A reason is required for every reversal');
  const date = payload.txn_date || today();

  const src = await tx.queryOne('SELECT * FROM loan_repayments WHERE id = ? FOR UPDATE', [payload.transaction_id]);
  if (!src || src.society_id !== actor.society_id) throw notFound('Transaction not found');
  if (!src.journal_entry_id) await assertPeriodUnlocked(tx, src.society_id, date);
  if (src.is_reversed) throw badRequest(`Transaction ${src.txn_number} is already reversed`);
  if (src.reversal_of) throw badRequest('A reversal entry cannot itself be reversed');

  let remaining = money(Math.max(0, Number(src.amount) - Number(src.penalty_component || 0)));
  const schedules = await tx.query(
    `SELECT * FROM loan_schedules WHERE application_id = ? AND paid_amount > 0 ORDER BY installment_no DESC FOR UPDATE`,
    [src.application_id],
  );
  for (const schedule of schedules) {
    if (remaining <= 0) break;
    const undo = money(Math.min(remaining, Number(schedule.paid_amount)));
    const paid = money(Number(schedule.paid_amount) - undo);
    await tx.execute('UPDATE loan_schedules SET paid_amount = ?, status = ? WHERE id = ?', [
      paid,
      paid <= 0 ? 'pending' : paid >= Number(schedule.total_due) ? 'paid' : 'partial',
      schedule.id,
    ]);
    remaining = money(remaining - undo);
  }

  await tx.execute(
    `UPDATE loan_applications SET status = 'disbursed' WHERE id = ? AND status = 'closed'`,
    [src.application_id],
  );

  const txnNumber = await nextSeriesNumber(tx, src.society_id, 'loan_repayment');
  const receiptNumber = await nextSeriesNumber(tx, src.society_id, 'receipt');
  const narration = `Reversal of ${src.txn_number} — ${reason}`;
  let journalId = null;
  if (src.journal_entry_id) {
    journalId = await reverseJournal(tx, actor, src.journal_entry_id, date, narration);
  }

  const txnId = newId();
  await tx.execute(
    `INSERT INTO loan_repayments (id, society_id, application_id, member_id, receipt_number, txn_number,
        amount, principal_component, interest_component, round_off_component, round_off_account_code, round_off_treatment,
        payment_mode, txn_date, narration, journal_entry_id,
        created_by, reversal_of, reversal_reason)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      txnId,
      src.society_id,
      src.application_id,
      src.member_id,
      receiptNumber,
      txnNumber,
      money(-Number(src.amount)),
      money(-Number(src.principal_component)),
      money(-Number(src.interest_component)),
      money(-Number(src.round_off_component || 0)),
      src.round_off_account_code || null,
      src.round_off_treatment || null,
      src.payment_mode,
      date,
      narration,
      journalId,
      actor.id,
      src.id,
      reason,
    ],
  );

  await tx.execute(
    'UPDATE loan_repayments SET is_reversed = 1, reversed_by = ?, reversed_at = NOW(6), reversal_reason = ? WHERE id = ?',
    [actor.id, reason, src.id],
  );

  await writeAudit(tx, actor, {
    action: 'reverse',
    module: 'loans',
    recordId: src.id,
    description: `Reversed loan repayment ${src.txn_number}`,
    oldValue: src,
    newValue: { reversal_txn: txnNumber, reason },
    ip,
  });

  tx.onCommit(() => {
    void notifyStaffLoanReversal({
      societyId: src.society_id,
      reversalTxnId: txnId,
      originalTxnNumber: src.txn_number,
      loanId: src.application_id,
      memberId: src.member_id,
      applicationNumber: src.application_number || '',
      amount: src.amount,
      reason,
    }).catch(() => {});
  });

  return { id: txnId, txn_number: txnNumber, receipt_number: receiptNumber };
}

function notifyDisbursement(tx, app, amount, disbId, disbNumber) {
  tx.onCommit(() => {
    void dispatchMemberEventNotification({
      memberId: app.member_id,
      eventType: 'loan_disbursed',
      title: 'Loan Disbursement Successful',
      message: `₹${Number(amount).toFixed(2)} has been disbursed for Loan ${app.application_number}. Ref: ${disbNumber}.`,
      idempotencyBase: `loan_disb:${disbId}`,
      deepLink: '/member/loan',
    });
  });
}

/**
 * disburse_loan(): supports full & partial disbursements, idempotency,
 * loan_disbursements ledger rows, cash/bank balance checks, and schedule rebuild.
 */
export async function disburseLoan(tx, actor, payload, ip) {
  const idem = orNull(String(payload.idempotency_key || '').trim());
  if (idem) {
    const existing = await tx.queryOne(
      `SELECT id, disbursement_number, status, amount, payment_mode, journal_entry_id
         FROM loan_disbursements WHERE idempotency_key = ? LIMIT 1`,
      [idem],
    );
    if (existing) {
      return {
        id: existing.id,
        disbursement_number: existing.disbursement_number,
        status: existing.status,
        amount: money(existing.amount),
        payment_mode: existing.payment_mode,
        journal_entry_id: existing.journal_entry_id,
        idempotent: true,
      };
    }
  }

  const app = await tx.queryOne('SELECT * FROM loan_applications WHERE id = ? FOR UPDATE', [payload.application_id]);
  if (!app) throw notFound('Loan application not found');

  const sumRow = await tx.queryOne(
    `SELECT COALESCE(SUM(amount), 0) AS total FROM loan_disbursements WHERE application_id = ? AND status = 'completed'`,
    [app.id],
  );
  const completedTotal = money(sumRow?.total ?? 0);
  const approved = money(app.approved_amount ?? app.requested_amount);
  const remainingBefore = money(Math.max(0, approved - completedTotal));

  const isLegacyZeroDisbursed = app.status === 'disbursed' && completedTotal === 0 && remainingBefore > 0;
  if (!['approved', 'partially_disbursed'].includes(app.status) && !isLegacyZeroDisbursed) {
    throw badRequest(`Only approved or partially disbursed loans can be disbursed (currently ${app.status})`);
  }
  if (!app.terms_confirmed_at && completedTotal === 0 && !isLegacyZeroDisbursed) {
    throw badRequest('Loan interest & repayment terms must be confirmed before first disbursement');
  }
  if (remainingBefore <= 0) {
    throw badRequest('Loan is already fully disbursed');
  }

  const collectionPolicy = payload.interest_collection_policy || app.interest_collection_policy || 'periodic';
  // Periodic Only must NEVER deduct upfront interest, even if stale upfront flags/values are sent
  const upfrontEnabled = collectionPolicy !== 'periodic' && Boolean(payload.upfront_interest_enabled);
  const upfrontDays = upfrontEnabled ? Math.max(1, Math.round(Number(payload.upfront_interest_days ?? 30))) : null;
  const destCode = payload.interest_destination_code === '4000' ? '4000' : '2410';
  const dayCount = payload.day_count_convention || app.day_count_convention || 'actual_365';

  if (upfrontEnabled && collectionPolicy === 'upfront_and_periodic') {
    const disbPreviewDate = toIsoDate(app.disbursed_date) || toIsoDate(payload.txn_date) || today();
    const matPreview = computeMaturityDate(disbPreviewDate, Number(app.tenure_months || 0), Number(app.tenure_days || 0));
    const totalTenureDays = Math.max(1, daysBetweenIso(disbPreviewDate, matPreview));
    if (upfrontDays > totalTenureDays) {
      throw badRequest(`Upfront interest period (${upfrontDays} days) cannot exceed total loan tenure (${totalTenureDays} days).`);
    }
  }

  const maxNetCalc = upfrontEnabled
    ? computeUpfrontInterest({
        principalAmount: remainingBefore,
        annualRate: Number(app.interest_rate),
        days: upfrontDays,
        dayCountConvention: dayCount,
      })
    : { grossAmount: remainingBefore, upfrontInterest: 0, netDisbursement: remainingBefore };

  let amount = money(payload.amount ?? remainingBefore);
  let upfrontInterest = 0;
  let netDisbursed = amount;

  if (upfrontEnabled) {
    if (payload.net_amount != null) {
      const reqNet = money(payload.net_amount);
      if (!Number.isFinite(reqNet) || reqNet <= 0) {
        throw badRequest('Net disbursement amount must be greater than zero');
      }
      if (reqNet > maxNetCalc.netDisbursement) {
        throw badRequest(
          `Net disbursement (${reqNet.toFixed(2)}) cannot exceed maximum net disbursement (${maxNetCalc.netDisbursement.toFixed(2)})`,
        );
      }
      if (Math.abs(reqNet - maxNetCalc.netDisbursement) < 0.005) {
        amount = remainingBefore;
        upfrontInterest = money(maxNetCalc.upfrontInterest);
        netDisbursed = money(maxNetCalc.netDisbursement);
      } else {
        const dayBasis = dayCount === 'actual_360' ? 360 : 365;
        const rateRatio = (Number(app.interest_rate) * upfrontDays) / (100 * dayBasis);
        if (rateRatio >= 1) {
          throw badRequest('Upfront interest rate/period cannot equal or exceed 100% of principal');
        }
        amount = money(Math.min(remainingBefore, money(reqNet / (1 - rateRatio))));
        upfrontInterest = money(Math.max(0, amount - reqNet));
        netDisbursed = reqNet;
      }
    } else {
      if (!Number.isFinite(amount) || amount <= 0) {
        throw badRequest('Disbursement amount must be greater than zero');
      }
      if (amount > remainingBefore) {
        throw badRequest(
          `Disbursement (${amount.toFixed(2)}) cannot exceed remaining approved amount (${remainingBefore.toFixed(2)})`,
        );
      }
      const upfrontCalc = computeUpfrontInterest({
        principalAmount: amount,
        annualRate: Number(app.interest_rate),
        days: upfrontDays,
        dayCountConvention: dayCount,
      });
      upfrontInterest = money(upfrontCalc.upfrontInterest);
      netDisbursed = money(upfrontCalc.netDisbursement);
      if (netDisbursed > maxNetCalc.netDisbursement) {
        throw badRequest(
          `Net disbursement (${netDisbursed.toFixed(2)}) cannot exceed maximum net disbursement (${maxNetCalc.netDisbursement.toFixed(2)})`,
        );
      }
    }
  } else {
    if (!Number.isFinite(amount) || amount <= 0) {
      throw badRequest('Disbursement amount must be greater than zero');
    }
    if (amount > remainingBefore) {
      throw badRequest(
        `Disbursement (${amount.toFixed(2)}) cannot exceed remaining approved amount (${remainingBefore.toFixed(2)})`,
      );
    }
  }

  const mode = payload.payment_mode === 'bank' ? 'bank' : 'cash';
  const date = payload.txn_date || today();
  const reqStatus = payload.status || 'completed';
  const code = cashOrBankCode(mode);
  const disbNumber = await nextSeriesNumber(tx, app.society_id, 'loan_disbursement');
  const disbId = newId();
  const upfrontRef = upfrontEnabled && upfrontInterest > 0 ? `UIR-${disbNumber}` : null;

  let journalId = null;
  let available = null;

  if (reqStatus === 'completed') {
    const balanceRow = await tx.queryOne(
      `SELECT COALESCE(SUM(jl.debit) - SUM(jl.credit), 0) AS balance
         FROM journal_lines jl
         JOIN journal_entries je ON je.id = jl.entry_id
         JOIN account_heads ah ON ah.id = jl.account_id
        WHERE ah.society_id = ? AND ah.code = ?
          AND je.is_reversal = 0
          AND NOT EXISTS (SELECT 1 FROM journal_entries rev WHERE rev.reversal_of = je.id)`,
      [app.society_id, code],
    );
    available = money(balanceRow?.balance ?? 0);
    if (available < netDisbursed && !payload.override_balance) {
      throw badRequest(
        `Insufficient ${mode} balance for disbursement. Available ${available.toFixed(2)}, required ${netDisbursed.toFixed(2)}.`,
      );
    }

    const journalLines = [
      { code: '1200', debit: amount, credit: 0, member_id: app.member_id, narration: `Gross Loan Receivable (${app.application_number} / ${disbNumber})` },
      { code, credit: netDisbursed, debit: 0, narration: `${mode === 'bank' ? 'Bank' : 'Cash'} net payout (${disbNumber})` },
    ];
    if (upfrontInterest > 0) {
      journalLines.push({
        code: destCode,
        credit: upfrontInterest,
        debit: 0,
        member_id: app.member_id,
        narration: `Upfront interest withheld (${upfrontRef}, ${upfrontDays}d @ ${app.interest_rate}% p.a.)`,
      });
    }

    journalId = await postJournal(tx, actor.id, {
      societyId: app.society_id,
      entryDate: date,
      narration: payload.remarks || `Loan disbursement ${app.application_number} (${disbNumber})`,
      module: 'loans',
      referenceId: disbNumber,
      lines: journalLines,
    });
  }

  await tx.execute(
    `INSERT INTO loan_disbursements
      (id, society_id, application_id, member_id, disbursement_number, amount, gross_amount,
       upfront_interest_enabled, upfront_interest_amount, net_disbursement_amount, interest_period_days,
       interest_destination_code, upfront_interest_ref, payment_mode, txn_date, status,
       idempotency_key, reference_no, failure_reason, journal_entry_id, remarks, disbursed_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      disbId,
      app.society_id,
      app.id,
      app.member_id,
      disbNumber,
      amount,
      amount,
      upfrontEnabled ? 1 : 0,
      upfrontInterest,
      netDisbursed,
      upfrontDays,
      destCode,
      upfrontRef,
      mode,
      date,
      reqStatus,
      idem,
      orNull(payload.reference_no),
      reqStatus === 'failed' ? orNull(payload.failure_reason) : null,
      journalId,
      orNull(payload.remarks),
      actor.id,
    ],
  );

  if (reqStatus === 'completed') {
    const totalDisbursed = money(completedTotal + amount);
    const remainingAfter = money(Math.max(0, approved - totalDisbursed));
    const nextStatus = remainingAfter <= 0 ? 'disbursed' : 'partially_disbursed';

    const disbAnchorDate = toIsoDate(app.disbursed_date) || toIsoDate(date) || today();
    const freq = app.repayment_frequency || 'monthly';
    const maturityDate = computeMaturityDate(
      disbAnchorDate,
      Number(app.tenure_months || 0),
      Number(app.tenure_days || 0),
    );
    const defaultFirstDue =
      freq === 'daily'
        ? addDaysIso(disbAnchorDate, 2)
        : freq === 'weekly'
          ? addDaysIso(disbAnchorDate, 7)
          : addMonths(disbAnchorDate, 1);
    const candidateFirstDue = toIsoDate(app.first_due_date);
    const effectiveFirstDue =
      candidateFirstDue && candidateFirstDue > disbAnchorDate && candidateFirstDue <= maturityDate
        ? candidateFirstDue
        : defaultFirstDue;
    await tx.execute(
      `UPDATE loan_applications
          SET status = ?,
              disbursed_amount = ?,
              remaining_disbursement_amount = ?,
              disbursed_date = ?,
              first_due_date = ?,
              maturity_date = ?,
              disbursement_mode = ?,
              disbursement_journal_id = ?,
              disbursed_by = ?,
              disbursed_at = NOW(6),
              disbursement_remarks = ?,
              interest_collection_policy = ?
        WHERE id = ?`,
      [nextStatus, totalDisbursed, remainingAfter, disbAnchorDate, effectiveFirstDue, maturityDate, mode, journalId, actor.id, orNull(payload.remarks), collectionPolicy, app.id],
    );

    const updatedApp = { ...app, disbursed_date: disbAnchorDate, first_due_date: effectiveFirstDue, interest_collection_policy: collectionPolicy };
    await rebuildLoanSchedule(
      tx,
      updatedApp,
      totalDisbursed,
      disbAnchorDate,
      effectiveFirstDue,
      completedTotal > 0 ? `Partial disbursement ${disbNumber} (${amount.toFixed(2)})` : null,
      actor.id,
    );

    await writeAudit(tx, actor, {
      action: 'disburse',
      module: 'loans',
      recordId: app.id,
      description: `Disbursed gross ${amount.toFixed(2)}, upfront interest ${upfrontInterest.toFixed(2)}, net ${netDisbursed.toFixed(2)} (${disbNumber})`,
      newValue: {
        disbursement_id: disbId,
        disbursement_number: disbNumber,
        gross_amount: amount,
        upfront_interest_amount: upfrontInterest,
        net_disbursement_amount: netDisbursed,
        upfront_interest_ref: upfrontRef,
        mode,
        date,
        totalDisbursed,
        remainingAfter,
      },
      ip,
    });

    notifyDisbursement(tx, app, amount, disbId, disbNumber);
    return {
      id: disbId,
      disbursement_number: disbNumber,
      status: reqStatus,
      application_status: nextStatus,
      amount,
      gross_amount: amount,
      upfront_interest_amount: upfrontInterest,
      net_disbursement_amount: netDisbursed,
      net_disbursement_words: amountInWords(netDisbursed),
      upfront_interest_ref: upfrontRef,
      total_disbursed: totalDisbursed,
      remaining_disbursement: remainingAfter,
      payment_mode: mode,
      journal_entry_id: journalId,
    };
  }

  await writeAudit(tx, actor, {
    action: 'disburse_record',
    module: 'loans',
    recordId: disbId,
    description: `Recorded ${reqStatus} disbursement ${disbNumber} (${amount.toFixed(2)}) for loan ${app.application_number}`,
    newValue: { disbursement_id: disbId, disbursement_number: disbNumber, amount, mode, date, status: reqStatus },
    ip,
  });

  return {
    id: disbId,
    disbursement_number: disbNumber,
    status: reqStatus,
    application_status: app.status,
    amount,
    payment_mode: mode,
  };
}

/**
 * resolveLoanDisbursement(): transitions a pending/processing loan_disbursements
 * record to completed, failed, or cancelled.
 */
export async function resolveLoanDisbursement(tx, actor, payload, ip) {
  const disb = await tx.queryOne('SELECT * FROM loan_disbursements WHERE id = ? FOR UPDATE', [payload.disbursement_id]);
  if (!disb) throw notFound('Loan disbursement not found');
  if (['completed', 'failed', 'cancelled'].includes(disb.status)) {
    throw badRequest(`Disbursement ${disb.disbursement_number} is already ${disb.status}`);
  }

  const nextStatus = payload.status;
  const date = payload.txn_date || disb.txn_date || today();

  if (nextStatus === 'completed') {
    const app = await tx.queryOne('SELECT * FROM loan_applications WHERE id = ? FOR UPDATE', [disb.application_id]);
    if (!app) throw notFound('Loan application not found');

    const amount = money(disb.amount);
    const existingCompletedRow = await tx.queryOne(
      `SELECT COALESCE(SUM(amount), 0) AS total FROM loan_disbursements WHERE application_id = ? AND status = 'completed'`,
      [app.id],
    );
    const completedBefore = money(existingCompletedRow?.total ?? 0);
    const approvedCap = money(app.approved_amount ?? app.requested_amount);
    if (money(completedBefore + amount) > approvedCap) {
      throw badRequest(
        `Completing this disbursement (${amount.toFixed(2)}) would exceed the approved loan amount (${approvedCap.toFixed(2)})`,
      );
    }

    const mode = disb.payment_mode === 'bank' ? 'bank' : 'cash';
    const code = cashOrBankCode(mode);
    const upfrontInt = money(disb.upfront_interest_amount ?? 0);
    const netDisbursed = upfrontInt > 0 ? money(disb.net_disbursement_amount ?? (amount - upfrontInt)) : amount;
    const destCode = disb.interest_destination_code === '4000' ? '4000' : '2410';

    const balanceRow = await tx.queryOne(
      `SELECT COALESCE(SUM(jl.debit) - SUM(jl.credit), 0) AS balance
         FROM journal_lines jl
         JOIN journal_entries je ON je.id = jl.entry_id
         JOIN account_heads ah ON ah.id = jl.account_id
        WHERE ah.society_id = ? AND ah.code = ?
          AND je.is_reversal = 0
          AND NOT EXISTS (SELECT 1 FROM journal_entries rev WHERE rev.reversal_of = je.id)`,
      [disb.society_id, code],
    );
    const available = money(balanceRow?.balance ?? 0);
    if (available < netDisbursed && !payload.override_balance) {
      throw badRequest(
        `Insufficient ${mode} balance for disbursement. Available ${available.toFixed(2)}, required ${netDisbursed.toFixed(2)}.`,
      );
    }

    let journalId = disb.journal_entry_id;
    if (!journalId) {
      const lines = [
        { code: '1200', debit: amount, credit: 0, member_id: disb.member_id, narration: `Gross Loan Receivable (${app.application_number} / ${disb.disbursement_number})` },
        { code, credit: netDisbursed, debit: 0, narration: `${mode === 'bank' ? 'Bank' : 'Cash'} net payout (${disb.disbursement_number})` },
      ];
      if (upfrontInt > 0) {
        lines.push({
          code: destCode,
          credit: upfrontInt,
          debit: 0,
          member_id: disb.member_id,
          narration: `Upfront interest withheld (${disb.upfront_interest_ref || disb.disbursement_number}, ${disb.interest_period_days ?? 30}d @ ${app.interest_rate}% p.a.)`,
        });
      }
      journalId = await postJournal(tx, actor.id, {
        societyId: disb.society_id,
        entryDate: date,
        narration: payload.remarks || disb.remarks || `Loan disbursement ${app.application_number}`,
        module: 'loans',
        referenceId: disb.disbursement_number,
        lines,
      });
    }

    await tx.execute(
      `UPDATE loan_disbursements
          SET status = 'completed', txn_date = ?, reference_no = COALESCE(?, reference_no),
              remarks = COALESCE(?, remarks), journal_entry_id = ?, disbursed_by = ?
        WHERE id = ?`,
      [date, orNull(payload.reference_no), orNull(payload.remarks), journalId, actor.id, disb.id],
    );

    const sumRow = await tx.queryOne(
      `SELECT COALESCE(SUM(amount), 0) AS total FROM loan_disbursements WHERE application_id = ? AND status = 'completed'`,
      [app.id],
    );
    const totalDisbursed = money(sumRow?.total ?? amount);
    const approved = money(app.approved_amount ?? totalDisbursed);
    const remaining = money(Math.max(0, approved - totalDisbursed));
    const appStatus = remaining <= 0 ? 'disbursed' : 'partially_disbursed';

    await tx.execute(
      `UPDATE loan_applications
          SET status = ?, disbursed_amount = ?, remaining_disbursement_amount = ?,
              disbursed_date = ?, disbursement_mode = ?, disbursement_journal_id = ?,
              disbursed_by = ?, disbursed_at = NOW(6)
        WHERE id = ?`,
      [appStatus, totalDisbursed, remaining, date, mode, journalId, actor.id, app.id],
    );

    await rebuildLoanSchedule(
      tx,
      app,
      totalDisbursed,
      app.disbursed_date || date,
      app.first_due_date || null,
      completedBefore > 0 ? `Partial disbursement ${disb.disbursement_number} (${amount.toFixed(2)})` : null,
      actor.id,
    );
    notifyDisbursement(tx, app, amount, disb.id, disb.disbursement_number);
  } else {
    await tx.execute(
      `UPDATE loan_disbursements
          SET status = ?, failure_reason = COALESCE(?, failure_reason), remarks = COALESCE(?, remarks)
        WHERE id = ?`,
      [nextStatus, orNull(payload.failure_reason), orNull(payload.remarks), disb.id],
    );
  }

  await writeAudit(tx, actor, {
    action: 'resolve',
    module: 'loans',
    recordId: disb.id,
    description: `Resolved disbursement ${disb.disbursement_number} as ${nextStatus}`,
    newValue: payload,
    ip,
  });

  return { id: disb.id, status: nextStatus, application_id: disb.application_id };
}
