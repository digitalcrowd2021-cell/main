import { pool, queryOne, transaction } from '../src/db.js';
import { money, newId, toJson } from '../src/lib/util.js';
import { nextSeriesNumber, writeAudit } from '../src/services/core.js';

const apply = process.argv.includes('--apply');

async function run() {
  const fd2 = await queryOne(
    `SELECT da.*, m.member_number, m.full_name
       FROM deposit_accounts da
       JOIN members m ON m.id = da.member_id
      WHERE da.account_number = 'FD-000002' LIMIT 1`,
  );
  if (!fd2) {
    console.log('FD-000002 not found.');
    await pool.end();
    return;
  }

  const txnSum = await queryOne(
    `SELECT COALESCE(SUM(CASE WHEN txn_type IN ('opening','collection','installment','deposit','interest','reversal_credit') THEN amount ELSE -amount END), 0) AS ledger_bal
       FROM deposit_transactions WHERE deposit_account_id = ? AND is_reversed = 0`,
    [fd2.id],
  );

  const validPrincipal = money(txnSum.ledger_bal);
  const expectedMaturity = money(validPrincipal + (validPrincipal * Number(fd2.interest_rate) * Number(fd2.tenure_months)) / 100 / 12);

  const report = {
    mode: apply ? 'APPLY' : 'DRY_RUN',
    account_number: fd2.account_number,
    member: `${fd2.full_name} (${fd2.member_number})`,
    current_principal_field: Number(fd2.principal_amount),
    current_balance_field: Number(fd2.balance),
    verified_ledger_principal: validPrincipal,
    current_maturity_amount: Number(fd2.maturity_amount),
    expected_maturity_amount: expectedMaturity,
    needs_repair: Number(fd2.principal_amount) !== validPrincipal || Number(fd2.maturity_amount) !== expectedMaturity,
  };

  console.log(JSON.stringify(report, null, 2));

  if (!apply || !report.needs_repair) {
    await pool.end();
    return;
  }

  const admin = await queryOne(
    `SELECT u.id, u.full_name, u.society_id FROM users u JOIN user_roles ur ON ur.user_id = u.id WHERE ur.role_code = 'super_admin' LIMIT 1`,
  );

  await transaction(async (tx) => {
    const corNum = await nextSeriesNumber(tx, fd2.society_id, 'correction');
    const corId = newId();
    await tx.execute(
      `UPDATE deposit_accounts SET principal_amount = ?, balance = ?, maturity_amount = ? WHERE id = ?`,
      [validPrincipal, validPrincipal, expectedMaturity, fd2.id],
    );
    const orig = { principal_amount: Number(fd2.principal_amount), balance: Number(fd2.balance), maturity_amount: Number(fd2.maturity_amount) };
    const corr = { principal_amount: validPrincipal, balance: validPrincipal, maturity_amount: expectedMaturity };
    await tx.execute(
      `INSERT INTO correction_history (
         id, society_id, correction_number, idempotency_key, module, action_type, record_id, record_ref,
         member_id, account_number, original_values, corrected_values, difference_amount, financial_impact,
         reason, super_admin_id, super_admin_name, status
       ) VALUES (?, ?, ?, ?, 'fixed_deposit', 'deposit_terms_adjust', ?, ?, ?, ?, ?, ?, 0.00, ?, ?, ?, ?, 'applied')`,
      [
        corId,
        fd2.society_id,
        corNum,
        `repair-fd000002-${fd2.id}`,
        fd2.id,
        fd2.account_number,
        fd2.member_id,
        fd2.account_number,
        toJson(orig),
        toJson(corr),
        toJson({ note: 'GL 2100 already accurate at ₹1,000; synced principal_amount & maturity_amount', recalculated_maturity_amount: expectedMaturity }),
        'Reconcile FD-000002 principal_amount and maturity_amount to verified ₹1,000.00 ledger balance (₹1,075.00 maturity) after COR-000002/000003',
        admin?.id ?? '00000000-0000-4000-8000-000000000001',
        admin?.full_name ?? 'Super Admin',
      ],
    );
    await writeAudit(tx, admin, {
      action: 'correction_centre.repair_fd000002',
      module: 'fixed_deposit',
      recordId: corId,
      description: `${corNum}: Reconciled FD-000002 principal to ₹${validPrincipal} and maturity to ₹${expectedMaturity}`,
      oldValue: orig,
      newValue: corr,
    });
    console.log('REPAIRED_WITH_CORRECTION:', corNum);
  });

  await pool.end();
}

run().catch(async (err) => {
  console.error(err);
  await pool.end();
  process.exit(1);
});
