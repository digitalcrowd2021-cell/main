import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createFixture } from './test-support/member-fixture.js';
import { seedDeposits } from './test-support/deposit-fixture.js';
import { depositProgress } from './src/services/deposit-progress.js';

test('monthly installments use calendar anniversaries and stop at completion', () => {
  const rd = { deposit_type: 'recurring', status: 'active', opened_date: '2024-01-31',
    installment_frequency: 'monthly', tenure_months: 2 };
  const due = payment_count => depositProgress({ ...rd, payment_count }, '2024-02-01').next_installment_date;
  assert.equal(due(0), '2024-02-29');
  assert.equal(due(1), '2024-03-31');
  assert.equal(due(2), null);
});

test('member progress, historical staff statements and daily collection reminders', async t => {
  const f = await createFixture(0, { memberFeatures: true });
  t.after(() => f.close());
  const { execute } = f.db;
  const { monthly, weekly, society, daily, additional } = await seedDeposits(f);
  const api = async (url, data, token, method) => {
    const res = await fetch(f.base + url, {
      method: method ?? (data ? 'POST' : 'GET'),
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173', 'X-Unity-Member': '1',
        ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: data && JSON.stringify(data),
    });
    assert.equal(res.status, 200, url + ' returned ' + res.status);
    return res.json();
  };
  const login = async account => (await api('/member-auth/login', {
    mobile: account.mobile, password: f.password,
    deviceKey: crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' }).publicKey
      .export({ format: 'der', type: 'spki' }).toString('base64'),
  })).token;
  const report = await api('/member/deposits', null, await login(f.accounts[0]));
  const other = await api('/member/deposits', null, await login(f.accounts[1]));
  assert.deepEqual(other, { accounts: [], transactions: [] });
  assert.equal(report.accounts.find(a => a.id === monthly).installments_paid, 101);
  assert.equal(report.accounts.find(a => a.id === weekly).installments_paid, 1);
  assert.equal(report.accounts.find(a => a.id === weekly).next_installment_date, '2026-02-14');
  assert.equal(report.accounts.find(a => a.id === daily).installments_paid, null);
  const activity = report.transactions.filter(row => row.deposit_account_id === monthly);
  assert.equal(activity.length, 104);
  assert.equal(activity[0].id, additional);
  assert.equal(activity[0].amount, 9000);
  assert.equal(activity[0].is_revised, 1);
  const staff = (await api('/auth/login', { email: f.email, password: f.password })).token;
  assert.equal((await api('/deposits/accounts/list', {}, staff)).items.length, 4);
  assert.equal((await api('/deposits/fd-reports', {}, staff)).activeFds.length, 1);
  const statement = range => api('/deposits/accounts/statement', { accountId: monthly, ...range }, staff);
  const full = await statement({});
  assert.deepEqual(full.transactions.map(r => r.id), activity.map(r => r.id).reverse());
  assert.equal(full.summary.closing, 19100);
  const period = await statement({ from: '2026-06-01', to: '2026-06-02' });
  assert.deepEqual(period.summary, { opening: 10100, credits: 100, debits: 100, closing: 10100 });
  const idle = await statement({ from: '2026-05-25', to: '2026-05-30' });
  assert.equal(idle.summary.closing, 10100);

  const { runReminderCycle } = await import('./src/services/emi-reminder-scheduler.js');
  await execute(`INSERT INTO notification_settings(id,society_id,rd_reminders_enabled) VALUES(UUID(),?,1)`, [society]);
  await execute(`UPDATE societies SET working_days='["Mon","Tue","Wed","Thu","Fri"]', holidays='["2026-06-03"]' WHERE id=?`, [society]);
  const sent = [];
  const run = async (date, time = '10:00') => {
    const result = await runReminderCycle({ now: { date, time }, societyId: society,
      notify: async event => { sent.push(event); return { ok: true }; } });
    assert.ok(result.ok, result.error);
    return result.dailySent;
  };
  assert.equal(await run('2026-06-02'), 0);
  const toggle = enabled => api('/admin/notifications/settings', { daily_reminders_enabled: enabled }, staff, 'PUT');
  await toggle(true);
  assert.equal((await api('/admin/notifications/overview', null, staff)).settings.daily_reminders_enabled, true);
  assert.equal(await run('2026-06-01'), 0);
  assert.equal(await run('2026-06-02', '08:00'), 0);
  assert.equal(await run('2026-06-02'), 1);
  assert.equal(await run('2026-06-02'), 0);
  assert.equal(await run('2026-06-03'), 0);
  assert.equal(await run('2026-06-07'), 0);
  await execute(`UPDATE notification_settings SET disabled_events_json='["daily_deposit_reminder"]'`);
  assert.equal(await run('2026-06-04'), 0);
  await execute("UPDATE notification_settings SET disabled_events_json='[]', rd_reminders_enabled=0");
  await toggle(false);
  assert.equal(await run('2026-06-05'), 0);
  assert.equal(sent.length, 1);
  await toggle(true);
  await execute("UPDATE deposit_accounts SET status='closed' WHERE id=?", [daily]);
  assert.equal(await run('2026-06-08'), 0);
  await execute("UPDATE deposit_accounts SET status='active' WHERE id=?", [daily]);
  await execute("UPDATE deposit_transactions SET is_reversed=1 WHERE deposit_account_id=?", [daily]);
  assert.equal(await run('2026-06-01'), 1);
  assert.equal(sent.length, 2);
  assert.equal(sent[0].deepLink, '/member/rd');
  assert.equal(sent[0].memberId, f.accounts[0].id);
});
