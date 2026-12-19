import { shareStatement } from '../src/services/share-statement.js';
import { postJournal } from '../src/services/core.js';
import assert from 'node:assert/strict';
import { execute, pool, query, queryOne, transaction } from '../src/db.js';
import { hashPassword } from '../src/lib/auth.js';
import { money, newId } from '../src/lib/util.js';
import { applyCorrection, listCorrectionHistory, previewCorrection, searchCorrectionRecords } from '../src/services/correction-centre.js';
import correctionRouter from '../src/routes/correction-centre.routes.js';

const testSocietyId = newId();
const adminId = newId();

async function setup() {
  await execute(
    `INSERT INTO societies (id, name, state, registration_number, working_days, holidays, interest_config, is_active)
     VALUES (?, 'Test Correction Society', 'Maharashtra', ?, '[]', '[]', '{}', 1)`,
    [testSocietyId, `COR-REG-${testSocietyId.slice(0, 6)}`],
  );
  const pwHash = await hashPassword('SuperSecret#123');
  await execute(
    `INSERT INTO users (id, society_id, full_name, email, password_hash, is_active)
     VALUES (?, ?, 'Test Super Admin', ?, ?, 1)`,
    [adminId, testSocietyId, `sa-${testSocietyId.slice(0, 6)}@test.local`, pwHash],
  );
  const heads = [
    ['1000', 'Cash in Hand', 'asset', 1, 0, 1],
    ['1010', 'Bank Account', 'asset', 0, 1, 1],
    ['2000', 'Member Savings Deposits', 'liability', 0, 0, 1],
    ['2100', 'Fixed Deposits', 'liability', 0, 0, 1],
    ['3000', 'Share Capital', 'equity', 0, 0, 1],
  ];
  for (const [code, name, type, isCash, isBank, isSys] of heads) {
    await execute(
      `INSERT INTO account_heads (id, society_id, code, name, account_type, is_cash, is_bank, is_system, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [newId(), testSocietyId, code, name, type, isCash, isBank, isSys],
    );
  }
  const series = [
    ['correction', 'COR-', 6],
    ['journal', 'JV/', 6],
    ['savings_txn', 'STX-', 6],
    ['deposit_txn', 'DTX-', 6],
    ['receipt', 'RCP-', 6],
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
     VALUES (?, ?, 'CMEM-0001', 'Correction Test Member', '9888877777', 'active', '2026-01-01')`,
    [memberId, testSocietyId],
  );
  const savingsId = newId();
  await execute(
    `INSERT INTO savings_accounts (id, member_id, account_number, balance, interest_rate, status, opened_date)
     VALUES (?, ?, 'CSB-0001', 1000.00, 4.000, 'active', '2026-01-01')`,
    [savingsId, memberId],
  );
  const shareId = newId();
  await execute(
    `INSERT INTO share_accounts (id, member_id, account_number, shares_count, share_value, total_amount, status, opened_date)
     VALUES (?, ?, 'CSH-0001', 5, 100.00, 500.00, 'active', '2026-01-01')`,
    [shareId, memberId],
  );
  await execute(
    `INSERT INTO share_transactions (id,society_id,member_id,share_account_id,txn_number,receipt_number,txn_type,
        shares_count,share_value,amount,balance_shares,payment_mode,txn_date)
     VALUES (UUID(),?,?,?,'ST-1','SHARE-1','purchase',5,100,500,5,'cash','2026-01-01')`,
    [testSocietyId, memberId, shareId]);
  const fdProdId = newId();
  await execute(
    `INSERT INTO deposit_products (id, society_id, product_type, code, name, interest_rate, min_amount, min_tenure_months, max_tenure_months, installment_frequency, premature_penalty_rate, is_active)
     VALUES (?, ?, 'fixed', 'CFD', 'Test FD', 7.50, 1000, 6, 120, 'onetime', 1.00, 1)`,
    [fdProdId, testSocietyId],
  );
  const fdId = newId();
  await execute(
    `INSERT INTO deposit_accounts (id, society_id, member_id, product_id, account_number, deposit_type, principal_amount, balance, interest_rate, tenure_months, opened_date, maturity_date, maturity_amount, status)
     VALUES (?, ?, ?, ?, 'CFD-0001', 'fixed', 1000.00, 1000.00, 7.50, 12, '2026-01-01', '2027-01-01', 1075.00, 'active')`,
    [fdId, testSocietyId, memberId, fdProdId],
  );
  const fdOpenTxnId = newId();
  const openingJournal = await transaction(tx => postJournal(tx, adminId, {
    societyId: testSocietyId, entryDate: '2026-01-01', module: 'deposits', referenceId: 'DTX-000001',
    lines: [{ code: '1000', debit: 1000 }, { code: '2100', credit: 1000, member_id: memberId }],
  }));
  await execute(
    `INSERT INTO deposit_transactions (id, society_id, deposit_account_id, member_id, txn_number, receipt_number, txn_type, amount, balance_after, payment_mode, txn_date, narration, journal_entry_id)
     VALUES (?, ?, ?, ?, 'DTX-000001', 'RCP-000001', 'opening', 1000.00, 1000.00, 'cash', '2026-01-01', 'Opening deposit', ?)`,
    [fdOpenTxnId, testSocietyId, fdId, memberId, openingJournal],
  );
  return { memberId, savingsId, shareId, fdId, fdOpenTxnId };
}

async function cleanup() {
  await execute('DELETE FROM configuration_versions WHERE society_id = ?', [testSocietyId]);
  await execute('DELETE FROM correction_history WHERE society_id = ?', [testSocietyId]);
  await execute('DELETE FROM deposit_transactions WHERE society_id = ?', [testSocietyId]);
  await execute('DELETE FROM deposit_accounts WHERE society_id = ?', [testSocietyId]);
  await execute('DELETE FROM deposit_products WHERE society_id = ?', [testSocietyId]);
  await execute('DELETE FROM savings_transactions WHERE society_id = ?', [testSocietyId]);
  await execute('DELETE FROM journal_entries WHERE society_id = ?', [testSocietyId]);
  await execute('DELETE FROM share_transactions WHERE society_id = ?', [testSocietyId]);
  await execute('DELETE FROM share_accounts WHERE member_id IN (SELECT id FROM members WHERE society_id = ?)', [testSocietyId]);
  await execute('DELETE FROM savings_accounts WHERE member_id IN (SELECT id FROM members WHERE society_id = ?)', [testSocietyId]);
  await execute('DELETE FROM members WHERE society_id = ?', [testSocietyId]);
  await execute('DELETE FROM numbering_series WHERE society_id = ?', [testSocietyId]);
  await execute('DELETE FROM account_heads WHERE society_id = ?', [testSocietyId]);
  await execute('DELETE FROM users WHERE society_id = ?', [testSocietyId]);
  await execute('DELETE FROM societies WHERE id = ?', [testSocietyId]);
}

async function main() {
  const results = [];
  const actor = { id: adminId, society_id: testSocietyId, full_name: 'Test Super Admin' };
  try {
    // 1. Check privileged permissions exist and are NOT assigned to non-super_admin roles
    const nonSuperAssigned = await query(
      `SELECT rp.role_code, p.module, p.action
         FROM role_permissions rp
         JOIN permissions p ON p.id = rp.permission_id
        WHERE p.module = 'correction_centre' AND rp.role_code <> 'super_admin'`,
    );
    assert.equal(nonSuperAssigned.length, 0);
    results.push('PASS: correction_centre permissions exclusively reserved for super_admin');

    // 2. Check router middleware rejects non-super_admin
    const guardLayer = correctionRouter.stack.find((l) => !l.route);
    let errCaptured = null;
    guardLayer.handle({ user: { id: 'u1' }, access: { roles: ['society_admin'] } }, {}, (err) => { errCaptured = err; });
    assert.equal(errCaptured?.status, 403);
    results.push('PASS: Router middleware blocks non-super_admin with 403 Forbidden');

    const { memberId, savingsId, shareId, fdId, fdOpenTxnId } = await setup();

    // 3. Search test
    const searchRes = await searchCorrectionRecords(testSocietyId, 'CMEM-0001', 'all');
    assert.ok(searchRes.length >= 3);
    results.push(`PASS: Unified search returned ${searchRes.length} linked records for CMEM-0001`);

    // 4. Member master edit
    const mRes = await transaction((tx) =>
      applyCorrection(tx, actor, {
        module: 'members',
        action_type: 'member_master_edit',
        record_id: memberId,
        changes: { district: 'Pune', state: 'Maharashtra' },
        reason: 'Correct member district per KYC',
      }, '127.0.0.1'),
    );
    assert.ok(mRes.correction_number.startsWith('COR-'));
    results.push('PASS: Member master edit recorded with COR- number');

    // 5. Financial correction requires password re-auth
    await assert.rejects(
      () => transaction((tx) =>
        applyCorrection(tx, actor, {
          module: 'savings',
          action_type: 'savings_balance_adjust',
          record_id: savingsId,
          changes: { direction: 'credit', adjustment_amount: 500, payment_mode: 'cash' },
          reason: 'Missing opening cash deposit',
          password: 'WrongPassword',
        }, '127.0.0.1'),
      ),
      /password/i,
    );
    results.push('PASS: Wrong Super Admin password rejected for financial correction');

    // 6. Preview + Apply savings balance adjustment with idempotency
    const prev = await previewCorrection(testSocietyId, {
      module: 'savings',
      action_type: 'savings_balance_adjust',
      record_id: savingsId,
      changes: { direction: 'credit', adjustment_amount: 500, payment_mode: 'cash' },
    });
    assert.equal(prev.revised_balance, 1500);
    assert.equal(prev.proposed_journal_lines.length, 2);

    const idemKey = `idem-${newId()}`;
    const adjustSavings = () => transaction((tx) =>
      applyCorrection(tx, actor, {
        module: 'savings',
        action_type: 'savings_balance_adjust',
        record_id: savingsId,
        changes: { direction: 'credit', adjustment_amount: 500, payment_mode: 'cash' },
        reason: 'Opening cash deposit adjustment',
        password: 'SuperSecret#123',
        idempotency_key: idemKey,
      }, '127.0.0.1'),
    );
    const retries = await Promise.all([adjustSavings(), adjustSavings()]);
    assert.equal(retries.filter(result => result.idempotent).length, 1);
    const saRow = await queryOne('SELECT balance FROM savings_accounts WHERE id = ?', [savingsId]);
    assert.equal(money(saRow.balance), 1500);
    results.push('PASS: Savings adjustment + idempotency verified (balance=1500)');

    // 7. Share allocation adjustment
    await transaction((tx) =>
      applyCorrection(tx, actor, {
        module: 'share_capital',
        action_type: 'share_allocation_adjust',
        record_id: shareId,
        changes: { shares_count: 8, share_value: 100, payment_mode: 'cash' },
        reason: 'Allocate 3 additional shares',
        password: 'SuperSecret#123',
      }, '127.0.0.1'),
    );
    const shRow = await queryOne('SELECT total_amount FROM share_accounts WHERE id = ?', [shareId]);
    assert.equal(money(shRow.total_amount), 800);
    results.push('PASS: Share allocation adjusted (total=800)');

    // 7b. Deposit principal increase 1000 -> 5000 (maturity -> 5375, journal linked)
    const fdInc = await transaction((tx) =>
      applyCorrection(tx, actor, {
        module: 'fixed_deposit',
        action_type: 'deposit_principal_adjust',
        record_id: fdId,
        changes: { corrected_principal: 5000, payment_mode: 'cash' },
        reason: 'Increase FD principal from 1000 to 5000',
        password: 'SuperSecret#123',
      }, '127.0.0.1'),
    );
    assert.equal(fdInc.difference_amount, 4000);
    assert.ok(fdInc.adjustment_journal_id);
    let fdRow = await queryOne('SELECT principal_amount, balance, maturity_amount FROM deposit_accounts WHERE id = ?', [fdId]);
    assert.equal(money(fdRow.principal_amount), 5000);
    assert.equal(money(fdRow.balance), 5000);
    assert.equal(money(fdRow.maturity_amount), 5375);
    const fdTxnRows = await query('SELECT receipt_number, txn_type, amount, balance_after, is_revised FROM deposit_transactions WHERE deposit_account_id = ? AND consolidated_into_txn_id IS NULL', [fdId]);
    assert.equal(fdTxnRows.length, 1);
    assert.equal(fdTxnRows[0].receipt_number, 'RCP-000001');
    assert.equal(fdTxnRows[0].txn_type, 'opening');
    assert.equal(money(fdTxnRows[0].amount), 5000);
    assert.equal(money(fdTxnRows[0].balance_after), 5000);
    assert.equal(Number(fdTxnRows[0].is_revised), 1);
    const rcptSeries = await queryOne(`SELECT next_number FROM numbering_series WHERE society_id = ? AND series_key = 'receipt'`, [testSocietyId]);
    assert.equal(Number(rcptSeries.next_number), 1);
    results.push('PASS: FD principal increased 1000->5000 in-place (1 passbook row, RCP-000001 preserved, is_revised=1, receipt series untouched)');

    // 7c. Deposit principal decrease 5000 -> 2000 (maturity -> 2150)
    const fdDec = await transaction((tx) =>
      applyCorrection(tx, actor, {
        module: 'fixed_deposit',
        action_type: 'deposit_principal_adjust',
        record_id: fdId,
        changes: { corrected_principal: 2000, payment_mode: 'cash' },
        reason: 'Decrease FD principal from 5000 to 2000',
        password: 'SuperSecret#123',
      }, '127.0.0.1'),
    );
    assert.equal(fdDec.difference_amount, -3000);
    fdRow = await queryOne('SELECT principal_amount, balance, maturity_amount FROM deposit_accounts WHERE id = ?', [fdId]);
    assert.equal(money(fdRow.balance), 2000);
    assert.equal(money(fdRow.maturity_amount), 2150);
    results.push('PASS: FD principal decreased 5000->2000, maturity=2150');

    // 7d. Reject no-change principal correction
    await assert.rejects(
      () => transaction((tx) =>
        applyCorrection(tx, actor, {
          module: 'fixed_deposit',
          action_type: 'deposit_principal_adjust',
          record_id: fdId,
          changes: { corrected_principal: 2000, payment_mode: 'cash' },
          reason: 'No-change test',
          password: 'SuperSecret#123',
        }, '127.0.0.1'),
      ),
      /No change/i,
    );
    results.push('PASS: No-change FD principal correction rejected');

    // 7e. Deposit terms adjust (rate 7.5 -> 10% recalculates maturity 2000->2200)
    await transaction((tx) =>
      applyCorrection(tx, actor, {
        module: 'fixed_deposit',
        action_type: 'deposit_terms_adjust',
        record_id: fdId,
        changes: { interest_rate: 10, tenure_months: 12 },
        reason: 'Adjust FD rate to 10%',
        password: 'SuperSecret#123',
      }, '127.0.0.1'),
    );
    fdRow = await queryOne('SELECT principal_amount, balance, maturity_amount FROM deposit_accounts WHERE id = ?', [fdId]);
    assert.equal(money(fdRow.principal_amount), 2000);
    assert.equal(money(fdRow.maturity_amount), 2200);
    results.push('PASS: FD terms adjust recalculated maturity=2200 while preserving principal=2000');

    // 7f. Original transaction edit (txn_edit) updates amount & narration in-place
    await transaction((tx) =>
      applyCorrection(tx, actor, {
        module: 'deposit_txn',
        action_type: 'txn_edit',
        record_id: fdOpenTxnId,
        changes: { amount: 2500, payment_mode: 'bank', narration: 'Corrected opening via bank' },
        reason: 'Edit original opening transaction amount and narration',
        password: 'SuperSecret#123',
      }, '127.0.0.1'),
    );
    const editedTxn = await queryOne('SELECT receipt_number, amount, balance_after, payment_mode, narration, is_revised FROM deposit_transactions WHERE id = ?', [fdOpenTxnId]);
    assert.equal(editedTxn.receipt_number, 'RCP-000001');
    assert.equal(money(editedTxn.amount), 2500);
    assert.equal(money(editedTxn.balance_after), 2500);
    assert.equal(editedTxn.payment_mode, 'bank');
    assert.equal(Number(editedTxn.is_revised), 1);
    results.push('PASS: Original txn_edit updated RCP-000001 in-place (amount=2500, mode=bank, is_revised=1)');

    const statement = await shareStatement({ society_id: testSocietyId }, { memberId });
    assert.equal(statement.length, 2);
    assert.equal(statement[0].receipt_number, 'SHARE-1');
    assert.equal(statement[1].balance_shares, 8);
    assert.equal(Number(statement[0].amount) + statement[1].amount, 800);
    assert.ok(statement[1].journal_entry_id);
    await execute("UPDATE correction_history SET adjustment_journal_id=NULL WHERE id=?", [statement[1].id]);
    const legacy = await shareStatement({ society_id: testSocietyId }, { memberId });
    assert.equal(legacy[1].journal_entry_id, statement[1].journal_entry_id);
    results.push('PASS: Share correction appears exactly once in member statement');

    const bank = await queryOne(
      `SELECT SUM(l.debit-l.credit) net FROM journal_lines l JOIN account_heads h ON h.id=l.account_id
        WHERE h.society_id=? AND h.code='1010'`, [testSocietyId]);
    assert.equal(money(bank.net), 2500);
    const actions = await query('SELECT action FROM audit_logs WHERE user_id=?', [adminId]);
    for (const key of ['share_allocation_adjust', 'deposit_principal_adjust']) {
      assert.ok(actions.some(row => row.action === 'correction.' + key));
    }
    results.push('PASS: Full bank reclassification and untruncated audit actions');

    // 8. Trial balance equality
    const tb = await queryOne(
      `SELECT COALESCE(SUM(jl.debit),0) AS dr, COALESCE(SUM(jl.credit),0) AS cr
         FROM journal_lines jl JOIN journal_entries je ON je.id = jl.entry_id
        WHERE je.society_id = ?`,
      [testSocietyId],
    );
    assert.equal(money(tb.dr), money(tb.cr));
    results.push(`PASS: Trial balance balanced Dr (${money(tb.dr)}) === Cr (${money(tb.cr)})`);

    // 9. History list
    const hist = await listCorrectionHistory(testSocietyId, {});
    assert.equal(hist.length, 7);
    results.push(`PASS: Correction history recorded ${hist.length} immutable entries`);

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
