import { badRequest, notFound } from '../lib/http.js';
import { money, newId, orNull, today } from '../lib/util.js';
import { defaultSocietyId, nextSeriesNumber, postJournal, reverseJournal, writeAudit } from './core.js';

export const MEMBERSHIP_FEE_AMOUNT = 100;
export const MEMBERSHIP_FEE_MODE = 'cash';

/**
 * Resolves the Cash Account and Membership Fee income account head for a society.
 * Never creates duplicate account heads.
 */
export async function resolveMembershipFeeAccounts(tx, societyId) {
  let cashHead = await tx.queryOne(
    `SELECT id, code, name FROM account_heads
      WHERE society_id = ? AND is_cash = 1 AND is_active = 1
      ORDER BY code ASC LIMIT 1`,
    [societyId],
  );
  if (!cashHead) {
    cashHead = await tx.queryOne(
      `SELECT id, code, name FROM account_heads WHERE society_id = ? AND code = '1000' LIMIT 1`,
      [societyId],
    );
  }
  if (!cashHead) {
    throw badRequest('Cash Account (1000) is not configured in the chart of accounts');
  }

  let feeHead = await tx.queryOne(
    `SELECT id, code, name FROM account_heads
      WHERE society_id = ? AND (LOWER(name) = 'membership fee' OR code = '4200')
      ORDER BY CASE WHEN LOWER(name) = 'membership fee' THEN 0 ELSE 1 END
      LIMIT 1`,
    [societyId],
  );

  if (!feeHead) {
    const id = newId();
    await tx.execute(
      `INSERT INTO account_heads (id, society_id, code, name, account_type, is_cash, is_bank, is_system, is_active, created_at, updated_at)
       VALUES (?, ?, '4200', 'Membership Fee', 'income', 0, 0, 1, 1, NOW(6), NOW(6))`,
      [id, societyId],
    );
    feeHead = { id, code: '4200', name: 'Membership Fee' };
  }

  return { cashHead, feeHead };
}

/**
 * Creates a Pending ₹100 Cash membership fee record when a new member is registered.
 * Does not post any accounting entry until physical cash is confirmed.
 */
export async function createPendingMembershipFee(tx, actor, { societyId, memberId, remarks }, ip) {
  const resolvedSocietyId = societyId || (await defaultSocietyId(tx));
  const existing = await tx.queryOne(
    `SELECT id, payment_status FROM membership_fees
      WHERE member_id = ? AND payment_status IN ('pending', 'paid')
      LIMIT 1`,
    [memberId],
  );
  if (existing) return existing;

  const id = newId();
  await tx.execute(
    `INSERT INTO membership_fees (
       id, society_id, member_id, fee_amount, payment_mode, payment_status, remarks, created_by
     ) VALUES (?, ?, ?, ?, ?, 'pending', ?, ?)`,
    [
      id,
      resolvedSocietyId,
      memberId,
      MEMBERSHIP_FEE_AMOUNT,
      MEMBERSHIP_FEE_MODE,
      orNull(remarks),
      actor?.id ?? null,
    ],
  );

  await writeAudit(tx, actor, {
    action: 'create',
    module: 'membership_fee',
    recordId: id,
    description: `Created pending ₹100 cash membership fee for member ${memberId}`,
    newValue: {
      member_id: memberId,
      fee_amount: MEMBERSHIP_FEE_AMOUNT,
      payment_mode: MEMBERSHIP_FEE_MODE,
      payment_status: 'pending',
    },
    ip,
  });

  return {
    id,
    society_id: resolvedSocietyId,
    member_id: memberId,
    fee_amount: MEMBERSHIP_FEE_AMOUNT,
    payment_mode: MEMBERSHIP_FEE_MODE,
    payment_status: 'pending',
  };
}

/**
 * Confirms physical ₹100 CASH receipt for a member, generates a unique receipt number,
 * and atomically posts Debit Cash Account (₹100) / Credit Membership Fee (₹100).
 */
export async function collectMembershipFee(
  tx,
  actor,
  { memberId, amount, paymentMode, collectionDate, idempotencyKey, remarks },
  ip,
) {
  if (amount !== undefined && money(amount) !== MEMBERSHIP_FEE_AMOUNT) {
    throw badRequest(`Membership fee must be exactly ₹${MEMBERSHIP_FEE_AMOUNT}`);
  }
  if (paymentMode !== undefined && String(paymentMode).trim().toLowerCase() !== MEMBERSHIP_FEE_MODE) {
    throw badRequest('Membership fee payment mode must be CASH only');
  }

  const trimmedIdem = idempotencyKey ? String(idempotencyKey).trim() : null;
  if (trimmedIdem) {
    const existingByIdem = await tx.queryOne(
      `SELECT * FROM membership_fees WHERE idempotency_key = ? LIMIT 1`,
      [trimmedIdem],
    );
    if (existingByIdem && existingByIdem.payment_status === 'paid') {
      return { ...existingByIdem, idempotent: true };
    }
  }

  const member = await tx.queryOne(
    `SELECT id, society_id, member_number, full_name, mobile, deleted_at
       FROM members WHERE id = ? FOR UPDATE`,
    [memberId],
  );
  if (!member || member.deleted_at) {
    throw notFound('Membership registration not found');
  }

  const existingActive = await tx.queryOne(
    `SELECT * FROM membership_fees
      WHERE member_id = ? AND payment_status IN ('pending', 'paid')
      FOR UPDATE`,
    [memberId],
  );

  if (existingActive && existingActive.payment_status === 'paid') {
    throw badRequest('Membership fee has already been collected for this member');
  }

  const societyId = existingActive?.society_id || member.society_id || (await defaultSocietyId(tx));
  const txnDate = collectionDate || today();
  const receiptNumber = await nextSeriesNumber(tx, societyId, 'receipt');
  const { cashHead, feeHead } = await resolveMembershipFeeAccounts(tx, societyId);

  const narration = `Membership Fee Received – ${member.full_name} – ${member.member_number}`;
  const journalEntryId = await postJournal(tx, actor?.id ?? null, {
    societyId,
    entryDate: txnDate,
    narration,
    module: 'membership_fee',
    referenceId: receiptNumber,
    lines: [
      {
        code: cashHead.code,
        debit: MEMBERSHIP_FEE_AMOUNT,
        credit: 0,
        member_id: member.id,
        narration,
      },
      {
        code: feeHead.code,
        debit: 0,
        credit: MEMBERSHIP_FEE_AMOUNT,
        member_id: member.id,
        narration,
      },
    ],
  });

  let feeId;
  if (existingActive) {
    feeId = existingActive.id;
    await tx.execute(
      `UPDATE membership_fees
          SET fee_amount = ?,
              payment_mode = 'cash',
              payment_status = 'paid',
              receipt_number = ?,
              idempotency_key = COALESCE(?, idempotency_key),
              collected_by = ?,
              collected_at = NOW(6),
              collection_date = ?,
              journal_entry_id = ?,
              remarks = COALESCE(?, remarks)
        WHERE id = ?`,
      [
        MEMBERSHIP_FEE_AMOUNT,
        receiptNumber,
        trimmedIdem,
        actor?.id ?? null,
        txnDate,
        journalEntryId,
        orNull(remarks),
        feeId,
      ],
    );
  } else {
    feeId = newId();
    await tx.execute(
      `INSERT INTO membership_fees (
         id, society_id, member_id, fee_amount, payment_mode, payment_status,
         receipt_number, idempotency_key, collected_by, collected_at, collection_date,
         journal_entry_id, remarks, created_by
       ) VALUES (?, ?, ?, ?, 'cash', 'paid', ?, ?, ?, NOW(6), ?, ?, ?, ?)`,
      [
        feeId,
        societyId,
        member.id,
        MEMBERSHIP_FEE_AMOUNT,
        receiptNumber,
        trimmedIdem,
        actor?.id ?? null,
        txnDate,
        journalEntryId,
        orNull(remarks),
        actor?.id ?? null,
      ],
    );
  }

  await writeAudit(tx, actor, {
    action: 'collect',
    module: 'membership_fee',
    recordId: feeId,
    description: `${narration} (Receipt: ${receiptNumber})`,
    oldValue: existingActive ? { payment_status: existingActive.payment_status } : null,
    newValue: {
      member_id: member.id,
      member_number: member.member_number,
      fee_amount: MEMBERSHIP_FEE_AMOUNT,
      payment_mode: MEMBERSHIP_FEE_MODE,
      payment_status: 'paid',
      receipt_number: receiptNumber,
      collection_date: txnDate,
      journal_entry_id: journalEntryId,
    },
    ip,
  });

  return await tx.queryOne(`SELECT * FROM membership_fees WHERE id = ?`, [feeId]);
}

/**
 * Cancels a Pending membership fee (no accounting entry exists).
 */
export async function cancelMembershipFee(tx, actor, { feeId, reason }, ip) {
  const fee = await tx.queryOne(`SELECT * FROM membership_fees WHERE id = ? FOR UPDATE`, [feeId]);
  if (!fee) throw notFound('Membership fee record not found');
  if (fee.payment_status !== 'pending') {
    throw badRequest(`Only pending membership fees can be cancelled (current status: ${fee.payment_status})`);
  }

  await tx.execute(
    `UPDATE membership_fees
        SET payment_status = 'cancelled',
            cancelled_by = ?,
            cancelled_at = NOW(6),
            cancellation_reason = ?
      WHERE id = ?`,
    [actor?.id ?? null, reason.trim(), feeId],
  );

  await writeAudit(tx, actor, {
    action: 'cancel',
    module: 'membership_fee',
    recordId: feeId,
    description: `Cancelled pending membership fee: ${reason.trim()}`,
    oldValue: { payment_status: fee.payment_status },
    newValue: { payment_status: 'cancelled', cancellation_reason: reason.trim() },
    ip,
  });

  return await tx.queryOne(`SELECT * FROM membership_fees WHERE id = ?`, [feeId]);
}

/**
 * Reverses a Paid membership fee using a contra journal entry.
 */
export async function reverseMembershipFee(tx, actor, { feeId, reason, txnDate }, ip) {
  const fee = await tx.queryOne(`SELECT * FROM membership_fees WHERE id = ? FOR UPDATE`, [feeId]);
  if (!fee) throw notFound('Membership fee record not found');
  if (fee.payment_status !== 'paid') {
    throw badRequest(`Only paid membership fees can be reversed (current status: ${fee.payment_status})`);
  }

  const date = txnDate || today();
  const narration = `Reversal of Membership Fee ${fee.receipt_number || fee.id} — ${reason.trim()}`;
  let reversalJournalId = null;
  if (fee.journal_entry_id) {
    reversalJournalId = await reverseJournal(tx, actor?.id ?? null, fee.journal_entry_id, date, narration);
  }

  await tx.execute(
    `UPDATE membership_fees
        SET payment_status = 'reversed',
            reversal_journal_id = ?,
            reversed_by = ?,
            reversed_at = NOW(6),
            reversal_reason = ?
      WHERE id = ?`,
    [reversalJournalId, actor?.id ?? null, reason.trim(), feeId],
  );

  await writeAudit(tx, actor, {
    action: 'reverse',
    module: 'membership_fee',
    recordId: feeId,
    description: narration,
    oldValue: { payment_status: 'paid', receipt_number: fee.receipt_number, journal_entry_id: fee.journal_entry_id },
    newValue: { payment_status: 'reversed', reversal_journal_id: reversalJournalId, reversal_reason: reason.trim() },
    ip,
  });

  return await tx.queryOne(`SELECT * FROM membership_fees WHERE id = ?`, [feeId]);
}
