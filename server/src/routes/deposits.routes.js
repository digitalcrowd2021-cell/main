import { requireSocietyBooks, resolveSociety } from '../lib/society-scope.js';
import { Router } from 'express';
import { z } from 'zod';
import { query, queryOne, transaction } from '../db.js';
import { parse, wrap, notFound } from '../lib/http.js';
import { requireAnyPermission, requirePermission } from '../lib/auth.js';
import { clientIp, money, newId, today } from '../lib/util.js';
import { writeAudit } from '../services/core.js';
import { openDepositAccount, postDepositTransaction, reverseDepositTransaction } from '../services/deposits.js';

const router = Router();
router.use(resolveSociety);

/* ------------------------------------------------------------- products */

router.post(
  '/products/list',
  requirePermission('deposits', 'view'),
  wrap(async (req, res) => {
    const rows = await query('SELECT * FROM deposit_products WHERE society_id=? ORDER BY product_type, code', [req.user.society_id]);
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
      await queryOne('SELECT id FROM deposit_products WHERE id = ? AND society_id=?', [data.id, req.user.society_id]).then((row) => {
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
    const societyId = req.user.society_id;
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

    const where = ['da.society_id = ?', 'm.society_id = da.society_id', 'dp.society_id = da.society_id',
      '(? IS NULL OR m.branch_id = ?)'];
    const params = [req.user.society_id, req.user.branch_id ?? null, req.user.branch_id ?? null];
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
        ORDER BY da.created_at DESC, da.id DESC`,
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
        WHERE da.id = ? AND da.society_id = ? AND m.society_id=da.society_id AND dp.society_id=da.society_id
          AND (? IS NULL OR m.branch_id = ?)`,
      [data.accountId, req.user.society_id, req.user.branch_id ?? null, req.user.branch_id ?? null],
    );
    if (!account) throw notFound('Deposit account not found');

    const where = ['deposit_account_id = ?', 'society_id = ?', 'member_id = ?', 'consolidated_into_txn_id IS NULL'];
    const params = [data.accountId, account.society_id, account.member_id];
    const prior = data.from && await queryOne(
      `SELECT balance_after FROM deposit_transactions WHERE ${where.join(' AND ')} AND txn_date < ?
       ORDER BY txn_date DESC, created_at DESC, id DESC LIMIT 1`, [...params, data.from],
    );
    if (data.from) {
      where.push('txn_date >= ?');
      params.push(data.from);
    }
    if (data.to) {
      where.push('txn_date <= ?');
      params.push(data.to);
    }
    const rows = await query(
      `SELECT * FROM deposit_transactions WHERE ${where.join(' AND ')} ORDER BY txn_date ASC, created_at ASC, id ASC`,
      params,
    );

    const creditTypes = ['opening', 'collection', 'installment', 'deposit', 'interest', 'reversal_credit', 'adjustment_credit', 'principal_correction_credit'];
    const credits = rows.filter((r) => creditTypes.includes(r.txn_type)).reduce((s, r) => s + Number(r.amount), 0);
    const debits = rows.filter((r) => !creditTypes.includes(r.txn_type)).reduce((s, r) => s + Number(r.amount), 0);
    const first = rows[0];
    const opening = first
      ? Number(first.balance_after) - (creditTypes.includes(first.txn_type) ? Number(first.amount) : -Number(first.amount))
      : Number(prior?.balance_after ?? 0);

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
      summary: { opening, credits, debits, closing: Number(rows.at(-1)?.balance_after ?? opening) },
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
  requireSocietyBooks,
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

/* ------------------------------------------------ FD Interest Rate Management */

router.get(
  '/fd-rates/list',
  requireAnyPermission([
    ['deposits', 'view'],
    ['ca_audit', 'view'],
  ]),
  wrap(async (req, res) => {
    const rows = await query(
      `SELECT r.*, dp.code AS product_code, dp.name AS product_name,
              u1.full_name AS created_by_name, u2.full_name AS updated_by_name
         FROM fd_interest_rates r
         LEFT JOIN deposit_products dp ON dp.id = r.product_id AND dp.society_id=r.society_id
         LEFT JOIN users u1 ON u1.id = r.created_by
         LEFT JOIN users u2 ON u2.id = r.updated_by
        WHERE r.society_id=? ORDER BY r.is_active DESC, r.effective_from DESC, r.min_tenure_months ASC`, [req.user.society_id],
    );
    res.json(rows);
  }),
);

router.post(
  '/fd-rates/save',
  requirePermission('deposits', 'create'),
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        id: z.string().uuid().optional(),
        product_id: z.string().uuid().optional().or(z.literal('')),
        min_tenure_months: z.coerce.number().int().min(1).max(360),
        max_tenure_months: z.coerce.number().int().min(1).max(360),
        member_category: z.enum(['all', 'general', 'senior_citizen', 'staff']).default('all'),
        interest_rate: z.coerce.number().min(0).max(30),
        effective_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        effective_to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal('')),
        is_active: z.boolean().default(true),
      }),
      req.body,
    );
    await transaction(async (tx) => {
      const societyId = req.user.society_id;
      if (data.product_id && !await tx.queryOne('SELECT id FROM deposit_products WHERE id=? AND society_id=?',
        [data.product_id, societyId])) throw notFound('Deposit product not found');
      if (data.id) {
        const prev = await tx.queryOne(`SELECT * FROM fd_interest_rates WHERE id = ? AND society_id=? FOR UPDATE`, [data.id, societyId]);
        if (!prev) throw notFound('FD interest rate not found');
        await tx.execute(
          `UPDATE fd_interest_rates
              SET product_id = ?, min_tenure_months = ?, max_tenure_months = ?, member_category = ?,
                  interest_rate = ?, effective_from = ?, effective_to = ?, is_active = ?, updated_by = ?
            WHERE id = ?`,
          [
            data.product_id || null,
            data.min_tenure_months,
            data.max_tenure_months,
            data.member_category,
            data.interest_rate,
            data.effective_from,
            data.effective_to || null,
            data.is_active ? 1 : 0,
            req.user.id,
            data.id,
          ],
        );
        await writeAudit(tx, req.user, {
          action: 'update',
          module: 'deposits',
          recordId: data.id,
          description: `Updated FD rate from ${prev.interest_rate}% to ${data.interest_rate}% (${data.min_tenure_months}-${data.max_tenure_months}m)`,
          oldValue: prev,
          newValue: data,
          ip: clientIp(req),
        });
      } else {
        const id = newId();
        await tx.execute(
          `INSERT INTO fd_interest_rates
            (id, society_id, product_id, min_tenure_months, max_tenure_months, member_category, interest_rate, effective_from, effective_to, is_active, created_by, updated_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            id,
            societyId,
            data.product_id || null,
            data.min_tenure_months,
            data.max_tenure_months,
            data.member_category,
            data.interest_rate,
            data.effective_from,
            data.effective_to || null,
            data.is_active ? 1 : 0,
            req.user.id,
            req.user.id,
          ],
        );
        await writeAudit(tx, req.user, {
          action: 'create',
          module: 'deposits',
          recordId: id,
          description: `Created FD rate ${data.interest_rate}% (${data.min_tenure_months}-${data.max_tenure_months}m, ${data.member_category})`,
          newValue: data,
          ip: clientIp(req),
        });
      }
    });
    res.json({ ok: true });
  }),
);

router.post(
  '/fd-reports',
  requireAnyPermission([
    ['deposits', 'view'],
    ['ca_audit', 'view'],
    ['reports', 'view'],
  ]),
  wrap(async (req, res) => {
    const scope = [req.user.society_id, req.user.branch_id ?? null, req.user.branch_id ?? null];
    const todayStr = today();
    const [accounts, interestTxns] = await Promise.all([
      query(
        `SELECT da.*, m.member_number, m.full_name, dp.code AS product_code, dp.name AS product_name
           FROM deposit_accounts da
           JOIN members m ON m.id = da.member_id
           JOIN deposit_products dp ON dp.id = da.product_id
          WHERE da.deposit_type='fixed' AND da.society_id=? AND m.society_id=da.society_id
            AND dp.society_id=da.society_id AND (? IS NULL OR m.branch_id=?)
          ORDER BY da.maturity_date ASC`, scope,
      ),
      query(
        `SELECT dt.deposit_account_id, COALESCE(SUM(dt.amount), 0) AS interest_paid
           FROM deposit_transactions dt
           JOIN deposit_accounts da ON da.id = dt.deposit_account_id
           JOIN members m ON m.id=da.member_id AND m.society_id=da.society_id
          WHERE da.deposit_type='fixed' AND da.society_id=? AND (? IS NULL OR m.branch_id=?)
            AND dt.society_id=da.society_id AND dt.member_id=da.member_id
            AND dt.txn_type='interest' AND dt.is_reversed=0 AND dt.consolidated_into_txn_id IS NULL
          GROUP BY dt.deposit_account_id`, scope,
      ),
    ]);

    const paidMap = new Map(interestTxns.map((r) => [r.deposit_account_id, money(r.interest_paid)]));
    const enriched = accounts.map((a) => {
      const paid = paidMap.get(a.id) ?? 0;
      const expectedInterest = money(Math.max(0, Number(a.maturity_amount ?? a.principal_amount) - Number(a.principal_amount ?? 0)));
      const payable = money(Math.max(0, expectedInterest - paid));
      return { ...a, interest_paid: paid, interest_payable: payable };
    });

    const activeFds = enriched.filter((a) => a.status === 'active');
    const maturedFds = enriched.filter((a) => a.status === 'matured' || (a.status === 'active' && a.maturity_date && a.maturity_date <= todayStr));
    const upcomingMaturity = activeFds.filter((a) => {
      if (!a.maturity_date) return false;
      const diffDays = (new Date(`${a.maturity_date}T00:00:00Z`).getTime() - new Date(`${todayStr}T00:00:00Z`).getTime()) / 86400000;
      return diffDays >= 0 && diffDays <= 90;
    });

    res.json({
      activeFds,
      maturedFds,
      upcomingMaturity,
      accounts: enriched,
      summary: {
        totalActivePrincipal: money(activeFds.reduce((s, a) => s + Number(a.balance ?? 0), 0)),
        totalFdLiability: money(activeFds.reduce((s, a) => s + Number(a.maturity_amount ?? a.balance ?? 0), 0)),
        totalInterestPayable: money(activeFds.reduce((s, a) => s + a.interest_payable, 0)),
        totalInterestPaid: money(enriched.reduce((s, a) => s + a.interest_paid, 0)),
      },
    });
  }),
);

export default router;
