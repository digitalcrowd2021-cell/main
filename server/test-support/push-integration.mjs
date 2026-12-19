// Run with node test-support/push-integration.mjs from server. Uses a disposable local schema.
// Never send notifications or run this against the member database.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { createFixture } from './member-fixture.js';

for (const key of ['FIREBASE_SERVICE_ACCOUNT_PATH', 'FIREBASE_SERVICE_ACCOUNT_JSON', 'GOOGLE_APPLICATION_CREDENTIALS',
  'WHATSAPP_API_URL', 'SMS_API_URL', 'EMAIL_WEBHOOK_URL', 'EMAIL_PROVIDER', 'SMS_PROVIDER', 'WHATSAPP_PROVIDER']) {
  delete process.env[key];
}

const fixture = await createFixture(0, { schemaOnly: true });
const { execute, query, queryOne, transaction } = fixture.db;
const { migrateNotificationsAndQr } = await import('../src/services/migrate-notifications-qr.js');
const { registerPushDevice } = await import('../src/services/push-devices.js');
const { buildFcmMessage, getFcmStatus } = await import('../src/services/fcm.js');
const { dispatchMemberEventNotification, processNotificationQueue } = await import('../src/services/notifications.js');
const { postSavingsTransaction } = await import('../src/services/savings.js');
const { getIstNow, runReminderCycle } = await import('../src/services/emi-reminder-scheduler.js');
const { logoutMember } = await import('../src/lib/member-sessions.js');
const { hashRefreshToken } = await import('../src/lib/refresh-tokens.js');

assert.equal(getFcmStatus().configured, false);
const member = randomUUID(), other = randomUUID(), society = randomUUID(), account = randomUUID();
const actor = { id: randomUUID(), society_id: society };
const session = randomUUID(), second = randomUUID(), raw = randomUUID();
const device = (token) => ({ platform: 'android', fcm_token: token });
const send = (eventType, key = randomUUID()) => dispatchMemberEventNotification({
  memberId: member, eventType, title: 'Test', message: 'Private amount 987.65', idempotencyBase: key,
});

try {
  assert.equal((await queryOne('SELECT COUNT(*) AS n FROM members')).n, 0);
  await execute("INSERT INTO societies(id,name,working_days,holidays,interest_config) VALUES (?, 'Test','[]','[]','{}')", [society]);
  await migrateNotificationsAndQr();
  await migrateNotificationsAndQr();
  for (const id of [member, other]) {
    await execute(`INSERT INTO members(id,society_id,member_number,full_name,mobile,joined_date,status)
      VALUES (?,?,?,'Test only',?,CURDATE(),'active')`, [id, society, id, id.slice(0, 12)]);
  }
  for (const family of [session, second]) {
    await execute(`INSERT INTO refresh_tokens(id,token_hash,family_id,subject_type,subject_id,expires_at)
      VALUES (?,?,?,'member',?,NOW()+INTERVAL 1 DAY)`,
    [randomUUID(), hashRefreshToken(family === session ? raw : randomUUID()), family, member]);
  }
  await assert.rejects(registerPushDevice(other, session, device(randomUUID())));
  const original = device(randomUUID());
  const a = await registerPushDevice(member, session, original);
  assert.equal((await registerPushDevice(member, session, original)).id, a.id);
  await registerPushDevice(member, session, device(randomUUID()));
  await registerPushDevice(member, second, device(randomUUID()));
  assert.equal((await queryOne('SELECT COUNT(*) AS n FROM member_device_tokens WHERE is_active = 1')).n, 2);
  assert.equal((await queryOne('SELECT is_active FROM member_device_tokens WHERE id = ?', [a.id])).is_active, 0);
  console.log('PASS session ownership, repeated registration, rotation and two devices');

  await execute("INSERT INTO savings_accounts(id,member_id,account_number,opened_date,status) VALUES (?,?,'TEST-1',CURDATE(),'active')", [account, member]);
  for (const code of ['1000', '2000']) {
    await execute("INSERT INTO account_heads(id,society_id,code,name,account_type) VALUES (?,?,?,'Test',?)",
      [randomUUID(), society, code, code === '1000' ? 'asset' : 'liability']);
  }
  const deposit = (tx) => postSavingsTransaction(tx, actor, {
    txn_type: 'deposit', payment_mode: 'cash', amount: 50, savings_account_id: account, idempotency_key: randomUUID(),
  });
  await assert.rejects(transaction(async (tx) => { await deposit(tx); throw new Error('rollback'); }), /rollback/);
  assert.equal((await query('SELECT id FROM transaction_notifications')).length, 0);
  await transaction(deposit);
  for (let i = 0; i < 80; i++) {
    if ((await query('SELECT id FROM transaction_notifications WHERE attempt_count = 1')).length === 2) break;
    await delay(50);
  }
  assert.equal((await queryOne('SELECT balance FROM savings_accounts WHERE id = ?', [account])).balance, 50);
  const ledger = await queryOne('SELECT SUM(debit) d, SUM(credit) c FROM journal_lines');
  assert.equal(ledger.d, 50);
  assert.equal(ledger.c, 50);
  const bell = await query("SELECT * FROM transaction_notifications WHERE channel='in_app'");
  assert.equal(bell.length, 1);
  assert.equal(bell[0].event_type, 'savings_deposit');
  const rows = await query("SELECT * FROM transaction_notifications WHERE channel='push'");
  assert.equal(rows.length, 2);
  assert.ok(rows.every((r) => r.in_app_id === bell[0].id && r.member_id === member &&
    r.status === 'pending' && r.attempt_count === 1 && /not configured/.test(r.error_message)));
  console.log('PASS real deposit, rollback, balanced journal, bell ID mapping and missing-provider retries');

  const events = ['savings_withdrawal','transfer_sent','qr_transfer_sent','transfer_received','loan_approved',
    'loan_disbursed','emi_paid','fd_created','fd_closed','rd_created','rd_instalment_paid','rd_matured','announcement'];
  for (const event of events) {
    const result = await send(event, event);
    assert.equal(result.queued, 2);
    assert.equal((await send(event, event)).reason, 'duplicate');
    const row = await queryOne('SELECT * FROM transaction_notifications WHERE in_app_id = ?', [result.id]);
    const msg = buildFcmMessage({ token:'test-only', notificationId:result.id, channelId:row.channel_id, eventType:event,
      deepLink: row.deep_link, body:row.message });
    assert.equal(msg.data.notification_id, result.id);
    assert.equal(msg.android.notification.visibility, 'private');
    assert.equal(msg.android.notification.channelId, row.channel_id);
    assert.ok(!JSON.stringify(msg).includes('987.65'));
    if (event.includes('transfer')) assert.equal(row.channel_id, 'fund_transfers');
    if (event.startsWith('loan_') || event === 'emi_paid') assert.equal(row.channel_id, 'loan_payments');
  }
  console.log('PASS event routing, deduplication and private payloads', events.length);

  const day = getIstNow().date;
  const product = randomUUID(), loan = randomUUID();
  await execute("INSERT INTO loan_products(id,society_id,code,name) VALUES (?,?,'LP','Test')", [product,society]);
  await execute(`INSERT INTO loan_applications(id,society_id,member_id,product_id,application_number,requested_amount,
    tenure_months,interest_rate,applied_date,status) VALUES (?,?,?,?,'L1',100,2,0,?,'disbursed')`, [loan,society,member,product,day]);
  for (const offset of [1,-1]) {
    await execute(`INSERT INTO loan_schedules(id,application_id,installment_no,due_date,principal,interest,total_due,outstanding)
      VALUES (?,?,?,DATE_ADD(?,INTERVAL ? DAY),50,0,50,50)`, [randomUUID(),loan,offset+2,day,offset]);
  }
  for (const kind of ['fixed','recurring']) {
    const id = randomUUID();
    await execute(`INSERT INTO deposit_products(id,society_id,product_type,code,name,installment_frequency)
      VALUES (?,?,?,?,'Test','weekly')`, [id,society,kind,kind]);
    await execute(`INSERT INTO deposit_accounts(id,society_id,member_id,product_id,account_number,deposit_type,opened_date,maturity_date,status)
      VALUES (?,?,?,?,?,?,DATE_SUB(?,INTERVAL 6 DAY),DATE_ADD(?,INTERVAL 1 DAY),'active')`,
    [randomUUID(),society,member,id,kind,kind,day,day]);
  }
  const reminders = await runReminderCycle({force:true});
  assert.equal(reminders.ok, true, reminders.error);
  assert.deepEqual([reminders.emiSent,reminders.fdSent,reminders.rdSent], [2,1,1]);
  const repeat = await runReminderCycle({force:true});
  assert.deepEqual([repeat.emiSent,repeat.fdSent,repeat.rdSent], [0,0,0]);
  console.log('PASS upcoming/overdue EMI and FD/RD scheduling and repeat suppression');

  await execute("UPDATE transaction_notifications SET next_retry_at=NULL WHERE in_app_id=?", [bell[0].id]);
  const seen = [];
  const worker = () => processNotificationQueue({inAppId:bell[0].id, customSenders:{push:async (row)=>{
    seen.push(row.id); return {providerRef:'isolated-test',delivered:false};
  }}});
  await Promise.all([worker(),worker()]);
  assert.equal(seen.length, 2);
  assert.equal(new Set(seen).size, 2);
  const accepted = await query('SELECT status,delivered_at FROM transaction_notifications WHERE in_app_id=?', [bell[0].id]);
  assert.equal(accepted.length, 2);
  assert.ok(accepted.every(r => r.status === 'sent' && !r.delivered_at));
  const resetPending = () => execute("UPDATE transaction_notifications SET status='pending',next_retry_at=NULL,attempt_count=1 WHERE in_app_id=?", [bell[0].id]);
  for (const [enabled, disabled] of [[0, []], [1, ['savings_deposit']]]) {
    await execute('UPDATE notification_settings SET push_enabled=?, disabled_events_json=? WHERE society_id=?',
      [enabled, JSON.stringify(disabled), society]);
    await resetPending();
    assert.equal((await worker()).failed, 2);
    assert.equal(seen.length, 2);
  }
  await execute("UPDATE notification_settings SET push_enabled=1, disabled_events_json='[]' WHERE society_id=?", [society]);
  console.log('PASS queued pushes suppressed after disabling push or the event');
  await logoutMember({headers:{cookie:'cs_member_rt='+raw},get:()=>''}, {cookie:()=>{}});
  assert.equal((await queryOne('SELECT COUNT(*) n FROM member_device_tokens WHERE is_active=1')).n, 1);
  await assert.rejects(registerPushDevice(member, session, original));
  console.log('PASS concurrent queue claims and device-specific logout');
  await execute('UPDATE refresh_tokens SET expires_at=DATE_SUB(NOW(),INTERVAL 1 DAY) WHERE family_id=?', [second]);
  await resetPending();
  assert.equal((await worker()).failed, 2);
  assert.equal(seen.length, 2);
  assert.equal((await send('announcement')).queued, 0);
  console.log('PASS acceptance distinct from receipt and no delivery after logout or expiry');
} finally {
  await fixture.close();
}
