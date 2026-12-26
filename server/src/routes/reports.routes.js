import { resolveSociety } from '../lib/society-scope.js';
import { Router } from 'express';
import { z } from 'zod';
import { query, queryOne } from '../db.js';
import { parse, wrap } from '../lib/http.js';
import { requirePermission, requireAnyPermission } from '../lib/auth.js';
import { today } from '../lib/util.js';

const router = Router();
router.use(resolveSociety);
const reportScope = req => [req.user.society_id, req.user.branch_id ?? null, req.user.branch_id ?? null];

function daysBetween(from, to) {
  const a = new Date(`${from}T00:00:00`);
  const b = new Date(`${to}T00:00:00`);
  return Math.max(0, Math.floor((b.getTime() - a.getTime()) / 86_400_000));
}

router.post(
  '/deposits',
  requireAnyPermission([['reports', 'view'], ['deposits', 'view']]),
  wrap(async (req, res) => {
    const data = parse(z.object({ from: z.string().optional(), to: z.string().optional() }), req.body ?? {});
    const from = data.from ?? '1900-01-01';
    const to = data.to ?? '2999-12-31';

    const [accounts, txnAgg] = await Promise.all([
      query(
        `SELECT da.*, m.member_number, m.full_name, dp.code AS product_code, dp.name AS product_name, dp.product_type
           FROM deposit_accounts da
           JOIN members m ON m.id = da.member_id
           JOIN deposit_products dp ON dp.id = da.product_id
          WHERE da.society_id=? AND m.society_id=da.society_id AND dp.society_id=da.society_id
            AND (? IS NULL OR m.branch_id=?)
          ORDER BY da.opened_date DESC`,
        reportScope(req),
      ),
      queryOne(
        `SELECT COUNT(*) AS cnt,
                COALESCE(SUM(dt.amount), 0) AS total,
                COALESCE(SUM(CASE WHEN dt.payment_mode = 'cash' THEN dt.amount ELSE 0 END), 0) AS cash,
                COALESCE(SUM(CASE WHEN dt.payment_mode = 'bank' THEN dt.amount ELSE 0 END), 0) AS bank
           FROM deposit_transactions dt
           JOIN deposit_accounts da ON da.id = dt.deposit_account_id
           JOIN members m ON m.id=da.member_id AND m.society_id=da.society_id
          WHERE da.society_id=? AND (? IS NULL OR m.branch_id=?)
            AND dt.society_id=da.society_id AND dt.member_id=m.id AND dt.consolidated_into_txn_id IS NULL
            AND COALESCE(dt.is_reversed, 0) = 0
            AND dt.txn_type IN ('opening', 'collection', 'installment', 'deposit')
            AND dt.txn_date >= ? AND dt.txn_date <= ?`,
        [...reportScope(req), from, to],
      ),
    ]);
    const shapedAccounts = accounts.map((a) => ({
      ...a,
      members: { member_number: a.member_number, full_name: a.full_name },
      deposit_products: { code: a.product_code, name: a.product_name, product_type: a.product_type },
    }));

    const byType = ['daily', 'fixed', 'recurring'].map((type) => {
      const own = shapedAccounts.filter((a) => a.deposit_type === type);
      return {
        type,
        accounts: own.length,
        active: own.filter((a) => a.status === 'active').length,
        balance: own.reduce((s, a) => s + Number(a.balance ?? 0), 0),
        maturity: own.reduce((s, a) => s + Number(a.maturity_amount ?? 0), 0),
      };
    });

    const maturityPipeline = shapedAccounts
      .filter((a) => a.maturity_date && a.status === 'active')
      .sort((a, b) => String(a.maturity_date).localeCompare(String(b.maturity_date)))
      .slice(0, 50);

    res.json({
      byType,
      accounts: shapedAccounts,
      maturityPipeline,
      collections: {
        total: Number(txnAgg?.total ?? 0),
        cash: Number(txnAgg?.cash ?? 0),
        bank: Number(txnAgg?.bank ?? 0),
        count: Number(txnAgg?.cnt ?? 0),
      },
    });
  }),
);

router.post(
  '/loans',
  requireAnyPermission([['reports', 'view'], ['loans', 'view']]),
  wrap(async (req, res) => {
    const data = parse(
      z.object({ asOf: z.string().optional(), from: z.string().optional(), to: z.string().optional() }),
      req.body ?? {},
    );
    const asOf = data.asOf ?? data.to ?? today();
    const from = data.from ?? '1900-01-01';
    const to = data.to ?? '2999-12-31';

    const applications = await query(
      `SELECT la.*,
              COALESCE(ld_agg.completed_total, 0) AS actual_disbursed_amount,
              COALESCE(ld_agg.pending_total, 0) AS pending_disbursement_amount,
              m.member_number, m.full_name, lp.code AS product_code, lp.name AS product_name
         FROM loan_applications la
         JOIN members m ON m.id = la.member_id
         JOIN loan_products lp ON lp.id = la.product_id
         LEFT JOIN (
           SELECT application_id,
                  SUM(CASE WHEN status = 'completed' THEN amount ELSE 0 END) AS completed_total,
                  SUM(CASE WHEN status = 'pending' THEN amount ELSE 0 END) AS pending_total
             FROM loan_disbursements WHERE society_id=?
            GROUP BY application_id
         ) ld_agg ON ld_agg.application_id = la.id
        WHERE la.society_id=? AND m.society_id=la.society_id AND lp.society_id=la.society_id
          AND (? IS NULL OR m.branch_id=?)
        ORDER BY la.created_at DESC`, [req.user.society_id, ...reportScope(req)],
    ).then((rows) =>
      rows.map((r) => {
        const approvedAmt = r.approved_amount != null ? Number(r.approved_amount) : null;
        const disbursedAmt = Number(r.actual_disbursed_amount ?? 0);
        const remainingAmt = approvedAmt != null ? Math.max(0, approvedAmt - disbursedAmt) : 0;
        return {
          ...r,
          requested_amount: Number(r.requested_amount ?? 0),
          approved_amount: approvedAmt,
          disbursed_amount: disbursedAmt,
          remaining_disbursement_amount: remainingAmt,
          pending_disbursement_amount: Number(r.pending_disbursement_amount ?? 0),
          members: { member_number: r.member_number, full_name: r.full_name },
          loan_products: { code: r.product_code, name: r.product_name },
        };
      }),
    );

    const scheduleRows = await query(
      `SELECT ls.*, la.id AS app_id, la.application_number, la.status AS app_status,
              la.requested_amount, la.approved_amount,
              COALESCE(ld_agg.completed_total, 0) AS actual_disbursed_amount,
              m.member_number, m.full_name
         FROM loan_schedules ls
         JOIN loan_applications la ON la.id = ls.application_id
         JOIN members m ON m.id = la.member_id
         LEFT JOIN (
           SELECT application_id,
                  SUM(CASE WHEN status = 'completed' THEN amount ELSE 0 END) AS completed_total
             FROM loan_disbursements WHERE society_id=?
            GROUP BY application_id
         ) ld_agg ON ld_agg.application_id = la.id
        WHERE la.society_id=? AND m.society_id=la.society_id AND (? IS NULL OR m.branch_id=?) AND ls.due_date <= ?
          AND la.status IN ('partially_disbursed', 'disbursed', 'active')
          AND COALESCE(ld_agg.completed_total, 0) > 0`,
      [req.user.society_id, ...reportScope(req), asOf],
    );

    const repayments = await query(
      `SELECT amount, principal_component, interest_component, penalty_component, txn_date, member_id, is_reversed
         FROM loan_repayments lr
        WHERE lr.society_id=? AND EXISTS (SELECT 1 FROM members m WHERE m.id=lr.member_id
          AND m.society_id=lr.society_id AND (? IS NULL OR m.branch_id=?))
          AND txn_date >= ? AND txn_date <= ? AND is_reversed = 0 AND consolidated_into_txn_id IS NULL`,
      [...reportScope(req), from, to],
    );

    const overdue = scheduleRows
      .map((s) => ({
        ...s,
        loan_applications: {
          id: s.app_id,
          application_number: s.application_number,
          status: s.app_status,
          requested_amount: Number(s.requested_amount ?? 0),
          approved_amount: s.approved_amount != null ? Number(s.approved_amount) : null,
          disbursed_amount: Number(s.actual_disbursed_amount ?? 0),
          members: { member_number: s.member_number, full_name: s.full_name },
        },
        overdue_amount: Number(s.total_due) - Number(s.paid_amount),
        days_overdue: daysBetween(s.due_date, asOf),
      }))
      .filter((s) => s.overdue_amount > 0 && s.days_overdue > 0);

    const bucket = (min, max) => ({
      amount: overdue
        .filter((s) => s.days_overdue > min && (max === null || s.days_overdue <= max))
        .reduce((sum, s) => sum + s.overdue_amount, 0),
      count: overdue.filter((s) => s.days_overdue > min && (max === null || s.days_overdue <= max)).length,
    });
    const aging = [
      { bucket: '0–30', ...bucket(-1, 30) },
      { bucket: '31–60', ...bucket(30, 60) },
      { bucket: '61–90', ...bucket(60, 90) },
      { bucket: '90+', ...bucket(90, null) },
    ];

    const atRiskMap = new Map();
    for (const s of overdue) {
      const key = s.app_id;
      const prev = atRiskMap.get(key);
      atRiskMap.set(key, {
        member: s.full_name ?? '—',
        member_number: s.member_number ?? '—',
        loan: s.application_number ?? '—',
        amount: (prev?.amount ?? 0) + s.overdue_amount,
        days: Math.max(prev?.days ?? 0, s.days_overdue),
        installments: (prev?.installments ?? 0) + 1,
      });
    }
    const atRisk = Array.from(atRiskMap.values()).sort((a, b) => b.amount - a.amount);

    res.json({
      applications,
      overdue,
      aging,
      atRisk,
      period: {
        interest: repayments.reduce((s, r) => s + Number(r.interest_component ?? 0), 0),
        penalty: repayments.reduce((s, r) => s + Number(r.penalty_component ?? 0), 0),
        principal: repayments.reduce((s, r) => s + Number(r.principal_component ?? 0), 0),
        collected: repayments.reduce((s, r) => s + Number(r.amount ?? 0), 0),
        count: repayments.length,
      },
      portfolio: {
        applications: applications.length,
        approved: applications.filter((a) => ['approved', 'partially_disbursed', 'disbursed', 'closed'].includes(a.status)).length,
        requested: applications.reduce((s, a) => s + Number(a.requested_amount ?? 0), 0),
        sanctioned: applications.reduce((s, a) => s + Number(a.approved_amount ?? 0), 0),
        disbursed: applications.reduce((s, a) => s + Number(a.disbursed_amount ?? 0), 0),
        remaining_disbursement: applications.reduce((s, a) => s + Number(a.remaining_disbursement_amount ?? 0), 0),
        collected: repayments.reduce((s, r) => s + Number(r.amount ?? 0), 0),
        overdue: overdue.reduce((s, r) => s + r.overdue_amount, 0),
        defaulters: atRisk.length,
      },
    });
  }),
);

export default router;
