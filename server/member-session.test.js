import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { createFixture } from './test-support/member-fixture.js';

let fixture;
const headers = { 'Content-Type': 'application/json', Origin: 'http://localhost:5173', 'X-Unity-Member': '1' };
before(async () => {
  fixture = await createFixture();
});
after(async () => {
  await fixture?.close();
});

async function call(path, body, token, cookie, extra) {
  const res = await fetch(fixture.base + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      ...headers,
      ...(token && { Authorization: 'Bearer ' + token }),
      ...(cookie && { cookie }),
      ...extra,
    },
    body: body && JSON.stringify(body),
  });
  const data = await res.json();
  const set = res.headers.get('set-cookie');
  return { status: res.status, data, set, cookie: set?.split(';')[0], token: data.token };
}

async function login(i = 0) {
  const keys = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const deviceKey = keys.publicKey.export({ format: 'der', type: 'spki' }).toString('base64');
  const res = await call('/member-auth/login', {
    mobile: fixture.accounts[i].mobile,
    password: fixture.password,
    deviceKey,
  });
  assert.equal(res.status, 200);
  return { ...res, key: keys.privateKey };
}

async function proof(session, attempt = crypto.randomUUID()) {
  const {
    data: { challenge },
  } = await call('/member-auth/challenge', {}, null, session.cookie);
  const signature = crypto.sign('sha256', Buffer.from('unity-member:' + challenge + ':' + attempt), session.key);
  return { challenge, signature: signature.toString('base64'), encoding: 'der', attempt };
}
const rotate = (s, p) => call('/member-auth/refresh', p, null, s.cookie);
const me = (s) => call('/member/me', undefined, s.token);

test('login uses HttpOnly cookie, no JSON refresh token and a 15-minute JWT', async () => {
  const s = await login();
  assert.match(s.set, /HttpOnly.*SameSite=Strict/);
  assert.ok(!s.data.refreshToken);
  const claims = jwt.decode(s.token);
  assert.equal(claims.exp - claims.iat, 900);
  assert.equal((await me(s)).data.member.id, fixture.accounts[0].id);
});

test('cross-origin logout and missing CSRF header rejected', async () => {
  const s = await login();
  for (const h of [{ Origin: 'https://example.invalid' }, { 'X-Unity-Member': '' }]) {
    assert.equal((await call('/member-auth/logout', {}, null, s.cookie, h)).status, 403);
  }
  assert.equal((await me(s)).status, 200);
});

test('cookie without matching private key cannot rotate', async () => {
  const s = await login();
  const other = await login(1);
  assert.equal((await rotate(s, await proof({ ...s, key: other.key }))).status, 401);
});

test('controlled expiration at 15 minutes and renewal on days 1, 7 and 29 with absolute cutoff', async (t) => {
  let s = await login();
  const start = Date.now();
  t.mock.timers.enable({ apis: ['Date'], now: start });
  t.mock.timers.setTime(start + 901000);
  assert.equal((await me(s)).data.details.code, 'MEMBER_RENEW');
  for (const day of [1, 7, 29]) {
    t.mock.timers.setTime(start + day * 86400000);
    const next = await rotate(s, await proof(s));
    assert.equal(next.status, 200);
    assert.notEqual(next.cookie, s.cookie);
    assert.equal((await me(next)).status, 200);
    s = { ...next, key: s.key };
  }
  t.mock.timers.setTime(start + 30 * 86400000 - 30000);
  const next = await rotate(s, await proof(s));
  assert.ok(jwt.decode(next.token).exp * 1000 <= start + 30 * 86400000);
  t.mock.timers.setTime(start + 30 * 86400000);
  assert.equal((await me(next)).status, 401);
  assert.equal((await call('/member-auth/challenge', {}, null, next.cookie)).status, 401);
});

test('lost rotation response recoverable only with fresh signed proof for same attempt', async () => {
  const s = await login();
  const p = await proof(s);
  const next = await rotate(s, p);
  const recovered = await rotate(s, await proof(s, p.attempt));
  assert.equal(recovered.status, 200);
  assert.equal(recovered.cookie, next.cookie);
});

test('replay revokes descendants and outstanding access, unrelated device survives', async () => {
  const s = await login();
  const other = await login();
  const p = await proof(s);
  const next = await rotate(s, p);
  assert.equal((await rotate(s, p)).status, 401);
  assert.equal((await me(next)).status, 401);
  assert.equal((await me(other)).status, 200);
});

test('device registration and notification reads are bound to the authenticated member', async () => {
  const first = await login();
  const other = await login(1);
  const data = { platform: 'android', fcm_token: crypto.randomUUID(), member_id: fixture.accounts[1].id };
  const register = '/member/devices/register';
  assert.equal((await call(register, data)).status, 401);
  const response = await call(register, data, first.token);
  assert.equal(response.status, 200);
  assert.equal((await call(register, data, first.token)).data.id, response.data.id);
  const device = () => fixture.db.queryOne('SELECT member_id, is_active FROM member_device_tokens WHERE id = ?', [response.data.id]);
  assert.equal((await device()).member_id, fixture.accounts[0].id);
  const id = crypto.randomUUID();
  await fixture.db.execute(
    "INSERT INTO transaction_notifications(id,member_id,channel,title,message,deep_link) VALUES (?,?,'in_app','Test','Test','/member/fd')",
    [id, fixture.accounts[0].id],
  );
  const read = '/member/notifications/' + id + '/read';
  assert.equal((await call(read, {}, other.token)).status, 404);
  assert.equal((await call(read, {}, first.token)).data.deep_link, '/member/fd');
  assert.equal((await call('/member/notifications', undefined, first.token)).data.unread_count, 0);
  assert.equal((await call('/member-auth/logout', {}, null, first.cookie)).status, 200);
  assert.equal((await device()).is_active, 0);
});

test('notification pages keep tied timestamps, member ownership, filters and read counts', async () => {
  const { token } = await login(1);
  const owner = fixture.accounts[1].id;
  const ids = Array.from({length: 4}, () => crypto.randomUUID()).sort().reverse();
  for (const [i,id] of ids.entries()) {
    await fixture.db.execute(`INSERT INTO transaction_notifications
      (id,member_id,channel,category,title,message,created_at) VALUES (?,?,'in_app',?,'Test','Test','2032-01-01')`,
      [id,owner,i === 3 ? 'loan' : 'deposit']);
  }
  const page = async query => (await call('/member/notifications?' + query, undefined, token)).data;
  const first = await page('limit=2&filter=unread');
  assert.deepEqual(first.items.map(n => n.id), ids.slice(0,2));
  assert.equal(first.unread_count, 4);
  assert.equal(first.next_cursor, ids[1]);
  await call('/member/notifications/' + first.next_cursor + '/read', {}, token);
  const next = await page('limit=2&filter=unread&before=' + first.next_cursor);
  assert.deepEqual(next.items.map(n => n.id), ids.slice(2));
  assert.equal(next.next_cursor, null);
  assert.equal((await page('filter=loan')).unread_count, 3);
  assert.equal((await page('filter=deposit')).items.length, 3);
  assert.equal((await call('/member/notifications?limit=101', undefined, token)).status, 400);
  await call('/member/notifications/read-all', {}, token);
  assert.equal((await page('filter=unread')).items.length, 0);
});

test('logout invalidates both credentials', async () => {
  const s = await login();
  const p = await proof(s);
  assert.equal((await call('/member-auth/logout', {}, null, s.cookie)).status, 200);
  assert.equal((await me(s)).status, 401);
  assert.equal((await rotate(s, p)).status, 401);
});

test('member scoping and transaction PIN enforcement', async () => {
  const s = await login();
  const b = fixture.accounts[1];
  const r = await call('/member/savings?member_id=' + b.id, undefined, s.token);
  assert.deepEqual(
    r.data.accounts.map((x) => x.id),
    [fixture.accounts[0].savings],
  );
  const transfer = await call(
    '/member/transfer/execute',
    {
      receiver_member_id: b.id,
      receiver_account_id: b.savings,
      amount: 1,
      idempotency_key: crypto.randomUUID(),
    },
    s.token,
  );
  assert.equal(transfer.status, 400);
  assert.match(transfer.data.error, /PIN/i);
  assert.equal((await fixture.db.queryOne('SELECT COUNT(*) n FROM fund_transfers')).n, 0);
});

test('staff login, account suspension and staff password reset revoke access', async () => {
  const staff = await call('/auth/login', { email: fixture.email, password: fixture.password });
  assert.equal(staff.status, 200);
  assert.equal(staff.data.refreshToken, undefined);
  assert.match(staff.set, /HttpOnly/);
  const id = fixture.accounts[1].id;
  const s = await login(1);
  assert.equal((await call('/members/set-status', { id, status: 'inactive' }, staff.token)).status, 200);
  assert.equal((await me(s)).status, 401);
  assert.equal((await call('/members/set-status', { id, status: 'active' }, staff.token)).status, 200);
  assert.equal((await me(s)).status, 401);
  const again = await login(1);
  assert.equal(
    (await call('/members/set-password', { id, password: crypto.randomUUID() }, staff.token)).status,
    200,
  );
  assert.equal((await me(again)).status, 401);
});

test('password change revokes all member sessions', async () => {
  const a = await login();
  const b = await login();
  const change = await call(
    '/member-auth/change-password',
    {
      current_password: fixture.password,
      new_password: crypto.randomUUID(),
    },
    a.token,
    a.cookie,
  );
  assert.equal(change.status, 200);
  assert.equal((await me(a)).status, 401);
  assert.equal((await me(b)).status, 401);
});
