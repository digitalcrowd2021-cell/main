import { randomUUID } from 'node:crypto';

export async function seedDeposits(f) {
  const { execute, queryOne } = f.db;
  const member = f.accounts[0].id;
  const society = (await queryOne('SELECT society_id FROM members WHERE id=?', [member])).society_id;
  async function account(type, code, frequency, balance) {
    const product = randomUUID(), id = randomUUID();
    await execute(`INSERT INTO deposit_products (id,society_id,product_type,code,name,installment_frequency)
      VALUES (?,?,?,?,?,?)`, [product, society, type, code, code, frequency]);
    await execute(`INSERT INTO deposit_accounts (id,society_id,member_id,product_id,account_number,deposit_type,
      opened_date,maturity_date,status,tenure_months,balance,installment_amount)
      VALUES (?,?,?,?,?,?,'2026-01-31','2036-01-31','active',120,?,?)`,
      [id, society, member, product, code, type, balance, type === 'recurring' ? 100 : null]);
    return id;
  }
  const monthly = await account('recurring', 'RD-101', 'monthly', 19100);
  const weekly = await account('recurring', 'RD-102', 'weekly', 100);
  const daily = await account('daily', 'DD-103', 'daily', 100);
  await account('fixed', 'FD-104', 'onetime', 0);
  const rows = [];
  function payment(accountId, date, type, balance, extra = {}) {
    const id = randomUUID();
    const number = 'TEST-' + (rows.length + 1);
    rows.push([id, society, member, accountId, number, number, type, extra.amount ?? 100, balance,
      date, extra.reversed ?? 0, extra.parent ?? null, extra.consolidated ?? null, extra.revised ?? 0]);
    return id;
  }
  payment(weekly, '2026-02-07', 'installment', 100);
  for (let i = 1; i <= 101; i++) {
    payment(monthly, new Date(Date.UTC(2026, 1, i)).toISOString().slice(0, 10), 'installment', i * 100);
  }
  const original = payment(monthly, '2026-06-01', 'installment', 10200, { reversed: 1 });
  payment(monthly, '2026-06-02', 'reversal_debit', 10100, { parent: original });
  const additional = payment(monthly, '2026-06-03', 'deposit', 19100, { amount: 9000, revised: 1 });
  payment(monthly, '2026-06-04', 'installment', 19100, { consolidated: additional });
  payment(daily, '2026-06-01', 'collection', 100);
  await execute(`INSERT INTO deposit_transactions (id,society_id,member_id,deposit_account_id,txn_number,
    receipt_number,txn_type,amount,balance_after,txn_date,is_reversed,reversal_of,consolidated_into_txn_id,is_revised)
    VALUES ${rows.map(row => '(' + row.map(() => '?').join(',') + ')').join(',')}`, rows.flat());
  return { member, society, monthly, weekly, daily, additional };
}
