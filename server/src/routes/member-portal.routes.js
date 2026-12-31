import { depositProgress, installmentCount } from '../services/deposit-progress.js';
import { registerPushDevice } from '../services/push-devices.js';
import { Router } from 'express';
import { z } from 'zod';
import { execute, query, queryOne } from '../db.js';
import { badRequest, parse, wrap } from '../lib/http.js';
import { requireMemberAuth } from '../lib/member-auth.js';
import { readMemberPhoto } from '../lib/member-photos.js';
import { buildIdCardPayload } from '../services/id-cards.js';
import { generateIdCardPdfBuffer } from '../lib/id-card-pdf.js';
import { notFound } from '../lib/http.js';
import { clientIp, newId, today } from '../lib/util.js';

/**
 * Everything a signed-in member may see about THEMSELVES.
 * Loan amounts and pending loan balances are intentionally absent — society
 * privacy rules keep those with Admin/Staff only.
 */
const router = Router();

router.use(requireMemberAuth);

const maskTail = (value, keep = 4) => {
  if (!value) return null;
  const s = String(value);
  return s.length <= keep ? '*'.repeat(s.length) : `${'*'.repeat(s.length - keep)}${s.slice(-keep)}`;
};

router.get(
  '/me',
  wrap(async (req, res) => {
    const [member, kyc, nominees, society] = await Promise.all([
      queryOne(
        `SELECT id, member_number, full_name, guardian_name, date_of_birth, gender, mobile, email, address,
                city, district, state, pincode, occupation, status, joined_date, must_change_password, photo_url,
                (SELECT i.full_name FROM members i WHERE i.id = m.introducer_id
                  AND i.society_id = m.society_id AND i.deleted_at IS NULL) AS introducer_name
           FROM members m WHERE m.id = ?`,
        [req.member.id],
      ),
      queryOne(
        'SELECT aadhaar_number, pan_number, kyc_status, verified_at FROM member_kyc WHERE member_id = ?',
        [req.member.id],
      ),
      query(
        'SELECT full_name, relationship, mobile, share_percent FROM member_nominees WHERE member_id = ? ORDER BY created_at',
        [req.member.id],
      ),
      queryOne(
        'SELECT name, registration_number, address, city, district, state, pincode FROM societies LIMIT 1',
      ),
    ]);

    res.json({
      member: { ...member, photo_data_url: await readMemberPhoto(member?.photo_url) },
      society,
      kyc: kyc
        ? {
            aadhaar_number: maskTail(kyc.aadhaar_number),
            pan_number: maskTail(kyc.pan_number),
            kyc_status: kyc.kyc_status,
            verified_at: kyc.verified_at,
          }
        : null,
      nominees,
    });
  }),
);

router.get(
  '/savings',
  wrap(async (req, res) => {
    const accounts = await query(
      'SELECT id, account_number, balance, interest_rate, status, opened_date FROM savings_accounts WHERE member_id = ? ORDER BY opened_date',
      [req.member.id],
    );
    const transactions = accounts.length
      ? await query(
          `SELECT id, savings_account_id, receipt_number, txn_number, txn_type, amount, balance_after,
                  payment_mode, txn_date, narration, is_reversed
             FROM savings_transactions
            WHERE member_id = ? AND consolidated_into_txn_id IS NULL
            ORDER BY txn_date DESC, created_at DESC, id DESC`,
          [req.member.id],
        )
      : [];
    res.json({ accounts, transactions });
  }),
);

router.get(
  '/deposits',
  wrap(async (req, res) => {
    const accounts = await query(
      `SELECT da.id, da.account_number, da.deposit_type, da.principal_amount, da.installment_amount, da.balance,
              da.interest_rate, da.tenure_months, da.opened_date, da.maturity_date, da.maturity_amount, da.status,
              dp.name AS product_name, dp.installment_frequency,
              CASE WHEN da.deposit_type='recurring' THEN ${installmentCount} END AS payment_count
         FROM deposit_accounts da
         JOIN deposit_products dp ON dp.id = da.product_id AND dp.society_id=da.society_id
        WHERE da.member_id = ? AND da.society_id = ?
        ORDER BY da.opened_date DESC, da.id`,
      [req.member.id, req.member.society_id],
    );

    const transactions = accounts.length
      ? await query(
          `SELECT dt.id, dt.deposit_account_id, dt.receipt_number, dt.txn_number, dt.txn_type,
                  dt.amount, dt.balance_after, dt.payment_mode, dt.txn_date, dt.narration,
                  dt.is_reversed, dt.reversal_of, dt.is_revised
             FROM deposit_transactions dt
             JOIN deposit_accounts da ON da.id=dt.deposit_account_id AND da.member_id=dt.member_id
              AND da.society_id=dt.society_id
            WHERE dt.member_id = ? AND dt.society_id = ? AND dt.consolidated_into_txn_id IS NULL
            ORDER BY dt.txn_date DESC, dt.created_at DESC, dt.id DESC`,
          [req.member.id, req.member.society_id],
        )
      : [];

    const asOf = today();
    const enriched = accounts.map(account => depositProgress(account, asOf));
    res.json({ accounts: enriched, transactions });
  }),
);

/**
 * Loan view for the member: exposes exact separated amounts (requested, approved,
 * actual completed disbursed, remaining disbursement) plus disbursement & repayment
 * progress so members always see only genuinely disbursed amounts.
 */
router.get(
  '/loans',
  wrap(async (req, res) => {
    const loans = await query(
      `SELECT la.id, la.application_number, la.status, la.applied_date, la.first_due_date,
              la.requested_amount, la.approved_amount, la.tenure_months, lp.name AS product_name
         FROM loan_applications la
         JOIN loan_products lp ON lp.id = la.product_id
        WHERE la.member_id = ? AND la.status IN ('approved','partially_disbursed','disbursed','closed')
        ORDER BY la.applied_date DESC`,
      [req.member.id],
    );

    const summaryByLoan = new Map();
    const paymentsByLoan = new Map();
    const disbsByLoan = new Map();
    for (let i = 0; i < loans.length; i += 500) {
      const ids = loans.slice(i, i + 500).map((l) => l.id);
      const ph = ids.map(() => '?').join(',');
      const [summaries, allPayments, allDisbursements] = await Promise.all([
        query(
          `SELECT application_id,
                  COUNT(*) AS total_installments,
                  SUM(CASE WHEN status = 'paid' THEN 1 ELSE 0 END) AS installments_paid,
                  MAX(total_due) AS installment_amount,
                  MIN(CASE WHEN status <> 'paid' THEN due_date END) AS next_due_date
             FROM loan_schedules WHERE application_id IN (${ph})
            GROUP BY application_id`,
          ids,
        ),
        query(
          `SELECT application_id,
                  COALESCE(SUM(amount), 0) AS total_paid,
                  COALESCE(SUM(principal_component), 0) AS principal_paid,
                  MAX(txn_date) AS last_payment_date
             FROM loan_repayments WHERE application_id IN (${ph}) AND is_reversed = 0
            GROUP BY application_id`,
          ids,
        ),
        query(
          `SELECT application_id, id, disbursement_number, amount, payment_mode, txn_date, status, reference_no, failure_reason, remarks
             FROM loan_disbursements
            WHERE application_id IN (${ph})
            ORDER BY application_id ASC, txn_date DESC, created_at DESC`,
          ids,
        ),
      ]);
      for (const s of summaries) summaryByLoan.set(s.application_id, s);
      for (const p of allPayments) paymentsByLoan.set(p.application_id, p);
      for (const d of allDisbursements) {
        const { application_id: appId, ...rest } = d;
        if (!disbsByLoan.has(appId)) disbsByLoan.set(appId, []);
        disbsByLoan.get(appId).push(rest);
      }
    }

    const enriched = [];
    for (const loan of loans) {
      const summary = summaryByLoan.get(loan.id) ?? null;
      const payments = paymentsByLoan.get(loan.id) ?? null;
      const disbursements = disbsByLoan.get(loan.id) ?? [];

      const requestedAmount = Number(loan.requested_amount ?? 0);
      const approvedAmount = loan.approved_amount != null ? Number(loan.approved_amount) : 0;
      const disbursedAmount = disbursements.reduce(
        (sum, d) => (d.status === 'completed' ? sum + Number(d.amount) : sum),
        0,
      );
      const remainingDisbursementAmount = Math.max(0, approvedAmount - disbursedAmount);
      const principalPaid = Number(payments?.principal_paid ?? 0);
      const pendingDisbursedBalance = Math.max(0, disbursedAmount - principalPaid);

      const total = Number(summary?.total_installments ?? 0);
      const paid = Number(summary?.installments_paid ?? 0);
      enriched.push({
        id: loan.id,
        loan_account_number: loan.application_number,
        loan_type: loan.product_name,
        status: loan.status,
        start_date: loan.first_due_date ?? loan.applied_date,
        applied_date: loan.applied_date,
        frequency: 'monthly',
        requested_amount: requestedAmount,
        approved_amount: approvedAmount,
        disbursed_amount: disbursedAmount,
        remaining_disbursement_amount: remainingDisbursementAmount,
        pending_loan_balance: pendingDisbursedBalance,
        disbursements,
        installment_amount: disbursedAmount > 0 ? (summary?.installment_amount ?? null) : null,
        total_installments: total,
        installments_paid: paid,
        installments_pending: disbursedAmount > 0 ? Math.max(total - paid, 0) : 0,
        progress_percent: total ? Math.round((paid / total) * 100) : 0,
        total_amount_paid: payments?.total_paid ?? 0,
        last_payment_date: payments?.last_payment_date ?? null,
        next_payment_date: disbursedAmount > 0 ? (summary?.next_due_date ?? null) : null,
      });
    }

    res.json({ loans: enriched });
  }),
);

router.get(
  '/loan-payments',
  wrap(async (req, res) => {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const pageSize = Math.min(Math.max(parseInt(req.query.pageSize, 10) || 10, 5), 100);
    const from = typeof req.query.from === 'string' && req.query.from ? req.query.from : null;
    const to = typeof req.query.to === 'string' && req.query.to ? req.query.to : null;

    const where = ['lr.member_id = ?'];
    const params = [req.member.id];
    if (from) {
      where.push('lr.txn_date >= ?');
      params.push(from);
    }
    if (to) {
      where.push('lr.txn_date <= ?');
      params.push(to);
    }
    const clause = where.join(' AND ');

    const totalRow = await queryOne(`SELECT COUNT(*) AS total FROM loan_repayments lr WHERE ${clause}`, params);
    const rows = await query(
      `SELECT lr.id, lr.receipt_number, lr.txn_number, lr.amount,
              lr.principal_component, lr.interest_component, lr.penalty_component, lr.round_off_component,
              lr.txn_date, lr.payment_mode, lr.narration, lr.is_reversed,
              la.application_number, lp.name AS product_name
         FROM loan_repayments lr
         JOIN loan_applications la ON la.id = lr.application_id
         LEFT JOIN loan_products lp ON lp.id = la.product_id
        WHERE ${clause}
        ORDER BY lr.txn_date DESC, lr.created_at DESC
        LIMIT ? OFFSET ?`,
      [...params, pageSize, (page - 1) * pageSize],
    );

    res.json({
      payments: rows.map((r) => ({
        id: r.id,
        receipt_number: r.receipt_number,
        txn_number: r.txn_number,
        amount: r.amount,
        principal_component: r.principal_component,
        interest_component: r.interest_component,
        penalty_component: r.penalty_component,
        round_off_component: r.round_off_component,
        txn_date: r.txn_date,
        payment_mode: r.payment_mode,
        narration: r.narration,
        loan_account_number: r.application_number,
        product_name: r.product_name ?? null,
        status: r.is_reversed ? 'reversed' : 'paid',
      })),
      total: Number(totalRow?.total ?? 0),
      page,
      pageSize,
    });
  }),
);

router.get(
  '/id-card',
  wrap(async (req, res) => {
    const payload = await buildIdCardPayload(req.member.id);
    res.json(payload);
  }),
);

router.get(
  '/id-card/pdf',
  wrap(async (req, res) => {
    const payload = await buildIdCardPayload(req.member.id);
    if (!payload.generated) {
      throw notFound('Your Membership ID Card has not been generated yet. Please contact the society office.');
    }
    const sides = req.query.sides ?? 'both';
    if (!['front', 'back', 'both'].includes(sides)) throw badRequest('Invalid ID card side');
    const pdfBytes = await generateIdCardPdfBuffer(payload, sides);
    const mode = req.query.mode === 'preview' || req.query.mode === 'print' ? req.query.mode : 'download';

    await query(
      `INSERT INTO audit_logs (id, user_id, user_name, action, module, record_id, description, ip_address)
       VALUES (?, ?, ?, ?, 'members', ?, ?, ?)`,
      [
        newId(),
        req.member.id,
        req.member.full_name || req.member.member_number,
        `member_id_card_${mode}`,
        req.member.id,
        `Member ${req.member.member_number} accessed ID Card PDF (${mode})`,
        clientIp(req),
      ],
    ).catch(() => {});

    const safeMemberNo = String(payload.member.member_number || 'MEMBER').replace(/[^a-zA-Z0-9._-]+/g, '-');
    const filename = `Unity_ID_Card_${safeMemberNo}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader(
      'Content-Disposition',
      mode === 'download' ? `attachment; filename="${filename}"` : `inline; filename="${filename}"`,
    );
    res.send(pdfBytes);
  }),
);

/* ------------------------------------------- Device Tokens & Notification Centre */

router.post(
  '/devices/register',
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        fcm_token: z.string().min(20).max(512),
        platform: z.enum(['android', 'ios', 'web']).default('android'),
        device_name: z.string().max(120).optional(),
        app_version: z.string().max(40).optional(),
      }),
      req.body ?? {},
    );

    const device = await registerPushDevice(req.member.id, req.memberSessionId, data);
    res.json({ ok: true, id: device.id });
  }),
);

router.post(
  '/devices/unregister',
  wrap(async (req, res) => {
    const data = parse(z.object({ fcm_token: z.string().min(10).max(512).optional() }), req.body ?? {});
    if (data.fcm_token) {
      await execute(
        `UPDATE member_device_tokens SET is_active = 0, disabled_at = NOW(6)
          WHERE member_id = ? AND fcm_token = ? AND (session_family_id = ? OR session_family_id IS NULL)`,
        [req.member.id, data.fcm_token, req.memberSessionId],
      );
    } else {
      await execute(
        `UPDATE member_device_tokens SET is_active = 0, disabled_at = NOW(6) WHERE member_id = ? AND session_family_id = ?`,
        [req.member.id, req.memberSessionId],
      );
    }
    res.json({ ok: true });
  }),
);

router.get(
  '/notifications',
  wrap(async (req, res) => {
    const { filter, before, limit } = parse(z.object({
      filter: z.enum(['all', 'unread', 'transaction', 'loan', 'deposit', 'general']).default('all'),
      before: z.string().uuid().optional(),
      limit: z.coerce.number().int().min(1).max(100).default(100),
    }), req.query);
    const where = ['member_id = ?', "channel = 'in_app'"];
    const params = [req.member.id];

    if (filter === 'unread') {
      where.push('is_read = 0');
    } else if (['transaction', 'loan', 'deposit', 'general'].includes(filter)) {
      where.push('category = ?');
      params.push(filter);
    }

    if (before) {
      // Resolve the cursor independently of read status so opening an item keeps its place.
      where.push(`(created_at, id) < (SELECT created_at, id FROM transaction_notifications
        WHERE id = ? AND member_id = ? AND channel = 'in_app')`);
      params.push(before, req.member.id);
    }

    const [items, unreadRow] = await Promise.all([
      query(
        `SELECT id, transfer_id, event_type, category, deep_link, title, message, is_read, read_at, created_at
           FROM transaction_notifications
          WHERE ${where.join(' AND ')}
          ORDER BY created_at DESC, id DESC
          LIMIT ?`,
        [...params, limit + 1],
      ),
      queryOne(
        `SELECT COUNT(*) AS c FROM transaction_notifications
          WHERE member_id = ? AND channel = 'in_app' AND is_read = 0`,
        [req.member.id],
      ),
    ]);

    res.json({
      items: items.slice(0, limit).map((r) => ({ ...r, is_read: !!r.is_read })),
      next_cursor: items.length > limit ? items[limit - 1].id : null,
      unread_count: Number(unreadRow?.c ?? 0),
    });
  }),
);

router.post(
  '/notifications/:id/read',
  wrap(async (req, res) => {
    const item = await queryOne(
      "SELECT deep_link FROM transaction_notifications WHERE id = ? AND member_id = ? AND channel = 'in_app'",
      [req.params.id, req.member.id],
    );
    if (!item) throw notFound('Notification not found');
    await execute(
      `UPDATE transaction_notifications SET is_read = 1, read_at = COALESCE(read_at, NOW(6))
        WHERE id = ? AND member_id = ? AND channel = 'in_app'`,
      [req.params.id, req.member.id],
    );
    res.json({ ok: true, deep_link: item.deep_link });
  }),
);

router.post(
  '/notifications/read-all',
  wrap(async (req, res) => {
    await execute(
      `UPDATE transaction_notifications SET is_read = 1, read_at = NOW(6)
        WHERE member_id = ? AND channel = 'in_app' AND is_read = 0`,
      [req.member.id],
    );
    res.json({ ok: true });
  }),
);

router.get(
  '/advertisements',
  wrap(async (req, res) => {
    const { nowIstSql } = await import('../services/advertisements.service.js');
    const nowIst = nowIstSql();
    const rows = await query(
      `SELECT id, title, description, redirect_url, offer_label, price_amount, emi_amount, emi_frequency,
              placement, display_priority, start_at, expiry_at, updated_at
         FROM advertisements
        WHERE society_id = ?
          AND status = 'active'
          AND start_at <= ?
          AND (expiry_at IS NULL OR expiry_at > ?)
        ORDER BY display_priority ASC, published_at DESC, created_at DESC`,
      [req.member.society_id, nowIst, nowIst],
    );

    const mapAd = (r) => ({
      id: r.id,
      title: r.title,
      description: r.description,
      redirect_url: r.redirect_url || null,
      offer_label: r.offer_label || null,
      price_amount: r.price_amount !== null && r.price_amount !== undefined ? Number(r.price_amount) : null,
      emi_amount: r.emi_amount !== null && r.emi_amount !== undefined ? Number(r.emi_amount) : null,
      emi_frequency: r.emi_frequency || null,
      placement: r.placement,
      display_priority: Number(r.display_priority ?? 1),
      image_url: `/api/public/ad-image/${r.id}?v=${encodeURIComponent(String(r.updated_at || ''))}`,
    });

    res.json({
      top_banner: rows.filter((r) => r.placement === 'top_banner').map(mapAd),
      featured_offers: rows.filter((r) => r.placement === 'featured_offers').map(mapAd),
    });
  }),
);

router.get(
  '/advertisements/:id',
  wrap(async (req, res) => {
    const { nowIstSql } = await import('../services/advertisements.service.js');
    const nowIst = nowIstSql();
    const row = await queryOne(
      `SELECT id, title, description, redirect_url, offer_label, price_amount, emi_amount, emi_frequency,
              placement, status, start_at, expiry_at, updated_at
         FROM advertisements
        WHERE id = ? AND society_id = ?`,
      [req.params.id, req.member.society_id],
    );
    if (!row) {
      return res.json({
        active: false,
        status: 'not_found',
        message: 'This advertisement is no longer available.',
      });
    }
    const isCurrentlyActive =
      row.status === 'active' &&
      row.start_at <= nowIst &&
      (!row.expiry_at || row.expiry_at > nowIst);

    if (!isCurrentlyActive) {
      return res.json({
        active: false,
        id: row.id,
        title: row.title,
        status: row.status,
        message:
          row.status === 'expired' || (row.expiry_at && row.expiry_at <= nowIst)
            ? 'This advertisement has expired.'
            : 'This advertisement is no longer active.',
      });
    }

    res.json({
      active: true,
      id: row.id,
      title: row.title,
      description: row.description,
      redirect_url: row.redirect_url || null,
      offer_label: row.offer_label || null,
      price_amount: row.price_amount !== null && row.price_amount !== undefined ? Number(row.price_amount) : null,
      emi_amount: row.emi_amount !== null && row.emi_amount !== undefined ? Number(row.emi_amount) : null,
      emi_frequency: row.emi_frequency || null,
      placement: row.placement,
      image_url: `/api/public/ad-image/${row.id}?v=${encodeURIComponent(String(row.updated_at || ''))}`,
    });
  }),
);

export default router;
