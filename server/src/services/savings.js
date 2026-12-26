import { checkLockedIdentity } from './withdrawal-verification.js';
import { badRequest, notFound } from '../lib/http.js';
import { cashOrBankCode, money, newId, orNull, today } from '../lib/util.js';
import { assertPeriodUnlocked, nextSeriesNumber, postJournal, writeAudit } from './core.js';
import { dispatchMemberEventNotification } from './notifications.js';

/** open_savings_account() */
export async function openSavingsAccount(tx, actor, payload, ip) {
  const member = await tx.queryOne('SELECT society_id FROM members WHERE id = ? AND society_id = ? AND deleted_at IS NULL AND (? IS NULL OR branch_id=?)', [payload.member_id, actor.society_id, actor.branch_id ?? null, actor.branch_id ?? null]);
  if (!member) throw notFound('Member not found');
  const societyId = member.society_id;
  const accountNumber = await nextSeriesNumber(tx, societyId, 'savings');
  const accountId = newId();
  const openedDate = payload.opened_date || today();

  await tx.execute(
    `INSERT INTO savings_accounts (id, member_id, account_number, balance, interest_rate, status, opened_date)
     VALUES (?,?,?,0,?, 'active', ?)`,
    [accountId, payload.member_id, accountNumber, Number(payload.interest_rate ?? 4), openedDate],
  );

  await writeAudit(tx, actor, {
    action: 'create',
    module: 'savings',
    recordId: accountId,
    description: `Opened savings account ${accountNumber}`,
    newValue: payload,
    ip,
  });

  if (Number(payload.opening_amount ?? 0) > 0) {
    await postSavingsTransaction(tx, actor, {
      savings_account_id: accountId,
      txn_type: 'deposit',
      amount: payload.opening_amount,
      payment_mode: payload.payment_mode || 'cash',
      txn_date: openedDate,
      narration: 'Opening deposit',
    });
  }

  return { id: accountId, account_number: accountNumber };
}

/** post_savings_transaction() */
export async function postSavingsTransaction(tx, actor, payload, ip = null) {
  const idem = orNull(String(payload.idempotency_key || '').trim());
  const type = payload.txn_type;
  const amount = money(payload.amount);
  let mode = payload.payment_mode || 'cash';
  const date = payload.txn_date || today();

  if (!Number.isFinite(amount) || amount <= 0) throw badRequest('Amount must be greater than zero');

  const account = await tx.queryOne('SELECT * FROM savings_accounts WHERE id = ? FOR UPDATE', [
    payload.savings_account_id,
  ]);
  if (!account) throw notFound('Savings account not found');
  if (account.status !== 'active') throw badRequest('Savings account is not active');

  const member = await tx.queryOne(
    `SELECT id, society_id, photo_url, signature_url, photo_version, signature_version
       FROM members WHERE id = ? AND society_id = ? AND deleted_at IS NULL AND (? IS NULL OR branch_id=?) FOR UPDATE`,
    [account.member_id, actor.society_id, actor.branch_id ?? null, actor.branch_id ?? null],
  );
  if (!member) throw notFound('Member not found');
  const societyId = member.society_id;

  if (idem) {
    const existing = await tx.queryOne(
      'SELECT * FROM savings_transactions WHERE idempotency_key = ? LIMIT 1', [idem],
    );
    if (existing) {
      if (existing.created_by !== actor.id || existing.savings_account_id !== account.id ||
          existing.txn_type !== type || Number(existing.amount) !== amount || existing.payment_mode !== mode ||
          existing.txn_date !== date || existing.narration !== orNull(payload.narration)) {
        throw badRequest('This request has already been used');
      }
      return { id: existing.id, txn_number: existing.txn_number, receipt_number: existing.receipt_number,
        balance: money(existing.balance_after), idempotent: true };
    }
  }
  if (type === 'withdrawal') {
    await checkLockedIdentity(member, account, payload.verification, payload.verificationSettings);
  }

  const txnNumber = await nextSeriesNumber(tx, societyId, 'savings_txn');
  const receiptNumber = await nextSeriesNumber(tx, societyId, 'receipt');

  let balance;
  let journalId = null;

  if (type === 'deposit' || type === 'interest') {
    balance = money(Number(account.balance) + amount);
    const lines =
      type === 'interest'
        ? [
            { code: '5000', debit: amount, credit: 0 },
            { code: '2000', credit: amount, debit: 0, member_id: account.member_id },
          ]
        : [
            { code: cashOrBankCode(mode), debit: amount, credit: 0 },
            { code: '2000', credit: amount, debit: 0, member_id: account.member_id },
          ];
    journalId = await postJournal(tx, actor.id, {
      societyId,
      entryDate: date,
      narration: payload.narration || 'Savings deposit',
      module: 'savings',
      referenceId: txnNumber,
      lines,
    });
  } else if (type === 'withdrawal' || type === 'charge') {
    if (Number(account.balance) < amount) {
      throw badRequest(`Insufficient balance (available ${account.balance})`);
    }
    balance = money(Number(account.balance) - amount);
    const lines =
      type === 'charge'
        ? [
            { code: '2000', debit: amount, credit: 0, member_id: account.member_id },
            { code: '4100', credit: amount, debit: 0 },
          ]
        : [
            { code: '2000', debit: amount, credit: 0, member_id: account.member_id },
            { code: cashOrBankCode(mode), credit: amount, debit: 0 },
          ];
    journalId = await postJournal(tx, actor.id, {
      societyId,
      entryDate: date,
      narration: payload.narration || 'Savings withdrawal',
      module: 'savings',
      referenceId: txnNumber,
      lines,
    });
  } else if (type === 'transfer_out') {
    const dest = await tx.queryOne('SELECT * FROM savings_accounts WHERE id = ? FOR UPDATE', [
      payload.counterparty_account_id,
    ]);
    if (!dest || !await tx.queryOne('SELECT id FROM members WHERE id=? AND society_id=? AND deleted_at IS NULL FOR UPDATE',
      [dest.member_id, societyId])) throw notFound('Destination account not found');
    if (dest.id === account.id) throw badRequest('Select a different destination account');
    if (Number(account.balance) < amount) {
      throw badRequest(`Insufficient balance (available ${account.balance})`);
    }
    balance = money(Number(account.balance) - amount);
    const destBalance = money(Number(dest.balance) + amount);
    await tx.execute('UPDATE savings_accounts SET balance = ? WHERE id = ?', [destBalance, dest.id]);

    journalId = await postJournal(tx, actor.id, {
      societyId,
      entryDate: date,
      narration: payload.narration || `Internal savings transfer (${txnNumber})`,
      module: 'fund_transfer',
      referenceId: txnNumber,
      lines: [
        { code: '2000', debit: amount, credit: 0, member_id: account.member_id, narration: payload.narration || 'Transfer Out' },
        { code: '2000', debit: 0, credit: amount, member_id: dest.member_id, narration: payload.narration || 'Transfer In' },
      ],
    });

    const inTxnNumber = await nextSeriesNumber(tx, societyId, 'savings_txn');
    const inReceipt = await nextSeriesNumber(tx, societyId, 'receipt');
    await tx.execute(
      `INSERT INTO savings_transactions (id, society_id, savings_account_id, member_id, txn_number, receipt_number,
          txn_type, amount, balance_after, payment_mode, counterparty_account_id, txn_date, narration, journal_entry_id, created_by)
       VALUES (?,?,?,?,?,?,'transfer_in',?,?,'transfer',?,?,?,?,?)`,
      [
        newId(),
        societyId,
        dest.id,
        dest.member_id,
        inTxnNumber,
        inReceipt,
        amount,
        destBalance,
        account.id,
        date,
        payload.narration || 'Inward transfer',
        journalId,
        actor.id,
      ],
    );
    mode = 'transfer';
  } else {
    throw badRequest(`Unsupported savings transaction type ${type}`);
  }

  await tx.execute('UPDATE savings_accounts SET balance = ? WHERE id = ?', [balance, account.id]);

  const txnId = newId();
  await tx.execute(
    `INSERT INTO savings_transactions (id, society_id, savings_account_id, member_id, txn_number, receipt_number,
        txn_type, amount, balance_after, payment_mode, counterparty_account_id, txn_date, narration, journal_entry_id, created_by, idempotency_key)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      txnId,
      societyId,
      account.id,
      account.member_id,
      txnNumber,
      receiptNumber,
      type,
      amount,
      balance,
      mode,
      orNull(payload.counterparty_account_id),
      date,
      orNull(payload.narration),
      journalId,
      actor.id,
      idem,
    ],
  );

  if (type === 'withdrawal') {
    await tx.execute(
      `INSERT INTO savings_withdrawal_verifications
        (id, society_id, savings_transaction_id, member_id, savings_account_id,
         photo_verified, signature_verified, verified_by, verified_at, photo_version, signature_version)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW(6), ?, ?)`,
      [
        newId(),
        societyId,
        txnId,
        member.id,
        account.id,
        payload.photo_verified ? 1 : 0,
        payload.signature_verified ? 1 : 0,
        actor.id,
        member.photo_version,
        member.signature_version,
      ],
    );
  }
  if (type === 'deposit' || type === 'withdrawal') {
    await writeAudit(tx, actor, {
      action: type === 'deposit' ? 'deposit' : 'withdrawal_verified',
      module: 'savings', recordId: txnId, ip,
      description: 'Savings ' + type + ' ' + txnNumber + ' (' + account.account_number + ')',
      newValue: {
        amount,
        balance,
        receiptNumber,
        ...(type === 'withdrawal'
          ? {
              require_photo_verification: payload.verificationSettings?.require_photo_verification !== false,
              require_signature_verification: payload.verificationSettings?.require_signature_verification !== false,
              photo_verified: Boolean(payload.photo_verified),
              signature_verified: Boolean(payload.signature_verified),
            }
          : {}),
      },
    });
  }

  if (type === 'deposit' || type === 'withdrawal') {
    tx.onCommit(() => {
      void dispatchMemberEventNotification({
        memberId: member.id,
        eventType: type === 'deposit' ? 'savings_deposit' : 'savings_withdrawal',
        title: type === 'deposit' ? 'Cash Deposit Successful' : 'Cash Withdrawal Successful',
        message: `₹${Number(amount).toFixed(2)} ${type === 'deposit' ? 'deposited to' : 'withdrawn from'} Savings Account ${account.account_number}. Balance: ₹${Number(balance).toFixed(2)}.`,
        idempotencyBase: `sav:${txnId}`,
        deepLink: '/member/savings',
      });
    });
  }

  return { id: txnId, txn_number: txnNumber, receipt_number: receiptNumber, balance };
}

/** reverse_savings_transaction() */
export async function reverseSavingsTransaction(tx, actor, payload, ip) {
  const reason = payload.reason?.trim();
  if (!reason) throw badRequest('A reason is required for every reversal');
  const date = payload.txn_date || today();

  const src = await tx.queryOne('SELECT * FROM savings_transactions WHERE id = ? FOR UPDATE', [
    payload.transaction_id,
  ]);
  if (!src || src.society_id !== actor.society_id) throw notFound('Transaction not found');
  if (!src.journal_entry_id) await assertPeriodUnlocked(tx, src.society_id, date);
  if (src.is_reversed) throw badRequest(`Transaction ${src.txn_number} is already reversed`);
  if (['transfer_in', 'transfer_out'].includes(src.txn_type)) {
    throw badRequest('A transfer cannot be reversed one account at a time.');
  }
  if (src.reversal_of) throw badRequest('A reversal entry cannot itself be reversed');

  const account = await tx.queryOne('SELECT * FROM savings_accounts WHERE id = ? FOR UPDATE', [
    src.savings_account_id,
  ]);
  const societyId = src.society_id;

  let balance;
  let type;
  if (['deposit', 'interest', 'transfer_in'].includes(src.txn_type)) {
    if (Number(account.balance) < Number(src.amount)) {
      throw badRequest(`Cannot reverse: balance (${account.balance}) is lower than the amount to withdraw`);
    }
    balance = money(Number(account.balance) - Number(src.amount));
    type = 'reversal_debit';
  } else {
    balance = money(Number(account.balance) + Number(src.amount));
    type = 'reversal_credit';
  }

  await tx.execute('UPDATE savings_accounts SET balance = ? WHERE id = ?', [balance, account.id]);

  const txnNumber = await nextSeriesNumber(tx, societyId, 'savings_txn');
  const receiptNumber = await nextSeriesNumber(tx, societyId, 'receipt');
  const narration = `Reversal of ${src.txn_number} — ${reason}`;

  let journalId = null;
  if (src.journal_entry_id) {
    const { reverseJournal } = await import('./core.js');
    journalId = await reverseJournal(tx, actor, src.journal_entry_id, date, narration);
  }

  const txnId = newId();
  await tx.execute(
    `INSERT INTO savings_transactions (id, society_id, savings_account_id, member_id, txn_number, receipt_number,
        txn_type, amount, balance_after, payment_mode, txn_date, narration, journal_entry_id, created_by, reversal_of, reversal_reason)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      txnId,
      societyId,
      account.id,
      src.member_id,
      txnNumber,
      receiptNumber,
      type,
      src.amount,
      balance,
      src.payment_mode,
      date,
      narration,
      journalId,
      actor.id,
      src.id,
      reason,
    ],
  );

  await tx.execute(
    'UPDATE savings_transactions SET is_reversed = 1, reversed_by = ?, reversed_at = NOW(6), reversal_reason = ? WHERE id = ?',
    [actor.id, reason, src.id],
  );

  await writeAudit(tx, actor, {
    action: 'reverse',
    module: 'savings',
    recordId: src.id,
    description: `Reversed savings transaction ${src.txn_number}`,
    oldValue: src,
    newValue: { reversal_txn: txnNumber, receipt_number: receiptNumber, reason, txn_date: date, balance_after: balance },
    ip,
  });

  tx.onCommit(() => {
    void dispatchMemberEventNotification({
      memberId: src.member_id,
      eventType: 'savings_reversed',
      title: 'Savings Transaction Reversed',
      message: `Savings transaction ${src.receipt_number || src.txn_number} for ₹${Number(src.amount).toFixed(2)} has been reversed. Balance: ₹${Number(balance).toFixed(2)}.`,
      idempotencyBase: `sav_rev:${txnId}`,
      deepLink: '/member/savings',
    });
  });

  return { id: txnId, txn_number: txnNumber, receipt_number: receiptNumber, balance };
}
