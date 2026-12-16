import { Router } from 'express';
import { z } from 'zod';
import { execute, query, queryOne } from '../db.js';
import { parse, wrap } from '../lib/http.js';
import { requireMemberAuth } from '../lib/member-auth.js';
import { readMemberPhoto } from '../lib/member-photos.js';
import { buildIdCardPayload, resolvePublicOrigin } from '../services/id-cards.js';
import { generateIdCardPdfBuffer } from '../lib/id-card-pdf.js';
import { notFound } from '../lib/http.js';
import { clientIp, newId } from '../lib/util.js';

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
                city, district, state, pincode, occupation, status, joined_date, must_change_password, photo_url
           FROM members WHERE id = ?`,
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
            WHERE member_id = ?
            ORDER BY txn_date DESC, created_at DESC
            LIMIT 100`,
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
              dp.name AS product_name, dp.installment_frequency
         FROM deposit_accounts da
         JOIN deposit_products dp ON dp.id = da.product_id
        WHERE da.member_id = ?
        ORDER BY da.opened_date DESC`,
      [req.member.id],
    );

    const transactions = accounts.length
      ? await query(
          `SELECT id, deposit_account_id, receipt_number, txn_number, txn_type, amount, balance_after,
                  payment_mode, txn_date, narration, is_reversed
             FROM deposit_transactions
            WHERE member_id = ?
            ORDER BY txn_date DESC, created_at DESC
            LIMIT 100`,
          [req.member.id],
        )
      : [];

    // Installment progress for recurring deposits.
    const enriched = accounts.map((account) => {
      if (account.deposit_type !== 'recurring') return { ...account, installments_paid: null, next_installment_date: null };
      const paid = transactions.filter(
        (t) => t.deposit_account_id === account.id && t.txn_type === 'installment' && !t.is_reversed,
      ).length;
      const last = transactions
        .filter((t) => t.deposit_account_id === account.id && !t.is_reversed)
        .map((t) => String(t.txn_date).slice(0, 10))
        .sort()
        .pop();
      const step = account.installment_frequency === 'weekly' ? 7 : account.installment_frequency === 'daily' ? 1 : 30;
      const base = last ? new Date(`${last}T00:00:00Z`) : new Date(`${String(account.opened_date).slice(0, 10)}T00:00:00Z`);
      base.setUTCDate(base.getUTCDate() + step);
      return {
        ...account,
        installments_paid: paid,
        installments_total: account.tenure_months ?? null,
        next_installment_date: account.status === 'active' ? base.toISOString().slice(0, 10) : null,
      };
    });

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

    const enriched = [];
    for (const loan of loans) {
      const [summary, payments, disbursements] = await Promise.all([
        queryOne(
          `SELECT COUNT(*) AS total_installments,
                  SUM(CASE WHEN status = 'paid' THEN 1 ELSE 0 END) AS installments_paid,
                  MAX(total_due) AS installment_amount,
                  MIN(CASE WHEN status <> 'paid' THEN due_date END) AS next_due_date
             FROM loan_schedules WHERE application_id = ?`,
          [loan.id],
        ),
        queryOne(
          `SELECT COALESCE(SUM(amount), 0) AS total_paid,
                  COALESCE(SUM(principal_component), 0) AS principal_paid,
                  MAX(txn_date) AS last_payment_date
             FROM loan_repayments WHERE application_id = ? AND is_reversed = 0`,
          [loan.id],
        ),
        query(
          `SELECT id, disbursement_number, amount, payment_mode, txn_date, status, reference_no, failure_reason, remarks
             FROM loan_disbursements
            WHERE application_id = ?
            ORDER BY txn_date DESC, created_at DESC`,
          [loan.id],
        ),
      ]);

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
      `SELECT lr.id, lr.receipt_number, lr.amount, lr.txn_date, lr.payment_mode, lr.is_reversed,
              la.application_number
         FROM loan_repayments lr
         JOIN loan_applications la ON la.id = lr.application_id
        WHERE ${clause}
        ORDER BY lr.txn_date DESC, lr.created_at DESC
        LIMIT ? OFFSET ?`,
      [...params, pageSize, (page - 1) * pageSize],
    );

    res.json({
      payments: rows.map((r) => ({
        id: r.id,
        receipt_number: r.receipt_number,
        amount: r.amount,
        txn_date: r.txn_date,
        payment_mode: r.payment_mode,
        loan_account_number: r.application_number,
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
    const payload = await buildIdCardPayload(req.member.id, { origin: resolvePublicOrigin(req) });
    res.json(payload);
  }),
);

router.get(
  '/id-card/pdf',
  wrap(async (req, res) => {
    const payload = await buildIdCardPayload(req.member.id, { origin: resolvePublicOrigin(req) });
    if (!payload.generated) {
      throw notFound('Your Membership ID Card has not been generated yet. Please contact the society office.');
    }
    const pdfBytes = await generateIdCardPdfBuffer(payload);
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

    const existing = await queryOne(`SELECT id FROM member_device_tokens WHERE fcm_token = ? LIMIT 1`, [
      data.fcm_token,
    ]);
    if (existing) {
      await execute(
        `UPDATE member_device_tokens
            SET member_id = ?, platform = ?, device_name = COALESCE(?, device_name),
                app_version = COALESCE(?, app_version), is_active = 1, last_seen_at = NOW(6), disabled_at = NULL
          WHERE id = ?`,
        [req.member.id, data.platform, data.device_name ?? null, data.app_version ?? null, existing.id],
      );
      return res.json({ ok: true, id: existing.id });
    }

    const id = newId();
    await execute(
      `INSERT INTO member_device_tokens (id, member_id, fcm_token, platform, device_name, app_version, is_active)
       VALUES (?, ?, ?, ?, ?, ?, 1)`,
      [id, req.member.id, data.fcm_token, data.platform, data.device_name ?? null, data.app_version ?? null],
    );
    res.status(201).json({ ok: true, id });
  }),
);

router.post(
  '/devices/unregister',
  wrap(async (req, res) => {
    const data = parse(z.object({ fcm_token: z.string().min(10).max(512).optional() }), req.body ?? {});
    if (data.fcm_token) {
      await execute(
        `UPDATE member_device_tokens SET is_active = 0, disabled_at = NOW(6)
          WHERE member_id = ? AND fcm_token = ?`,
        [req.member.id, data.fcm_token],
      );
    } else {
      await execute(
        `UPDATE member_device_tokens SET is_active = 0, disabled_at = NOW(6) WHERE member_id = ?`,
        [req.member.id],
      );
    }
    res.json({ ok: true });
  }),
);

router.get(
  '/notifications',
  wrap(async (req, res) => {
    const filter = typeof req.query.filter === 'string' ? req.query.filter : 'all';
    const where = ['member_id = ?', "channel = 'in_app'"];
    const params = [req.member.id];

    if (filter === 'unread') {
      where.push('is_read = 0');
    } else if (['transaction', 'loan', 'deposit', 'general'].includes(filter)) {
      where.push('category = ?');
      params.push(filter);
    }

    const [items, unreadRow] = await Promise.all([
      query(
        `SELECT id, transfer_id, event_type, category, deep_link, title, message, is_read, read_at, created_at
           FROM transaction_notifications
          WHERE ${where.join(' AND ')}
          ORDER BY created_at DESC
          LIMIT 100`,
        params,
      ),
      queryOne(
        `SELECT COUNT(*) AS c FROM transaction_notifications
          WHERE member_id = ? AND channel = 'in_app' AND is_read = 0`,
        [req.member.id],
      ),
    ]);

    res.json({
      items: (items ?? []).map((r) => ({ ...r, is_read: !!r.is_read })),
      unread_count: Number(unreadRow?.c ?? 0),
    });
  }),
);

router.post(
  '/notifications/:id/read',
  wrap(async (req, res) => {
    await execute(
      `UPDATE transaction_notifications SET is_read = 1, read_at = NOW(6)
        WHERE id = ? AND member_id = ?`,
      [req.params.id, req.member.id],
    );
    res.json({ ok: true });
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

export default router;
