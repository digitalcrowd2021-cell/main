import { badRequest, notFound } from '../lib/http.js';
import { cashOrBankCode, money, newId, orNull, today } from '../lib/util.js';
import { assertPeriodUnlocked, nextSeriesNumber, postJournal, reverseJournal, writeAudit } from './core.js';
import { dispatchMemberEventNotification } from './notifications.js';

async function ensureShareAccount(tx, memberId, societyId, shareValue, date) {
  const existing = await tx.queryOne('SELECT * FROM share_accounts WHERE member_id = ? LIMIT 1', [memberId]);
  if (existing) return existing;
  const id = newId();
  const accountNumber = await nextSeriesNumber(tx, societyId, 'share');
  await tx.execute(
    `INSERT INTO share_accounts (id, member_id, account_number, shares_count, share_value, total_amount, status, opened_date)
     VALUES (?,?,?,0,?,0,'active',?)`,
    [id, memberId, accountNumber, shareValue, date],
  );
  return tx.queryOne('SELECT * FROM share_accounts WHERE id = ?', [id]);
}

/** record_share_transaction() */
export async function recordShareTransaction(tx, actor, payload, ip) {
  const type = payload.txn_type;
  const memberId = payload.member_id;
  const toMemberId = orNull(payload.counterparty_member_id);
  const count = Number(payload.shares_count ?? 0);
  const shareValue = money(payload.share_value ?? 100);
  const mode = payload.payment_mode || 'cash';
  const date = payload.txn_date || today();

  if (count <= 0) throw badRequest('Share count must be greater than zero');

  const member = await tx.queryOne('SELECT society_id FROM members WHERE id=? AND society_id=? AND deleted_at IS NULL AND (? IS NULL OR branch_id=?)', [memberId, actor.society_id, actor.branch_id ?? null, actor.branch_id ?? null]);
  if (!member) throw notFound('Member not found');
  const societyId = member.society_id;
  const amount = money(count * shareValue);

  let account = await ensureShareAccount(tx, memberId, societyId, shareValue, date);
  const txnNumber = await nextSeriesNumber(tx, societyId, 'share_txn');

  let journalId = null;
  let certificateNumber = null;
  let sharesFrom = null;

  if (type === 'purchase') {
    journalId = await postJournal(tx, actor.id, {
      societyId,
      entryDate: date,
      narration: 'Share capital received',
      module: 'share_capital',
      referenceId: txnNumber,
      lines: [
        { code: cashOrBankCode(mode), debit: amount, credit: 0 },
        { code: '3000', credit: amount, debit: 0, member_id: memberId },
      ],
    });
    const newCount = account.shares_count + count;
    await tx.execute(
      'UPDATE share_accounts SET shares_count = ?, total_amount = ?, share_value = ? WHERE id = ?',
      [newCount, money(newCount * shareValue), shareValue, account.id],
    );
    account = { ...account, shares_count: newCount, share_value: shareValue };
    sharesFrom = newCount - count + 1;
    certificateNumber = await nextSeriesNumber(tx, societyId, 'certificate');
  } else if (type === 'refund' || type === 'cancellation') {
    if (account.shares_count < count) throw badRequest(`Member holds only ${account.shares_count} shares`);
    journalId = await postJournal(tx, actor.id, {
      societyId,
      entryDate: date,
      narration: 'Share refund / cancellation',
      module: 'share_capital',
      referenceId: txnNumber,
      lines: [
        { code: '3000', debit: amount, credit: 0, member_id: memberId },
        { code: cashOrBankCode(mode), credit: amount, debit: 0 },
      ],
    });
    const newCount = account.shares_count - count;
    await tx.execute('UPDATE share_accounts SET shares_count = ?, total_amount = ? WHERE id = ?', [
      newCount,
      money(newCount * shareValue),
      account.id,
    ]);
    account = { ...account, shares_count: newCount };
    await tx.execute(
      `UPDATE share_certificates SET status = 'cancelled'
        WHERE share_account_id = ? AND status = 'active' AND shares_from > ?`,
      [account.id, newCount],
    );
  } else if (type === 'transfer_out') {
    if (!toMemberId) throw badRequest('Select the member receiving the shares');
    if (account.shares_count < count) throw badRequest(`Member holds only ${account.shares_count} shares`);
    if (toMemberId === memberId || !await tx.queryOne(
      'SELECT id FROM members WHERE id=? AND society_id=? AND deleted_at IS NULL', [toMemberId, societyId])) {
      throw badRequest('Select another member in the same society');
    }
    let dest = await ensureShareAccount(tx, toMemberId, societyId, shareValue, date);

    const fromCount = account.shares_count - count;
    const destCount = dest.shares_count + count;
    await tx.execute('UPDATE share_accounts SET shares_count = ?, total_amount = ? WHERE id = ?', [
      fromCount,
      money(fromCount * shareValue),
      account.id,
    ]);
    await tx.execute('UPDATE share_accounts SET shares_count = ?, total_amount = ? WHERE id = ?', [
      destCount,
      money(destCount * shareValue),
      dest.id,
    ]);
    account = { ...account, shares_count: fromCount };
    await tx.execute(
      `UPDATE share_certificates SET status = 'transferred'
        WHERE share_account_id = ? AND status = 'active' AND shares_from > ?`,
      [account.id, fromCount],
    );

    const inTxnNumber = await nextSeriesNumber(tx, societyId, 'share_txn');
    await tx.execute(
      `INSERT INTO share_transactions (id, society_id, share_account_id, member_id, txn_number, txn_type,
          shares_count, share_value, amount, balance_shares, payment_mode, counterparty_member_id, txn_date, remarks, created_by)
       VALUES (?,?,?,?,?,'transfer_in',?,?,?,?,'adjustment',?,?,?,?)`,
      [
        newId(),
        societyId,
        dest.id,
        toMemberId,
        inTxnNumber,
        count,
        shareValue,
        amount,
        destCount,
        memberId,
        date,
        orNull(payload.remarks),
        actor.id,
      ],
    );

    const destCert = await nextSeriesNumber(tx, societyId, 'certificate');
    await tx.execute(
      `INSERT INTO share_certificates (id, society_id, member_id, share_account_id, certificate_number,
          shares_from, shares_to, shares_count, face_value, total_value, issued_date)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      [
        newId(),
        societyId,
        toMemberId,
        dest.id,
        destCert,
        destCount - count + 1,
        destCount,
        count,
        shareValue,
        amount,
        date,
      ],
    );
  } else {
    throw badRequest(`Unsupported share transaction type ${type}`);
  }

  const txnId = newId();
  const receiptNumber = type === 'purchase' ? await nextSeriesNumber(tx, societyId, 'receipt') : null;
  await tx.execute(
    `INSERT INTO share_transactions (id, society_id, share_account_id, member_id, txn_number, receipt_number, txn_type,
        shares_count, share_value, amount, balance_shares, payment_mode, counterparty_member_id, txn_date, remarks, journal_entry_id, created_by)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      txnId,
      societyId,
      account.id,
      memberId,
      txnNumber,
      receiptNumber,
      type,
      count,
      shareValue,
      amount,
      account.shares_count,
      mode,
      toMemberId,
      date,
      orNull(payload.remarks),
      journalId,
      actor.id,
    ],
  );

  if (certificateNumber) {
    await tx.execute(
      `INSERT INTO share_certificates (id, society_id, member_id, share_account_id, certificate_number,
          shares_from, shares_to, shares_count, face_value, total_value, issued_date, transaction_id)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        newId(),
        societyId,
        memberId,
        account.id,
        certificateNumber,
        sharesFrom,
        account.shares_count,
        count,
        shareValue,
        amount,
        date,
        txnId,
      ],
    );
  }

  await writeAudit(tx, actor, {
    action: type,
    module: 'share_capital',
    recordId: txnId,
    description: `Share ${type} of ${count} shares`,
    newValue: payload,
    ip,
  });

  if (type === 'purchase') {
    tx.onCommit(() => {
      void dispatchMemberEventNotification({
        memberId: account.member_id,
        eventType: 'share_purchased',
        title: 'Share Purchase Successful',
        message: `Share purchase of ₹${Number(amount).toFixed(2)} (${count} shares) credited to ${account.account_number}.`,
        idempotencyBase: `share:${txnId}`,
        deepLink: '/member/dashboard',
      });
    });
  }

  return {
    id: txnId,
    txn_number: txnNumber,
    certificate_number: certificateNumber,
    balance_shares: account.shares_count,
  };
}

/** reverse_share_transaction() */
export async function reverseShareTransaction(tx, actor, payload, ip) {
  const reason = payload.reason?.trim();
  if (!reason) throw badRequest('A reason is required for every reversal');
  const date = payload.txn_date || today();

  const src = await tx.queryOne('SELECT * FROM share_transactions WHERE id = ? FOR UPDATE', [payload.transaction_id]);
  if (!src || src.society_id !== actor.society_id) throw notFound('Transaction not found');
  if (!src.journal_entry_id) await assertPeriodUnlocked(tx, src.society_id, date);
  if (src.is_reversed) throw badRequest(`Transaction ${src.txn_number} is already reversed`);
  if (src.reversal_of) throw badRequest('A reversal entry cannot itself be reversed');

  const account = await tx.queryOne('SELECT * FROM share_accounts WHERE id = ? FOR UPDATE', [src.share_account_id]);

  let balanceShares;
  let type;
  if (['purchase', 'transfer_in'].includes(src.txn_type)) {
    if (account.shares_count < src.shares_count) {
      throw badRequest(`Cannot reverse: member holds only ${account.shares_count} shares`);
    }
    balanceShares = account.shares_count - src.shares_count;
    type = 'reversal_out';
  } else {
    balanceShares = account.shares_count + src.shares_count;
    type = 'reversal_in';
  }

  await tx.execute('UPDATE share_accounts SET shares_count = ?, total_amount = ? WHERE id = ?', [
    balanceShares,
    money(balanceShares * Number(account.share_value)),
    account.id,
  ]);
  await tx.execute(
    `UPDATE share_certificates SET status = 'cancelled'
      WHERE share_account_id = ? AND status = 'active' AND shares_from > ?`,
    [account.id, balanceShares],
  );

  const txnNumber = await nextSeriesNumber(tx, src.society_id, 'share_txn');
  const narration = `Reversal of ${src.txn_number} — ${reason}`;
  let journalId = null;
  if (src.journal_entry_id) {
    journalId = await reverseJournal(tx, actor, src.journal_entry_id, date, narration);
  }

  const txnId = newId();
  await tx.execute(
    `INSERT INTO share_transactions (id, society_id, share_account_id, member_id, txn_number, txn_type,
        shares_count, share_value, amount, balance_shares, payment_mode, txn_date, remarks, journal_entry_id, created_by, reversal_of, reversal_reason)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      txnId,
      src.society_id,
      account.id,
      src.member_id,
      txnNumber,
      type,
      src.shares_count,
      src.share_value,
      src.amount,
      balanceShares,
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
    'UPDATE share_transactions SET is_reversed = 1, reversed_by = ?, reversed_at = NOW(6), reversal_reason = ? WHERE id = ?',
    [actor.id, reason, src.id],
  );

  await writeAudit(tx, actor, {
    action: 'reverse',
    module: 'share_capital',
    recordId: src.id,
    description: `Reversed share transaction ${src.txn_number}`,
    oldValue: src,
    newValue: { reversal_txn: txnNumber, reason, balance_shares: balanceShares },
    ip,
  });

  return { id: txnId, txn_number: txnNumber, balance_shares: balanceShares };
}
