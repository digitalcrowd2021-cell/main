import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { execute, query, queryOne, transaction } from '../db.js';
import { verifyPassword } from '../lib/auth.js';
import { badRequest, forbidden, notFound, parse, unauthorized, wrap } from '../lib/http.js';
import { requireMemberAuth } from '../lib/member-auth.js';
import {
  hashMpin,
  issueTransferAuthorization,
  logSecurityEvent,
  validateMpinFormat,
  verifyMemberMpin,
  verifyMpinHash,
} from '../lib/mpin.js';
import { clientIp, newId } from '../lib/util.js';
import {
  executeFundTransfer,
  findEligibleRecipient,
  getAvailableTransferableBalance,
  getEffectiveSettings,
  maskAccountNumber,
  previewFundTransfer,
} from '../services/fund-transfers.js';
import { dispatchMemberEventNotification } from '../services/notifications.js';
import {
  getMemberQrCodes,
  regenerateMemberQrCode,
  resolveUnityQrPayload,
  revokeMemberQrCode,
} from '../services/qr-transfers.js';

const router = Router();
router.use(requireMemberAuth);

const mpinLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many MPIN requests. Please try again later.' },
});

const transferLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many transfer requests. Please wait a moment.' },
});

const pinSchema = z.string().regex(/^\d{6}$/, 'MPIN must be exactly 6 digits');

/* -------------------------------------------------------------------- MPIN */

router.get(
  '/mpin/status',
  wrap(async (req, res) => {
    const [row, acct, settings] = await Promise.all([
      queryOne(
        `SELECT id, failed_attempts, locked_until, is_transfer_suspended, suspension_reason, last_verified_at, updated_at
           FROM member_mpin WHERE member_id = ? LIMIT 1`,
        [req.member.id],
      ),
      queryOne(
        `SELECT balance FROM savings_accounts WHERE member_id = ? AND status = 'active' ORDER BY opened_date ASC LIMIT 1`,
        [req.member.id],
      ),
      getEffectiveSettings(null, req.member.society_id, req.member.id),
    ]);
    const isLocked = !!(row?.locked_until && new Date(row.locked_until).getTime() > Date.now());
    const lockInfo = getAvailableTransferableBalance(acct?.balance ?? 0, settings);
    res.json({
      is_set: !!row,
      is_locked: isLocked,
      locked_until: isLocked ? row.locked_until : null,
      failed_attempts: Number(row?.failed_attempts ?? 0),
      is_transfer_suspended: !!row?.is_transfer_suspended,
      suspension_reason: row?.suspension_reason ?? null,
      account_balance: lockInfo.balance,
      min_balance_lock_enabled: lockInfo.lockEnabled,
      min_balance_lock_amount: lockInfo.lockAmount,
      available_transferable_balance: lockInfo.availableTransferable,
      charge_type: settings.charge_type,
      charge_value: Number(settings.charge_value || 0),
    });
  }),
);

router.post(
  '/mpin/setup',
  mpinLimiter,
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        mpin: pinSchema,
        portal_password: z.string().min(1, 'Portal password is required to verify identity'),
      }),
      req.body,
    );

    const existing = await queryOne(`SELECT id FROM member_mpin WHERE member_id = ? LIMIT 1`, [req.member.id]);
    if (existing) throw badRequest('MPIN is already configured. Use Change MPIN or Reset MPIN instead.');

    const memberRow = await queryOne(`SELECT password_hash FROM members WHERE id = ?`, [req.member.id]);
    if (!memberRow?.password_hash || !(await verifyPassword(data.portal_password, memberRow.password_hash))) {
      throw unauthorized('Incorrect portal password');
    }

    const hash = await hashMpin(data.mpin);
    await execute(
      `INSERT INTO member_mpin (id, member_id, mpin_hash) VALUES (?, ?, ?)`,
      [newId(), req.member.id, hash],
    );

    await logSecurityEvent(null, {
      memberId: req.member.id,
      eventType: 'mpin_setup',
      severity: 'info',
      description: 'Member configured initial 6-digit MPIN',
      ip: clientIp(req),
    });

    res.json({ ok: true, message: '6-digit MPIN created successfully' });
  }),
);

router.post(
  '/mpin/verify',
  mpinLimiter,
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        mpin: pinSchema,
        receiver_member_id: z.string().uuid().optional(),
        receiver_account_id: z.string().uuid().optional(),
        amount: z.coerce.number().positive().optional(),
      }),
      req.body,
    );

    await verifyMemberMpin(req.member.id, data.mpin, clientIp(req));

    if (data.receiver_member_id && data.receiver_account_id && data.amount) {
      const senderAcct = await queryOne(
        `SELECT id FROM savings_accounts WHERE member_id = ? AND status = 'active' ORDER BY opened_date ASC LIMIT 1`,
        [req.member.id],
      );
      if (!senderAcct) throw notFound('Active sender savings account not found');

      const auth = await issueTransferAuthorization({
        senderMemberId: req.member.id,
        senderAccountId: senderAcct.id,
        receiverMemberId: data.receiver_member_id,
        receiverAccountId: data.receiver_account_id,
        amount: data.amount,
      });
      return res.json({ ok: true, verified: true, authorization_token: auth.authorizationToken });
    }

    res.json({ ok: true, verified: true });
  }),
);

router.post(
  '/mpin/change',
  mpinLimiter,
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        current_mpin: pinSchema,
        new_mpin: pinSchema,
      }),
      req.body,
    );

    if (data.current_mpin === data.new_mpin) {
      throw badRequest('New MPIN must be different from current MPIN');
    }

    await verifyMemberMpin(req.member.id, data.current_mpin, clientIp(req));
    const newHash = await hashMpin(data.new_mpin);
    await execute(`UPDATE member_mpin SET mpin_hash = ?, failed_attempts = 0, locked_until = NULL WHERE member_id = ?`, [
      newHash,
      req.member.id,
    ]);

    await logSecurityEvent(null, {
      memberId: req.member.id,
      eventType: 'mpin_changed',
      severity: 'info',
      description: 'Member changed 6-digit MPIN',
      ip: clientIp(req),
    });

    void dispatchMemberEventNotification({
      memberId: req.member.id,
      eventType: 'mpin_changed',
      title: 'MPIN Updated',
      message: 'Your 6-digit Fund Transfer MPIN was changed successfully. Contact the society if you did not do this.',
      idempotencyBase: `mpin_chg:${req.member.id}:${Date.now()}`,
    });

    res.json({ ok: true, message: 'MPIN updated successfully' });
  }),
);

router.post(
  '/mpin/reset',
  mpinLimiter,
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        portal_password: z.string().min(1, 'Portal password is required'),
        member_number: z.string().min(1, 'Membership number is required'),
        new_mpin: pinSchema,
      }),
      req.body,
    );

    const memberRow = await queryOne(`SELECT id, member_number, password_hash FROM members WHERE id = ?`, [req.member.id]);
    if (!memberRow || memberRow.member_number.toLowerCase() !== data.member_number.trim().toLowerCase()) {
      throw unauthorized('Membership number does not match your account');
    }
    if (!memberRow.password_hash || !(await verifyPassword(data.portal_password, memberRow.password_hash))) {
      throw unauthorized('Incorrect portal password');
    }

    validateMpinFormat(data.new_mpin);
    const newHash = await hashMpin(data.new_mpin);
    const existing = await queryOne(`SELECT id FROM member_mpin WHERE member_id = ? LIMIT 1`, [req.member.id]);
    if (existing) {
      await execute(
        `UPDATE member_mpin SET mpin_hash = ?, failed_attempts = 0, locked_until = NULL WHERE member_id = ?`,
        [newHash, req.member.id],
      );
    } else {
      await execute(`INSERT INTO member_mpin (id, member_id, mpin_hash) VALUES (?, ?, ?)`, [
        newId(),
        req.member.id,
        newHash,
      ]);
    }

    await logSecurityEvent(null, {
      memberId: req.member.id,
      eventType: 'mpin_reset',
      severity: 'warning',
      description: 'Member reset MPIN after identity & portal password verification',
      ip: clientIp(req),
    });

    void dispatchMemberEventNotification({
      memberId: req.member.id,
      eventType: 'mpin_reset',
      title: 'MPIN Reset Alert',
      message: 'Your 6-digit Fund Transfer MPIN was reset. If this was not you, contact the society immediately.',
      idempotencyBase: `mpin_rst:${req.member.id}:${Date.now()}`,
    });

    res.json({ ok: true, message: 'MPIN reset successfully' });
  }),
);

/* ----------------------------------------------------------- Beneficiaries */

router.get(
  '/beneficiaries',
  wrap(async (req, res) => {
    const rows = await query(
      `SELECT mb.id, mb.beneficiary_member_id, mb.beneficiary_account_id, mb.nickname, mb.cooling_until, mb.created_at,
              m.full_name AS beneficiary_name, m.status AS member_status,
              sa.account_number, sa.status AS account_status
         FROM member_beneficiaries mb
         JOIN members m ON m.id = mb.beneficiary_member_id
         JOIN savings_accounts sa ON sa.id = mb.beneficiary_account_id
        WHERE mb.member_id = ? AND mb.is_active = 1 AND m.deleted_at IS NULL
        ORDER BY mb.created_at DESC`,
      [req.member.id],
    );
    res.json(
      rows.map((r) => ({
        id: r.id,
        member_id: r.beneficiary_member_id,
        account_id: r.beneficiary_account_id,
        member_name: r.beneficiary_name,
        nickname: r.nickname,
        masked_account_number: maskAccountNumber(r.account_number),
        is_eligible: r.member_status === 'active' && r.account_status === 'active',
        cooling_until: r.cooling_until,
      })),
    );
  }),
);

router.post(
  '/beneficiaries',
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        beneficiary_member_id: z.string().uuid(),
        beneficiary_account_id: z.string().uuid(),
        nickname: z.string().max(100).optional(),
      }),
      req.body,
    );

    if (data.beneficiary_member_id === req.member.id) {
      throw badRequest('You cannot add your own account as a beneficiary');
    }

    const acct = await queryOne(
      `SELECT sa.id, sa.member_id, sa.status, m.status AS member_status
         FROM savings_accounts sa
         JOIN members m ON m.id = sa.member_id
        WHERE sa.id = ? AND sa.member_id = ? AND m.deleted_at IS NULL`,
      [data.beneficiary_account_id, data.beneficiary_member_id],
    );
    if (!acct || acct.status !== 'active' || acct.member_status !== 'active') {
      throw badRequest('Beneficiary account is not active or eligible');
    }

    const settings = await getEffectiveSettings(null, req.member.society_id, req.member.id);
    const coolingMinutes = Number(settings.beneficiary_cooling_minutes || 0);

    const existing = await queryOne(
      `SELECT id FROM member_beneficiaries WHERE member_id = ? AND beneficiary_account_id = ? LIMIT 1`,
      [req.member.id, data.beneficiary_account_id],
    );

    if (existing) {
      await execute(
        `UPDATE member_beneficiaries SET is_active = 1, nickname = COALESCE(?, nickname) WHERE id = ?`,
        [data.nickname?.trim() || null, existing.id],
      );
      return res.json({ ok: true, id: existing.id });
    }

    const id = newId();
    await execute(
      `INSERT INTO member_beneficiaries (id, member_id, beneficiary_member_id, beneficiary_account_id, nickname, cooling_until)
       VALUES (?, ?, ?, ?, ?, ${coolingMinutes > 0 ? 'DATE_ADD(NOW(6), INTERVAL ? MINUTE)' : 'NULL'})`,
      coolingMinutes > 0
        ? [id, req.member.id, data.beneficiary_member_id, data.beneficiary_account_id, data.nickname?.trim() || null, coolingMinutes]
        : [id, req.member.id, data.beneficiary_member_id, data.beneficiary_account_id, data.nickname?.trim() || null],
    );

    void dispatchMemberEventNotification({
      memberId: req.member.id,
      eventType: 'beneficiary_added',
      title: 'New Beneficiary Added',
      message: 'A new recipient was added to your saved Fund Transfer beneficiaries.',
      idempotencyBase: `ben_add:${id}`,
    });

    res.status(201).json({ ok: true, id });
  }),
);

router.delete(
  '/beneficiaries/:id',
  wrap(async (req, res) => {
    await execute(`DELETE FROM member_beneficiaries WHERE id = ? AND member_id = ?`, [req.params.id, req.member.id]);
    res.json({ ok: true });
  }),
);

/* ----------------------------------------------------------- Fund Transfer */

router.get(
  '/transfer/recipient',
  transferLimiter,
  wrap(async (req, res) => {
    const queryType = req.query.type === 'account' ? 'account' : 'mobile';
    const queryValue = typeof req.query.value === 'string' ? req.query.value : '';
    const recipient = await findEligibleRecipient({
      senderMemberId: req.member.id,
      queryType,
      queryValue,
    });
    res.json(recipient);
  }),
);

router.post(
  '/transfer/preview',
  transferLimiter,
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        receiver_member_id: z.string().uuid(),
        receiver_account_id: z.string().uuid(),
        amount: z.coerce.number().positive(),
      }),
      req.body,
    );

    const preview = await previewFundTransfer({
      senderMemberId: req.member.id,
      receiverMemberId: data.receiver_member_id,
      receiverAccountId: data.receiver_account_id,
      amount: data.amount,
    });
    res.json(preview);
  }),
);

router.post(
  '/transfer/execute',
  transferLimiter,
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        receiver_member_id: z.string().uuid(),
        receiver_account_id: z.string().uuid(),
        amount: z.coerce.number().positive(),
        mpin: pinSchema.optional(),
        authorization_token: z.string().min(10).optional(),
        idempotency_key: z.string().min(4).max(120),
        description: z.string().max(250).optional(),
        transfer_source: z.enum(['mobile', 'account', 'qr']).optional().default('mobile'),
        qr_token_id: z.string().uuid().optional().nullable(),
      }),
      req.body,
    );

    const resData = await executeFundTransfer({
      senderMemberId: req.member.id,
      receiverMemberId: data.receiver_member_id,
      receiverAccountId: data.receiver_account_id,
      amount: data.amount,
      mpin: data.mpin,
      authorizationToken: data.authorization_token,
      idempotencyKey: data.idempotency_key,
      description: data.description,
      transferSource: data.transfer_source,
      qrTokenId: data.qr_token_id ?? null,
      ip: clientIp(req),
    });

    res.json({ ok: true, ...resData });
  }),
);

router.get(
  '/transfer/history',
  wrap(async (req, res) => {
    const page = Math.max(1, Number(req.query.page || 1));
    const pageSize = Math.min(100, Math.max(5, Number(req.query.pageSize || 20)));
    const offset = (page - 1) * pageSize;

    const countRow = await queryOne(
      `SELECT COUNT(*) AS c FROM fund_transfers WHERE sender_member_id = ? OR receiver_member_id = ?`,
      [req.member.id, req.member.id],
    );

    const rows = await query(
      `SELECT ft.*,
              sm.full_name AS sender_name, sa.account_number AS sender_account_number,
              rm.full_name AS receiver_name, ra.account_number AS receiver_account_number
         FROM fund_transfers ft
         JOIN members sm ON sm.id = ft.sender_member_id
         JOIN savings_accounts sa ON sa.id = ft.sender_account_id
         JOIN members rm ON rm.id = ft.receiver_member_id
         JOIN savings_accounts ra ON ra.id = ft.receiver_account_id
        WHERE ft.sender_member_id = ? OR ft.receiver_member_id = ?
        ORDER BY ft.created_at DESC
        LIMIT ? OFFSET ?`,
      [req.member.id, req.member.id, pageSize, offset],
    );

    res.json({
      total: Number(countRow?.c ?? 0),
      page,
      pageSize,
      rows: rows.map((r) => ({
        id: r.id,
        reference_number: r.reference_number,
        transaction_type: 'Fund Transfer',
        direction: r.sender_member_id === req.member.id ? 'debit' : 'credit',
        amount: Number(r.amount),
        fee_amount: Number(r.fee_amount),
        total_debit: Number(r.total_debit),
        status: r.status,
        status_label: r.status === 'SUCCESS' ? 'Successful' : r.status,
        description:
          r.sender_member_id === req.member.id
            ? `Transfer to ${r.receiver_name}`
            : `Received from ${r.sender_name}`,
        narration: r.description,
        sender_name: r.sender_name,
        sender_masked_account: maskAccountNumber(r.sender_account_number),
        receiver_name: r.receiver_name,
        receiver_masked_account: maskAccountNumber(r.receiver_account_number),
        created_at: r.created_at,
      })),
    });
  }),
);

router.get(
  '/transfer/:id',
  wrap(async (req, res) => {
    const r = await queryOne(
      `SELECT ft.*,
              sm.full_name AS sender_name, sa.account_number AS sender_account_number,
              rm.full_name AS receiver_name, ra.account_number AS receiver_account_number
         FROM fund_transfers ft
         JOIN members sm ON sm.id = ft.sender_member_id
         JOIN savings_accounts sa ON sa.id = ft.sender_account_id
         JOIN members rm ON rm.id = ft.receiver_member_id
         JOIN savings_accounts ra ON ra.id = ft.receiver_account_id
        WHERE ft.id = ? AND (ft.sender_member_id = ? OR ft.receiver_member_id = ?)
        LIMIT 1`,
      [req.params.id, req.member.id, req.member.id],
    );
    if (!r) throw notFound('Transfer not found');

    res.json({
      id: r.id,
      reference_number: r.reference_number,
      direction: r.sender_member_id === req.member.id ? 'debit' : 'credit',
      amount: Number(r.amount),
      fee_amount: Number(r.fee_amount),
      total_debit: Number(r.total_debit),
      status: r.status,
      description: r.description,
      sender_name: r.sender_name,
      sender_masked_account: maskAccountNumber(r.sender_account_number),
      receiver_name: r.receiver_name,
      receiver_masked_account: maskAccountNumber(r.receiver_account_number),
      created_at: r.created_at,
    });
  }),
);

router.get(
  '/transfer/:id/receipt',
  wrap(async (req, res) => {
    const r = await queryOne(
      `SELECT ft.*,
              sm.full_name AS sender_name, sa.account_number AS sender_account_number,
              rm.full_name AS receiver_name, ra.account_number AS receiver_account_number,
              je.voucher_number
         FROM fund_transfers ft
         JOIN members sm ON sm.id = ft.sender_member_id
         JOIN savings_accounts sa ON sa.id = ft.sender_account_id
         JOIN members rm ON rm.id = ft.receiver_member_id
         JOIN savings_accounts ra ON ra.id = ft.receiver_account_id
         LEFT JOIN journal_entries je ON je.id = ft.journal_entry_id
        WHERE ft.id = ? AND (ft.sender_member_id = ? OR ft.receiver_member_id = ?)
        LIMIT 1`,
      [req.params.id, req.member.id, req.member.id],
    );
    if (!r) throw notFound('Transfer receipt not found');

    const society = await queryOne(
      `SELECT name, registration_number, address, city, district, state, pincode, contact_number, logo_url
         FROM societies WHERE id = ? LIMIT 1`,
      [r.society_id],
    );

    res.json({
      id: r.id,
      reference_number: r.reference_number,
      voucher_number: r.voucher_number,
      transaction_at: r.created_at,
      sender_name: r.sender_name,
      sender_masked_account: maskAccountNumber(r.sender_account_number),
      receiver_name: r.receiver_name,
      receiver_masked_account: maskAccountNumber(r.receiver_account_number),
      amount: Number(r.amount),
      fee_amount: Number(r.fee_amount),
      total_debit: Number(r.total_debit),
      status: r.status,
      description: r.description,
      society,
    });
  }),
);

router.post(
  '/transfer/:id/dispute',
  wrap(async (req, res) => {
    const data = parse(z.object({ reason: z.string().trim().min(5).max(500) }), req.body);
    const ft = await queryOne(
      `SELECT id FROM fund_transfers WHERE id = ? AND (sender_member_id = ? OR receiver_member_id = ?) LIMIT 1`,
      [req.params.id, req.member.id, req.member.id],
    );
    if (!ft) throw notFound('Transfer not found');

    const id = newId();
    await transaction(async (tx) => {
      await tx.execute(
        `INSERT INTO transfer_disputes (id, transfer_id, raised_by_member_id, reason, status)
         VALUES (?, ?, ?, ?, 'open')`,
        [id, ft.id, req.member.id, data.reason],
      );
      await tx.execute(`UPDATE fund_transfers SET status = 'UNDER_REVIEW' WHERE id = ? AND status = 'SUCCESS'`, [ft.id]);
    });

    res.status(201).json({ ok: true, id, message: 'Dispute submitted for review' });
  }),
);

/* ----------------------------------------------------------- QR Code Pay */

router.get(
  '/qr/my',
  wrap(async (req, res) => {
    const data = await getMemberQrCodes(req.member.society_id, req.member.id);
    res.json(data);
  }),
);

router.post(
  '/qr/regenerate',
  mpinLimiter,
  wrap(async (req, res) => {
    const { savings_account_id } = parse(
      z.object({ savings_account_id: z.string().uuid() }),
      req.body,
    );
    const data = await regenerateMemberQrCode(req.member.society_id, req.member, savings_account_id, clientIp(req));
    res.json({ ok: true, ...data });
  }),
);

router.post(
  '/qr/revoke',
  mpinLimiter,
  wrap(async (req, res) => {
    const { savings_account_id } = parse(
      z.object({ savings_account_id: z.string().uuid() }),
      req.body,
    );
    const data = await revokeMemberQrCode(req.member.society_id, req.member, savings_account_id, clientIp(req));
    res.json(data);
  }),
);

router.post(
  '/qr/resolve',
  transferLimiter,
  wrap(async (req, res) => {
    const { qr_payload, from_gallery } = parse(
      z.object({
        qr_payload: z.string().min(10).max(500),
        from_gallery: z.boolean().optional().default(false),
      }),
      req.body,
    );
    const resolved = await resolveUnityQrPayload(req.member.society_id, req.member.id, qr_payload, {
      fromGallery: from_gallery,
    });
    res.json(resolved);
  }),
);

/* ----------------------------------------------------------- Notifications */

router.get(
  '/notifications',
  wrap(async (req, res) => {
    const rows = await query(
      `SELECT id, transfer_id, channel, title, message, is_read, created_at
         FROM transaction_notifications
        WHERE member_id = ? AND channel = 'in_app'
        ORDER BY created_at DESC
        LIMIT 30`,
      [req.member.id],
    );
    res.json(rows);
  }),
);

router.post(
  '/notifications/:id/read',
  wrap(async (req, res) => {
    await execute(
      `UPDATE transaction_notifications SET is_read = 1, read_at = COALESCE(read_at, NOW(6)) WHERE id = ? AND member_id = ? AND channel = 'in_app'`,
      [req.params.id, req.member.id],
    );
    res.json({ ok: true });
  }),
);

export default router;
