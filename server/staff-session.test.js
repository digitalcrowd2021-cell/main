import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createFixture } from './test-support/member-fixture.js';
import { seedDeposits } from './test-support/deposit-fixture.js';
import { config } from './src/config.js';

test('staff cookie lifecycle, society isolation, branch boundaries and role checks', async t => {
  const f = await createFixture(0, { memberFeatures: true });
  t.after(() => f.close());
  const { execute, queryOne } = f.db;
  const actor = await queryOne('SELECT id, society_id FROM users LIMIT 1');
  const origin = 'http://localhost:5173';
  config.corsOrigins = [origin];
  const call = async (path, body, token, status = 200, headers = {}) => {
    const response = await fetch(f.base + path, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', Origin: origin,
        ...(token && { Authorization: 'Bearer ' + token }), ...headers },
      body: body && JSON.stringify(body),
    });
    assert.equal(response.status, status, path + ' returned ' + response.status);
    const data = await response.json();
    assert.ok(!('refreshToken' in data));
    return { ...data, cookie: response.headers.get('set-cookie')?.split(';')[0] };
  };
  const login = () => call('/auth/login', { email: f.email, password: f.password });
  const session = await login();
  const headers = { cookie: session.cookie, 'X-Unity-Staff': '1' };
  await call('/auth/refresh', {}, null, 403, { cookie: session.cookie });
  await call('/auth/refresh', {}, null, 403, { ...headers, Origin: 'https://untrusted.invalid' });
  await call('/auth/refresh', { refreshToken: session.cookie.split('=')[1] }, null, 401, { 'X-Unity-Staff': '1' });
  const next = await call('/auth/refresh', {}, null, 200, headers);
  assert.ok(next.cookie && next.cookie !== session.cookie);
  await call('/auth/session', null, next.token);
  await call('/auth/logout', {}, null, 200, { ...headers, cookie: next.cookie });
  await call('/auth/session', null, next.token, 401);
  await call('/auth/session', null, session.token, 401);
  const expired = await login();
  await execute("UPDATE refresh_tokens SET expires_at=DATE_SUB(NOW(),INTERVAL 1 DAY) WHERE subject_id=?", [actor.id]);
  await call('/auth/refresh', {}, null, 401, { ...headers, cookie: expired.cookie });
  assert.equal((await call('/auth/session', null, expired.token, 401)).details.code, 'STAFF_RENEW');
  const { token } = await login();
  const other = randomUUID(), foreign = randomUUID(), branch = randomUUID();
  await execute("INSERT INTO societies (id,name,registration_number,working_days,holidays,interest_config) VALUES (?,'Other','OTHER','[]','[]','{}')", [other]);
  await execute("INSERT INTO users(id,society_id,email,full_name,password_hash) VALUES (?,?,'other@example.invalid','Other','unused')", [foreign,other]);
  await execute("INSERT INTO audit_logs(id,user_id,action,module,description) VALUES(UUID(),?,'read','test','private fixture')", [foreign]);
  await execute("INSERT INTO members(id,society_id,member_number,full_name,mobile,joined_date,status) VALUES(UUID(),?,'OTHER','Other','5000000000',CURDATE(),'active')", [other]);
  const { member } = await seedDeposits(f);
  const outsider = (await queryOne('SELECT id FROM members WHERE society_id=?', [other])).id;
  const product = randomUUID(), foreignLoan = randomUUID(), localLoan = randomUUID();
  await execute("INSERT INTO deposit_products(id,society_id,product_type,code,name,installment_frequency) VALUES (?,?,'fixed','EXT','Other','onetime')", [product,other]);
  await execute(`INSERT INTO deposit_accounts(id,society_id,member_id,product_id,account_number,deposit_type,opened_date,maturity_date,status)
    VALUES(UUID(),?,?,?,'EXT','fixed',CURDATE(),'2036-12-31','active')`, [other,outsider,product]);
  for (const [id,society,borrower] of [[foreignLoan,other,outsider],[localLoan,actor.society_id,member]]) {
    const loanProduct = randomUUID(), code = id.slice(0,8);
    await execute("INSERT INTO loan_products(id,society_id,code,name) VALUES (?,?,?,'Test')", [loanProduct,society,code]);
    await execute(`INSERT INTO loan_applications(id,society_id,member_id,product_id,application_number,requested_amount,
      tenure_months,interest_rate,applied_date,status) VALUES (?,?,?,?,?,100,2,0,CURDATE(),'disbursed')`, [id,society,borrower,loanProduct,code]);
  }
  await call('/loans/applications/get', {id:foreignLoan}, token, 404);
  await call('/loans/applications/get', {id:localLoan}, token);
  for (const path of ['/loans/applications/list', '/loans/repayments/list', '/loans/repayments/collectors',
    '/loans/reports/profit', '/collections/list', '/collections/reconciliation/list',
    '/savings/list', '/savings/corrections-register']) await call(path, {}, token);
  await call('/loans/diagnostics', null, token);
  const totals = await call('/collections/reconciliation/get', { collection_date: '2026-06-01' }, token);
  assert.equal(totals.collectors.length, 1);
  assert.equal((await call('/rbac/users', null, token)).profiles.length, 1);
  assert.equal((await call('/audit/list', { search: 'private fixture' }, token)).total, 0);
  await call('/rbac/set-user-active', { userId: foreign, isActive: false }, token, 400);
  await call('/rbac/set-user-role', { userId: foreign, roleCode: 'staff', assigned: true }, token, 400);
  await call('/rbac/reset-user-password', { userId: foreign, password: randomUUID() }, token, 400);
  assert.equal((await call('/dashboard', null, token)).stats.totalMembers, 2);
  assert.equal((await call('/reports/deposits', {}, token)).accounts.length, 4);
  assert.equal((await call('/reports/loans', {}, token)).portfolio.applications, 1);
  await execute('UPDATE users SET branch_id=? WHERE id=?', [branch, actor.id]);
  await call('/rbac/users', null, token, 403);
  await call('/audit/list', {}, token, 403);
  await call('/members/get', { id: member }, token, 404);
  await call('/members/set-status', { id: member, status: 'inactive' }, token, 404);
  await call('/members/set-password', { id: member, password: randomUUID() }, token, 404);
  await call('/members/set-kyc-status', { memberId: member, kyc_status: 'verified' }, token, 404);
  await call('/loans/applications/get', {id:localLoan}, token, 404);
  assert.equal((await call('/reports/loans', {}, token)).portfolio.applications, 0);
  assert.equal((await call('/reports/deposits', {}, token)).accounts.length, 0);
  await execute('UPDATE members SET branch_id=? WHERE id=?', [branch, member]);
  assert.equal((await call('/dashboard', null, token)).stats.totalMembers, 1);
  assert.equal((await call('/reports/deposits', {}, token)).accounts.length, 4);
  await execute('UPDATE users SET branch_id=NULL WHERE id=?', [actor.id]);
  const permission = randomUUID();
  await execute("INSERT INTO permissions(id,module,action) VALUES (?,'reports','view')", [permission]);
  for (const role of ['staff','accountant','cashier','loan_officer','manager','ca_auditor','society_admin','super_admin']) {
    const granted = ['accountant','manager','ca_auditor','society_admin'].includes(role);
    if (granted) await execute('INSERT INTO role_permissions(id,role_code,permission_id) VALUES(UUID(),?,?)', [role,permission]);
    await execute('UPDATE user_roles SET role_code=? WHERE user_id=?', [role, actor.id]);
    await call('/reports/deposits', {}, token, granted || role === 'super_admin' ? 200 : 403);
    await call('/rbac/users', null, token, role === 'super_admin' ? 200 : 403);
  }
  await call('/auth/change-password', { current_password: f.password, new_password: randomUUID() }, token);
  await call('/auth/session', null, token, 401);
});
