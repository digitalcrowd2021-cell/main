import assert from 'node:assert/strict';
import { execute, pool, query, queryOne, transaction } from '../src/db.js';
import { depositLiabilityCode, money, newId } from '../src/lib/util.js';
import { openDepositAccount, postDepositTransaction, reverseDepositTransaction } from '../src/services/deposits.js';

const testSocietyId = newId();
const testUserId = null;
const testActor = { id: testUserId, society_id: testSocietyId };

async function setup() {
  await execute(
    `INSERT INTO societies (id, name, state, registration_number, working_days, holidays, interest_config, is_active)
     VALUES (?, 'Test Deposit Society', 'Maharashtra', ?, '[]', '[]', '{}', 1)`,
    [testSocietyId, `REG-${testSocietyId.slice(0, 6)}`],
  );

  const heads = [
    ['1000', 'Cash in Hand', 'asset', 1, 0],
    ['1010', 'Bank Account', 'asset', 0, 1],
    ['2000', 'Member Savings Deposits', 'liability', 0, 0],
    ['2100', 'Fixed Deposits', 'liability', 0, 0],
    ['2200', 'Recurring Deposits', 'liability', 0, 0],
    ['2300', 'Daily Deposits', 'liability', 0, 0],
    ['2400', 'Interest Payable', 'liability', 0, 0],
    ['2410', 'Unearned Loan Interest', 'liability', 0, 0],
    ['5000', 'Interest Expense on Deposits', 'expense', 0, 0],
    ['5100', 'Operating Expenses', 'expense', 0, 0],
  ];
  for (const [code, name, type, isCash, isBank] of heads) {
    await execute(
      `INSERT INTO account_heads (id, society_id, code, name, account_type, is_cash, is_bank, is_system, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1)`,
      [newId(), testSocietyId, code, name, type, isCash, isBank],
    );
  }

  const series = [
    ['fixed_deposit', 'FD-', 6],
    ['recurring_deposit', 'RD-', 6],
    ['daily_deposit', 'DD-', 6],
    ['deposit_txn', 'DTX-', 6],
    ['receipt', 'RCP-', 6],
    ['journal', 'JV/', 6],
  ];
  for (const [key, prefix, pad] of series) {
    await execute(
      `INSERT INTO numbering_series (id, society_id, series_key, label, prefix, next_number, padding)
       VALUES (?, ?, ?, ?, ?, 1, ?)`,
      [newId(), testSocietyId, key, key, prefix, pad],
    );
  }

  const memberId = newId();
  await execute(
    `INSERT INTO members (id, society_id, member_number, full_name, mobile, status, joined_date)
     VALUES (?, ?, 'TMEM-0001', 'Test Member', '9999999999', 'active', '2026-01-01')`,
    [memberId, testSocietyId],
  );

  const fdProdId = newId();
  const rdProdId = newId();
  const ddProdId = newId();
  await execute(
    `INSERT INTO deposit_products (id, society_id, product_type, code, name, interest_rate, min_amount, min_tenure_months, max_tenure_months, installment_frequency, premature_penalty_rate, is_active)
     VALUES
     (?, ?, 'fixed', 'TFD', 'Test FD', 7.50, 1000, 6, 120, 'onetime', 1.00, 1),
     (?, ?, 'recurring', 'TRD', 'Test RD', 6.50, 100, 6, 120, 'monthly', 1.00, 1),
     (?, ?, 'daily', 'TDD', 'Test DD', 5.00, 10, 1, 60, 'daily', 0.00, 1)`,
    [fdProdId, testSocietyId, rdProdId, testSocietyId, ddProdId, testSocietyId],
  );

  return { memberId, fdProdId, rdProdId, ddProdId };
}

async function getHeadBalance(code) {
  const row = await queryOne(
    `SELECT COALESCE(SUM(jl.debit),0) AS dr, COALESCE(SUM(jl.credit),0) AS cr
       FROM journal_lines jl
       JOIN account_heads ah ON ah.id = jl.account_id
       JOIN journal_entries je ON je.id = jl.entry_id
      WHERE je.society_id = ? AND ah.code = ?`,
    [testSocietyId, code],
  );
  return { dr: money(row.dr), cr: money(row.cr), netCredit: money(row.cr - row.dr), netDebit: money(row.dr - row.cr) };
}

async function cleanup() {
  await execute('DELETE FROM journal_entries WHERE society_id = ?', [testSocietyId]);
  await execute('DELETE FROM deposit_transactions WHERE society_id = ?', [testSocietyId]);
  await execute('DELETE FROM deposit_accounts WHERE society_id = ?', [testSocietyId]);
  await execute('DELETE FROM deposit_products WHERE society_id = ?', [testSocietyId]);
  await execute('DELETE FROM members WHERE society_id = ?', [testSocietyId]);
  await execute('DELETE FROM numbering_series WHERE society_id = ?', [testSocietyId]);
  await execute('DELETE FROM account_heads WHERE society_id = ?', [testSocietyId]);
  await execute('DELETE FROM societies WHERE id = ?', [testSocietyId]);
}

async function main() {
  const results = [];
  try {
    // 1. Unit check depositLiabilityCode
    assert.equal(depositLiabilityCode('fixed'), '2100');
    assert.equal(depositLiabilityCode('recurring'), '2200');
    assert.equal(depositLiabilityCode('daily'), '2300');
    assert.throws(() => depositLiabilityCode('unknown'), /Unsupported deposit product type/);
    results.push('PASS: depositLiabilityCode mapping & validation');

    const { memberId, fdProdId, rdProdId, ddProdId } = await setup();

    // 2. FD opening with ₹10,000
    const fd = await transaction((tx) =>
      openDepositAccount(tx, testActor, {
        member_id: memberId,
        product_id: fdProdId,
        amount: 10000,
        tenure_months: 12,
        payment_mode: 'cash',
      }),
    );
    assert.equal((await getHeadBalance('2100')).netCredit, 10000);
    assert.equal((await getHeadBalance('2200')).netCredit, 0);
    assert.equal((await getHeadBalance('2300')).netCredit, 0);
    results.push('PASS: FD opening ₹10,000 -> 2100=10000, 2200=0, 2300=0');

    // 3. RD opening ₹0 + RD instalment ₹1,000
    const rd = await transaction((tx) =>
      openDepositAccount(tx, testActor, {
        member_id: memberId,
        product_id: rdProdId,
        amount: 0,
        installment_amount: 1000,
        tenure_months: 12,
        payment_mode: 'cash',
      }),
    );
    const rdTxn = await transaction((tx) =>
      postDepositTransaction(tx, testActor, {
        deposit_account_id: rd.id,
        txn_type: 'installment',
        amount: 1000,
        payment_mode: 'cash',
      }),
    );
    assert.equal((await getHeadBalance('2200')).netCredit, 1000);
    results.push('PASS: RD installment ₹1,000 -> 2200=1000');

    // 4. DD opening ₹0 + DD collection ₹100
    const dd = await transaction((tx) =>
      openDepositAccount(tx, testActor, {
        member_id: memberId,
        product_id: ddProdId,
        amount: 0,
        installment_amount: 100,
        tenure_months: 12,
        payment_mode: 'cash',
      }),
    );
    await transaction((tx) =>
      postDepositTransaction(tx, testActor, {
        deposit_account_id: dd.id,
        txn_type: 'collection',
        amount: 100,
        payment_mode: 'cash',
      }),
    );
    assert.equal((await getHeadBalance('2300')).netCredit, 100);
    results.push('PASS: DD collection ₹100 -> 2300=100');

    // 5. Interest posting ₹250 on FD -> Dr 5000, Cr 2100
    await transaction((tx) =>
      postDepositTransaction(tx, testActor, {
        deposit_account_id: fd.id,
        txn_type: 'interest',
        amount: 250,
        payment_mode: 'cash',
      }),
    );
    assert.equal((await getHeadBalance('5000')).netDebit, 250);
    assert.equal((await getHeadBalance('5100')).netDebit, 0);
    assert.equal((await getHeadBalance('2100')).netCredit, 10250);
    results.push('PASS: Interest posting ₹250 -> Dr 5000=250, Cr 2100=10250');

    // 6. Insufficient balance withdrawal/closure blocked
    await assert.rejects(
      () =>
        transaction((tx) =>
          postDepositTransaction(tx, testActor, {
            deposit_account_id: dd.id,
            txn_type: 'refund',
            amount: 500,
            payment_mode: 'cash',
          }),
        ),
      /Insufficient/i,
    );
    results.push('PASS: Insufficient deposit balance blocked');

    // 7. Reversal of RD installment ₹1,000
    await transaction((tx) =>
      reverseDepositTransaction(tx, testActor, {
        transaction_id: rdTxn.id,
        reason: 'Test reversal verification',
      }),
    );
    assert.equal((await getHeadBalance('2200')).netCredit, 0);
    results.push('PASS: RD reversal ₹1,000 -> 2200=0');

    // 8. Maturity settlement of FD ₹10,250
    await transaction((tx) =>
      postDepositTransaction(tx, testActor, {
        deposit_account_id: fd.id,
        txn_type: 'maturity',
        amount: 10250,
        payment_mode: 'cash',
      }),
    );
    assert.equal((await getHeadBalance('2100')).netCredit, 0);
    results.push('PASS: FD maturity ₹10,250 -> 2100=0');

    // 9. Premature closure of DD ₹100
    await transaction((tx) =>
      postDepositTransaction(tx, testActor, {
        deposit_account_id: dd.id,
        txn_type: 'closure',
        amount: 100,
        payment_mode: 'cash',
      }),
    );
    assert.equal((await getHeadBalance('2300')).netCredit, 0);
    results.push('PASS: DD closure ₹100 -> 2300=0');

    // 10. Trial balance equality (Total Debits === Total Credits)
    const tb = await queryOne(
      `SELECT COALESCE(SUM(jl.debit),0) AS total_dr, COALESCE(SUM(jl.credit),0) AS total_cr
         FROM journal_lines jl
         JOIN journal_entries je ON je.id = jl.entry_id
        WHERE je.society_id = ?`,
      [testSocietyId],
    );
    assert.equal(money(tb.total_dr), money(tb.total_cr));
    results.push(`PASS: Trial Balance Dr (${money(tb.total_dr)}) === Cr (${money(tb.total_cr)})`);

    console.log(results.join('\n'));
  } finally {
    await cleanup();
    await pool.end();
  }
}

main().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
