import { badRequest, notFound } from '../lib/http.js';
import { money, newId, orNull, today } from '../lib/util.js';
import { defaultSocietyId, nextSeriesNumber, postJournal, reverseJournal, writeAudit } from './core.js';
import { dispatchMemberEventNotification } from './notifications.js';

export const MEMBERSHIP_FEE_AMOUNT = 100;
export const ALLOWED_PAYMENT_MODES = new Set(['cash', 'upi', 'bank']);

export function normalizePaymentMode(raw) {
  if (raw === undefined || raw === null || raw === '') return 'cash';
  const v = String(raw).trim().toLowerCase();
  if (v === 'bank_transfer' || v === 'bank transfer') return 'bank';
  return v;
}

export function formatPaymentModeLabel(mode) {
  if (mode === 'upi') return 'UPI';
  if (mode === 'bank') return 'Bank Transfer';
  return 'Cash';
}

/**
 * Resolves the Debit account (Cash for cash, Bank for upi/bank) and
 * Credit account (Membership Fee income head) for a society.
 * Never creates duplicate account heads.
 */
export async function resolveMembershipFeeAccounts(tx, societyId, paymentMode = 'cash') {
  const mode = normalizePaymentMode(paymentMode);
  let debitHead;

  if (mode === 'cash') {
    debitHead = await tx.queryOne(
      `SELECT id, code, name FROM account_heads
        WHERE society_id = ? AND is_cash = 1 AND is_active = 1
        ORDER BY code ASC LIMIT 1`,
      [societyId],
    );
    if (!debitHead) {
      debitHead = await tx.queryOne(
        `SELECT id, code, name FROM account_heads WHERE society_id = ? AND code = '1000' LIMIT 1`,
        [societyId],
      );
    }
    if (!debitHead) {
      throw badRequest('Cash Account (1000) is not configured in the chart of accounts');
    }
  } else {
    debitHead = await tx.queryOne(
      `SELECT id, code, name FROM account_heads
        WHERE society_id = ? AND is_bank = 1 AND is_active = 1
        ORDER BY code ASC LIMIT 1`,
      [societyId],
    );
    if (!debitHead) {
      debitHead = await tx.queryOne(
        `SELECT id, code, name FROM account_heads WHERE society_id = ? AND code = '1010' LIMIT 1`,
        [societyId],
      );
    }
    if (!debitHead) {
      throw badRequest('Bank Account (1010) is not configured in the chart of accounts');
    }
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

  return { debitHead, feeHead };
}

/**
 * Creates a Pending ₹100 membership fee record when a new member is registered.
 * Does not post any accounting entry until payment is confirmed.
 */
export async function createPendingMembershipFee(
  tx,
  actor,
  { societyId, memberId, paymentMode, paymentReference, collectionDate, remarks },
  ip,
) {
  const resolvedSocietyId = societyId || (await defaultSocietyId(tx));
  const mode = normalizePaymentMode(paymentMode);
  const validMode = ALLOWED_PAYMENT_MODES.has(mode) ? mode : 'cash';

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
       id, society_id, member_id, fee_amount, payment_mode, payment_status,
       payment_reference, collection_date, remarks, created_by
     ) VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?)`,
    [
      id,
      resolvedSocietyId,
      memberId,
      MEMBERSHIP_FEE_AMOUNT,
      validMode,
      orNull(paymentReference),
      orNull(collectionDate),
      orNull(remarks),
      actor?.id ?? null,
    ],
  );

  await writeAudit(tx, actor, {
    action: 'create',
    module: 'membership_fee',
    recordId: id,
    description: `Created pending ₹100 (${formatPaymentModeLabel(validMode)}) membership fee for member ${memberId}`,
    newValue: {
      member_id: memberId,
      fee_amount: MEMBERSHIP_FEE_AMOUNT,
      payment_mode: validMode,
      payment_status: 'pending',
    },
    ip,
  });

  return {
    id,
    society_id: resolvedSocietyId,
    member_id: memberId,
    fee_amount: MEMBERSHIP_FEE_AMOUNT,
    payment_mode: validMode,
    payment_status: 'pending',
  };
}

/**
 * Confirms ₹100 membership fee receipt (Cash, UPI, or Bank Transfer),
 * generates a unique receipt number, and atomically posts:
 *   Debit: Cash Account / Bank Account – ₹100
 *   Credit: Membership Fee – ₹100
 */
export async function collectMembershipFee(
  tx,
  actor,
  { memberId, amount, paymentMode, paymentReference, collectionDate, idempotencyKey, remarks },
  ip,
) {
  if (amount !== undefined && money(amount) !== MEMBERSHIP_FEE_AMOUNT) {
    throw badRequest(`Membership fee must be exactly ₹${MEMBERSHIP_FEE_AMOUNT}`);
  }

  const mode = normalizePaymentMode(paymentMode);
  if (!ALLOWED_PAYMENT_MODES.has(mode)) {
    throw badRequest('Payment mode must be Cash, UPI, or Bank Transfer');
  }

  const trimmedRef = paymentReference ? String(paymentReference).trim() : null;
  if ((mode === 'upi' || mode === 'bank') && !trimmedRef) {
    throw badRequest(`Transaction reference is required for ${formatPaymentModeLabel(mode)} payments`);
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

  if (trimmedRef) {
    const dupRef = await tx.queryOne(
      `SELECT id FROM membership_fees
        WHERE society_id = ? AND payment_reference = ? AND id != COALESCE(?, '')
        LIMIT 1`,
      [societyId, trimmedRef, existingActive?.id ?? null],
    );
    if (dupRef) {
      throw badRequest(`Transaction reference "${trimmedRef}" is already used by another membership fee`);
    }
  }

  const txnDate = collectionDate || today();
  const receiptNumber = await nextSeriesNumber(tx, societyId, 'receipt');
  const { debitHead, feeHead } = await resolveMembershipFeeAccounts(tx, societyId, mode);

  const modeLabel = formatPaymentModeLabel(mode);
  const narration = `Membership Fee Received (${modeLabel}) – ${member.full_name} – ${member.member_number}${trimmedRef ? ` [Ref: ${trimmedRef}]` : ''}`;
  const journalEntryId = await postJournal(tx, actor?.id ?? null, {
    societyId,
    entryDate: txnDate,
    narration,
    module: 'membership_fee',
    referenceId: receiptNumber,
    lines: [
      {
        code: debitHead.code,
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
              payment_mode = ?,
              payment_status = 'paid',
              receipt_number = ?,
              payment_reference = ?,
              idempotency_key = COALESCE(?, idempotency_key),
              collected_by = ?,
              collected_at = NOW(6),
              collection_date = ?,
              journal_entry_id = ?,
              remarks = COALESCE(?, remarks)
        WHERE id = ?`,
      [
        MEMBERSHIP_FEE_AMOUNT,
        mode,
        receiptNumber,
        trimmedRef,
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
         receipt_number, payment_reference, idempotency_key, collected_by, collected_at, collection_date,
         journal_entry_id, remarks, created_by
       ) VALUES (?, ?, ?, ?, ?, 'paid', ?, ?, ?, ?, NOW(6), ?, ?, ?, ?)`,
      [
        feeId,
        societyId,
        member.id,
        MEMBERSHIP_FEE_AMOUNT,
        mode,
        receiptNumber,
        trimmedRef,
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
      payment_mode: mode,
      payment_reference: trimmedRef,
      payment_status: 'paid',
      receipt_number: receiptNumber,
      collection_date: txnDate,
      journal_entry_id: journalEntryId,
    },
    ip,
  });

  setImmediate(() => {
    void dispatchMemberEventNotification({
      memberId: member.id,
      eventType: 'membership_fee_paid',
      title: 'Membership Fee Payment Successful',
      message: `Membership fee of ₹${Number(MEMBERSHIP_FEE_AMOUNT).toFixed(2)} received. Receipt: ${receiptNumber}.`,
      idempotencyBase: `mfee:${feeId}`,
      deepLink: '/member/profile',
    });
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

  setImmediate(() => {
    void dispatchMemberEventNotification({
      memberId: member.id,
      eventType: 'membership_fee_paid',
      title: 'Membership Fee Payment Successful',
      message: `Membership fee of ₹${Number(MEMBERSHIP_FEE_AMOUNT).toFixed(2)} received. Receipt: ${receiptNumber}.`,
      idempotencyBase: `mfee:${feeId}`,
      deepLink: '/member/profile',
    });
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

  setImmediate(() => {
    void dispatchMemberEventNotification({
      memberId: member.id,
      eventType: 'membership_fee_paid',
      title: 'Membership Fee Payment Successful',
      message: `Membership fee of ₹${Number(MEMBERSHIP_FEE_AMOUNT).toFixed(2)} received. Receipt: ${receiptNumber}.`,
      idempotencyBase: `mfee:${feeId}`,
      deepLink: '/member/profile',
    });
  });

  return await tx.queryOne(`SELECT * FROM membership_fees WHERE id = ?`, [feeId]);
}
