import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createFixture } from './test-support/member-fixture.js';

test('society books, branch restrictions and journal locks', async (t) => {
  const f = await createFixture(0, { memberFeatures: true });
  t.after(() => f.close());
  const { execute, queryOne, transaction } = f.db;
  const { postJournal, reverseJournal, assertPeriodUnlocked } = await import('./src/services/core.js');
  const actor = await queryOne('SELECT * FROM users LIMIT 1');
  const other = randomUUID();
  await execute("INSERT INTO societies (id,name,registration_number,working_days,holidays,interest_config) VALUES (?,'Second','SECOND','[]','[]','{}')", [other]);
  const entryDate = '2026-01-01';
  async function seed(societyId, amount) {
    await execute("INSERT INTO account_heads (id,society_id,code,name,account_type,is_cash) VALUES (UUID(),?,'1000','Cash','asset',1)", [societyId]);
    if (societyId === other) {
      await execute("INSERT INTO account_heads (id,society_id,code,name,account_type) VALUES (UUID(),?,'4100','Other fees','income')", [other]);
    }
    return transaction(tx => postJournal(tx, actor.id, {
      societyId, entryDate, module: 'manual', lines: [{ code: '1000', debit: amount }, { code: '4100', credit: amount }],
    }));
  }
  const foreign = await seed(other, 9876);
  const local = await seed(actor.society_id, 12);
  await execute('INSERT INTO financial_period_locks(id,society_id,lock_until_date) VALUES(UUID(),?,?)', [other, entryDate]);
  let token;
  const call = async (path, body, expected = 200) => {
    const res = await fetch(f.base + path, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
      body: body && JSON.stringify(body),
    });
    assert.equal(res.status, expected, path + ' returned ' + res.status);
    return res.json();
  };
  token = (await call('/auth/login', { email: f.email, password: f.password })).token;
  const range = { from: entryDate, to: '2026-12-31', book: 'cash' };
  const heads = await call('/accounting/account-heads');
  assert.ok(heads.length && heads.every(x => x.society_id === actor.society_id));
  const otherHead = await queryOne("SELECT id FROM account_heads WHERE society_id=? AND code='1000'", [other]);
  await call('/accounting/account-heads/save', { id: otherHead.id, values: {
    name: 'Blocked', code: '1000', account_type: 'asset',
  } }, 404);
  assert.deepEqual((await call('/accounting/journal-entries/list', {})).map(x => x.id), [local]);
  assert.equal((await call('/accounting/trial-balance', range)).totals.debit, 12);
  assert.equal((await call('/accounting/cash-bank-book', range)).totals.debit, 12);
  await call('/wallet/summary', { date: entryDate });
  await call('/expenses/accounts');
  await call('/expenses/list', range);
  assert.equal((await call('/ca-audit/trial-balance', range)).totals.period_credit, 12);
  assert.equal((await call('/ca-audit/balance-sheet', { asOf: range.to })).totals.totalAssets, 12);
  assert.equal((await call('/ca-audit/profit-loss', range)).totals.netProfit, 12);
  assert.equal((await call('/ca-audit/general-ledger', range)).closingBalance, 12);
  await call('/ca-audit/cash-bank-book', range);
  assert.deepEqual((await call('/ca-audit/audit-reports', range)).voucherRegister.map(x => x.id), [local]);
  await call('/ca-audit/voucher-detail', { entryId: foreign }, 404);
  assert.equal((await call('/ca-audit/voucher-detail', { entryId: local })).lines.length, 2);
  assert.deepEqual(await call('/ca-audit/period-locks'), []);
  await call('/ca-audit/period-locks/save', { lock_until_date: entryDate });
  const reverse = date => transaction(tx => reverseJournal(tx, actor, local, date, 'fixture reversal'));
  await assert.rejects(transaction(tx => reverseJournal(tx, actor, foreign, '2026-01-02', 'other society')), /not found/);
  await assert.rejects(reverse(entryDate), /locked/);
  await assert.rejects(reverse('2026-02-30'), /valid posting date/);
  await assert.rejects(transaction(tx => postJournal(tx, actor.id, {
    societyId: actor.society_id, entryDate, lines: [{ code: '1000', debit: 1 }, { code: '4100', credit: 1 }],
  })), /locked/);
  await assert.rejects(assertPeriodUnlocked({ queryOne: async () => { throw Error('DB unavailable'); } },
    actor.society_id, entryDate), /DB unavailable/);
  const attempts = await Promise.allSettled([reverse('2026-01-02'), reverse('2026-01-02')]);
  assert.equal(attempts.filter(x => x.status === 'fulfilled').length, 1);
  assert.equal((await queryOne('SELECT COUNT(*) n FROM journal_entries WHERE reversal_of=?', [local])).n, 1);
  const member = await queryOne('SELECT id FROM members WHERE society_id=? LIMIT 1', [actor.society_id]);
  await call('/ledger/member', { memberId: member.id, from: range.from, to: range.to });
  await call('/shares/list', {});
  await call('/shares/transactions', { memberId: member.id });
  await call('/shares/certificates', { memberId: member.id });
  const dateChange = { recordType: 'member_joined', recordId: member.id, newDate: '2025-11-11', reason: 'Correct enrollment date' };
  await call('/date-edit/update', dateChange);
  await call('/date-edit/update', dateChange, 400);
  assert.equal((await call('/date-edit/report', {})).total, 1);
  assert.equal((await queryOne("SELECT COUNT(*) n FROM correction_history WHERE record_id=? AND action_type='date_edit'", [member.id])).n, 1);
  const before = { ...range, to: entryDate };
  const after = { ...range, from: '2026-01-02' };
  assert.equal((await call('/ca-audit/profit-loss', before)).totals.netProfit, 12);
  assert.equal((await call('/ca-audit/profit-loss', after)).totals.netProfit, -12);
  const trial = await call('/ca-audit/trial-balance', after);
  const cash = trial.rows.find(row => row.code === '1000');
  assert.deepEqual([cash.opening_debit, cash.period_credit, cash.closing_debit], [12, 12, 0]);
  assert.equal((await call('/accounting/trial-balance', after)).totals.opening_credit, 12);
  const book = await call('/ca-audit/cash-bank-book', after);
  assert.deepEqual([book.openingBalance, book.totalPayments, book.closingBalance], [12, 12, 0]);
  await execute("INSERT INTO account_heads (id,society_id,code,name,account_type,is_cash) VALUES (UUID(),?,'1001','Till','asset',1)", [actor.society_id]);
  await transaction(tx => postJournal(tx, actor.id, {
    societyId: actor.society_id, entryDate: after.from, module: 'manual',
    lines: [{ code: '1001', debit: 10 }, { code: '4100', credit: 10 }],
  }));
  const combined = await call('/ca-audit/cash-bank-book', range);
  assert.deepEqual([combined.heads.length, combined.totalReceipts, combined.closingBalance], [2, 22, 10]);
  assert.equal((await call('/accounting/cash-bank-book', range)).totals.debit, 22);
  const savings = await queryOne('SELECT id FROM savings_accounts WHERE member_id=?', [member.id]);
  const receiptId = randomUUID();
  await execute(`INSERT INTO savings_transactions
    (id,society_id,member_id,savings_account_id,receipt_number,txn_number,txn_type,amount,balance_after,payment_mode,txn_date)
    VALUES (?,?,?,?,'TEST-RECEIPT','TEST-LOCK','deposit',12,12,'cash',?)`,
    [receiptId, actor.society_id, member.id, savings.id, entryDate]);
  const edit = { recordType: 'savings_txn', recordId: receiptId, newDate: after.from, reason: 'Check both lock boundaries' };
  await call('/date-edit/update', edit, 400);
  await execute('UPDATE savings_transactions SET txn_date=? WHERE id=?', [after.from, receiptId]);
  await call('/date-edit/update', { ...edit, newDate: entryDate }, 400);
  assert.equal((await call('/date-edit/report', {})).total, 1);

  const banks = [randomUUID(), randomUUID()];
  for (const [i, id] of banks.entries()) {
    await execute("INSERT INTO account_heads (id,society_id,code,name,account_type,is_bank) VALUES (?,?,?,?,'asset',1)",
      [id, actor.society_id, String(1010 + i), 'Bank ' + i]);
  }
  const income = await queryOne("SELECT id FROM account_heads WHERE society_id=? AND code='4100'", [actor.society_id]);
  const entries = Array.from({ length: 1001 }, (_, i) => [randomUUID(), actor.society_id, 'BANK-' + i, after.from, 'manual', i+1, actor.id]);
  await execute(`INSERT INTO journal_entries (id,society_id,voucher_number,entry_date,module,amount,created_by)
    VALUES ${entries.map(() => '(?,?,?,?,?,?,?)').join(',')}`, entries.flat());
  const lines = entries.flatMap(([id], i) => [
    [randomUUID(), id, banks[i%2], i+1, 0], [randomUUID(), id, income.id, 0, i+1],
  ]);
  await execute(`INSERT INTO journal_lines (id,entry_id,account_id,debit,credit)
    VALUES ${lines.map(() => '(?,?,?,?,?)').join(',')}`, lines.flat());
  const sql = await queryOne('SELECT SUM(debit-credit) net FROM journal_lines WHERE account_id IN (?,?)', banks);
  const bankRange = { ...range, book: 'bank' };
  const report = await call('/ca-audit/cash-bank-book', bankRange);
  assert.equal(report.rows.length, 1001);
  assert.equal(report.rows.at(-1).balance, Number(sql.net));
  assert.equal((await call('/accounting/cash-bank-book', bankRange)).totals.debit, Number(sql.net));
  const single = await call('/ca-audit/cash-bank-book', { ...bankRange, accountId: banks[0] });
  assert.equal(single.rows.length, 501);
  assert.equal(single.totalReceipts, 501 * 501);
  await call('/accounting/cash-bank-book', { ...bankRange, accountId: otherHead.id }, 400);
  assert.equal((await call('/accounting/journal-entries/list', bankRange)).length, 1004);

  await execute("INSERT INTO account_heads (id,society_id,code,name,account_type) VALUES (UUID(),?,'2410','Deferred interest','liability')", [actor.society_id]);
  await execute(`INSERT INTO loan_disbursements
      (id,society_id,application_id,member_id,disbursement_number,amount,txn_date,status,
       upfront_interest_enabled,upfront_interest_amount,interest_period_days,interest_destination_code)
    VALUES (UUID(),?,UUID(),?,'TEST-UPFRONT',1000,'2026-02-01','completed',1,100,10,'2410')`,
    [actor.society_id, member.id]);
  const interestPost = (entryDate, debitCode, creditCode, amount) => transaction(tx => postJournal(tx, actor.id, {
    societyId: actor.society_id, entryDate, module: 'manual',
    lines: [{ code: debitCode, debit: amount }, { code: creditCode, credit: amount }],
  }));
  await interestPost('2026-02-01', '1000', '2410', 100);
  const interestDay = date => call('/ca-audit/profit-loss', { from: date, to: date });
  const idle = await interestDay('2026-02-02');
  assert.equal(idle.unearnedInterest.periodLedgerBalance, 100);
  assert.equal(idle.unearnedInterest.estimatedEligible, 10);
  assert.equal(idle.totals.netProfit, 0);
  await interestPost('2026-02-03', '2410', '4100', 4);
  const partial = await interestDay('2026-02-03');
  assert.equal(partial.unearnedInterest.periodLedgerBalance, 96);
  assert.equal(partial.totals.netProfit, 4);
  assert.equal(partial.unearnedInterest.estimatedEligible, 6);
  await interestPost('2026-02-04', '2410', '4100', 96);
  const settled = await interestDay('2026-02-05');
  assert.equal(settled.unearnedInterest.estimatedEligible, 0);
  assert.equal(settled.totals.netProfit, 0);
  await execute('UPDATE users SET branch_id=UUID() WHERE id=?', [actor.id]);
  await call('/accounting/account-heads', undefined, 403);
  await call('/expenses/list', range, 403);
  await call('/wallet/accounts', undefined, 403);
  await call('/ca-audit/trial-balance', range, 403);
  await call('/correction-centre/history', {}, 403);
  await execute('UPDATE users SET branch_id=NULL,society_id=NULL WHERE id=?', [actor.id]);
  await call('/accounting/account-heads', undefined, 403);
});
