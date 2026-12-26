import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';

// Force isolated test database BEFORE importing db.js
process.env.DB_NAME = 'ucs_isolated_test';

const TEST_DB = 'ucs_isolated_test';
const MYSQL = 'C:\\xampp\\mysql\\bin\\mysql.exe';
const MYSQLDUMP = 'C:\\xampp\\mysql\\bin\\mysqldump.exe';

// 1. Provision isolated test database with schema + base roles/societies only (never touches cooperative_society)
execSync(`"${MYSQL}" -u root -e "DROP DATABASE IF EXISTS ${TEST_DB}; CREATE DATABASE ${TEST_DB} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"`);
execSync(`"${MYSQLDUMP}" -u root --no-data cooperative_society | "${MYSQL}" -u root ${TEST_DB}`);
execSync(`"${MYSQLDUMP}" -u root --no-create-info cooperative_society roles permissions role_permissions societies branches users user_roles notification_settings notification_templates | "${MYSQL}" -u root ${TEST_DB}`);

const { execute, query, queryOne, pool } = await import('../src/db.js');
const { migrateUcs } = await import('../src/services/migrate-ucs.js');
const { clampScore, splitObservationPeriods, evaluateDepositPeriod, evaluateMultiCriteriaEligibility } = await import('../src/services/ucs-engine.js');
const {
  enrolActiveMembers,
  getUcsSettings,
  updateUcsSettings,
  runScheduledUcsAssessments,
  confirmLoanDefault,
  applyManualAdjustment,
  evaluateMemberEligibility,
  decideMemberEligibility,
  previewManualUcsAssessment,
  confirmManualUcsAssessment,
} = await import('../src/services/ucs.service.js');

const society = await queryOne('SELECT * FROM societies LIMIT 1');
const admin = await queryOne('SELECT * FROM users LIMIT 1');
const actor = { id: admin.id, full_name: admin.full_name || 'Super Admin', society_id: society.id };

let passed = 0;
async function test(name, fn) {
  await fn();
  passed++;
  console.log(`PASS: ${name}`);
}

try {
  await test('1. Idempotent 6-table UCS migration (exactly 6 ucs_* tables) and disabled by default', async () => {
    const before = await query('SHOW TABLES');
    const beforeNonUcs = before.filter((r) => !Object.values(r)[0].startsWith('ucs_')).length;
    await migrateUcs();
    await migrateUcs(); // repeat run must be idempotent
    const after = await query('SHOW TABLES');
    const afterUcs = after.filter((r) => Object.values(r)[0].startsWith('ucs_')).length;
    const afterNonUcs = after.filter((r) => !Object.values(r)[0].startsWith('ucs_')).length;
    assert.equal(afterUcs, 6);
    assert.equal(afterNonUcs, beforeNonUcs);
    const settings = await getUcsSettings(society.id);
    assert.equal(Number(settings.enabled), 0);
    assert.equal(Number(settings.initial_score), 900);
    assert.equal(Number(settings.min_score), -100);
    assert.equal(Number(settings.max_score), 900);
    assert.equal(Number(settings.auto_notify_eligibility), 0);
  });

  await test('2. Score clamping and 3-period 90-day split (no leave rollover)', async () => {
    assert.equal(clampScore(1200), 900);
    assert.equal(clampScore(-1050), -100);
    assert.equal(clampScore(742), 742);
    const periods = splitObservationPeriods('2026-01-01', 30, 3);
    assert.equal(periods.length, 3);
    assert.deepEqual(periods[0], { periodIndex: 1, start: '2026-01-01', end: '2026-01-30' });
    assert.deepEqual(periods[1], { periodIndex: 2, start: '2026-01-31', end: '2026-03-01' });
    assert.deepEqual(periods[2], { periodIndex: 3, start: '2026-03-02', end: '2026-03-31' });
  });

  await test('3. Working day / holiday exclusion, same-day dedup, and 10-leave allowance', async () => {
    const res = evaluateDepositPeriod({
      periodStart: '2026-01-01',
      periodEnd: '2026-01-30',
      societySettings: { working_days: '["Mon","Tue","Wed","Thu","Fri","Sat"]', holidays: '["2026-01-26"]' },
      activeDepositRanges: [{ opened_date: '2026-01-01', closed_date: null, maturity_date: null }],
      depositDatesSet: new Set(['2026-01-01', '2026-01-02', '2026-01-03', '2026-01-05', '2026-01-06']),
      leavesAllowed: 10,
      penaltyPerDay: 1,
    });
    assert.equal(res.depositedDaysCount, 5);
    assert.equal(res.leavesUsed, 10);
    assert.equal(res.excessMissedDays, res.workingDaysCount - 5 - 10);
    assert.equal(res.depositPenalty, res.excessMissedDays);
  });

  // Seed isolated test member, deposit account, loan + schedule
  const memberId = '11111111-1111-4111-8111-111111111111';
  const depProdId = '22222222-2222-4222-8222-222222222222';
  const depAccId = '33333333-3333-4333-8333-333333333333';
  const loanProdId = '44444444-4444-4444-8444-444444444444';
  const loanAppId = '55555555-5555-4555-8555-555555555555';
  const schedId1 = '66666666-6666-4666-8666-666666666661';
  const schedId2 = '66666666-6666-4666-8666-666666666662';

  await execute(
    `INSERT INTO members (id, society_id, member_number, full_name, mobile, status, joined_date)
     VALUES (?,?,?,?,?,'active','2026-01-01')`,
    [memberId, society.id, 'MEM-TEST-01', 'Test UCS Member', '9999999999'],
  );
  await execute(`INSERT INTO member_kyc (id, member_id, kyc_status) VALUES (?, ?, 'verified')`, ['77777777-7777-4777-8777-777777777771', memberId]);
  await execute(`INSERT INTO savings_accounts (id, member_id, account_number, balance, status, opened_date) VALUES (?, ?, 'SAV-TEST-01', 5000, 'active', '2026-01-01')`, ['77777777-7777-4777-8777-777777777772', memberId]);
  await execute(`INSERT INTO share_accounts (id, member_id, account_number, shares_count, share_value, total_amount, status, opened_date) VALUES (?, ?, 'SHR-TEST-01', 10, 100, 1000, 'active', '2026-01-01')`, ['77777777-7777-4777-8777-777777777773', memberId]);

  await execute(`INSERT INTO deposit_products (id, society_id, code, name, product_type, interest_rate, min_amount) VALUES (?, ?, 'DD-T', 'Daily Test', 'daily', 4, 100)`, [depProdId, society.id]);
  await execute(`INSERT INTO deposit_accounts (id, society_id, member_id, product_id, account_number, deposit_type, balance, interest_rate, opened_date, status) VALUES (?, ?, ?, ?, 'DD-TEST-01', 'daily', 500, 4, '2026-01-01', 'active')`, [depAccId, society.id, memberId, depProdId]);
  // Two deposits on same day (should count as 1) + one reversed deposit (should be excluded)
  await execute(`INSERT INTO deposit_transactions (id, society_id, deposit_account_id, member_id, txn_number, receipt_number, txn_type, amount, balance_after, txn_date, collection_date, is_reversed) VALUES ('88888888-8888-4888-8888-888888888801', ?, ?, ?, 'DTX-T1', 'RCP-T1', 'collection', 100, 100, '2026-01-02', '2026-01-02', 0)`, [society.id, depAccId, memberId]);
  await execute(`INSERT INTO deposit_transactions (id, society_id, deposit_account_id, member_id, txn_number, receipt_number, txn_type, amount, balance_after, txn_date, collection_date, is_reversed) VALUES ('88888888-8888-4888-8888-888888888802', ?, ?, ?, 'DTX-T2', 'RCP-T2', 'collection', 100, 200, '2026-01-02', '2026-01-02', 0)`, [society.id, depAccId, memberId]);
  await execute(`INSERT INTO deposit_transactions (id, society_id, deposit_account_id, member_id, txn_number, receipt_number, txn_type, amount, balance_after, txn_date, collection_date, is_reversed) VALUES ('88888888-8888-4888-8888-888888888803', ?, ?, ?, 'DTX-T3', 'RCP-T3', 'collection', 100, 200, '2026-01-03', '2026-01-03', 1)`, [society.id, depAccId, memberId]);

  await execute(`INSERT INTO loan_products (id, society_id, code, name, interest_method, interest_rate, max_amount, max_tenure_months) VALUES (?, ?, 'LP-T', 'Loan Test', 'flat', 12, 100000, 12)`, [loanProdId, society.id]);
  await execute(`INSERT INTO loan_applications (id, society_id, member_id, product_id, application_number, requested_amount, approved_amount, disbursed_amount, tenure_months, interest_rate, interest_method, status, applied_date) VALUES (?, ?, ?, ?, 'LA-TEST-01', 10000, 10000, 10000, 12, 12, 'flat', 'disbursed', '2026-01-01')`, [loanAppId, society.id, memberId, loanProdId]);
  // One missed EMI, one paid EMI (with non-zero running `outstanding` column — must NOT be penalized!)
  await execute(`INSERT INTO loan_schedules (id, application_id, installment_no, due_date, principal, interest, total_due, outstanding, paid_amount, status) VALUES (?, ?, 1, '2026-02-01', 1000, 100, 1100, 9000, 0, 'overdue')`, [schedId1, loanAppId]);
  await execute(`INSERT INTO loan_schedules (id, application_id, installment_no, due_date, principal, interest, total_due, outstanding, paid_amount, status) VALUES (?, ?, 2, '2026-03-01', 1000, 100, 1100, 8000, 1100, 'paid')`, [schedId2, loanAppId]);

  await test('4. Idempotent enrolment & disabled feature flag blocks assessment', async () => {
    const e1 = await enrolActiveMembers(actor, society.id, { observationStartDate: '2026-01-01' });
    const e2 = await enrolActiveMembers(actor, society.id, { observationStartDate: '2026-01-01' });
    assert.equal(e1.enrolledCount, 1);
    assert.equal(e2.enrolledCount, 0);
    const blocked = await runScheduledUcsAssessments({ societyId: society.id, asOfDate: '2026-04-05', actor });
    assert.equal(blocked.skippedDisabled, 1);
    assert.equal(blocked.assessed, 0);
  });

  await test('5. Initial 90-day assessment, EMI penalty deduplication, and paid-EMI safety', async () => {
    await updateUcsSettings(actor, society.id, { enabled: true });
    const r1 = await runScheduledUcsAssessments({ societyId: society.id, asOfDate: '2026-04-05', actor });
    assert.equal(r1.assessed, 1);
    const r2 = await runScheduledUcsAssessments({ societyId: society.id, asOfDate: '2026-04-05', actor });
    assert.equal(r2.assessed, 0); // idempotent on re-run

    const emiEvents = await query(`SELECT * FROM ucs_score_events WHERE member_id = ? AND event_type = 'missed_emi'`, [memberId]);
    assert.equal(emiEvents.length, 1); // Only schedId1 penalized, never schedId2!
    assert.equal(emiEvents[0].source_id, schedId1);
    assert.equal(emiEvents[0].points_delta, -10);
  });

  await test('6. Confirmed loan default (-1000 clamped to -100) + duplicate default prevention', async () => {
    const defRes = await confirmLoanDefault(actor, society.id, {
      member_id: memberId,
      loan_application_id: loanAppId,
      reason: 'Confirmed wilful default after 90d notice',
    });
    assert.equal(defRes.current_score, -100);
    await assert.rejects(
      () => confirmLoanDefault(actor, society.id, { member_id: memberId, loan_application_id: loanAppId, reason: 'Duplicate attempt' }),
      /already been penalized/,
    );
  });

  await test('7. Manual adjustment, eligibility decision, generic notification & revocation', async () => {
    const adj = await applyManualAdjustment(actor, society.id, {
      member_id: memberId,
      event_type: 'manual_adjustment',
      points_delta: 880,
      reason: 'Cleared default settlement and verified by board',
    });
    assert.equal(adj.current_score, 780);

    const elig = await evaluateMemberEligibility(society.id, memberId);
    assert.ok(elig.profile.current_score === 780);

    // Approve without exposing score/amount in notification
    const dec = await decideMemberEligibility(actor, society.id, memberId, {
      decision: 'approved',
      approved_limit: 50000,
      remarks: 'Approved by Super Admin after review',
      authorize_notification: true,
    });
    assert.equal(dec.decision, 'approved');

    // Revoke cancels pending notification
    const rev = await decideMemberEligibility(actor, society.id, memberId, {
      decision: 'revoked',
      remarks: 'Revoked for test verification',
    });
    assert.equal(rev.decision, 'revoked');

    const auditCount = await queryOne(`SELECT COUNT(*) AS c FROM audit_logs WHERE module LIKE 'ucs_%'`);
    assert.ok(Number(auditCount.c) >= 4);
  });

  await test('8. Manual UCS score generation (before 90d provisional & after 90d) preserves schedule & prevents duplicates', async () => {
    // 8a. New member still in 90-day observation
    const obsMemberId = '11111111-1111-4111-8111-111111111199';
    await execute(
      `INSERT INTO members (id, society_id, member_number, full_name, mobile, status, joined_date)
       VALUES (?,?,?,?,?,'active','2026-03-01')`,
      [obsMemberId, society.id, 'MEM-TEST-OBS', 'Observation Member', '9888888888'],
    );
    await enrolActiveMembers(actor, society.id, { memberIds: [obsMemberId], observationStartDate: '2026-03-01' });

    const provPreview = await previewManualUcsAssessment(society.id, obsMemberId, '2026-04-15');
    assert.equal(provPreview.is_provisional, true);
    assert.equal(provPreview.label, 'Provisional UCS Score');

    const provConfirm = await confirmManualUcsAssessment(actor, society.id, obsMemberId, {
      reason: 'Mid-observation check for board review',
      asOfDate: '2026-04-15',
    });
    assert.equal(provConfirm.is_provisional, true);
    assert.equal(provConfirm.observation_preserved, true);

    const obsProfileAfter = await queryOne(`SELECT assessment_status, next_assessment_date FROM ucs_member_profiles WHERE member_id = ?`, [obsMemberId]);
    assert.equal(obsProfileAfter.assessment_status, 'observation');
    assert.equal(obsProfileAfter.next_assessment_date, '2026-05-30');

    // 8b. Post-90-day member manual assessment preserves scheduled next_assessment_date & does not double-deduct on repeat
    const beforePost = await queryOne(`SELECT current_score, next_assessment_date FROM ucs_member_profiles WHERE member_id = ?`, [memberId]);
    const postPreview = await previewManualUcsAssessment(society.id, memberId, '2026-04-15');
    assert.equal(postPreview.is_provisional, false);
    assert.equal(postPreview.account_opening_date, '2026-01-01');
    assert.equal(postPreview.emi_penalty, 10); // 1 qualifying missed EMI across complete history from 900

    const postConfirm1 = await confirmManualUcsAssessment(actor, society.id, memberId, {
      reason: 'Interim Super Admin review before next 30d cycle',
      asOfDate: '2026-04-15',
    });
    const postConfirm2 = await confirmManualUcsAssessment(actor, society.id, memberId, {
      reason: 'Repeat manual check must yield exact same score',
      asOfDate: '2026-04-15',
    });
    assert.equal(postConfirm1.calculated_score, postConfirm2.calculated_score);
    assert.equal(postConfirm1.scheduled_dates_preserved, true);
    const afterPost = await queryOne(`SELECT current_score, next_assessment_date FROM ucs_member_profiles WHERE member_id = ?`, [memberId]);
    assert.equal(afterPost.current_score, postConfirm2.calculated_score);
    assert.equal(afterPost.next_assessment_date, beforePost.next_assessment_date);
  });

  await test('9. Early eligibility approval across 1, 10, 30, 60, 90 day accounts requires manual assessment & preserves observation schedule', async () => {
    const ages = [1, 10, 30, 60, 90];
    for (let i = 0; i < ages.length; i++) {
      const age = ages[i];
      const mId = `11111111-1111-4111-8111-11111111200${i}`;
      const startD = new Date(Date.parse('2026-06-01T00:00:00Z') - age * 86400000).toISOString().slice(0, 10);
      await execute(
        `INSERT INTO members (id, society_id, member_number, full_name, mobile, status, joined_date)
         VALUES (?,?,?,?,?,'active',?)`,
        [mId, society.id, `MEM-AGE-${age}`, `Member Age ${age}`, `977777770${i}`, startD],
      );
      await enrolActiveMembers(actor, society.id, { memberIds: [mId], observationStartDate: startD });

      // Default unassessed 900 alone must NOT allow eligibility approval
      await assert.rejects(
        () => decideMemberEligibility(actor, society.id, mId, {
          decision: 'approved',
          remarks: 'Attempt without manual assessment',
        }),
        /Manual UCS Assessment/,
      );

      // Confirm manual assessment, then approve early eligibility with exception
      await confirmManualUcsAssessment(actor, society.id, mId, {
        reason: `Verified account history for ${age}-day member`,
        asOfDate: '2026-06-01',
      });
      const before = await queryOne(`SELECT assessment_status, next_assessment_date FROM ucs_member_profiles WHERE member_id = ?`, [mId]);
      const dec = await decideMemberEligibility(actor, society.id, mId, {
        decision: 'approved',
        remarks: `Early Super Admin approval for ${age}-day member`,
        authorize_notification: false,
        is_exception: true,
      });
      assert.equal(dec.decision, 'approved');
      const after = await queryOne(`SELECT assessment_status, eligibility_status, next_assessment_date FROM ucs_member_profiles WHERE member_id = ?`, [mId]);
      assert.equal(after.eligibility_status, 'approved');
      assert.equal(after.assessment_status, before.assessment_status);
      assert.equal(after.next_assessment_date, before.next_assessment_date);
    }
  });

  console.log(`\nALL ${passed}/9 ISOLATED UCS TEST SUITES PASSED`);
} finally {
  await pool.end();
  execSync(`"${MYSQL}" -u root -e "DROP DATABASE IF EXISTS ${TEST_DB};"`);
}
