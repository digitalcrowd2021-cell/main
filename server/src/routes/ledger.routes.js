import { shareStatement } from '../services/share-statement.js';
import { resolveSociety } from '../lib/society-scope.js';
import { Router } from 'express';
import { z } from 'zod';
import { query, queryOne } from '../db.js';
import { parse, wrap, notFound } from '../lib/http.js';
import { requirePermission } from '../lib/auth.js';
import { parseJson } from '../lib/util.js';

const router = Router();

router.post(
  '/member',
  resolveSociety,
  requirePermission('members', 'view'),
  wrap(async (req, res) => {
    const data = parse(z.object({ memberId: z.string().uuid(), from: z.string(), to: z.string() }), req.body);

    const member = await queryOne(
      `SELECT id, member_number, full_name, guardian_name, mobile, address, city, state, pincode, joined_date, status
         FROM members WHERE id = ? AND society_id = ? AND (? IS NULL OR branch_id = ?)`,
      [data.memberId, req.user.society_id, req.user.branch_id ?? null, req.user.branch_id ?? null],
    );
    if (!member) throw notFound('Member not found');

    const societyRow = await queryOne('SELECT * FROM societies WHERE id = ?', [req.user.society_id]);
    const society = societyRow
      ? {
          ...societyRow,
          working_days: parseJson(societyRow.working_days),
          holidays: parseJson(societyRow.holidays),
          interest_config: parseJson(societyRow.interest_config),
        }
      : null;

    const shareTxns = await shareStatement(req.user, data);
    const shareInflow = t => ['purchase', 'transfer_in', 'reversal_in', 'adjustment_credit'].includes(t.txn_type);

    const savingsAccounts = await query('SELECT * FROM savings_accounts WHERE member_id = ?', [data.memberId]);
    const accountIds = savingsAccounts.map((a) => a.id);

    let savingsTxns = [];
    if (accountIds.length > 0) {
      const placeholders = accountIds.map(() => '?').join(',');
      savingsTxns = await query(
        `SELECT txn_date, txn_type, amount, balance_after, receipt_number, txn_number, narration
           FROM savings_transactions
          WHERE consolidated_into_txn_id IS NULL AND savings_account_id IN (${placeholders}) AND txn_date >= ? AND txn_date <= ?
          ORDER BY txn_date`,
        [...accountIds, data.from, data.to],
      );
    }

    const loanApps = await query(
      `SELECT la.*, lp.code AS product_code, lp.name AS product_name
         FROM loan_applications la
         JOIN loan_products lp ON lp.id = la.product_id
        WHERE la.member_id = ?
        ORDER BY la.created_at DESC`,
      [data.memberId],
    );

    let schedulesByApp = new Map();
    let disbursedByApp = new Map();
    let repaymentsByApp = new Map();
    let loanDisbursementTxns = [];
    let loanRepaymentTxns = [];

    if (loanApps.length > 0) {
      const appIds = loanApps.map((a) => a.id);
      const placeholders = appIds.map(() => '?').join(',');
      const [scheduleRows, disbRows, repRows] = await Promise.all([
        query(
          `SELECT application_id, installment_no, due_date, principal, interest, total_due, paid_amount, status
             FROM loan_schedules WHERE application_id IN (${placeholders})`,
          appIds,
        ),
        query(
          `SELECT id, application_id, disbursement_number, amount, payment_mode, txn_date, status, remarks
             FROM loan_disbursements
            WHERE application_id IN (${placeholders}) AND status = 'completed'
            ORDER BY txn_date ASC, created_at ASC`,
          appIds,
        ),
        query(
          `SELECT id, application_id, txn_number, receipt_number, amount, principal_component, payment_mode, txn_date, narration
             FROM loan_repayments
            WHERE application_id IN (${placeholders}) AND is_reversed = 0
            ORDER BY txn_date ASC, created_at ASC`,
          appIds,
        ),
      ]);

      for (const s of scheduleRows) {
        const list = schedulesByApp.get(s.application_id) ?? [];
        list.push(s);
        schedulesByApp.set(s.application_id, list);
      }
      for (const d of disbRows) {
        disbursedByApp.set(d.application_id, (disbursedByApp.get(d.application_id) ?? 0) + Number(d.amount));
        const dt = String(d.txn_date).slice(0, 10);
        if (dt >= data.from && dt <= data.to) {
          loanDisbursementTxns.push({ ...d, txn_date: dt });
        }
      }
      for (const r of repRows) {
        const prev = repaymentsByApp.get(r.application_id) ?? { total: 0, principal: 0 };
        repaymentsByApp.set(r.application_id, {
          total: prev.total + Number(r.amount),
          principal: prev.principal + Number(r.principal_component ?? 0),
        });
        const dt = String(r.txn_date).slice(0, 10);
        if (dt >= data.from && dt <= data.to) {
          loanRepaymentTxns.push({ ...r, txn_date: dt });
        }
      }
    }

    const shareRows = shareTxns.map((t) => {
      const inflow = shareInflow(t);
      return {
        date: t.txn_date,
        section: 'share',
        particulars:
          t.txn_type === 'purchase'
            ? `Share purchase — ${t.shares_count} shares @ ${t.share_value}`
            : `Share ${t.txn_type.replace('_', ' ')} — ${t.shares_count} shares`,
        reference: t.txn_number,
        debit: inflow ? 0 : Number(t.amount),
        credit: inflow ? Number(t.amount) : 0,
        balance: Number(t.balance_shares) * Number(t.share_value),
      };
    });

    const savingsRows = savingsTxns.map((t) => {
      const credit = ['deposit', 'interest', 'transfer_in', 'adjustment_credit', 'reversal_credit', 'principal_correction_credit'].includes(t.txn_type);
      return {
        date: t.txn_date,
        section: 'savings',
        particulars: t.narration ?? `Savings ${t.txn_type.replace('_', ' ')}`,
        reference: t.receipt_number || t.txn_number,
        debit: credit ? 0 : Number(t.amount),
        credit: credit ? Number(t.amount) : 0,
        balance: Number(t.balance_after),
      };
    });

    const appNumberById = new Map(loanApps.map((l) => [l.id, l.application_number]));

    const loans = loanApps.map((l) => {
      const schedule = (schedulesByApp.get(l.id) ?? []).slice().sort((a, b) => a.installment_no - b.installment_no);
      const demand = schedule.reduce((s, r) => s + Number(r.total_due), 0);
      const paid = schedule.reduce((s, r) => s + Number(r.paid_amount), 0);
      const requestedAmt = Number(l.requested_amount ?? 0);
      const approvedAmt = l.approved_amount != null ? Number(l.approved_amount) : null;
      const disbursedAmt = disbursedByApp.get(l.id) ?? 0;
      const remainingDisbAmt = approvedAmt != null ? Math.max(0, approvedAmt - disbursedAmt) : null;
      const principalPaid = repaymentsByApp.get(l.id)?.principal ?? 0;
      const outstanding =
        disbursedAmt <= 0
          ? 0
          : approvedAmt != null && disbursedAmt < approvedAmt
            ? Math.max(0, disbursedAmt - principalPaid)
            : Math.max(0, demand - paid);

      return {
        ...l,
        requested_amount: requestedAmt,
        approved_amount: approvedAmt,
        disbursed_amount: disbursedAmt,
        remaining_disbursement_amount: remainingDisbAmt,
        loan_products: { code: l.product_code, name: l.product_name },
        schedule,
        demand,
        paid,
        outstanding,
      };
    });

    const loanRows = [
      ...loanDisbursementTxns.map((d) => ({
        date: d.txn_date,
        section: 'loan',
        particulars: `Loan disbursement — ${appNumberById.get(d.application_id) ?? ''} (${d.payment_mode})`,
        reference: d.disbursement_number,
        debit: Number(d.amount),
        credit: 0,
        balance: Number(d.amount),
      })),
      ...loanRepaymentTxns.map((r) => ({
        date: r.txn_date,
        section: 'loan',
        particulars: r.narration ?? `Loan repayment — ${appNumberById.get(r.application_id) ?? ''}`,
        reference: r.receipt_number || r.txn_number,
        debit: 0,
        credit: Number(r.amount),
        balance: Number(r.amount),
      })),
    ];

    const rows = [...shareRows, ...savingsRows, ...loanRows].sort((a, b) =>
      String(a.date).localeCompare(String(b.date)),
    );

    res.json({
      member,
      society,
      savingsAccounts,
      loans,
      rows,
      totals: {
        debit: rows.reduce((s, r) => s + r.debit, 0),
        credit: rows.reduce((s, r) => s + r.credit, 0),
        shareValue: shareTxns.reduce(
          (s, t) => (shareInflow(t) ? s + Number(t.amount) : s - Number(t.amount)),
          0,
        ),
        savingsBalance: savingsAccounts.reduce((s, a) => s + Number(a.balance), 0),
        loanOutstanding: loans.reduce((s, l) => s + l.outstanding, 0),
      },
    });
  }),
);

export default router;
