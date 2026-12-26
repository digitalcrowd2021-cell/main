import { execute, query, queryOne, transaction } from '../db.js';
import { badRequest, notFound } from '../lib/http.js';
import { newId, parseJson, today } from '../lib/util.js';
import { writeAudit } from './core.js';
import { dispatchMemberEventNotification } from './notifications.js';
import {
  addDaysIso,
  clampScore,
  diffDaysIso,
  evaluateDepositPeriod,
  evaluateMultiCriteriaEligibility,
  splitObservationPeriods,
} from './ucs-engine.js';

export async function getUcsSettings(societyId) {
  let row = await queryOne('SELECT * FROM ucs_settings WHERE society_id = ?', [societyId]);
  if (!row) {
    await execute('INSERT IGNORE INTO ucs_settings (id, society_id, enabled) VALUES (?, ?, 0)', [newId(), societyId]);
    row = await queryOne('SELECT * FROM ucs_settings WHERE society_id = ?', [societyId]);
  }
  return row;
}

export async function updateUcsSettings(actor, societyId, patch, ip) {
  const before = await getUcsSettings(societyId);
  const fields = [
    'enabled',
    'initial_score',
    'max_score',
    'min_score',
    'first_assessment_days',
    'cycle_days',
    'daily_deposit_leaves',
    'missed_deposit_penalty',
    'missed_emi_penalty',
    'loan_default_penalty',
    'emi_grace_days',
    'historical_enrolment_policy',
    'auto_notify_eligibility',
  ];
  const updates = [];
  const params = [];
  for (const f of fields) {
    if (patch[f] !== undefined) {
      updates.push(`${f} = ?`);
      params.push(typeof patch[f] === 'boolean' ? (patch[f] ? 1 : 0) : patch[f]);
    }
  }
  if (!updates.length) return before;
  updates.push('updated_by = ?');
  params.push(actor.id, societyId);

  await transaction(async (tx) => {
    await tx.execute(`UPDATE ucs_settings SET ${updates.join(', ')} WHERE society_id = ?`, params);
    const after = await tx.queryOne('SELECT * FROM ucs_settings WHERE society_id = ?', [societyId]);
    await writeAudit(tx, actor, {
      action: 'UPDATE',
      module: 'ucs_settings',
      recordId: before.id,
      description: 'Updated Unity Credit Score (UCS) configuration',
      oldValue: before,
      newValue: after,
      ip,
    });
  });
  return getUcsSettings(societyId);
}

export async function enrolActiveMembers(actor, societyId, { memberIds = null, observationStartDate = null } = {}, ip = null) {
  const settings = await getUcsSettings(societyId);
  const obsStart = observationStartDate || today();

  return transaction(async (tx) => {
    let members;
    if (Array.isArray(memberIds) && memberIds.length > 0) {
      const ph = memberIds.map(() => '?').join(',');
      members = await tx.query(
        `SELECT id, member_number, full_name, joined_date FROM members
          WHERE society_id = ? AND status = 'active' AND deleted_at IS NULL AND id IN (${ph})`,
        [societyId, ...memberIds],
      );
    } else {
      members = await tx.query(
        `SELECT id, member_number, full_name, joined_date FROM members
          WHERE society_id = ? AND status = 'active' AND deleted_at IS NULL`,
        [societyId],
      );
    }

    let enrolledCount = 0;
    for (const m of members) {
      const start = observationStartDate || (settings.historical_enrolment_policy === 'fresh_observation' ? today() : m.joined_date || obsStart);
      const firstAssessment = addDaysIso(start, settings.first_assessment_days);
      const res = await tx.execute(
        `INSERT IGNORE INTO ucs_member_profiles (
           id, society_id, member_id, enrolment_date, observation_start_date,
           initial_score, current_score, previous_score,
           first_assessment_date, last_assessment_date, next_assessment_date,
           total_deducted_points, assessment_status, eligibility_status
         ) VALUES (?,?,?,?,?,?,?,NULL,?,NULL,?,0,'observation','not_eligible')`,
        [
          newId(),
          societyId,
          m.id,
          today(),
          start,
          settings.initial_score,
          settings.initial_score,
          firstAssessment,
          firstAssessment,
        ],
      );
      if (res.affectedRows > 0) enrolledCount++;
    }

    await writeAudit(tx, actor, {
      action: 'CREATE',
      module: 'ucs_enrolment',
      recordId: societyId,
      description: `Enrolled ${enrolledCount} active member(s) into UCS`,
      oldValue: null,
      newValue: { enrolledCount, policy: settings.historical_enrolment_policy, observationStartDate: obsStart },
      ip,
    });

    return { enrolledCount, totalChecked: members.length };
  });
}

async function getMemberDailyDepositData(tx, societyId, memberId, periodStart, periodEnd) {
  const accounts = await tx.query(
    `SELECT id, opened_date, closed_date, maturity_date
       FROM deposit_accounts
      WHERE society_id = ? AND member_id = ? AND deposit_type = 'daily'
        AND status IN ('active','matured','closed')
        AND opened_date <= ?`,
    [societyId, memberId, periodEnd],
  );
  if (!accounts.length) return { accounts: [], depositDatesSet: new Set() };

  const txns = await tx.query(
    `SELECT DISTINCT DATE_FORMAT(COALESCE(collection_date, txn_date), '%Y-%m-%d') AS dep_day
       FROM deposit_transactions dt
       JOIN deposit_accounts da ON da.id = dt.deposit_account_id
      WHERE dt.society_id = ? AND dt.member_id = ? AND da.deposit_type = 'daily'
        AND dt.txn_type IN ('opening','installment','collection','deposit')
        AND dt.amount > 0
        AND dt.is_reversed = 0 AND dt.reversal_of IS NULL AND dt.consolidated_into_txn_id IS NULL
        AND COALESCE(dt.collection_date, dt.txn_date) BETWEEN ? AND ?`,
    [societyId, memberId, periodStart, periodEnd],
  );
  return {
    accounts,
    depositDatesSet: new Set(txns.map((r) => r.dep_day).filter(Boolean)),
  };
}

async function getQualifyingMissedEmis(tx, societyId, memberId, cutoffDueDate) {
  return tx.query(
    `SELECT ls.id AS schedule_id, ls.application_id, ls.installment_no, ls.due_date,
            ls.total_due, ls.paid_amount, la.application_number
       FROM loan_schedules ls
       JOIN loan_applications la ON la.id = ls.application_id
      WHERE la.society_id = ? AND la.member_id = ?
        AND la.status IN ('disbursed','active','defaulted')
        AND ls.status IN ('pending','partial','overdue')
        AND (ls.total_due - ls.paid_amount) > 0.01
        AND ls.due_date <= ?
        AND NOT EXISTS (
          SELECT 1 FROM ucs_score_events e
           WHERE e.society_id = ? AND e.member_id = ?
             AND e.event_type = 'missed_emi' AND e.source_type = 'loan_schedule'
             AND e.source_id = ls.id
        )
      ORDER BY ls.due_date ASC, ls.installment_no ASC`,
    [societyId, memberId, cutoffDueDate, societyId, memberId],
  );
}

export async function runAssessmentForProfile(tx, societyId, profile, settings, society, asOfDate, actorId = null) {
  if (profile.assessment_status === 'frozen') return { skipped: true, reason: 'frozen' };
  if (asOfDate < profile.next_assessment_date) return { skipped: true, reason: 'not_due' };

  const isInitial = profile.assessment_status === 'observation';
  const periodStart = isInitial
    ? profile.observation_start_date
    : addDaysIso(profile.last_assessment_date, 1);
  const periodEnd = profile.next_assessment_date;
  const cycleType = isInitial ? 'initial_90d' : 'recurring_30d';
  const cycleKey = isInitial ? 'INITIAL-90D' : `CYCLE-${periodStart}_${periodEnd}`;

  // Idempotency check
  const existing = await tx.queryOne(
    `SELECT id FROM ucs_assessments WHERE society_id = ? AND member_id = ? AND cycle_key = ?`,
    [societyId, profile.member_id, cycleKey],
  );
  if (existing) return { skipped: true, reason: 'already_assessed' };

  const { accounts, depositDatesSet } = await getMemberDailyDepositData(tx, societyId, profile.member_id, periodStart, periodEnd);
  const subPeriods = isInitial
    ? splitObservationPeriods(periodStart, settings.cycle_days, 3)
    : [{ periodIndex: 1, start: periodStart, end: periodEnd }];

  let workingDaysCount = 0;
  let depositedDaysCount = 0;
  let leavesUsed = 0;
  let missedDepositDays = 0;
  let depositPenalty = 0;
  const periodBreakdown = [];

  for (const sp of subPeriods) {
    const res = evaluateDepositPeriod({
      periodStart: sp.start,
      periodEnd: sp.end,
      societySettings: society,
      activeDepositRanges: accounts,
      depositDatesSet,
      leavesAllowed: settings.daily_deposit_leaves,
      penaltyPerDay: settings.missed_deposit_penalty,
    });
    workingDaysCount += res.workingDaysCount;
    depositedDaysCount += res.depositedDaysCount;
    leavesUsed += res.leavesUsed;
    missedDepositDays += res.excessMissedDays;
    depositPenalty += res.depositPenalty;
    periodBreakdown.push({ periodIndex: sp.periodIndex, ...res });
  }

  const emiCutoff = addDaysIso(periodEnd, -Number(settings.emi_grace_days || 0));
  const missedEmis = await getQualifyingMissedEmis(tx, societyId, profile.member_id, emiCutoff);
  const missedEmisCount = missedEmis.length;
  const emiPenalty = missedEmisCount * Number(settings.missed_emi_penalty);

  const totalCyclePenalty = depositPenalty + emiPenalty;
  const openingScore = Number(profile.current_score);
  const assessmentId = newId();

  const ruleSnapshot = {
    initial_score: settings.initial_score,
    max_score: settings.max_score,
    min_score: settings.min_score,
    first_assessment_days: settings.first_assessment_days,
    cycle_days: settings.cycle_days,
    daily_deposit_leaves: settings.daily_deposit_leaves,
    missed_deposit_penalty: settings.missed_deposit_penalty,
    missed_emi_penalty: settings.missed_emi_penalty,
    loan_default_penalty: settings.loan_default_penalty,
    emi_grace_days: settings.emi_grace_days,
  };

  await tx.execute(
    `INSERT INTO ucs_assessments (
       id, society_id, member_id, profile_id, cycle_key, cycle_type, period_start, period_end,
       opening_score, working_days_count, deposited_days_count, leaves_used, missed_deposit_days,
       missed_emis_count, defaults_count, deposit_penalty, emi_penalty, default_penalty, manual_delta,
       closing_score, period_breakdown_json, rule_snapshot_json, created_by
     ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,?,?,0,0,?,?,?,?)`,
    [
      assessmentId,
      societyId,
      profile.member_id,
      profile.id,
      cycleKey,
      cycleType,
      periodStart,
      periodEnd,
      openingScore,
      workingDaysCount,
      depositedDaysCount,
      leavesUsed,
      missedDepositDays,
      missedEmisCount,
      depositPenalty,
      emiPenalty,
      openingScore,
      JSON.stringify(periodBreakdown),
      JSON.stringify(ruleSnapshot),
      actorId,
    ],
  );

  // Record itemized missed deposit penalty events per sub-period (deduplicated)
  for (const pb of periodBreakdown) {
    if (pb.depositPenalty > 0) {
      const sourceId = `${cycleKey}:P${pb.periodIndex}`;
      const idempKey = `${societyId}:${profile.member_id}:missed_deposit:deposit_period:${sourceId}`;
      await tx.execute(
        `INSERT IGNORE INTO ucs_score_events (
           id, society_id, member_id, assessment_id, event_type, source_type, source_id,
           event_date, points_delta, reason, status, idempotency_key, created_by
         ) VALUES (?,?,?,?,'missed_deposit','deposit_period',?,?,?,?,'applied',?,?)`,
        [
          newId(),
          societyId,
          profile.member_id,
          assessmentId,
          sourceId,
          pb.periodEnd,
          -pb.depositPenalty,
          `Missed ${pb.excessMissedDays} daily deposit working day(s) beyond ${settings.daily_deposit_leaves} leaves in period ${pb.periodStart} to ${pb.periodEnd}`,
          idempKey,
          actorId,
        ],
      );
    }
  }

  // Record itemized missed EMI penalty events (deduplicated by loan_schedule.id)
  for (const emi of missedEmis) {
    const idempKey = `${societyId}:${profile.member_id}:missed_emi:loan_schedule:${emi.schedule_id}`;
    await tx.execute(
      `INSERT IGNORE INTO ucs_score_events (
         id, society_id, member_id, assessment_id, event_type, source_type, source_id,
         event_date, points_delta, reason, status, idempotency_key, created_by
       ) VALUES (?,?,?,?,'missed_emi','loan_schedule',?,?,?,?,'applied',?,?)`,
      [
        newId(),
        societyId,
        profile.member_id,
        assessmentId,
        emi.schedule_id,
        emi.due_date,
        -Number(settings.missed_emi_penalty),
        `Missed EMI #${emi.installment_no} for loan ${emi.application_number} (due ${emi.due_date})`,
        idempKey,
        actorId,
      ],
    );
  }

  const agg = await tx.queryOne(
    `SELECT
        COALESCE(SUM(CASE WHEN status = 'applied' THEN points_delta ELSE 0 END), 0) AS net_delta,
        COALESCE(SUM(CASE WHEN status = 'applied' AND points_delta < 0 THEN ABS(points_delta) ELSE 0 END), 0) AS total_deducted
       FROM ucs_score_events
      WHERE society_id = ? AND member_id = ?`,
    [societyId, profile.member_id],
  );
  const closingScore = clampScore(
    Number(settings.initial_score) + Number(agg?.net_delta || 0),
    settings.min_score,
    settings.max_score,
  );
  await tx.execute(`UPDATE ucs_assessments SET closing_score = ? WHERE id = ?`, [closingScore, assessmentId]);

  const nextAssessmentDate = addDaysIso(periodEnd, settings.cycle_days);
  await tx.execute(
    `UPDATE ucs_member_profiles
        SET previous_score = ?,
            current_score = ?,
            last_assessment_date = ?,
            next_assessment_date = ?,
            total_deducted_points = ?,
            assessment_status = 'assessed',
            eligibility_status = CASE
              WHEN eligibility_status = 'not_eligible' THEN 'pending_review'
              ELSE eligibility_status
            END
      WHERE id = ?`,
    [openingScore, closingScore, periodEnd, nextAssessmentDate, Number(agg?.total_deducted || 0), profile.id],
  );

  return {
    skipped: false,
    assessmentId,
    cycleKey,
    openingScore,
    closingScore,
    depositPenalty,
    emiPenalty,
  };
}

export async function runScheduledUcsAssessments({ societyId = null, asOfDate = null, actor = null } = {}) {
  const runDate = asOfDate || today();
  const societies = societyId
    ? await query('SELECT * FROM societies WHERE id = ? AND is_active = 1', [societyId])
    : await query('SELECT * FROM societies WHERE is_active = 1');

  const summary = { runDate, processed: 0, assessed: 0, skippedDisabled: 0 };

  for (const society of societies) {
    const settings = await getUcsSettings(society.id);
    if (!Number(settings.enabled)) {
      summary.skippedDisabled++;
      continue;
    }

    const runKey = `${runDate}:${actor ? `manual:${Date.now()}` : 'cron'}`;
    const jobId = newId();
    const claim = await execute(
      `INSERT IGNORE INTO ucs_job_runs (id, society_id, job_type, run_key, status) VALUES (?,?,?,?, 'running')`,
      [jobId, society.id, 'assessment_cycle', runKey],
    );
    if (!claim.affectedRows) continue;

    let processed = 0;
    let created = 0;
    try {
      const dueProfiles = await query(
        `SELECT * FROM ucs_member_profiles
          WHERE society_id = ? AND assessment_status IN ('observation','assessed')
            AND next_assessment_date <= ?
          ORDER BY next_assessment_date ASC`,
        [society.id, runDate],
      );

      for (const p of dueProfiles) {
        processed++;
        const res = await transaction(async (tx) => {
          const freshProfile = await tx.queryOne('SELECT * FROM ucs_member_profiles WHERE id = ? FOR UPDATE', [p.id]);
          return runAssessmentForProfile(tx, society.id, freshProfile, settings, society, runDate, actor?.id || null);
        });
        if (!res.skipped) created++;
      }

      await execute(
        `UPDATE ucs_job_runs SET status = 'completed', members_processed = ?, assessments_created = ?, completed_at = NOW() WHERE id = ?`,
        [processed, created, jobId],
      );
      summary.processed += processed;
      summary.assessed += created;
    } catch (err) {
      await execute(
        `UPDATE ucs_job_runs SET status = 'failed', error_message = ?, completed_at = NOW() WHERE id = ?`,
        [err?.message || 'Unknown error', jobId],
      );
      throw err;
    }
  }
  return summary;
}

export async function confirmLoanDefault(actor, societyId, { member_id, loan_application_id, event_date, reason }, ip) {
  if (!reason || String(reason).trim().length < 5) throw badRequest('A detailed reason is required to confirm a loan default');
  const settings = await getUcsSettings(societyId);
  const delta = -Math.abs(Number(settings.loan_default_penalty || 1000));
  const idempKey = `${societyId}:${member_id}:loan_default:loan_application:${loan_application_id}`;

  return transaction(async (tx) => {
    const profile = await tx.queryOne('SELECT * FROM ucs_member_profiles WHERE society_id = ? AND member_id = ? FOR UPDATE', [societyId, member_id]);
    if (!profile) throw notFound('UCS member profile not found');

    const loan = await tx.queryOne('SELECT id, application_number FROM loan_applications WHERE id = ? AND society_id = ? AND member_id = ?', [loan_application_id, societyId, member_id]);
    if (!loan) throw notFound('Loan application not found for member');

    const ins = await tx.execute(
      `INSERT IGNORE INTO ucs_score_events (
         id, society_id, member_id, assessment_id, event_type, source_type, source_id,
         event_date, points_delta, reason, status, idempotency_key, created_by, confirmed_by, confirmed_at
       ) VALUES (?,?,?,NULL,'loan_default','loan_application',?,?,?,?,'applied',?,?,?,NOW())`,
      [newId(), societyId, member_id, loan_application_id, event_date || today(), delta, reason.trim(), idempKey, actor.id, actor.id],
    );
    if (ins.affectedRows === 0) throw badRequest('This loan default has already been penalized in UCS');

    const nextScore = clampScore(Number(profile.current_score) + delta, settings.min_score, settings.max_score);
    await tx.execute(
      `UPDATE ucs_member_profiles
          SET previous_score = ?, current_score = ?, total_deducted_points = total_deducted_points + ?,
              eligibility_status = 'rejected', notification_authorized = 0
        WHERE id = ?`,
      [profile.current_score, nextScore, Math.abs(delta), profile.id],
    );

    await writeAudit(tx, actor, {
      action: 'UPDATE',
      module: 'ucs_default',
      recordId: profile.id,
      description: `Confirmed loan default for ${loan.application_number} (${delta} pts)`,
      oldValue: { current_score: profile.current_score, eligibility_status: profile.eligibility_status },
      newValue: { current_score: nextScore, eligibility_status: 'rejected', loan_application_id, reason },
      ip,
    });

    return { previous_score: profile.current_score, current_score: nextScore, delta };
  });
}

export async function applyManualAdjustment(actor, societyId, { member_id, event_type, points_delta, target_event_id, reason }, ip) {
  if (!reason || String(reason).trim().length < 5) throw badRequest('Mandatory reason is required');
  const settings = await getUcsSettings(societyId);

  return transaction(async (tx) => {
    const profile = await tx.queryOne('SELECT * FROM ucs_member_profiles WHERE society_id = ? AND member_id = ? FOR UPDATE', [societyId, member_id]);
    if (!profile) throw notFound('UCS member profile not found');

    let appliedDelta = Number(points_delta || 0);
    let sourceType = 'manual_action';
    let sourceId = newId();

    if (event_type === 'waiver') {
      if (!target_event_id) throw badRequest('target_event_id is required for waiver');
      const target = await tx.queryOne(
        `SELECT * FROM ucs_score_events WHERE id = ? AND society_id = ? AND member_id = ? FOR UPDATE`,
        [target_event_id, societyId, member_id],
      );
      if (!target) throw notFound('Target score event not found');
      if (target.status === 'waived') throw badRequest('Score event is already waived');

      appliedDelta = Math.abs(Number(target.points_delta));
      sourceType = 'waived_event';
      sourceId = target.id;
      await tx.execute(`UPDATE ucs_score_events SET status = 'waived' WHERE id = ?`, [target.id]);
    } else if (!Number.isFinite(appliedDelta) || appliedDelta === 0) {
      throw badRequest('Non-zero points_delta is required');
    }

    const idempKey = `${societyId}:${member_id}:${event_type}:${sourceType}:${sourceId}`;
    await tx.execute(
      `INSERT INTO ucs_score_events (
         id, society_id, member_id, assessment_id, event_type, source_type, source_id,
         event_date, points_delta, reason, status, idempotency_key, created_by, confirmed_by, confirmed_at
       ) VALUES (?,?,?,NULL,?,?,?,?,?,?,'applied',?,?,?,NOW())`,
      [newId(), societyId, member_id, event_type, sourceType, sourceId, today(), appliedDelta, reason.trim(), idempKey, actor.id, actor.id],
    );

    const nextScore = clampScore(Number(profile.current_score) + appliedDelta, settings.min_score, settings.max_score);
    await tx.execute(
      `UPDATE ucs_member_profiles SET previous_score = ?, current_score = ? WHERE id = ?`,
      [profile.current_score, nextScore, profile.id],
    );

    await writeAudit(tx, actor, {
      action: 'UPDATE',
      module: 'ucs_adjustment',
      recordId: profile.id,
      description: `${event_type === 'waiver' ? 'Waived penalty' : 'Manual score adjustment'} (${appliedDelta >= 0 ? '+' : ''}${appliedDelta} pts)`,
      oldValue: { current_score: profile.current_score },
      newValue: { current_score: nextScore, event_type, appliedDelta, target_event_id, reason },
      ip,
    });

    return { previous_score: profile.current_score, current_score: nextScore, delta: appliedDelta };
  });
}

export async function evaluateMemberEligibility(societyId, memberId) {
  const [profile, member, savings, shares, kyc, activeLoans, defaults, lastAssessment, missedEmis, confirmedAssessments, tiers] = await Promise.all([
    queryOne('SELECT * FROM ucs_member_profiles WHERE society_id = ? AND member_id = ?', [societyId, memberId]),
    queryOne('SELECT id, member_number, full_name, joined_date, status FROM members WHERE id = ? AND society_id = ?', [memberId, societyId]),
    queryOne(`SELECT COALESCE(SUM(balance),0) AS total FROM savings_accounts WHERE member_id = ? AND status = 'active'`, [memberId]),
    queryOne(`SELECT COALESCE(SUM(total_amount),0) AS total FROM share_accounts WHERE member_id = ? AND status = 'active'`, [memberId]),
    queryOne(`SELECT kyc_status FROM member_kyc WHERE member_id = ? ORDER BY updated_at DESC LIMIT 1`, [memberId]),
    queryOne(`SELECT COUNT(*) AS cnt FROM loan_applications WHERE society_id = ? AND member_id = ? AND status IN ('disbursed','active','defaulted')`, [societyId, memberId]),
    queryOne(`SELECT COUNT(*) AS cnt FROM ucs_score_events WHERE society_id = ? AND member_id = ? AND event_type = 'loan_default' AND status = 'applied'`, [societyId, memberId]),
    queryOne(`SELECT missed_deposit_days FROM ucs_assessments WHERE society_id = ? AND member_id = ? AND COALESCE(assessment_reason, '') NOT LIKE '[SUPERSEDED]%' ORDER BY period_end DESC, created_at DESC LIMIT 1`, [societyId, memberId]),
    queryOne(`SELECT COUNT(*) AS cnt FROM ucs_score_events WHERE society_id = ? AND member_id = ? AND event_type = 'missed_emi' AND status = 'applied'`, [societyId, memberId]),
    queryOne(`SELECT COUNT(*) AS cnt FROM ucs_assessments WHERE society_id = ? AND member_id = ? AND is_provisional = 0 AND COALESCE(assessment_reason, '') NOT LIKE '[SUPERSEDED]%'`, [societyId, memberId]),
    query(`SELECT * FROM ucs_eligibility_tiers WHERE society_id = ? AND is_active = 1 ORDER BY min_score DESC`, [societyId]),
  ]);
  if (!profile || !member) return null;

  const metrics = {
    membershipDays: member.joined_date ? Math.max(0, diffDaysIso(member.joined_date, today())) : 0,
    savingsBalance: Number(savings?.total || 0),
    shareCapital: Number(shares?.total || 0),
    lastMissedDepositDays: Number(lastAssessment?.missed_deposit_days || 0),
    missedEmisCount: Number(missedEmis?.cnt || 0),
    activeLoansCount: Number(activeLoans?.cnt || 0),
    confirmedDefaultsCount: Number(defaults?.cnt || 0),
    confirmedAssessmentsCount: Number(confirmedAssessments?.cnt || 0),
    kycStatus: kyc?.kyc_status || 'pending',
  };

  const tierEvaluations = tiers.map((tier) => ({
    tier,
    evaluation: evaluateMultiCriteriaEligibility({ profile, tier, metrics }),
  }));

  return { profile, member, metrics, tierEvaluations };
}

export async function decideMemberEligibility(actor, societyId, memberId, { decision, tier_id = null, approved_limit = null, remarks = '', authorize_notification = false, is_exception = false }, ip) {
  const validDecisions = ['pending_review', 'approved', 'hold', 'rejected', 'revoked'];
  if (!validDecisions.includes(decision)) throw badRequest('Invalid eligibility decision');
  if (!remarks || String(remarks).trim().length < 5) throw badRequest('A mandatory reason (at least 5 characters) is required for eligibility decisions');

  const settings = await getUcsSettings(societyId);
  const eligEval = decision === 'approved' ? await evaluateMemberEligibility(societyId, memberId) : null;

  const result = await transaction(async (tx) => {
    const profile = await tx.queryOne('SELECT * FROM ucs_member_profiles WHERE society_id = ? AND member_id = ? FOR UPDATE', [societyId, memberId]);
    if (!profile) throw notFound('UCS member profile not found');

    let latestAssessment = null;
    if (decision === 'approved') {
      latestAssessment = await tx.queryOne(
        `SELECT id, cycle_type, is_provisional, period_start, period_end, closing_score
           FROM ucs_assessments
          WHERE society_id = ? AND member_id = ? AND COALESCE(assessment_reason, '') NOT LIKE '[SUPERSEDED]%'
          ORDER BY created_at DESC LIMIT 1`,
        [societyId, memberId],
      );
      if (profile.assessment_status === 'observation' && !latestAssessment) {
        throw badRequest('Generate and confirm a Manual UCS Assessment before approving early loan eligibility (default score 900 alone is not eligible)');
      }
      if (tier_id && eligEval && !is_exception) {
        const matched = eligEval.tierEvaluations.find((te) => te.tier.id === tier_id);
        if (matched && !matched.evaluation.passed) {
          throw badRequest(`Eligibility criteria not met for tier "${matched.tier.tier_name}". Enable Super Admin Exception with a reason to override.`);
        }
      }
    }

    const oldState = {
      eligibility_status: profile.eligibility_status,
      matched_tier_id: profile.matched_tier_id,
      approved_limit: profile.approved_limit,
      notification_authorized: profile.notification_authorized,
      assessment_status: profile.assessment_status,
    };

    const allowNotify = decision === 'approved' && Boolean(authorize_notification) ? 1 : 0;
    const storedRemarks = is_exception ? `[SUPER ADMIN EXCEPTION] ${remarks.trim()}` : remarks.trim();

    // Update eligibility independently; preserve assessment_status (observation) & scheduled dates
    await tx.execute(
      `UPDATE ucs_member_profiles
          SET eligibility_status = ?,
              matched_tier_id = ?,
              approved_limit = ?,
              eligibility_remarks = ?,
              approved_by = ?,
              approved_at = NOW(),
              notification_authorized = ?
        WHERE id = ?`,
      [decision, tier_id || null, approved_limit ?? null, storedRemarks, actor.id, allowNotify, profile.id],
    );

    if (['revoked', 'rejected', 'hold'].includes(decision)) {
      await tx.execute(
        `UPDATE transaction_notifications
            SET status = 'cancelled'
          WHERE member_id = ? AND event_type = 'ucs_loan_eligible' AND status IN ('pending','queued')`,
        [memberId],
      );
    }

    await writeAudit(tx, actor, {
      action: 'UPDATE',
      module: is_exception ? 'ucs_eligibility_exception' : 'ucs_eligibility',
      recordId: profile.id,
      description: `UCS eligibility changed from ${oldState.eligibility_status} to ${decision}${is_exception ? ' (Super Admin Exception)' : ''}`,
      oldValue: oldState,
      newValue: {
        eligibility_status: decision,
        tier_id,
        approved_limit,
        remarks: storedRemarks,
        is_exception: Boolean(is_exception),
        early_approval: profile.assessment_status === 'observation' && decision === 'approved',
        verified_assessment_id: latestAssessment?.id || null,
        notification_authorized: allowNotify,
      },
      ip,
    });

    return { profileId: profile.id, alreadyNotified: Boolean(profile.notification_sent_at), allowNotify };
  });

  // Dispatch ONLY the generic "You Are Eligible!" message when explicitly authorized AND UCS is enabled
  let notificationDispatched = false;
  if (result.allowNotify && !result.alreadyNotified && Number(settings.enabled) === 1) {
    const idemp = `ucs_eligible:${societyId}:${memberId}:${result.profileId}`;
    const dispatchRes = await dispatchMemberEventNotification({
      societyId,
      memberId,
      eventType: 'ucs_loan_eligible',
      title: 'You Are Eligible!',
      message: 'Congratulations! You are eligible to apply for a loan facility with Unity Credit Co-operative Society. Please contact our office for further details. Loan approval is subject to applicable terms and conditions.',
      idempotencyKey: idemp,
      data: { type: 'ucs_loan_eligible' },
    }).catch(() => null);

    if (dispatchRes?.ok) {
      notificationDispatched = true;
      await execute(
        `UPDATE ucs_member_profiles SET notification_sent_at = NOW(), notification_id = ? WHERE id = ?`,
        [dispatchRes.notificationId || null, result.profileId],
      );
    }
  }

  return { decision, notificationDispatched };
}

export async function getUcsOverview(societyId) {
  const [settings, stats, recentRuns] = await Promise.all([
    getUcsSettings(societyId),
    queryOne(
      `SELECT COUNT(*) AS total_enrolled,
              SUM(assessment_status = 'observation') AS in_observation,
              SUM(assessment_status = 'assessed') AS assessed,
              SUM(eligibility_status = 'approved') AS eligible_approved,
              SUM(eligibility_status = 'pending_review') AS pending_review,
              ROUND(AVG(current_score), 1) AS avg_score
         FROM ucs_member_profiles WHERE society_id = ?`,
      [societyId],
    ),
    query(`SELECT * FROM ucs_job_runs WHERE society_id = ? ORDER BY started_at DESC LIMIT 10`, [societyId]),
  ]);
  return { settings, stats, recentRuns };
}

export async function listUcsProfiles(societyId, { search = '', status = '', eligibility = '' } = {}) {
  const where = ['p.society_id = ?', 'm.deleted_at IS NULL'];
  const params = [societyId];
  if (search) {
    where.push('(m.full_name LIKE ? OR m.member_number LIKE ?)');
    params.push(`%${search}%`, `%${search}%`);
  }
  if (status) {
    where.push('p.assessment_status = ?');
    params.push(status);
  }
  if (eligibility) {
    where.push('p.eligibility_status = ?');
    params.push(eligibility);
  }

  return query(
    `SELECT p.*, m.member_number, m.full_name, m.joined_date, m.mobile, m.status AS member_status,
            t.tier_name
       FROM ucs_member_profiles p
       JOIN members m ON m.id = p.member_id
       LEFT JOIN ucs_eligibility_tiers t ON t.id = p.matched_tier_id
      WHERE ${where.join(' AND ')}
      ORDER BY m.member_number ASC`,
    params,
  );
}

export async function getUcsMemberDetail(societyId, memberId) {
  const [eligibilityData, assessments, events, loans] = await Promise.all([
    evaluateMemberEligibility(societyId, memberId),
    query(`SELECT * FROM ucs_assessments WHERE society_id = ? AND member_id = ? ORDER BY period_end DESC`, [societyId, memberId]),
    query(`SELECT * FROM ucs_score_events WHERE society_id = ? AND member_id = ? ORDER BY event_date DESC, created_at DESC`, [societyId, memberId]),
    query(`SELECT id, application_number, approved_amount, disbursed_amount, status, disbursed_date FROM loan_applications WHERE society_id = ? AND member_id = ? ORDER BY created_at DESC`, [societyId, memberId]),
  ]);
  if (!eligibilityData) throw notFound('UCS member profile not found');
  return {
    ...eligibilityData,
    assessments: assessments.map((a) => ({
      ...a,
      period_breakdown_json: parseJson(a.period_breakdown_json),
      rule_snapshot_json: parseJson(a.rule_snapshot_json),
    })),
    events,
    loans,
  };
}

export async function saveUcsTier(actor, societyId, payload, ip) {
  const id = payload.id || newId();
  const isUpdate = Boolean(payload.id);
  const productsJson = JSON.stringify(Array.isArray(payload.eligible_product_ids) ? payload.eligible_product_ids : []);

  return transaction(async (tx) => {
    const oldTier = isUpdate ? await tx.queryOne('SELECT * FROM ucs_eligibility_tiers WHERE id = ? AND society_id = ?', [id, societyId]) : null;
    if (isUpdate && !oldTier) throw notFound('Eligibility tier not found');

    if (isUpdate) {
      await tx.execute(
        `UPDATE ucs_eligibility_tiers
            SET tier_name=?, min_score=?, max_score=?, min_membership_days=?, min_savings_balance=?,
                min_share_capital=?, max_missed_deposit_days=?, max_missed_emis=?, max_active_loans=?,
                allow_confirmed_default=?, require_kyc_verified=?, max_loan_amount=?,
                eligible_product_ids_json=?, requires_super_admin_approval=?, is_active=?
          WHERE id=? AND society_id=?`,
        [
          payload.tier_name, payload.min_score, payload.max_score, payload.min_membership_days,
          payload.min_savings_balance, payload.min_share_capital, payload.max_missed_deposit_days,
          payload.max_missed_emis, payload.max_active_loans, payload.allow_confirmed_default ? 1 : 0,
          payload.require_kyc_verified ? 1 : 0, payload.max_loan_amount, productsJson,
          payload.requires_super_admin_approval !== false ? 1 : 0, payload.is_active !== false ? 1 : 0,
          id, societyId,
        ],
      );
    } else {
      await tx.execute(
        `INSERT INTO ucs_eligibility_tiers (
           id, society_id, tier_name, min_score, max_score, min_membership_days, min_savings_balance,
           min_share_capital, max_missed_deposit_days, max_missed_emis, max_active_loans,
           allow_confirmed_default, require_kyc_verified, max_loan_amount, eligible_product_ids_json,
           requires_super_admin_approval, is_active, created_by
         ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [
          id, societyId, payload.tier_name, payload.min_score, payload.max_score,
          payload.min_membership_days, payload.min_savings_balance, payload.min_share_capital,
          payload.max_missed_deposit_days, payload.max_missed_emis, payload.max_active_loans,
          payload.allow_confirmed_default ? 1 : 0, payload.require_kyc_verified ? 1 : 0,
          payload.max_loan_amount, productsJson,
          payload.requires_super_admin_approval !== false ? 1 : 0, payload.is_active !== false ? 1 : 0, actor.id,
        ],
      );
    }

    const after = await tx.queryOne('SELECT * FROM ucs_eligibility_tiers WHERE id = ?', [id]);
    await writeAudit(tx, actor, {
      action: isUpdate ? 'UPDATE' : 'CREATE',
      module: 'ucs_tier',
      recordId: id,
      description: `${isUpdate ? 'Updated' : 'Created'} UCS eligibility tier ${payload.tier_name}`,
      oldValue: oldTier,
      newValue: after,
      ip,
    });
    return after;
  });
}

async function buildManualAssessmentCalculation(tx, societyId, memberId, asOfDate) {
  const [profile, member, settings, society] = await Promise.all([
    tx.queryOne('SELECT * FROM ucs_member_profiles WHERE society_id = ? AND member_id = ?', [societyId, memberId]),
    tx.queryOne('SELECT id, member_number, full_name, joined_date FROM members WHERE id = ? AND society_id = ? AND deleted_at IS NULL', [memberId, societyId]),
    tx.queryOne('SELECT * FROM ucs_settings WHERE society_id = ?', [societyId]),
    tx.queryOne('SELECT * FROM societies WHERE id = ?', [societyId]),
  ]);
  if (!profile || !member) throw notFound('UCS member profile not found');

  const effectiveSettings = settings || {
    initial_score: 900, max_score: 900, min_score: -100, first_assessment_days: 90,
    cycle_days: 30, daily_deposit_leaves: 10, missed_deposit_penalty: 1,
    missed_emi_penalty: 10, loan_default_penalty: 1000, emi_grace_days: 0,
  };

  // Determine earliest applicable account opening date (daily deposit, loan disbursement, or membership)
  const [earliestDep, earliestLoan] = await Promise.all([
    tx.queryOne(
      `SELECT MIN(opened_date) AS min_date FROM deposit_accounts
        WHERE society_id = ? AND member_id = ? AND deposit_type = 'daily' AND status IN ('active','matured','closed')`,
      [societyId, memberId],
    ),
    tx.queryOne(
      `SELECT MIN(COALESCE(disbursed_date, applied_date)) AS min_date FROM loan_applications
        WHERE society_id = ? AND member_id = ? AND status IN ('disbursed','active','defaulted','closed')`,
      [societyId, memberId],
    ),
  ]);

  const candidates = [earliestDep?.min_date, earliestLoan?.min_date, profile.observation_start_date, member.joined_date]
    .filter((d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d));
  const accountOpeningDate = candidates.length ? candidates.sort()[0] : asOfDate;

  const isProvisional = profile.assessment_status === 'observation';
  const periodStart = accountOpeningDate <= asOfDate ? accountOpeningDate : asOfDate;
  const periodEnd = asOfDate;
  // Do not count today's unpaid collection as missed before its collection deadline
  const depositEvalEnd = addDaysIso(asOfDate, -1);
  const totalAccountAgeDays = Math.max(0, diffDaysIso(accountOpeningDate, asOfDate));
  const completedObservationDays = Math.max(0, diffDaysIso(profile.observation_start_date, asOfDate));

  const { accounts, depositDatesSet } = await getMemberDailyDepositData(tx, societyId, memberId, periodStart, periodEnd);

  // Split complete history from accountOpeningDate into 30-day cycles; current incomplete cycle is provisional
  const subPeriods = [];
  if (periodStart <= depositEvalEnd) {
    let cursor = periodStart;
    let idx = 1;
    while (cursor <= depositEvalEnd) {
      const chunkEnd = addDaysIso(cursor, Number(effectiveSettings.cycle_days) - 1);
      const isIncompleteCycle = chunkEnd > depositEvalEnd;
      const boundedEnd = isIncompleteCycle ? depositEvalEnd : chunkEnd;
      subPeriods.push({ periodIndex: idx++, start: cursor, end: boundedEnd, isIncompleteCycle });
      cursor = addDaysIso(boundedEnd, 1);
    }
  }

  let applicableDepositDays = 0;
  let successfulDepositDays = 0;
  let missedDepositDaysTotal = 0;
  let allowedLeavesTotal = 0;
  let additionalMissedDays = 0;
  let depositPenalty = 0;
  const periodBreakdown = [];

  for (const sp of subPeriods) {
    const res = evaluateDepositPeriod({
      periodStart: sp.start,
      periodEnd: sp.end,
      societySettings: society,
      activeDepositRanges: accounts,
      depositDatesSet,
      leavesAllowed: effectiveSettings.daily_deposit_leaves,
      penaltyPerDay: effectiveSettings.missed_deposit_penalty,
    });
    const rawMissed = res.leavesUsed + res.excessMissedDays;
    applicableDepositDays += res.workingDaysCount;
    successfulDepositDays += res.depositedDaysCount;
    missedDepositDaysTotal += rawMissed;
    allowedLeavesTotal += Number(effectiveSettings.daily_deposit_leaves);
    additionalMissedDays += res.excessMissedDays;
    depositPenalty += res.depositPenalty;
    periodBreakdown.push({ periodIndex: sp.periodIndex, isIncompleteCycle: sp.isIncompleteCycle, ...res });
  }

  // Also include today's deposit if already paid today
  if (depositDatesSet.has(asOfDate) && periodStart <= asOfDate) {
    const hadActiveToday = accounts.some(
      (r) => r.opened_date <= asOfDate && (!r.closed_date || r.closed_date >= asOfDate) && (!r.maturity_date || r.maturity_date >= asOfDate),
    );
    if (hadActiveToday) {
      applicableDepositDays += 1;
      successfulDepositDays += 1;
    }
  }

  // Qualifying missed EMIs strictly before asOfDate (never future or before loan disbursement)
  const emiCutoff = addDaysIso(asOfDate, -1 - Number(effectiveSettings.emi_grace_days || 0));
  const allQualifyingMissedEmis = await tx.query(
    `SELECT ls.id AS schedule_id, ls.application_id, ls.installment_no, ls.due_date,
            ls.total_due, ls.paid_amount, la.application_number
       FROM loan_schedules ls
       JOIN loan_applications la ON la.id = ls.application_id
      WHERE la.society_id = ? AND la.member_id = ?
        AND la.status IN ('disbursed','active','defaulted')
        AND ls.status IN ('pending','partial','overdue')
        AND (ls.total_due - ls.paid_amount) > 0.01
        AND ls.due_date <= ?
        AND (la.disbursed_date IS NULL OR ls.due_date >= la.disbursed_date)
      ORDER BY ls.due_date ASC, ls.installment_no ASC`,
    [societyId, memberId, emiCutoff],
  );
  const emiPenalty = allQualifyingMissedEmis.length * Number(effectiveSettings.missed_emi_penalty);

  // Confirmed defaults + approved manual adjustments/waivers across complete history
  const eventAgg = await tx.queryOne(
    `SELECT
        COALESCE(SUM(CASE WHEN event_type = 'loan_default' AND status = 'applied' THEN ABS(points_delta) ELSE 0 END), 0) AS default_penalty,
        COALESCE(SUM(CASE WHEN event_type IN ('manual_adjustment','waiver') AND status = 'applied' THEN points_delta ELSE 0 END), 0) AS approved_adjustments
       FROM ucs_score_events
      WHERE society_id = ? AND member_id = ?`,
    [societyId, memberId],
  );

  const defaultPenalty = Number(eventAgg?.default_penalty || 0);
  const approvedAdjustments = Number(eventAgg?.approved_adjustments || 0);
  const startingScore = Number(effectiveSettings.initial_score ?? 900);
  const calculatedScore = clampScore(
    startingScore - depositPenalty - emiPenalty - defaultPenalty + approvedAdjustments,
    effectiveSettings.min_score,
    effectiveSettings.max_score,
  );

  const ruleSnapshot = {
    initial_score: effectiveSettings.initial_score,
    max_score: effectiveSettings.max_score,
    min_score: effectiveSettings.min_score,
    first_assessment_days: effectiveSettings.first_assessment_days,
    cycle_days: effectiveSettings.cycle_days,
    daily_deposit_leaves: effectiveSettings.daily_deposit_leaves,
    missed_deposit_penalty: effectiveSettings.missed_deposit_penalty,
    missed_emi_penalty: effectiveSettings.missed_emi_penalty,
    loan_default_penalty: effectiveSettings.loan_default_penalty,
    emi_grace_days: effectiveSettings.emi_grace_days,
  };

  return {
    profile,
    member,
    isProvisional,
    accountOpeningDate,
    totalAccountAgeDays,
    periodStart,
    periodEnd,
    completedObservationDays,
    applicableDepositDays,
    successfulDepositDays,
    missedDepositDays: missedDepositDaysTotal,
    allowedLeaves: allowedLeavesTotal,
    additionalMissedDays,
    depositPenalty,
    emiPenalty,
    missedEmis: allQualifyingMissedEmis,
    defaultPenalty,
    approvedAdjustments,
    previousOfficialScore: profile.last_assessment_date ? profile.current_score : profile.initial_score,
    calculatedScore,
    periodBreakdown,
    ruleSnapshot,
  };
}

export async function previewManualUcsAssessment(societyId, memberId, asOfDate = null) {
  const runDate = asOfDate || today();
  return transaction(async (tx) => {
    const calc = await buildManualAssessmentCalculation(tx, societyId, memberId, runDate);
    return {
      member_id: calc.member.id,
      member_name: calc.member.full_name,
      member_number: calc.member.member_number,
      assessment_status: calc.profile.assessment_status,
      is_provisional: calc.isProvisional,
      label: calc.isProvisional ? 'Provisional UCS Score' : 'Manual UCS Assessment',
      current_score: calc.profile.current_score,
      previous_official_score: calc.previousOfficialScore,
      account_opening_date: calc.accountOpeningDate,
      calculation_end_date: calc.periodEnd,
      total_account_age_days: calc.totalAccountAgeDays,
      observation_start_date: calc.profile.observation_start_date,
      completed_observation_days: calc.completedObservationDays,
      last_assessment_date: calc.profile.last_assessment_date,
      next_scheduled_assessment_date: calc.profile.next_assessment_date,
      period_start: calc.periodStart,
      period_end: calc.periodEnd,
      applicable_deposit_days: calc.applicableDepositDays,
      successful_deposit_days: calc.successfulDepositDays,
      missed_deposit_days: calc.missedDepositDays,
      allowed_leaves: calc.allowedLeaves,
      additional_missed_days: calc.additionalMissedDays,
      deposit_penalty: calc.depositPenalty,
      emi_penalty: calc.emiPenalty,
      missed_emis_count: calc.missedEmis.length,
      default_penalty: calc.defaultPenalty,
      approved_adjustments: calc.approvedAdjustments,
      calculated_score: calc.calculatedScore,
      rule_snapshot: calc.ruleSnapshot,
    };
  });
}

export async function confirmManualUcsAssessment(actor, societyId, memberId, { reason, asOfDate = null }, ip) {
  if (!reason || String(reason).trim().length < 5) {
    throw badRequest('A mandatory reason (at least 5 characters) is required for manual UCS assessment');
  }
  const runDate = asOfDate || today();
  const trimmedReason = String(reason).trim();

  return transaction(async (tx) => {
    const calc = await buildManualAssessmentCalculation(tx, societyId, memberId, runDate);
    const assessmentId = newId();
    const cycleType = calc.isProvisional ? 'manual_provisional' : 'manual_assessed';
    // Unique non-null cycle_key & non-colliding period_end not needed for uq_ucs_assessment_period?
    // Wait: uq_ucs_assessment_period is (society_id, member_id, period_start, period_end)!
    // If two manual assessments run on the same day, or a scheduled assessment later has the same period_start/period_end,
    // we must ensure uq_ucs_assessment_period does not block legitimate scheduled assessment or repeat manual preview!
    // Let's check: only insert into ucs_assessments with a unique cycle_key; if same period_start/period_end already exists,
    // we should handle it cleanly without blocking future scheduled assessments!
    const cycleKey = `${calc.isProvisional ? 'MANUAL-PROV' : 'MANUAL'}-${runDate}-${Date.now()}`;

    // Record newly qualifying missed EMIs idempotently in ucs_score_events (both before and after 90d)
    // so repeated manual or scheduled assessments never re-deduct the same EMI!
    for (const emi of calc.missedEmis) {
      const idempKey = `${societyId}:${memberId}:missed_emi:loan_schedule:${emi.schedule_id}`;
      await tx.execute(
        `INSERT IGNORE INTO ucs_score_events (
           id, society_id, member_id, assessment_id, event_type, source_type, source_id,
           event_date, points_delta, reason, status, idempotency_key, created_by
         ) VALUES (?,?,?,?,'missed_emi','loan_schedule',?,?,?,?,'applied',?,?)`,
        [
          newId(),
          societyId,
          memberId,
          assessmentId,
          emi.schedule_id,
          emi.due_date,
          -Number(calc.ruleSnapshot.missed_emi_penalty),
          `Missed EMI #${emi.installment_no} for loan ${emi.application_number} (due ${emi.due_date}) [Manual Assessment]`,
          idempKey,
          actor.id,
        ],
      );
    }

    const existingSamePeriod = await tx.queryOne(
      `SELECT id FROM ucs_assessments WHERE society_id = ? AND member_id = ? AND period_start = ? AND period_end = ?`,
      [societyId, memberId, calc.periodStart, calc.periodEnd],
    );

    if (existingSamePeriod) {
      await tx.execute(
        `UPDATE ucs_assessments
            SET assessment_reason = CONCAT('[SUPERSEDED] ', COALESCE(assessment_reason, ''))
          WHERE society_id = ? AND member_id = ? AND period_start = ? AND period_end = ?
            AND cycle_type IN ('manual_provisional','manual_assessed')
            AND COALESCE(assessment_reason, '') NOT LIKE '[SUPERSEDED]%'`,
        [societyId, memberId, calc.periodStart, calc.periodEnd],
      );
    }

    await tx.execute(
      `INSERT INTO ucs_assessments (
         id, society_id, member_id, profile_id, cycle_key, cycle_type, is_provisional, period_start, period_end,
         opening_score, working_days_count, deposited_days_count, leaves_used, missed_deposit_days,
         missed_emis_count, defaults_count, deposit_penalty, emi_penalty, default_penalty, manual_delta,
         closing_score, period_breakdown_json, rule_snapshot_json, assessment_reason, created_by
       ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,?,?,?,0,?,?,?,?,?)`,
      [
        assessmentId,
        societyId,
        memberId,
        calc.profile.id,
        cycleKey,
        cycleType,
        calc.isProvisional ? 1 : 0,
        calc.periodStart,
        calc.periodEnd,
        calc.profile.current_score,
        calc.applicableDepositDays,
        calc.successfulDepositDays,
        0, // Do NOT consume 10-day leave allowance in manual assessment
        calc.additionalMissedDays,
        calc.missedEmis.length,
        calc.depositPenalty,
        calc.emiPenalty,
        calc.defaultPenalty,
        calc.calculatedScore,
        JSON.stringify(calc.periodBreakdown),
        JSON.stringify(calc.ruleSnapshot),
        trimmedReason,
        actor.id,
      ],
    );

    // Update current_score and total_deducted_points on confirmation,
    // while strictly preserving observation status, scheduled assessment dates, and eligibility!
    const totalDeductedPoints = calc.depositPenalty + calc.emiPenalty + calc.defaultPenalty;
    await tx.execute(
      `UPDATE ucs_member_profiles
          SET previous_score = ?,
              current_score = ?,
              total_deducted_points = ?
        WHERE id = ?`,
      [calc.profile.current_score, calc.calculatedScore, totalDeductedPoints, calc.profile.id],
    );

    await writeAudit(tx, actor, {
      action: 'CREATE',
      module: 'ucs_manual_assessment',
      recordId: calc.profile.id,
      description: `${calc.isProvisional ? 'Provisional' : 'Manual'} UCS score generated for ${calc.member.member_number}: ${calc.profile.current_score} -> ${calc.calculatedScore}`,
      oldValue: {
        assessment_type: 'manual',
        previous_score: calc.profile.current_score,
        assessment_status: calc.profile.assessment_status,
      },
      newValue: {
        assessment_type: 'manual',
        is_provisional: calc.isProvisional,
        confirmation_status: 'confirmed',
        calculated_score: calc.calculatedScore,
        period_start: calc.periodStart,
        period_end: calc.periodEnd,
        deposit_penalty_provisional: calc.depositPenalty,
        emi_penalty: calc.emiPenalty,
        rule_snapshot: calc.ruleSnapshot,
        reason: trimmedReason,
      },
      ip,
    });

    return {
      assessment_id: assessmentId,
      is_provisional: calc.isProvisional,
      label: calc.isProvisional ? 'Provisional UCS Score' : 'Manual UCS Assessment',
      previous_score: calc.profile.current_score,
      calculated_score: calc.calculatedScore,
      observation_preserved: calc.isProvisional,
      scheduled_dates_preserved: true,
    };
  });
}
