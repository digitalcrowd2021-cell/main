import { Router } from 'express';
import { z } from 'zod';
import { query, queryOne, transaction } from '../db.js';
import { parse, wrap, notFound } from '../lib/http.js';
import { requirePermission } from '../lib/auth.js';
import { clientIp, newId } from '../lib/util.js';
import { defaultSocietyId } from '../services/core.js';
import { openDepositAccount, postDepositTransaction, reverseDepositTransaction } from '../services/deposits.js';

const router = Router();

/* ------------------------------------------------------------- products */

router.post(
  '/products/list',
  requirePermission('deposits', 'view'),
  wrap(async (_req, res) => {
    const rows = await query('SELECT * FROM deposit_products ORDER BY product_type, code');
    res.json(rows);
  }),
);

const depositProductValues = z.object({
  product_type: z.enum(['daily', 'fixed', 'recurring']),
  code: z.string().min(1),
  name: z.string().min(2),
  interest_rate: z.coerce.number().min(0).max(60),
  min_amount: z.coerce.number().min(0).default(0),
  max_amount: z.coerce.number().min(0).optional().nullable(),
  min_tenure_months: z.coerce.number().int().min(1).optional().nullable(),
  max_tenure_months: z.coerce.number().int().min(1).optional().nullable(),
  installment_frequency: z.enum(['daily', 'weekly', 'monthly', 'onetime']),
  premature_penalty_rate: z.coerce.number().min(0).max(30).default(0),
  is_active: z.boolean().default(true),
});

router.post(
  '/products/save',
  requirePermission('deposits', 'create'),
  wrap(async (req, res) => {
    const data = parse(z.object({ id: z.string().uuid().optional(), values: depositProductValues }), req.body);
    if (data.id) {
      await queryOne('SELECT id FROM deposit_products WHERE id = ?', [data.id]).then((row) => {
        if (!row) throw notFound('Deposit product not found');
      });
      const v = data.values;
      await query(
        `UPDATE deposit_products SET product_type=?, code=?, name=?, interest_rate=?, min_amount=?, max_amount=?,
            min_tenure_months=?, max_tenure_months=?, installment_frequency=?, premature_penalty_rate=?, is_active=?
          WHERE id = ?`,
        [
          v.product_type,
          v.code,
          v.name,
          v.interest_rate,
          v.min_amount,
          v.max_amount ?? null,
          v.min_tenure_months ?? null,
          v.max_tenure_months ?? null,
          v.installment_frequency,
          v.premature_penalty_rate,
          v.is_active ? 1 : 0,
          data.id,
        ],
      );
      return res.json({ ok: true });
    }
    const societyId = await defaultSocietyId({ queryOne });
    const v = data.values;
    await query(
      `INSERT INTO deposit_products (id, society_id, product_type, code, name, interest_rate, min_amount, max_amount,
          min_tenure_months, max_tenure_months, installment_frequency, premature_penalty_rate, is_active)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        newId(),
        societyId,
        v.product_type,
        v.code,
        v.name,
        v.interest_rate,
        v.min_amount,
        v.max_amount ?? null,
        v.min_tenure_months ?? null,
        v.max_tenure_months ?? null,
        v.installment_frequency,
        v.premature_penalty_rate,
        v.is_active ? 1 : 0,
      ],
    );
    res.json({ ok: true });
  }),
);

/* -------------------------------------------------------------- accounts */

router.post(
  '/accounts/list',
  requirePermission('deposits', 'view'),
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        type: z.enum(['all', 'daily', 'fixed', 'recurring']).default('all'),
        status: z.string().optional(),
        search: z.string().optional(),
      }),
      req.body ?? {},
    );

    const where = [];
    const params = [];
    if (data.type !== 'all') {
      where.push('da.deposit_type = ?');
      params.push(data.type);
    }
    if (data.status && data.status !== 'all') {
      where.push('da.status = ?');
      params.push(data.status);
    }

    const rows = await query(
      `SELECT da.*, m.id AS member_id_ref, m.member_number AS member_number, m.full_name AS member_full_name,
              m.mobile AS member_mobile, m.status AS member_status,
              dp.code AS product_code, dp.name AS product_name, dp.product_type AS product_type_ref
         FROM deposit_accounts da
         JOIN members m ON m.id = da.member_id
         JOIN deposit_products dp ON dp.id = da.product_id
         ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
        ORDER BY da.created_at DESC
        LIMIT 500`,
      params,
    );

    const term = data.search?.trim().toLowerCase();
    const items = rows
      .map((r) => ({
        ...r,
        members: {
          id: r.member_id_ref,
          member_number: r.member_number,
          full_name: r.member_full_name,
          mobile: r.member_mobile,
          status: r.member_status,
        },
        deposit_products: { code: r.product_code, name: r.product_name, product_type: r.product_type_ref },
      }))
      .filter((r) => {
        if (!term) return true;
        const member = r.members;
        return (
          r.account_number.toLowerCase().includes(term) ||
          (member?.full_name ?? '').toLowerCase().includes(term) ||
          (member?.member_number ?? '').toLowerCase().includes(term) ||
          (member?.mobile ?? '').toLowerCase().includes(term)
        );
      });

    res.json({
      items,
      totals: {
        accounts: items.length,
        active: items.filter((r) => r.status === 'active').length,
        balance: items.reduce((sum, r) => sum + Number(r.balance ?? 0), 0),
        maturity: items.reduce((sum, r) => sum + Number(r.maturity_amount ?? 0), 0),
      },
    });
  }),
);

router.post(
  '/accounts/statement',
  requirePermission('deposits', 'view'),
  wrap(async (req, res) => {
    const data = parse(
      z.object({ accountId: z.string().uuid(), from: z.string().optional(), to: z.string().optional() }),
      req.body,
    );

    const account = await queryOne(
      `SELECT da.*, m.id AS m_id, m.member_number, m.full_name, m.guardian_name, m.mobile, m.address, m.city,
              m.state, m.pincode,
              dp.code AS product_code, dp.name AS product_name, dp.product_type AS product_type_ref,
              dp.installment_frequency
         FROM deposit_accounts da
         JOIN members m ON m.id = da.member_id
         JOIN deposit_products dp ON dp.id = da.product_id
        WHERE da.id = ?`,
      [data.accountId],
    );
    if (!account) throw notFound('Deposit account not found');

    const where = ['deposit_account_id = ?'];
    const params = [data.accountId];
    if (data.from) {
      where.push('txn_date >= ?');
      params.push(data.from);
    }
    if (data.to) {
      where.push('txn_date <= ?');
      params.push(data.to);
    }
    const rows = await query(
      `SELECT * FROM deposit_transactions WHERE ${where.join(' AND ')} ORDER BY txn_date ASC, created_at ASC`,
      params,
    );

    const creditTypes = ['opening', 'collection', 'installment', 'deposit', 'interest', 'reversal_credit'];
    const credits = rows.filter((r) => creditTypes.includes(r.txn_type)).reduce((s, r) => s + Number(r.amount), 0);
    const debits = rows.filter((r) => !creditTypes.includes(r.txn_type)).reduce((s, r) => s + Number(r.amount), 0);
    const first = rows[0];
    const opening = first
      ? Number(first.balance_after) - (creditTypes.includes(first.txn_type) ? Number(first.amount) : -Number(first.amount))
      : Number(account.balance);

    res.json({
      account: {
        ...account,
        members: {
          id: account.m_id,
          member_number: account.member_number,
          full_name: account.full_name,
          guardian_name: account.guardian_name,
          mobile: account.mobile,
          address: account.address,
          city: account.city,
          state: account.state,
          pincode: account.pincode,
        },
        deposit_products: {
          code: account.product_code,
          name: account.product_name,
          product_type: account.product_type_ref,
          installment_frequency: account.installment_frequency,
        },
      },
      transactions: rows,
      summary: { opening, credits, debits, closing: Number(account.balance) },
    });
  }),
);

router.post(
  '/accounts/open',
  requirePermission('deposits', 'create'),
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        member_id: z.string().uuid(),
        product_id: z.string().uuid(),
        amount: z.coerce.number().min(0).default(0),
        installment_amount: z.coerce.number().min(0).optional(),
        tenure_months: z.coerce.number().int().min(1).max(240).optional(),
        opened_date: z.string().optional().or(z.literal('')),
        payment_mode: z.enum(['cash', 'bank']).default('cash'),
        nominee_name: z.string().optional().or(z.literal('')),
        remarks: z.string().optional().or(z.literal('')),
      }),
      req.body,
    );
    const result = await transaction((tx) => openDepositAccount(tx, req.user, data, clientIp(req)));
    res.json(result);
  }),
);

/* --------------------------------------------------------- transactions */

router.post(
  '/transactions/post',
  requirePermission('deposits', 'create'),
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        deposit_account_id: z.string().uuid(),
        txn_type: z.enum(['collection', 'installment', 'deposit', 'interest', 'maturity', 'closure', 'refund', 'penalty']),
        amount: z.coerce.number().min(0.01),
        payment_mode: z.enum(['cash', 'bank', 'transfer', 'adjustment']).default('cash'),
        collector_id: z.string().uuid().optional().or(z.literal('')),
        collection_date: z.string().optional().or(z.literal('')),
        txn_date: z.string().optional().or(z.literal('')),
        narration: z.string().optional().or(z.literal('')),
      }),
      req.body,
    );
    const result = await transaction((tx) => postDepositTransaction(tx, req.user, data, clientIp(req)));
    res.json(result);
  }),
);

router.post(
  '/transactions/reverse',
  requirePermission('deposits', 'approve'),
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        transaction_id: z.string().uuid(),
        reason: z.string().min(5, 'Give a clear reason (at least 5 characters)'),
        txn_date: z.string().optional().or(z.literal('')),
      }),
      req.body,
    );
    const result = await transaction((tx) => reverseDepositTransaction(tx, req.user, data, clientIp(req)));
    res.json(result);
  }),
);

export default router;
