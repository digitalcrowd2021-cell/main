import { execute, query, queryOne, transaction } from '../db.js';
import { badRequest, forbidden, notFound } from '../lib/http.js';
import { consumeTransferAuthorization, logSecurityEvent, verifyMemberMpin } from '../lib/mpin.js';
import { money, newId, orNull, today } from '../lib/util.js';
import { defaultSocietyId, nextSeriesNumber, postJournal, reverseJournal, writeAudit } from './core.js';
import { dispatchMemberEventNotification } from './notifications.js';
import { checkQrSelection } from './qr-target.js';

export const CURRENT_TERMS_VERSION = '1.0';

export function maskAccountNumber(accountNumber) {
  if (!accountNumber) return '****';
  const s = String(accountNumber);
  if (s.length <= 4) return '*'.repeat(s.length);
  const prefix = s.includes('-') ? `${s.split('-')[0]}-` : '';
  const tail = s.slice(-3);
  return `${prefix}****${tail}`;
}

export async function getEffectiveSettings(dbOrTx, societyId, memberId = null) {
  const qOne = dbOrTx?.queryOne ? dbOrTx.queryOne.bind(dbOrTx) : queryOne;
  const global = await qOne(`SELECT * FROM fund_transfer_settings WHERE society_id = ? LIMIT 1`, [societyId]);
  const base = global || {
    is_enabled: 1,
    min_amount: 1,
    max_amount: 50000,
    daily_limit: 100000,
    monthly_limit: 500000,
    daily_txn_limit: 10,
    monthly_txn_limit: 100,
    charge_type: 'flat',
    charge_value: 0,
    require_mpin: 1,
    beneficiary_cooling_minutes: 0,
    high_risk_threshold: 25000,
    min_balance_lock_enabled: 1,
    min_balance_lock_amount: 500,
  };

  if (!memberId) return base;

  const override = await qOne(`SELECT * FROM member_transfer_limits WHERE member_id = ? LIMIT 1`, [memberId]);
  if (!override) return { ...base, is_member_suspended: false, member_suspension_reason: null };

  return {
    ...base,
    daily_limit: override.daily_limit !== null ? Number(override.daily_limit) : Number(base.daily_limit),
    monthly_limit: override.monthly_limit !== null ? Number(override.monthly_limit) : Number(base.monthly_limit),
    daily_txn_limit: override.daily_txn_limit !== null ? Number(override.daily_txn_limit) : Number(base.daily_txn_limit),
    monthly_txn_limit: override.monthly_txn_limit !== null ? Number(override.monthly_txn_limit) : Number(base.monthly_txn_limit),
    is_member_suspended: !!override.is_suspended,
    member_suspension_reason: override.suspension_reason,
  };
}

export function getAvailableTransferableBalance(accountBalance, settings) {
  const balance = money(Number(accountBalance || 0));
  const lockEnabled = settings?.min_balance_lock_enabled === undefined ? true : Boolean(Number(settings.min_balance_lock_enabled));
  const lockAmount = lockEnabled ? money(Math.max(0, Number(settings?.min_balance_lock_amount ?? 500))) : 0;
  const availableTransferable = Math.max(0, money(balance - lockAmount));
  return {
    balance,
    lockEnabled,
    lockAmount,
    availableTransferable,
  };
}

export function calculateTransferCharge(settings, amount) {
  const amt = money(amount);
  const chargeVal = Number(settings.charge_value || 0);
  let fee = 0;
  if (chargeVal > 0) {
    fee = settings.charge_type === 'percent' ? money((amt * chargeVal) / 100) : money(chargeVal);
  }
  return {
    amount: amt,
    feeAmount: fee,
    totalDebit: money(amt + fee),
  };
}

/**
 * Resolves an eligible recipient by registered mobile number or Unity Credit savings account number.
 * Returns only minimal verified identity (name + masked account number).
 */
export async function findEligibleRecipient({ senderMemberId, queryType, queryValue }) {
  const cleaned = String(queryValue || '').trim();
  if (!cleaned) throw badRequest('Enter a recipient mobile number or account number');

  let row;
  if (queryType === 'mobile') {
    if (!/^[6-9]\d{9}$/.test(cleaned)) {
      throw badRequest('Enter a valid 10-digit mobile number');
    }
    row = await queryOne(
      `SELECT m.id AS member_id, m.full_name, m.status AS member_status, m.deleted_at,
              sa.id AS account_id, sa.account_number, sa.status AS account_status
         FROM members m
         LEFT JOIN savings_accounts sa ON sa.member_id = m.id AND sa.status = 'active'
        WHERE m.mobile = ? AND m.deleted_at IS NULL
        ORDER BY sa.opened_date ASC
        LIMIT 1`,
      [cleaned],
    );
  } else {
    row = await queryOne(
      `SELECT m.id AS member_id, m.full_name, m.status AS member_status, m.deleted_at,
              sa.id AS account_id, sa.account_number, sa.status AS account_status
         FROM savings_accounts sa
         JOIN members m ON m.id = sa.member_id
        WHERE sa.account_number = ? AND m.deleted_at IS NULL
        LIMIT 1`,
      [cleaned],
    );
  }

  if (!row) throw notFound('No eligible Unity Credit member account found');
  if (row.member_id === senderMemberId) {
    throw badRequest('Self-transfer is not permitted. Please select another member.');
  }
  if (row.member_status !== 'active') {
    throw badRequest(`Recipient member account is ${row.member_status} and cannot receive transfers`);
  }
  if (!row.account_id || row.account_status !== 'active') {
    throw badRequest('Recipient does not have an active savings account eligible for transfers');
  }

  return {
    member_id: row.member_id,
    member_name: row.full_name,
    account_id: row.account_id,
    masked_account_number: maskAccountNumber(row.account_number),
  };
}

async function getMemberUsage(dbOrTx, senderMemberId) {
  const qOne = dbOrTx?.queryOne ? dbOrTx.queryOne.bind(dbOrTx) : queryOne;
  const todayStr = today();
  const monthStartStr = `${todayStr.slice(0, 7)}-01`;

  const [dailyRow, monthlyRow] = await Promise.all([
    qOne(
      `SELECT COALESCE(SUM(amount), 0) AS used_amount, COUNT(*) AS txn_count
         FROM fund_transfers
        WHERE sender_member_id = ?
          AND status IN ('SUCCESS', 'PROCESSING')
          AND DATE(created_at) = ?`,
      [senderMemberId, todayStr],
    ),
    qOne(
      `SELECT COALESCE(SUM(amount), 0) AS used_amount, COUNT(*) AS txn_count
         FROM fund_transfers
        WHERE sender_member_id = ?
          AND status IN ('SUCCESS', 'PROCESSING')
          AND DATE(created_at) >= ?`,
      [senderMemberId, monthStartStr],
    ),
  ]);

  return {
    dailyUsed: Number(dailyRow?.used_amount ?? 0),
    dailyCount: Number(dailyRow?.txn_count ?? 0),
    monthlyUsed: Number(monthlyRow?.used_amount ?? 0),
    monthlyCount: Number(monthlyRow?.txn_count ?? 0),
  };
}

export async function validateTransferRules(dbOrTx, { senderMemberId, senderAccount, receiverMember, receiverAccount, amount, settings }) {
  if (!settings.is_enabled) {
    throw forbidden('Internal fund transfers are currently disabled by the society');
  }
  if (settings.is_member_suspended) {
    throw forbidden(settings.member_suspension_reason || 'Your fund transfer access has been suspended');
  }
  if (!senderAccount || senderAccount.status !== 'active') {
    throw badRequest('Your savings account is not active for transfers');
  }
  if (!receiverMember || receiverMember.deleted_at || receiverMember.status !== 'active') {
    throw badRequest('Recipient member account is not active');
  }
  if (!receiverAccount || receiverAccount.status !== 'active') {
    throw badRequest('Recipient savings account is not eligible for internal transfers');
  }
  if (senderMemberId === receiverMember.id || senderAccount.id === receiverAccount.id) {
    throw badRequest('Self-transfer is not allowed');
  }

  const amt = money(amount);
  if (!Number.isFinite(amt) || amt <= 0) {
    throw badRequest('Transfer amount must be greater than zero');
  }
  if (amt < Number(settings.min_amount)) {
    throw badRequest(`Minimum transfer amount is ₹${Number(settings.min_amount).toFixed(2)}`);
  }
  if (amt > Number(settings.max_amount)) {
    throw badRequest(`Maximum single transfer limit is ₹${Number(settings.max_amount).toFixed(2)}`);
  }

  const { feeAmount, totalDebit } = calculateTransferCharge(settings, amt);
  const { balance, lockEnabled, lockAmount, availableTransferable } = getAvailableTransferableBalance(senderAccount.balance, settings);
  const remainingBalance = money(balance - totalDebit);

  if (lockEnabled) {
    if (remainingBalance < lockAmount) {
      throw badRequest(
        `Minimum balance lock of ₹${lockAmount.toFixed(2)} applies. Account balance: ₹${balance.toFixed(2)}, Available to transfer: ₹${availableTransferable.toFixed(2)}, Required debit (including fees): ₹${totalDebit.toFixed(2)}`,
      );
    }
  } else if (balance < totalDebit) {
    throw badRequest(`Insufficient balance. Available: ₹${balance.toFixed(2)}, Required: ₹${totalDebit.toFixed(2)}`);
  }

  const qOne = dbOrTx?.queryOne ? dbOrTx.queryOne.bind(dbOrTx) : queryOne;
  const beneficiary = await qOne(
    `SELECT cooling_until FROM member_beneficiaries
      WHERE member_id = ? AND beneficiary_account_id = ? AND is_active = 1 LIMIT 1`,
    [senderMemberId, receiverAccount.id],
  );
  if (beneficiary?.cooling_until && new Date(beneficiary.cooling_until).getTime() > Date.now()) {
    throw forbidden('This newly added beneficiary is still in the cooling period. Please try again later.');
  }

  const usage = await getMemberUsage(dbOrTx, senderMemberId);
  if (usage.dailyCount + 1 > Number(settings.daily_txn_limit)) {
    throw badRequest(`Daily transaction count limit (${settings.daily_txn_limit}) reached`);
  }
  if (usage.monthlyCount + 1 > Number(settings.monthly_txn_limit)) {
    throw badRequest(`Monthly transaction count limit (${settings.monthly_txn_limit}) reached`);
  }
  if (usage.dailyUsed + amt > Number(settings.daily_limit)) {
    throw badRequest(`Daily transfer limit of ₹${Number(settings.daily_limit).toFixed(2)} exceeded`);
  }
  if (usage.monthlyUsed + amt > Number(settings.monthly_limit)) {
    throw badRequest(`Monthly transfer limit of ₹${Number(settings.monthly_limit).toFixed(2)} exceeded`);
  }

  return { amount: amt, feeAmount, totalDebit, usage };
}

export async function previewFundTransfer({ senderMemberId, receiverMemberId, receiverAccountId, amount, qr }) {
  const senderAccount = await queryOne(
    `SELECT * FROM savings_accounts WHERE member_id = ? AND status = 'active' ORDER BY opened_date ASC LIMIT 1`,
    [senderMemberId],
  );
  if (!senderAccount) throw notFound('You do not have an active savings account');

  const senderMember = await queryOne(`SELECT society_id, status FROM members WHERE id = ?`, [senderMemberId]);
  const receiverMember = await queryOne(`SELECT id, full_name, status, deleted_at FROM members WHERE id = ? AND society_id = ?`, [receiverMemberId, senderMember.society_id]);
  const receiverAccount = await queryOne(`SELECT * FROM savings_accounts WHERE id = ? AND member_id = ?`, [
    receiverAccountId,
    receiverMemberId,
  ]);
  if (!receiverAccount) throw notFound('Recipient account not found');

  const settings = await getEffectiveSettings(null, senderMember.society_id, senderMemberId);
  if (qr) await checkQrSelection({ settings, societyId: senderMember.society_id, senderMemberId }, qr, receiverMemberId, receiverAccountId);
  const { feeAmount, totalDebit } = await validateTransferRules(null, {
    senderMemberId,
    senderAccount,
    receiverMember,
    receiverAccount,
    amount,
    settings,
  });
  const lockInfo = getAvailableTransferableBalance(senderAccount.balance, settings);

  return {
    sender_account_id: senderAccount.id,
    sender_masked_account: maskAccountNumber(senderAccount.account_number),
    available_balance: Number(senderAccount.balance),
    min_balance_lock_enabled: lockInfo.lockEnabled,
    min_balance_lock_amount: lockInfo.lockAmount,
    available_transferable_balance: lockInfo.availableTransferable,
    remaining_balance: money(lockInfo.balance - totalDebit),
    receiver_member_id: receiverMember.id,
    receiver_name: receiverMember.full_name,
    receiver_account_id: receiverAccount.id,
    receiver_masked_account: maskAccountNumber(receiverAccount.account_number),
    amount: money(amount),
    fee_amount: feeAmount,
    total_debit: totalDebit,
    require_mpin: !!qr || !!settings.require_mpin,
  };
}

/**
 * Atomic, idempotent, row-locked Member-to-Member Internal Fund Transfer Engine.
 */
export async function executeFundTransfer({
  senderMemberId,
  receiverMemberId,
  receiverAccountId,
  amount,
  mpin,
  authorizationToken,
  idempotencyKey,
  description,
  transferSource = 'mobile',
  qr = null,
  ip,
}) {
  const idem = String(idempotencyKey || '').trim();
  if (!idem) throw badRequest('Idempotency key is required');

  const isQr = transferSource === 'qr';
  if (isQr && (!qr || !authorizationToken)) throw forbidden('Scan the QR code and verify your MPIN first');
  function replay(existing) {
    if (existing.status !== 'SUCCESS' || existing.receiver_member_id !== receiverMemberId ||
        existing.receiver_account_id !== receiverAccountId || Number(existing.amount) !== money(amount) ||
        existing.transfer_source !== transferSource || existing.qr_token_id !== (qr?.id ?? null)) {
      throw badRequest('This transaction key has already been used');
    }
    return existing;
  }
  const replaySql = 'SELECT * FROM fund_transfers WHERE sender_member_id = ? AND idempotency_key = ? LIMIT 1';
  const existing = await queryOne(replaySql, [senderMemberId, idem]);
  if (existing) return { transfer: replay(existing), idempotent: true };

  const senderAcctInitial = await queryOne(
    `SELECT id, member_id, account_number, status FROM savings_accounts WHERE member_id = ? AND status = 'active' ORDER BY opened_date ASC LIMIT 1`,
    [senderMemberId],
  );
  if (!senderAcctInitial) throw notFound('Sender active savings account not found');

  const senderMemberInitial = await queryOne(`SELECT id, society_id, full_name, status FROM members WHERE id = ?`, [senderMemberId]);
  const settingsPre = await getEffectiveSettings(null, senderMemberInitial.society_id, senderMemberId);

  if (settingsPre.require_mpin && !authorizationToken) {
    await verifyMemberMpin(senderMemberId, mpin, ip);
  }

  let committed = null;
  let postCommitNotifications = null;

  try {
    committed = await transaction(async (tx) => {
      // Lock sender and receiver savings accounts in deterministic ID order to avoid deadlocks
      const accountIds = [senderAcctInitial.id, receiverAccountId].sort();
      const lockedAccounts = await tx.query(
        `SELECT * FROM savings_accounts WHERE id IN (?, ?) FOR UPDATE`,
        accountIds,
      );
      const senderAccount = lockedAccounts.find((a) => a.id === senderAcctInitial.id);
      const receiverAccount = lockedAccounts.find((a) => a.id === receiverAccountId && a.member_id === receiverMemberId);

      if (!senderAccount) throw notFound('Sender savings account not found');
      if (!receiverAccount) throw notFound('Recipient savings account not found');

      const senderMember = await tx.queryOne(`SELECT * FROM members WHERE id = ? FOR UPDATE`, [senderMemberId]);
      const receiverMember = await tx.queryOne(`SELECT * FROM members WHERE id = ? FOR UPDATE`, [receiverMemberId]);
      if (senderMember?.status !== 'active' || senderMember.deleted_at || senderAccount.member_id !== senderMember.id ||
          senderMember.society_id !== receiverMember?.society_id) {
        throw forbidden('Transfer not permitted for these members');
      }
      // A concurrent retry may have committed while we waited for the account locks.
      const retry = await tx.queryOne(replaySql + ' FOR UPDATE', [senderMemberId, idem]);
      if (retry) return replay(retry);

      const mpinRow = await tx.queryOne(`SELECT is_transfer_suspended, suspension_reason FROM member_mpin WHERE member_id = ?`, [senderMemberId]);
      if (mpinRow?.is_transfer_suspended) {
        throw forbidden(mpinRow.suspension_reason || 'Fund transfer access is suspended');
      }

      const societyId = senderMember.society_id || (await defaultSocietyId(tx));
      const settings = await getEffectiveSettings(tx, societyId, senderMemberId);
      if (isQr) {
        const accepted = await tx.queryOne(
          "SELECT id FROM member_consents WHERE member_id = ? AND consent_type = 'internal_fund_transfer_terms' AND version = ?",
          [senderMemberId, CURRENT_TERMS_VERSION],
        );
        if (!accepted) throw forbidden('Please accept the Fund Transfer Terms before paying');
        await checkQrSelection({ settings, societyId, senderMemberId, tx }, qr, receiverMemberId, receiverAccountId);
      }

      let authId = null;
      if ((isQr || settings.require_mpin) && authorizationToken) {
        authId = await consumeTransferAuthorization(tx, {
          rawToken: authorizationToken,
          senderMemberId,
          senderAccountId: senderAccount.id,
          receiverMemberId,
          receiverAccountId: receiverAccount.id,
          amount,
        });
      }

      const { amount: amt, feeAmount, totalDebit } = await validateTransferRules(tx, {
        senderMemberId,
        senderAccount,
        receiverMember,
        receiverAccount,
        amount,
        settings,
      });

      const referenceNumber = await nextSeriesNumber(tx, societyId, 'fund_transfer');
      const transferId = newId();
      const txnDate = today();
      const narrationText = description?.trim()
        ? `${description.trim()} (${referenceNumber})`
        : `Internal Transfer ${referenceNumber}: ${senderMember.full_name} → ${receiverMember.full_name}`;

      const safeSource = ['mobile', 'account', 'qr'].includes(transferSource) ? transferSource : 'mobile';
      await tx.execute(
        `INSERT INTO fund_transfers (
           id, society_id, reference_number, idempotency_key,
           sender_member_id, sender_account_id, receiver_member_id, receiver_account_id,
           amount, fee_amount, total_debit, status, description, authorization_id,
           transfer_source, qr_token_id, ip_address
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PROCESSING', ?, ?, ?, ?, ?)`,
        [
          transferId,
          societyId,
          referenceNumber,
          idem,
          senderMember.id,
          senderAccount.id,
          receiverMember.id,
          receiverAccount.id,
          amt,
          feeAmount,
          totalDebit,
          narrationText,
          authId,
          safeSource,
          qr?.id ?? null,
          ip,
        ],
      );

      // Update balances atomically
      const senderNewBalance = money(Number(senderAccount.balance) - totalDebit);
      const receiverNewBalance = money(Number(receiverAccount.balance) + amt);

      await tx.execute(`UPDATE savings_accounts SET balance = ? WHERE id = ?`, [senderNewBalance, senderAccount.id]);
      await tx.execute(`UPDATE savings_accounts SET balance = ? WHERE id = ?`, [receiverNewBalance, receiverAccount.id]);

      // Post balanced double-entry accounting journal
      const journalLines = [
        {
          code: '2000',
          debit: totalDebit,
          credit: 0,
          member_id: senderMember.id,
          narration: `Transfer Out ${referenceNumber} to ${receiverMember.full_name}`,
        },
        {
          code: '2000',
          debit: 0,
          credit: amt,
          member_id: receiverMember.id,
          narration: `Transfer In ${referenceNumber} from ${senderMember.full_name}`,
        },
      ];
      if (feeAmount > 0) {
        journalLines.push({
          code: '4100',
          debit: 0,
          credit: feeAmount,
          member_id: senderMember.id,
          narration: `Fund Transfer Fee (${referenceNumber})`,
        });
      }

      const journalEntryId = await postJournal(tx, null, {
        societyId,
        entryDate: txnDate,
        narration: narrationText,
        module: 'fund_transfer',
        referenceId: referenceNumber,
        lines: journalLines,
      });

      // Create immutable savings_transactions records for sender and receiver
      const senderTxnId = newId();
      const senderTxnNumber = await nextSeriesNumber(tx, societyId, 'savings_txn');
      const senderReceipt = await nextSeriesNumber(tx, societyId, 'receipt');
      await tx.execute(
        `INSERT INTO savings_transactions (
           id, society_id, savings_account_id, member_id, txn_number, receipt_number,
           txn_type, amount, balance_after, payment_mode, counterparty_account_id,
           txn_date, narration, journal_entry_id, created_by
         ) VALUES (?, ?, ?, ?, ?, ?, 'transfer_out', ?, ?, 'transfer', ?, ?, ?, ?, NULL)`,
        [
          senderTxnId,
          societyId,
          senderAccount.id,
          senderMember.id,
          senderTxnNumber,
          senderReceipt,
          totalDebit,
          senderNewBalance,
          receiverAccount.id,
          txnDate,
          `Transfer to ${receiverMember.full_name} (${maskAccountNumber(receiverAccount.account_number)}) · ${referenceNumber}`,
          journalEntryId,
        ],
      );

      const receiverTxnId = newId();
      const receiverTxnNumber = await nextSeriesNumber(tx, societyId, 'savings_txn');
      const receiverReceipt = await nextSeriesNumber(tx, societyId, 'receipt');
      await tx.execute(
        `INSERT INTO savings_transactions (
           id, society_id, savings_account_id, member_id, txn_number, receipt_number,
           txn_type, amount, balance_after, payment_mode, counterparty_account_id,
           txn_date, narration, journal_entry_id, created_by
         ) VALUES (?, ?, ?, ?, ?, ?, 'transfer_in', ?, ?, 'transfer', ?, ?, ?, ?, NULL)`,
        [
          receiverTxnId,
          societyId,
          receiverAccount.id,
          receiverMember.id,
          receiverTxnNumber,
          receiverReceipt,
          amt,
          receiverNewBalance,
          senderAccount.id,
          txnDate,
          `Transfer from ${senderMember.full_name} (${maskAccountNumber(senderAccount.account_number)}) · ${referenceNumber}`,
          journalEntryId,
        ],
      );

      await tx.execute(
        `UPDATE fund_transfers
            SET status = 'SUCCESS',
                sender_txn_id = ?,
                receiver_txn_id = ?,
                journal_entry_id = ?
          WHERE id = ?`,
        [senderTxnId, receiverTxnId, journalEntryId, transferId],
      );

      await writeAudit(tx, { id: null, full_name: senderMember.full_name }, {
        action: 'create',
        module: 'fund_transfer',
        recordId: transferId,
        description: `Member transfer ${referenceNumber}: ₹${amt} from ${senderMember.member_number} to ${receiverMember.member_number}`,
        newValue: {
          reference_number: referenceNumber,
          amount: amt,
          fee_amount: feeAmount,
          total_debit: totalDebit,
          journal_entry_id: journalEntryId,
        },
        ip,
      });

      const isHighRisk = amt >= Number(settings.high_risk_threshold || 25000);
      if (isHighRisk) {
        await logSecurityEvent(tx, {
          memberId: senderMember.id,
          eventType: 'high_value_transfer',
          severity: 'warning',
          description: `High-value transfer ${referenceNumber} of ₹${amt.toFixed(2)} to ${receiverMember.member_number}`,
          metadata: { transfer_id: transferId, amount: amt },
          ip,
        });
      }

      postCommitNotifications = {
        transferId,
        referenceNumber,
        amount: amt,
        totalDebit,
        senderMemberId: senderMember.id,
        senderName: senderMember.full_name,
        senderMaskedAcct: maskAccountNumber(senderAccount.account_number),
        senderNewBalance,
        receiverMemberId: receiverMember.id,
        receiverName: receiverMember.full_name,
        receiverMaskedAcct: maskAccountNumber(receiverAccount.account_number),
      };

      return await tx.queryOne(`SELECT * FROM fund_transfers WHERE id = ?`, [transferId]);
    });
  } catch (err) {
    // Log failed transfer attempt without blocking error propagation
    await logSecurityEvent(null, {
      memberId: senderMemberId,
      eventType: 'transfer_failed',
      severity: 'info',
      description: `Transfer failed: ${err.message}`,
      metadata: { receiver_member_id: receiverMemberId, amount },
      ip,
    });
    throw err;
  }

  // Post-commit notifications: failure here must NEVER reverse the committed transfer
  if (postCommitNotifications) {
    const n = postCommitNotifications;
    void dispatchMemberEventNotification({
      memberId: n.senderMemberId,
      transferId: n.transferId,
      eventType: isQr ? 'qr_transfer_sent' : 'transfer_sent',
      title: isQr ? `QR Transfer Successful (${n.referenceNumber})` : `Money Sent Successfully (${n.referenceNumber})`,
      message: `₹${n.amount.toFixed(2)} ${isQr ? 'paid via QR' : 'sent'} to ${n.receiverName} (${n.receiverMaskedAcct}). Ref: ${n.referenceNumber}. Balance: ₹${n.senderNewBalance.toFixed(2)}.`,
      idempotencyBase: `debit:${n.transferId}`,
      deepLink: '/member/fund-transfer',
    });
    void dispatchMemberEventNotification({
      memberId: n.receiverMemberId,
      transferId: n.transferId,
      eventType: 'transfer_received',
      title: `Money Received Successfully (${n.referenceNumber})`,
      message: `₹${n.amount.toFixed(2)} received from ${n.senderName} (${n.senderMaskedAcct}). Ref: ${n.referenceNumber}.`,
      idempotencyBase: `credit:${n.transferId}`,
      deepLink: '/member/fund-transfer',
    });
  }

  return { transfer: committed, idempotent: !postCommitNotifications };
}

/**
 * Reverses a SUCCESS or UNDER_REVIEW fund transfer with balanced compensating accounting entries.
 */
export async function reverseFundTransfer(tx, adminUser, { transferId, reason, disputeId = null, ip = null, date = today() }) {
  const trimmedReason = String(reason || '').trim();
  if (trimmedReason.length < 3) throw badRequest('A reversal reason of at least 3 characters is required');

  const ft = await tx.queryOne('SELECT * FROM fund_transfers WHERE id = ? AND society_id = ? FOR UPDATE',
    [transferId, adminUser.society_id]);
  if (!ft) throw notFound('Fund transfer not found');
  if (ft.status === 'REVERSED') throw badRequest(`Transfer ${ft.reference_number} is already reversed`);
  if (ft.status !== 'SUCCESS' && ft.status !== 'UNDER_REVIEW') {
    throw badRequest(`Only SUCCESS or UNDER_REVIEW transfers can be reversed (current: ${ft.status})`);
  }

  const settings = await getEffectiveSettings(tx, ft.society_id);
  const dispute = disputeId && await tx.queryOne(
    "SELECT * FROM transfer_disputes WHERE id = ? AND transfer_id = ? AND status IN ('open', 'investigating') FOR UPDATE",
    [disputeId, ft.id],
  );
  if (disputeId && !dispute) throw badRequest('No active dispute for this transfer');
  if (Number(ft.amount) >= Number(settings.high_risk_threshold || 25000) &&
      (!dispute?.first_approved_by || dispute.first_approved_by === adminUser.id ||
       dispute.second_approved_by !== adminUser.id)) {
    throw forbidden('Use the Fund Transfers dual approval process for high-risk reversals.');
  }
  const accountIds = [ft.sender_account_id, ft.receiver_account_id].sort();
  const lockedAccounts = await tx.query(
    `SELECT a.* FROM savings_accounts a JOIN members m ON m.id = a.member_id
      WHERE a.id IN (?, ?) AND m.society_id = ? ORDER BY a.id FOR UPDATE`,
    [...accountIds, ft.society_id],
  );
  const senderAccount = lockedAccounts.find((a) => a.id === ft.sender_account_id);
  const receiverAccount = lockedAccounts.find((a) => a.id === ft.receiver_account_id);

  if (!senderAccount || !receiverAccount || senderAccount.id === receiverAccount.id ||
      senderAccount.member_id !== ft.sender_member_id || receiverAccount.member_id !== ft.receiver_member_id) {
    throw notFound('Transfer accounts not found');
  }
  if (Number(receiverAccount.balance) < Number(ft.amount)) {
    throw badRequest('Recipient account has insufficient balance for automatic reversal');
  }

  const narration = `Reversal of Fund Transfer ${ft.reference_number} — ${trimmedReason}`;
  const source = await tx.queryOne(
    `SELECT je.id FROM journal_entries je
       JOIN savings_transactions s ON s.journal_entry_id = je.id AND s.society_id = je.society_id
       JOIN savings_transactions r ON r.journal_entry_id = je.id AND r.society_id = je.society_id
      WHERE je.id = ? AND je.society_id = ? AND je.module = 'fund_transfer'
        AND je.amount = s.amount AND s.member_id = ? AND r.member_id = ?
        AND s.id = ? AND s.savings_account_id = ? AND s.txn_type = 'transfer_out' AND s.amount = ?
        AND r.id = ? AND r.savings_account_id = ? AND r.txn_type = 'transfer_in' AND r.amount = ?
        AND s.is_reversed = 0 AND r.is_reversed = 0 FOR UPDATE`,
    [ft.journal_entry_id, ft.society_id, ft.sender_member_id, ft.receiver_member_id,
      ft.sender_txn_id, senderAccount.id, ft.total_debit,
      ft.receiver_txn_id, receiverAccount.id, ft.amount],
  );
  if (!source || money(Number(ft.amount) + Number(ft.fee_amount)) !== money(ft.total_debit)) {
    throw badRequest('Original transfer postings do not reconcile. Review before reversal.');
  }
  const reversalJournalId = await reverseJournal(tx, adminUser, source.id, date, narration);

  const senderNewBalance = money(Number(senderAccount.balance) + Number(ft.total_debit));
  const receiverNewBalance = money(Number(receiverAccount.balance) - Number(ft.amount));

  await tx.execute(`UPDATE savings_accounts SET balance = ? WHERE id = ?`, [senderNewBalance, senderAccount.id]);
  await tx.execute(`UPDATE savings_accounts SET balance = ? WHERE id = ?`, [receiverNewBalance, receiverAccount.id]);

  // Compensating savings_transactions
  const sTxnNum = await nextSeriesNumber(tx, ft.society_id, 'savings_txn');
  const sRcpt = await nextSeriesNumber(tx, ft.society_id, 'receipt');
  await tx.execute(
    `INSERT INTO savings_transactions (
       id, society_id, savings_account_id, member_id, txn_number, receipt_number,
       txn_type, amount, balance_after, payment_mode, counterparty_account_id,
       txn_date, narration, journal_entry_id, reversal_of, created_by
     ) VALUES (?, ?, ?, ?, ?, ?, 'transfer_in', ?, ?, 'transfer', ?, ?, ?, ?, ?, ?)`,
    [
      newId(),
      ft.society_id,
      senderAccount.id,
      ft.sender_member_id,
      sTxnNum,
      sRcpt,
      ft.total_debit,
      senderNewBalance,
      receiverAccount.id,
      date,
      narration,
      reversalJournalId,
      ft.sender_txn_id,
      adminUser.id,
    ],
  );

  const rTxnNum = await nextSeriesNumber(tx, ft.society_id, 'savings_txn');
  const rRcpt = await nextSeriesNumber(tx, ft.society_id, 'receipt');
  await tx.execute(
    `INSERT INTO savings_transactions (
       id, society_id, savings_account_id, member_id, txn_number, receipt_number,
       txn_type, amount, balance_after, payment_mode, counterparty_account_id,
       txn_date, narration, journal_entry_id, reversal_of, created_by
     ) VALUES (?, ?, ?, ?, ?, ?, 'transfer_out', ?, ?, 'transfer', ?, ?, ?, ?, ?, ?)`,
    [
      newId(),
      ft.society_id,
      receiverAccount.id,
      ft.receiver_member_id,
      rTxnNum,
      rRcpt,
      ft.amount,
      receiverNewBalance,
      senderAccount.id,
      date,
      narration,
      reversalJournalId,
      ft.receiver_txn_id,
      adminUser.id,
    ],
  );

  await tx.execute(
    `UPDATE fund_transfers
        SET status = 'REVERSED',
            reversal_journal_id = ?,
            reversed_by = ?,
            reversed_at = NOW(6),
            reversal_reason = ?
      WHERE id = ?`,
    [reversalJournalId, adminUser.id, trimmedReason, ft.id],
  );

  if (disputeId) {
    await tx.execute(
      `UPDATE transfer_disputes
          SET status = 'reversed',
              resolution_notes = ?,
              resolved_by = ?,
              resolved_at = NOW(6)
        WHERE id = ?`,
      [trimmedReason, adminUser.id, disputeId],
    );
  }

  await writeAudit(tx, adminUser, {
    action: 'reverse',
    module: 'fund_transfer',
    recordId: ft.id,
    description: narration,
    oldValue: { status: ft.status, journal_entry_id: ft.journal_entry_id },
    newValue: { status: 'REVERSED', reversal_journal_id: reversalJournalId, reason: trimmedReason },
    ip,
  });

  await logSecurityEvent(tx, {
    memberId: ft.sender_member_id,
    eventType: 'transfer_reversed',
    severity: 'warning',
    description: narration,
    metadata: { transfer_id: ft.id, reversal_journal_id: reversalJournalId },
    ip,
  });

  const reversedRow = await tx.queryOne(`SELECT * FROM fund_transfers WHERE id = ?`, [ft.id]);
  tx.onCommit(() => {
    void dispatchMemberEventNotification({
      memberId: ft.sender_member_id,
      transferId: ft.id,
      eventType: 'transfer_reversed',
      title: `Transfer Reversed (${ft.reference_number})`,
      message: `₹${Number(ft.total_debit).toFixed(2)} has been credited back to your account for reversed transfer ${ft.reference_number}.`,
      idempotencyBase: `rev_s:${ft.id}`,
    });
    void dispatchMemberEventNotification({
      memberId: ft.receiver_member_id,
      transferId: ft.id,
      eventType: 'transfer_reversed',
      title: `Transfer Reversed (${ft.reference_number})`,
      message: `Transfer ${ft.reference_number} of ₹${Number(ft.amount).toFixed(2)} was reversed by society administration.`,
      idempotencyBase: `rev_r:${ft.id}`,
    });
  });

  return reversedRow;
}
