import { badRequest, notFound } from '../lib/http.js';
import { addMonths, cashOrBankCode, depositLiabilityCode, money, newId, orNull, today } from '../lib/util.js';
import { nextSeriesNumber, postJournal, reverseJournal, writeAudit } from './core.js';
import { dispatchMemberEventNotification } from './notifications.js';

const CREDIT_TYPES = ['opening', 'collection', 'installment', 'deposit', 'interest', 'reversal_credit'];
const CLOSING_TYPES = ['maturity', 'closure', 'refund'];

/** open_deposit_account() */
export async function openDepositAccount(tx, actor, payload, ip) {
  const product = await tx.queryOne('SELECT * FROM deposit_products WHERE id = ?', [payload.product_id]);
  if (!product) throw notFound('Deposit product not found');
  const member = await tx.queryOne('SELECT society_id FROM members WHERE id = ?', [payload.member_id]);
  if (!member) throw notFound('Member not found');
  const societyId = member.society_id;
  if (product.society_id !== societyId) throw badRequest('Product and member belong to different societies');

  const tenure = Number(payload.tenure_months ?? product.min_tenure_months ?? 12);
  if (product.min_tenure_months != null && tenure < product.min_tenure_months) {
    throw badRequest(`Tenure is below product minimum of ${product.min_tenure_months} months`);
  }
  if (product.max_tenure_months != null && tenure > product.max_tenure_months) {
    throw badRequest(`Tenure exceeds product maximum of ${product.max_tenure_months} months`);
  }

  const opened = payload.opened_date || today();
  let amount = money(payload.amount ?? 0);
  let installment = payload.installment_amount == null || payload.installment_amount === '' ? null : money(payload.installment_amount);
  let maturityDate = null;
  let maturityAmount = null;
  let seriesKey;
  let rate = Number(product.interest_rate);
  if (product.product_type === 'fixed') {
    const category = payload.member_category || 'all';
    const rateRow = await tx.queryOne(
      `SELECT interest_rate FROM fd_interest_rates
        WHERE society_id = ? AND is_active = 1
          AND (product_id IS NULL OR product_id = ?)
          AND min_tenure_months <= ? AND max_tenure_months >= ?
          AND member_category IN (?, 'all')
          AND effective_from <= ? AND (effective_to IS NULL OR effective_to >= ?)
        ORDER BY (member_category = ?) DESC, effective_from DESC LIMIT 1`,
      [societyId, product.id, tenure, tenure, category, opened, opened, category],
    ).catch(() => null);
    if (rateRow) rate = Number(rateRow.interest_rate);
  }

  if (product.product_type === 'fixed') {
    if (amount < Number(product.min_amount)) throw badRequest(`Amount is below product minimum of ${product.min_amount}`);
    maturityDate = addMonths(opened, tenure);
    maturityAmount = money(amount + (amount * rate * tenure) / 100 / 12);
    seriesKey = 'fixed_deposit';
  } else if (product.product_type === 'recurring') {
    installment = installment ?? amount;
    if (installment < Number(product.min_amount)) {
      throw badRequest(`Installment is below product minimum of ${product.min_amount}`);
    }
    amount = 0;
    maturityDate = addMonths(opened, tenure);
    maturityAmount = money(installment * tenure + (installment * tenure * (tenure + 1) * rate) / 2 / 100 / 12);
    seriesKey = 'recurring_deposit';
  } else {
    if (amount > 0 && amount < Number(product.min_amount)) {
      throw badRequest(`Amount is below product minimum of ${product.min_amount}`);
    }
    maturityDate = tenure > 0 ? addMonths(opened, tenure) : null;
    seriesKey = 'daily_deposit';
  }

  const accountNumber = await nextSeriesNumber(tx, societyId, seriesKey);
  const accountId = newId();
  await tx.execute(
    `INSERT INTO deposit_accounts (id, society_id, member_id, product_id, account_number, deposit_type,
        principal_amount, installment_amount, balance, interest_rate, tenure_months, opened_date, maturity_date,
        maturity_amount, nominee_name, remarks, created_by)
     VALUES (?,?,?,?,?,?,?,?,0,?,?,?,?,?,?,?,?)`,
    [
      accountId,
      societyId,
      payload.member_id,
      product.id,
      accountNumber,
      product.product_type,
      amount,
      installment,
      rate,
      tenure,
      opened,
      maturityDate,
      maturityAmount,
      orNull(payload.nominee_name),
      orNull(payload.remarks),
      actor.id,
    ],
  );

  if (amount > 0) {
    await postDepositTransaction(tx, actor, {
      deposit_account_id: accountId,
      txn_type: 'opening',
      amount,
      payment_mode: payload.payment_mode || 'cash',
      txn_date: opened,
      collection_date: opened,
      narration: 'Opening deposit',
    });
  }

  await writeAudit(tx, actor, {
    action: 'create',
    module: 'deposits',
    recordId: accountId,
    description: `Opened deposit account ${accountNumber}`,
    newValue: payload,
    ip,
  });

  setImmediate(() => {
    const isFd = product.product_type === 'fixed';
    void dispatchMemberEventNotification({
      memberId: payload.member_id,
      eventType: isFd ? 'fd_created' : 'rd_created',
      title: isFd ? 'Fixed Deposit Created' : 'RD Account Created',
      message: isFd
        ? `Fixed Deposit ${accountNumber} opened for ₹${Number(amount || 0).toFixed(2)}.`
        : `Recurring Deposit ${accountNumber} opened with instalment ₹${Number(payload.installment_amount || amount || 0).toFixed(2)}.`,
      idempotencyBase: `dep_open:${accountId}`,
      deepLink: isFd ? '/member/fd' : '/member/rd',
    });
  });

  return { id: accountId, account_number: accountNumber, maturity_date: maturityDate, maturity_amount: maturityAmount };
}

/** post_deposit_transaction() */
export async function postDepositTransaction(tx, actor, payload, ip) {
  const type = payload.txn_type;
  const amount = money(payload.amount);
  const mode = payload.payment_mode || 'cash';
  const date = payload.txn_date || today();
  const collectionDate = payload.collection_date || date;

  if (!Number.isFinite(amount) || amount <= 0) throw badRequest('Amount must be greater than zero');

  const account = await tx.queryOne('SELECT * FROM deposit_accounts WHERE id = ? FOR UPDATE', [
    payload.deposit_account_id,
  ]);
  if (!account) throw notFound('Deposit account not found');
  if (account.status !== 'active' && !CLOSING_TYPES.includes(type)) throw badRequest('Deposit account is not active');

  const isCredit = CREDIT_TYPES.includes(type);
  let balance;
  if (isCredit) {
    balance = money(Number(account.balance) + amount);
  } else {
    if (Number(account.balance) < amount) throw badRequest(`Insufficient deposit balance (available ${account.balance})`);
    balance = money(Number(account.balance) - amount);
  }

  const txnNumber = await nextSeriesNumber(tx, account.society_id, 'deposit_txn');
  const receiptNumber = await nextSeriesNumber(tx, account.society_id, 'receipt');
  const liability = depositLiabilityCode(account.deposit_type);

  let lines;
  let narration;
  if (type === 'interest') {
    narration = payload.narration || 'Deposit interest posting';
    lines = [
      { code: '5100', debit: amount, credit: 0 },
      { code: liability, credit: amount, debit: 0, member_id: account.member_id },
    ];
  } else if (isCredit) {
    narration = payload.narration || 'Deposit collection';
    lines = [
      { code: cashOrBankCode(mode), debit: amount, credit: 0 },
      { code: liability, credit: amount, debit: 0, member_id: account.member_id },
    ];
  } else {
    narration = payload.narration || 'Deposit payout';
    lines = [
      { code: liability, debit: amount, credit: 0, member_id: account.member_id },
      { code: cashOrBankCode(mode), credit: amount, debit: 0 },
    ];
  }

  const journalId = await postJournal(tx, actor.id, {
    societyId: account.society_id,
    entryDate: date,
    narration,
    module: 'deposits',
    referenceId: txnNumber,
    lines,
  });

  const closing = CLOSING_TYPES.includes(type) && balance === 0;
  await tx.execute(
    `UPDATE deposit_accounts SET balance = ?, status = ?, closed_date = ? WHERE id = ?`,
    [balance, closing ? 'closed' : account.status, closing ? date : account.closed_date, account.id],
  );

  const txnId = newId();
  await tx.execute(
    `INSERT INTO deposit_transactions (id, society_id, deposit_account_id, member_id, txn_number, receipt_number,
        txn_type, amount, balance_after, payment_mode, collector_id, collection_date, txn_date, narration, journal_entry_id, created_by)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      txnId,
      account.society_id,
      account.id,
      account.member_id,
      txnNumber,
      receiptNumber,
      type,
      amount,
      balance,
      mode,
      orNull(payload.collector_id),
      collectionDate,
      date,
      orNull(payload.narration),
      journalId,
      actor.id,
    ],
  );

  await writeAudit(tx, actor, {
    action: type,
    module: 'deposits',
    recordId: txnId,
    description: `Deposit transaction ${txnNumber} / receipt ${receiptNumber}`,
    newValue: payload,
    ip,
  });

  if (account.deposit_type === 'recurring' && ['installment', 'deposit', 'collection'].includes(type)) {
    setImmediate(() => {
      void dispatchMemberEventNotification({
        memberId: account.member_id,
        eventType: 'rd_instalment_paid',
        title: 'RD Instalment Payment Successful',
        message: `RD instalment of ₹${Number(amount).toFixed(2)} received for ${account.account_number}. Receipt: ${receiptNumber}.`,
        idempotencyBase: `rd_paid:${txnId}`,
        deepLink: '/member/rd',
      });
    });
  } else if (type === 'maturity' || type === 'closure' || account.status === 'closed') {
    const isFd = account.deposit_type === 'fixed';
    setImmediate(() => {
      void dispatchMemberEventNotification({
        memberId: account.member_id,
        eventType: isFd ? 'fd_closed' : 'rd_matured',
        title: isFd ? 'Fixed Deposit Closed' : 'RD Account Matured',
        message: `Deposit account ${account.account_number} processed for ₹${Number(amount).toFixed(2)}.`,
        idempotencyBase: `dep_close:${txnId}`,
        deepLink: isFd ? '/member/fd' : '/member/rd',
      });
    });
  }

  return { id: txnId, txn_number: txnNumber, receipt_number: receiptNumber, balance };
}

/** reverse_deposit_transaction() */
export async function reverseDepositTransaction(tx, actor, payload, ip) {
  const reason = payload.reason?.trim();
  if (!reason) throw badRequest('A reason is required for every reversal');
  const date = payload.txn_date || today();

  const src = await tx.queryOne('SELECT * FROM deposit_transactions WHERE id = ? FOR UPDATE', [payload.transaction_id]);
  if (!src) throw notFound('Transaction not found');
  if (src.is_reversed) throw badRequest(`Transaction ${src.txn_number} is already reversed`);
  if (src.reversal_of) throw badRequest('A reversal entry cannot itself be reversed');

  const account = await tx.queryOne('SELECT * FROM deposit_accounts WHERE id = ? FOR UPDATE', [src.deposit_account_id]);

  let balance;
  let type;
  if (CREDIT_TYPES.includes(src.txn_type)) {
    if (Number(account.balance) < Number(src.amount)) {
      throw badRequest(`Cannot reverse: balance (${account.balance}) is lower than amount`);
    }
    balance = money(Number(account.balance) - Number(src.amount));
    type = 'reversal_debit';
  } else {
    balance = money(Number(account.balance) + Number(src.amount));
    type = 'reversal_credit';
  }

  await tx.execute('UPDATE deposit_accounts SET balance = ?, status = ? WHERE id = ?', [
    balance,
    account.status === 'closed' ? 'active' : account.status,
    account.id,
  ]);

  const txnNumber = await nextSeriesNumber(tx, account.society_id, 'deposit_txn');
  const receiptNumber = await nextSeriesNumber(tx, account.society_id, 'receipt');
  const narration = `Reversal of ${src.txn_number} — ${reason}`;
  let journalId = null;
  if (src.journal_entry_id) {
    journalId = await reverseJournal(tx, actor.id, src.journal_entry_id, date, narration);
  }

  const txnId = newId();
  await tx.execute(
    `INSERT INTO deposit_transactions (id, society_id, deposit_account_id, member_id, txn_number, receipt_number,
        txn_type, amount, balance_after, payment_mode, collector_id, collection_date, txn_date, narration, journal_entry_id,
        created_by, reversal_of, reversal_reason)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      txnId,
      account.society_id,
      account.id,
      account.member_id,
      txnNumber,
      receiptNumber,
      type,
      src.amount,
      balance,
      src.payment_mode,
      src.collector_id,
      date,
      date,
      narration,
      journalId,
      actor.id,
      src.id,
      reason,
    ],
  );

  await tx.execute(
    'UPDATE deposit_transactions SET is_reversed = 1, reversed_by = ?, reversed_at = NOW(6), reversal_reason = ? WHERE id = ?',
    [actor.id, reason, src.id],
  );

  await writeAudit(tx, actor, {
    action: 'reverse',
    module: 'deposits',
    recordId: src.id,
    description: `Reversed deposit transaction ${src.txn_number}`,
    oldValue: src,
    newValue: { reversal_txn: txnNumber, receipt_number: receiptNumber, reason, balance_after: balance },
    ip,
  });

  if (account.deposit_type === 'recurring' && ['installment', 'deposit', 'collection'].includes(type)) {
    setImmediate(() => {
      void dispatchMemberEventNotification({
        memberId: account.member_id,
        eventType: 'rd_instalment_paid',
        title: 'RD Instalment Payment Successful',
        message: `RD instalment of ₹${Number(amount).toFixed(2)} received for ${account.account_number}. Receipt: ${receiptNumber}.`,
        idempotencyBase: `rd_paid:${txnId}`,
        deepLink: '/member/rd',
      });
    });
  } else if (type === 'maturity' || type === 'closure' || account.status === 'closed') {
    const isFd = account.deposit_type === 'fixed';
    setImmediate(() => {
      void dispatchMemberEventNotification({
        memberId: account.member_id,
        eventType: isFd ? 'fd_closed' : 'rd_matured',
        title: isFd ? 'Fixed Deposit Closed' : 'RD Account Matured',
        message: `Deposit account ${account.account_number} processed for ₹${Number(amount).toFixed(2)}.`,
        idempotencyBase: `dep_close:${txnId}`,
        deepLink: isFd ? '/member/fd' : '/member/rd',
      });
    });
  }

  return { id: txnId, txn_number: txnNumber, receipt_number: receiptNumber, balance };
}
