import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { PDFDocument } from 'pdf-lib';
import { createFixture } from './test-support/member-fixture.js';

test('member forms, legacy data, ID printing and authenticated QR payments', async (t) => {
  const f = await createFixture(0, { memberFeatures: true });
  t.after(() => f.close());
  const [sender, recipient] = f.accounts;
  const { execute, query, queryOne } = f.db;
  const id = crypto.randomUUID;
  const call = async (url, data, token, expected = 200) => {
    const res = await fetch(f.base + url, {
      method: data ? 'POST' : 'GET',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:5173',
        'X-Unity-Member': '1',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
      },
      body: data && JSON.stringify(data),
    });
    if (res.status !== expected)
      assert.fail(url + ' expected ' + expected + ', got ' + res.status + ' ' + (await res.text()).slice(0, 200));
    if (res.headers.get('content-type')?.includes('application/pdf'))
      return PDFDocument.load(await res.arrayBuffer());
    return res.json();
  };
  const staff = (await call('/auth/login', { email: f.email, password: f.password })).token;
  const login = async (account) =>
    (
      await call('/member-auth/login', {
        mobile: account.mobile,
        password: f.password,
        deviceKey: crypto
          .generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
          .publicKey.export({ format: 'der', type: 'spki' })
          .toString('base64'),
      })
    ).token;
  const token = await login(sender);
  const receiverToken = await login(recipient);
  const get = async (id) => (await call('/members/get', { id }, staff)).member;
  assert.equal((await get(recipient.id)).introducer_id, null);
  const other = id();
  await execute(
    "INSERT INTO members (id,society_id,member_number,full_name,mobile,joined_date) VALUES (?,UUID(),'OUTSIDE','Other Society','7000000091',CURDATE())",
    [other],
  );
  const extra = id();
  await execute(
    "INSERT INTO savings_accounts (id,member_id,account_number,opened_date,status) VALUES (?,?,'SAV-987654',CURDATE(),'active'),(UUID(),?,'SAV-119999',CURDATE(),'closed')",
    [extra, recipient.id, recipient.id],
  );
  for (const search of ['Member 1', 'TEST-1', recipient.mobile, '987654']) {
    const list = await call('/members/list', { search }, staff);
    assert.equal(list.items[0].id, recipient.id);
    if (search === '987654') assert.equal(list.items[0].primary_account, 'SAV-987654');
  }
  const values = {
    full_name: 'Fixture Member',
    mobile: '9876523499',
    state: 'Old State',
    district: 'Old District',
    city: 'Village',
    address: 'House 5',
    pincode: '500001',
    joined_date: '2025-04-01',
    kyc: { aadhaar_number: '111122223333' },
    introducer_id: recipient.id,
  };
  const created = await call('/members/create', values, staff);
  assert.equal(created.id_card_generated, true);
  assert.equal((await get(created.id)).introducer.id, recipient.id);
  const update = (changed, status) =>
    call('/members/update', { id: created.id, values: { ...values, ...changed } }, staff, status);
  await update({ introducer_id: created.id.toUpperCase() }, 400);
  await update({ introducer_id: id() }, 400);
  await update({ introducer_id: other }, 400);
  await update({ introducer_id: [sender.id, sender.id] }, 400);
  await update({ introducer_id: sender.id });
  await update({ introducer_id: undefined, occupation: 'Test' });
  const saved = await get(created.id);
  assert.equal(saved.introducer.id, sender.id);
  for (const key of ['address', 'city', 'state', 'district', 'pincode']) assert.equal(saved[key], values[key]);
  await update({ introducer_id: null, state: 'Telangana', district: 'Hyderabad' });
  assert.equal((await get(created.id)).introducer_id, null);
  const audit = await query(
    "SELECT old_value,new_value FROM audit_logs WHERE record_id=? AND description LIKE '%introducer changed%'",
    [created.id],
  );
  assert.equal(audit.length, 2);
  assert.ok(JSON.stringify(audit).includes(sender.id) && JSON.stringify(audit).includes(recipient.id));
  t.diagnostic('Search, create, edit, clear, omitted field, audit, legacy address and invalid references passed');

  const oldQr = (await call('/member/qr/my', null, receiverToken)).accounts.find(
    (a) => a.savings_account_id === recipient.savings,
  );
  const cardUrl = '/members/' + recipient.id + '/id-card';
  const { card } = await call(cardUrl + '/generate', {}, staff);
  const own = await call('/members/' + sender.id + '/id-card/generate', {}, staff);
  const qr_payload = card.verification_url;
  assert.equal((await call('/member/qr/my', null, receiverToken)).member_qr, qr_payload);
  const publicInfo = await call('/verify/member/' + card.qr_token);
  assert.equal(publicInfo.access_level, 'public');
  assert.equal(publicInfo.valid, true);
  for (const field of ['accounts', 'identity', 'mobile', 'full_name', 'contact', 'member_id', 'kyc'])
    assert.ok(!(field in publicInfo));
  const resolve = (payload, status, who = token) =>
    call('/member/qr/resolve', { qr_payload: payload }, who, status);
  await resolve(qr_payload, 401, null);
  await resolve(own.card.verification_url, 400);
  await resolve(qr_payload.replace(/^https?:\/\/[^/]+/, 'https://example.invalid'), 400);
  await resolve(qr_payload + 'x', 404);
  await execute('UPDATE fund_transfer_settings SET qr_gallery_scan_enabled=0');
  await call('/member/qr/resolve', { qr_payload, from_gallery: true }, token, 403);
  await execute('UPDATE fund_transfer_settings SET qr_gallery_scan_enabled=1');
  await execute("UPDATE members SET status='blocked' WHERE id=?", [recipient.id]);
  await resolve(qr_payload, 404);
  await execute("UPDATE members SET status='active' WHERE id=?", [recipient.id]);
  await resolve(oldQr.qr_payload.slice(0, -1) + 'z', 400);
  const legacy = await resolve(oldQr.qr_payload);
  assert.equal(legacy.accounts.length, 1);
  assert.equal(legacy.account_id, recipient.savings);
  assert.equal((await resolve(card.qr_token)).member_id, recipient.id);
  const target = await resolve(qr_payload);
  assert.equal(target.accounts.length, 2);
  assert.ok(!JSON.stringify(target).includes('SAV-987654'));
  assert.equal((await queryOne('SELECT COUNT(*) n FROM fund_transfers')).n, 0);
  const payment = {
    transfer_source: 'qr',
    qr_payload,
    qr_token_id: target.qr_token_id,
    receiver_member_id: recipient.id,
    receiver_account_id: extra,
    amount: 100,
  };
  await execute('UPDATE members SET introducer_id=? WHERE id=?', [created.id, sender.id]);
  const profile = await call('/member/me', null, token);
  assert.equal(profile.member.introducer_name, values.full_name);
  assert.ok(!('introducer_id' in profile.member));
  const preview = (data, status) => call('/member/transfer/preview', data, token, status);
  await preview({ ...payment, amount: 1500 }, 400);
  await preview({ ...payment, amount: 50001 }, 400);
  await preview({ ...payment, qr_token_id: legacy.qr_token_id, qr_payload: oldQr.qr_payload }, 400);
  const summary = await preview(payment);
  assert.equal(summary.require_mpin, true);
  assert.equal(summary.total_debit, 102);
  assert.equal(summary.receiver_name, 'Test Member 1');
  const pay = (data, status) => call('/member/transfer/execute', data, token, status);
  await pay({ ...payment, idempotency_key: id() }, 403);
  await call('/member/transfer/consent', { accepted: true }, token);
  const mpin = '736294';
  await call('/member/mpin/setup', { mpin, portal_password: f.password }, token);
  await call('/member/mpin/verify', { ...payment, mpin: '778899' }, token, 401);
  const authorize = async () =>
    (await call('/member/mpin/verify', { ...payment, mpin }, token)).authorization_token;
  const body = { ...payment, authorization_token: await authorize(), idempotency_key: id() };
  await pay({ ...body, qr_token_id: id() }, 400);
  await execute('UPDATE fund_transfer_settings SET qr_transfer_enabled=0');
  await pay(body, 403);
  await execute('UPDATE fund_transfer_settings SET qr_transfer_enabled=1');
  const results = await Promise.all([pay(body), pay(body)]);
  assert.equal(results[0].transfer.id, results[1].transfer.id);
  assert.equal(results.filter((r) => r.idempotent).length, 1);
  await pay({ ...body, amount: 99 }, 400);
  await pay({ ...body, idempotency_key: id() }, 401);
  const balance = async (account) =>
    (await queryOne('SELECT balance FROM savings_accounts WHERE id=?', [account])).balance;
  assert.equal(await balance(sender.savings), 1898);
  assert.equal(await balance(extra), 100);
  assert.equal(await balance(recipient.savings), 0);
  assert.equal((await queryOne('SELECT COUNT(*) n FROM fund_transfers')).n, 1);
  const journal = await queryOne('SELECT COUNT(*) n, SUM(debit) d, SUM(credit) c FROM journal_lines');
  assert.deepEqual(journal, { n: 3, d: 102, c: 102 });
  assert.equal((await queryOne('SELECT COUNT(*) n FROM savings_transactions')).n, 2);
  for (let i = 0; i < 30; i++) {
    const row = await queryOne(
      "SELECT COUNT(*) n FROM transaction_notifications WHERE channel='in_app' AND transfer_id=?",
      [results[0].transfer.id],
    );
    if (row.n === 2) break;
    if (i === 29) assert.fail('Missing sender or receiver notification');
    await new Promise((r) => setTimeout(r, 100));
  }
  t.diagnostic(
    'Authenticated QR, legacy QR, MPIN, fee, minimum balance, limits, concurrent replay, journal and notifications passed',
  );
  const legacyPayment = {
    ...payment,
    qr_token_id: legacy.qr_token_id,
    qr_payload: oldQr.qr_payload,
    receiver_account_id: recipient.savings,
    amount: 25,
  };
  await preview(legacyPayment);
  const oldAuth = await call('/member/mpin/verify', { ...legacyPayment, mpin }, token);
  await pay({ ...legacyPayment, authorization_token: oldAuth.authorization_token, idempotency_key: id() });
  assert.equal(await balance(recipient.savings), 25);
  await call('/member/qr/revoke', { savings_account_id: recipient.savings }, receiverToken);
  await resolve(oldQr.qr_payload, 404);
  t.diagnostic('Previously generated signed QR payment and revocation passed');

  const options = {
    ids: [sender.id, recipient.id, created.id],
    perPage: 2,
    flip: 'long',
    guides: true,
    sides: 'both',
    mode: 'print',
  };
  const bulk = '/members/id-cards/pdf';
  assert.equal((await call(bulk, options, staff)).getPageCount(), 4);
  assert.equal((await call(cardUrl + '/pdf?sides=front', null, staff)).getPageCount(), 1);
  assert.equal((await call('/member/id-card/pdf?sides=back', null, receiverToken)).getPageCount(), 1);
  await call(bulk, { ...options, ids: [recipient.id, recipient.id.toUpperCase()] }, staff, 400);
  await call(bulk, { ...options, perPage: 11 }, staff, 400);
  await call(bulk, { ...options, ids: [id()] }, staff, 404);
  await call(bulk, { ...options, ids: [other] }, staff, 404);
  await call(bulk, options, null, 401);
  const transfer = results[0].transfer;
  const owner = await queryOne('SELECT society_id FROM users LIMIT 1');
  await execute(
    "INSERT INTO numbering_series(id,society_id,series_key,label,prefix,next_number,padding) VALUES(UUID(),?,'correction','Correction','COR-',1,6)",
    [owner.society_id],
  );
  const correction = {
    module: 'fund_transfer', action_type: 'fund_transfer_reverse', record_id: transfer.id,
    reason: 'Reverse fixture payment', password: f.password, idempotency_key: id(),
  };
  const reverse = (status) => call('/correction-centre/apply', correction, staff, status);
  await execute('UPDATE fund_transfer_settings SET high_risk_threshold=100');
  await reverse(403);
  await execute('UPDATE fund_transfer_settings SET high_risk_threshold=25000');
  const lock = id();
  await execute("INSERT INTO financial_period_locks(id,society_id,lock_until_date) VALUES(?,?,'2099-12-31')",
    [lock, owner.society_id]);
  await call('/admin/transfers/' + transfer.id + '/reverse', { reason: correction.reason }, staff, 400);
  await reverse(400);
  assert.equal(await balance(extra), 100);
  assert.equal((await queryOne('SELECT COUNT(*) n FROM journal_entries WHERE is_reversal=1')).n, 0);
  await execute('UPDATE financial_period_locks SET is_active=0 WHERE id=?', [lock]);
  const applied = await reverse(200);
  assert.ok(applied.adjustment_journal_id);
  assert.equal((await reverse(200)).id, applied.id);
  assert.equal(await balance(extra), 0);
  assert.equal(await balance(sender.savings), 1973);
  const legs = await query('SELECT amount, reversal_of FROM savings_transactions WHERE journal_entry_id=? ORDER BY amount',
    [applied.adjustment_journal_id]);
  const original = await queryOne('SELECT * FROM fund_transfers WHERE id=?', [transfer.id]);
  assert.equal(original.status, 'REVERSED');
  assert.equal(original.reversal_journal_id, applied.adjustment_journal_id);
  assert.deepEqual(legs.map(x => [x.amount, x.reversal_of]), [[100, original.receiver_txn_id], [102, original.sender_txn_id]]);
  const totals = await queryOne('SELECT SUM(debit) dr, SUM(credit) cr FROM journal_lines WHERE entry_id IN (?,?)',
    [original.journal_entry_id, applied.adjustment_journal_id]);
  assert.equal(totals.dr, 204);
  assert.equal(totals.cr, 204);
  const nextTransfer = await queryOne("SELECT id FROM fund_transfers WHERE status='SUCCESS'");
  const url = '/admin/transfers/' + nextTransfer.id + '/reverse';
  const request = { reason: 'Two-person reversal test' };
  await execute('UPDATE fund_transfer_settings SET high_risk_threshold=25');
  const pending = await call(url, request, staff);
  assert.equal(pending.pending_dual_approval, true);
  const approve = { ...request, dispute_id: pending.dispute_id };
  await call(url, approve, staff, 403);
  const second = id();
  const email = second + '@example.invalid';
  await execute(
    'INSERT INTO users(id,society_id,email,full_name,password_hash,is_active) SELECT ?,society_id,?,?,password_hash,1 FROM users WHERE email=?',
    [second, email, 'Second approver', f.email],
  );
  await execute("INSERT INTO user_roles(id,user_id,role_code) VALUES(UUID(),?,'super_admin')", [second]);
  const reviewer = (await call('/auth/login', { email, password: f.password })).token;
  assert.equal((await call(url, approve, reviewer)).transfer.status, 'REVERSED');
  assert.equal(await balance(sender.savings), 2000);
  assert.equal(await balance(recipient.savings), 0);
  t.diagnostic('Transfer correction, fee refund, dual approval guard, period lock and replay passed');
  await call(cardUrl + '/revoke-qr', { reason: 'Test replacement' }, staff);
  await resolve(qr_payload, 404);
  await pay({ ...body, authorization_token: await authorize(), idempotency_key: id() }, 404);
  await call(bulk, options, staff, 400);
  await execute('DELETE FROM user_roles');
  await call(bulk, options, staff, 403);
  await call('/members/update', { id: created.id, values }, staff, 403);
  t.diagnostic('Staff/member PDFs, bulk validation, revoked cards, and RBAC passed');
});
