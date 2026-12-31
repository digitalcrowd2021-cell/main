import { Router } from 'express';
import { z } from 'zod';
import { query, queryOne, execute, transaction } from '../db.js';
import { badRequest, parse, wrap, notFound } from '../lib/http.js';
import { requirePermission, requireAnyPermission } from '../lib/auth.js';
import { clientIp, money, newId } from '../lib/util.js';
import { resolveSociety } from '../lib/society-scope.js';
import {
  calculateEmiSchedulePreview,
  computeRepaymentAllocation,
  confirmLoanTerms,
  createLoanApplication,
  decideLoanApplication,
  disburseLoan,
  previewLoanSchedule,
  resolveLoanDisbursement,
  recordLoanRepayment,
} from '../services/loans.js';
import { addDaysIso, buildScheduleRows, computeMaturityDate, computeUpfrontInterest, daysBetweenIso, toIsoDate } from '../services/loan-math.js';
import { addMonths, today } from '../lib/util.js';
import { writeAudit } from '../services/core.js';
import { buildLoanDocumentationData, generateLoanDocumentationPdf } from '../services/loan-documentation-pdf.js';
import { resolveEffectiveRoundingPolicy } from '../services/emi-rounding.js';

const router = Router();
router.use(resolveSociety);

const scopeParams = req => [req.user.society_id, req.user.branch_id ?? null, req.user.branch_id ?? null];
const loanScope = 'la.society_id=? AND m.society_id=la.society_id AND (? IS NULL OR m.branch_id=?)';

async function requireApplication(req, id) {
  const found = await queryOne(
    `SELECT la.id FROM loan_applications la JOIN members m ON m.id=la.member_id
      WHERE la.id=? AND ${loanScope}`, [id, ...scopeParams(req)]);
  if (!found) throw notFound('Loan application not found');
}

async function requireMember(req, id) {
  if (!await queryOne(
    'SELECT id FROM members WHERE id=? AND society_id=? AND (? IS NULL OR branch_id=?) AND deleted_at IS NULL',
    [id, ...scopeParams(req)])) throw notFound('Member not found');
}

const loanProductSchema = z.object({
  code: z.string().min(1, 'Code is required'),
  name: z.string().min(2, 'Name is required'),
  interest_method: z.enum(['flat', 'reducing']),
  interest_rate: z.coerce.number().min(0).max(60),
  repayment_frequency: z.enum(['daily', 'weekly', 'monthly']).default('monthly'),
  interest_period: z.enum(['annual', 'monthly', 'daily']).default('annual'),
  processing_fee_rate: z.coerce.number().min(0).max(20).default(0),
  late_penalty_rate: z.coerce.number().min(0).max(50).default(0),
  max_amount: z.coerce.number().min(0).optional(),
  tenure_months: z.coerce.number().int().min(0).max(360).optional(),
  tenure_days: z.coerce.number().int().min(0).max(3650).optional(),
  max_tenure_months: z.coerce.number().int().min(0).max(360).optional(),
  max_tenure_days: z.coerce.number().int().min(0).max(3650).optional(),
  is_active: z.boolean().default(true),
});

const guarantorSchema = z.object({
  member_id: z.string().uuid().optional().or(z.literal('')),
  full_name: z.string().min(2, 'Guarantor name is required'),
  relationship: z.string().optional().or(z.literal('')),
  mobile: z.string().optional().or(z.literal('')),
  address: z.string().optional().or(z.literal('')),
});

const loanDocumentSchema = z.object({
  doc_type: z.string().min(1),
  party: z.enum(['borrower', 'guarantor']).default('borrower'),
  reference: z.string().optional().or(z.literal('')),
  is_received: z.boolean().default(false),
  remarks: z.string().optional().or(z.literal('')),
});

const loanApplicationSchema = z.object({
  member_id: z.string().uuid({ message: 'Select a member' }),
  product_id: z.string().uuid({ message: 'Select a loan product' }),
  requested_amount: z.coerce.number().min(1),
  tenure_months: z.coerce.number().int().min(0).max(360).default(0),
  tenure_days: z.coerce.number().int().min(0).max(3650).default(0),
  interest_method: z.enum(['flat', 'reducing']).optional(),
  interest_rate: z.coerce.number().min(0).max(60).optional(),
  repayment_frequency: z.enum(['daily', 'weekly', 'monthly']).optional(),
  interest_period: z.enum(['annual', 'monthly', 'daily']).optional(),
  repayment_weekday: z.coerce.number().int().min(0).max(6).optional(),
  repayment_day_of_month: z.coerce.number().int().min(1).max(28).optional(),
  processing_fee_amount: z.coerce.number().min(0).optional(),
  late_penalty_rate: z.coerce.number().min(0).max(50).optional(),
  purpose: z.string().optional().or(z.literal('')),
  applied_date: z.string().optional().or(z.literal('')),
  first_due_date: z.string().optional().or(z.literal('')),
  guarantors: z.array(guarantorSchema).default([]),
  documents: z.array(loanDocumentSchema).default([]),
});

/* -------------------------------------------------------------- products */

router.post(
  '/products/list',
  requirePermission('loans', 'view'),
  wrap(async (req, res) => {
    const rows = await query('SELECT * FROM loan_products WHERE society_id=? ORDER BY code', [req.user.society_id]);
    res.json(rows);
  }),
);

router.post(
  '/products/save',
  requirePermission('loans', 'create'),
  wrap(async (req, res) => {
    const data = parse(z.object({ id: z.string().uuid().optional(), values: loanProductSchema }), req.body);
    if (data.id) {
      const existing = await queryOne('SELECT id FROM loan_products WHERE id = ? AND society_id=?', [data.id, req.user.society_id]);
      if (!existing) throw notFound('Loan product not found');
      const v = data.values;
      await execute(
        `UPDATE loan_products SET code=?, name=?, interest_method=?, interest_rate=?, repayment_frequency=?, interest_period=?,
            processing_fee_rate=?, late_penalty_rate=?, max_amount=?, tenure_months=?, tenure_days=?, max_tenure_months=?, max_tenure_days=?, is_active=? WHERE id = ?`,
        [
          v.code, v.name, v.interest_method, v.interest_rate, v.repayment_frequency, v.interest_period,
          v.processing_fee_rate, v.late_penalty_rate, v.max_amount ?? null, v.tenure_months ?? null, v.tenure_days ?? 0, v.max_tenure_months ?? null, v.max_tenure_days ?? null, v.is_active ? 1 : 0, data.id,
        ],
      );
      return res.json({ ok: true });
    }
    const societyId = req.user.society_id;
    const v = data.values;
    await execute(
      `INSERT INTO loan_products (id, society_id, code, name, interest_method, interest_rate, repayment_frequency, interest_period,
          processing_fee_rate, late_penalty_rate, max_amount, tenure_months, tenure_days, max_tenure_months, max_tenure_days, is_active)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        newId(), societyId, v.code, v.name, v.interest_method, v.interest_rate, v.repayment_frequency, v.interest_period,
        v.processing_fee_rate, v.late_penalty_rate, v.max_amount ?? null, v.tenure_months ?? null, v.tenure_days ?? 0, v.max_tenure_months ?? null, v.max_tenure_days ?? null, v.is_active ? 1 : 0,
      ],
    );
    res.json({ ok: true });
  }),
);

/* ---------------------------------------------------------- applications */

router.post(
  '/applications/list',
  requirePermission('loans', 'view'),
  wrap(async (req, res) => {
    const data = parse(z.object({ status: z.string().optional(), search: z.string().optional() }), req.body ?? {});
    const where = [loanScope];
    const params = scopeParams(req);
    if (data.status && data.status !== 'all') {
      where.push('la.status = ?');
      params.push(data.status);
    }
    const rows = await query(
      `SELECT la.*,
              COALESCE(ld_agg.completed_total, 0) AS actual_disbursed_amount,
              COALESCE(ld_agg.pending_total, 0) AS pending_disbursement_amount,
              COALESCE(ld_agg.completed_count, 0) AS disbursement_count,
              m.member_number AS member_number, m.full_name AS member_full_name, m.mobile AS member_mobile,
              lp.code AS product_code, lp.name AS product_name
         FROM loan_applications la
         JOIN members m ON m.id = la.member_id
         JOIN loan_products lp ON lp.id = la.product_id AND lp.society_id=la.society_id
         LEFT JOIN (
           SELECT application_id,
                  SUM(CASE WHEN status = 'completed' THEN amount ELSE 0 END) AS completed_total,
                  SUM(CASE WHEN status = 'pending' THEN amount ELSE 0 END) AS pending_total,
                  SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed_count
             FROM loan_disbursements
            GROUP BY application_id
         ) ld_agg ON ld_agg.application_id = la.id
         ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
        ORDER BY la.created_at DESC
        LIMIT 300`,
      params,
    );

    const term = data.search?.trim().toLowerCase();
    const items = rows
      .map((r) => {
        const approvedAmt = r.approved_amount != null ? money(r.approved_amount) : null;
        const disbursedAmt = money(r.actual_disbursed_amount ?? 0);
        const remainingAmt = approvedAmt != null ? money(Math.max(0, approvedAmt - disbursedAmt)) : null;
        const normalizedStatus =
          approvedAmt != null && disbursedAmt <= 0 && ['disbursed', 'partially_disbursed'].includes(r.status)
            ? 'approved'
            : r.status;
        return {
          ...r,
          status: normalizedStatus,
          requested_amount: money(r.requested_amount),
          approved_amount: approvedAmt,
          disbursed_amount: disbursedAmt,
          remaining_disbursement_amount: remainingAmt,
          pending_disbursement_amount: money(r.pending_disbursement_amount ?? 0),
          disbursement_count: Number(r.disbursement_count ?? 0),
          members: { member_number: r.member_number, full_name: r.member_full_name, mobile: r.member_mobile },
          loan_products: { code: r.product_code, name: r.product_name },
        };
      })
      .filter((r) => {
        if (!term) return true;
        const m = r.members;
        return (
          r.application_number.toLowerCase().includes(term) ||
          (m?.full_name ?? '').toLowerCase().includes(term) ||
          (m?.member_number ?? '').toLowerCase().includes(term)
        );
      });
    res.json(items);
  }),
);

router.post(
  '/applications/get',
  requirePermission('loans', 'view'),
  wrap(async (req, res) => {
    const data = parse(z.object({ id: z.string().uuid() }), req.body);
    const application = await queryOne(
      `SELECT la.*, m.id AS m_id, m.member_number, m.full_name AS member_full_name, m.mobile AS member_mobile,
              m.address, m.city, m.state,
              lp.code AS product_code, lp.name AS product_name, lp.interest_method AS product_interest_method
         FROM loan_applications la
         JOIN members m ON m.id = la.member_id
         JOIN loan_products lp ON lp.id = la.product_id AND lp.society_id=la.society_id
        WHERE la.id = ? AND ${loanScope}`,
      [data.id, ...scopeParams(req)],
    );
    if (!application) throw notFound('Loan application not found');

    const [guarantors, documents, schedule, disbursements] = await Promise.all([
      query('SELECT * FROM loan_guarantors WHERE application_id = ? ORDER BY created_at', [data.id]),
      query('SELECT * FROM loan_documents WHERE application_id = ? ORDER BY created_at', [data.id]),
      query('SELECT * FROM loan_schedules WHERE application_id = ? ORDER BY installment_no', [data.id]),
      query(
        `SELECT ld.*, u.full_name AS disbursed_by_name, je.voucher_number
           FROM loan_disbursements ld
           LEFT JOIN users u ON u.id = ld.disbursed_by
           LEFT JOIN journal_entries je ON je.id = ld.journal_entry_id
          WHERE ld.application_id = ?
          ORDER BY ld.txn_date DESC, ld.created_at DESC`,
        [data.id],
      ),
    ]);

    const disbursedAmt = money(
      disbursements.reduce((sum, d) => (d.status === 'completed' ? sum + Number(d.amount) : sum), 0),
    );
    const pendingDisbAmt = money(
      disbursements.reduce((sum, d) => (d.status === 'pending' ? sum + Number(d.amount) : sum), 0),
    );
    const approvedAmt = application.approved_amount != null ? money(application.approved_amount) : null;
    const remainingDisbAmt = approvedAmt != null ? money(Math.max(0, approvedAmt - disbursedAmt)) : null;
    const normalizedStatus =
      approvedAmt != null && disbursedAmt <= 0 && ['disbursed', 'partially_disbursed'].includes(application.status)
        ? 'approved'
        : application.status;

    res.json({
      application: {
        ...application,
        status: normalizedStatus,
        requested_amount: money(application.requested_amount),
        approved_amount: approvedAmt,
        disbursed_amount: disbursedAmt,
        remaining_disbursement_amount: remainingDisbAmt,
        pending_disbursement_amount: pendingDisbAmt,
        members: {
          id: application.m_id,
          member_number: application.member_number,
          full_name: application.member_full_name,
          mobile: application.member_mobile,
          address: application.address,
          city: application.city,
          state: application.state,
        },
        loan_products: {
          code: application.product_code,
          name: application.product_name,
          interest_method: application.product_interest_method,
        },
      },
      guarantors,
      documents,
      schedule,
      disbursements,
    });
  }),
);

router.post(
  '/applications/create',
  requirePermission('loans', 'create'),
  wrap(async (req, res) => {
    const data = parse(loanApplicationSchema, req.body);
    await requireMember(req, data.member_id);
    for (const guarantor of data.guarantors) {
      if (guarantor.member_id) await requireMember(req, guarantor.member_id);
    }
    if (!await queryOne('SELECT id FROM loan_products WHERE id=? AND society_id=?', [data.product_id, req.user.society_id])) {
      throw notFound('Loan product not found');
    }
    const result = await transaction((tx) => createLoanApplication(tx, req.user, data, clientIp(req)));
    res.json(result);
  }),
);

router.post(
  '/applications/decide',
  requirePermission('loans', 'approve'),
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        application_id: z.string().uuid(),
        decision: z.enum(['approve', 'reject', 'review']),
        approved_amount: z.coerce.number().min(1).optional(),
        repayment_frequency: z.enum(['daily', 'weekly', 'monthly']).optional(),
        interest_period: z.enum(['annual', 'monthly', 'daily']).optional(),
        first_due_date: z.string().optional().or(z.literal('')),
        remarks: z.string().optional().or(z.literal('')),
      }),
      req.body,
    );
    await requireApplication(req, data.application_id);
    const result = await transaction((tx) => decideLoanApplication(tx, req.user, data, clientIp(req)));
    res.json(result);
  }),
);

router.post(
  '/applications/confirm-terms',
  requirePermission('loans', 'approve'),
  wrap(async (req, res) => {
    const data = parse(z.object({ application_id: z.string().uuid() }), req.body);
    await requireApplication(req, data.application_id);
    const result = await transaction((tx) => confirmLoanTerms(tx, req.user, data, clientIp(req)));
    res.json(result);
  }),
);

router.post(
  '/applications/preview-schedule',
  requirePermission('loans', 'view'),
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        principal_amount: z.coerce.number().positive(),
        interest_rate: z.coerce.number().min(0).max(60),
        interest_method: z.enum(['flat', 'reducing']).default('reducing'),
        interest_period: z.enum(['annual', 'monthly', 'daily']).default('annual'),
        day_count_convention: z.enum(['actual_365', 'actual_360']).default('actual_365'),
        tenure_months: z.coerce.number().int().min(1).max(360),
        repayment_frequency: z.enum(['daily', 'weekly', 'monthly']).default('monthly'),
        start_date: z.string().optional(),
        first_due_date: z.string().optional().or(z.literal('')),
        weekday: z.coerce.number().int().min(0).max(6).optional(),
        day_of_month: z.coerce.number().int().min(1).max(28).optional(),
      }),
      req.body,
    );
    const result = previewLoanSchedule({
      principalAmount: data.principal_amount,
      annualRate: data.interest_rate,
      interestMethod: data.interest_method,
      interestPeriod: data.interest_period,
      dayCountConvention: data.day_count_convention,
      tenureMonths: data.tenure_months,
      frequency: data.repayment_frequency,
      startDate: data.start_date,
      firstDueDate: data.first_due_date || null,
      weekday: data.weekday ?? null,
      dayOfMonth: data.day_of_month ?? null,
    });
    res.json(result);
  }),
);

router.post(
  '/emi-calculator/calculate',
  requirePermission('loans', 'view'),
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        product_id: z.string().uuid().optional().or(z.literal('')),
        principal_amount: z.coerce.number().positive('Loan amount must be greater than zero'),
        interest_rate: z.coerce.number().min(0, 'Interest rate cannot be negative').max(100),
        interest_method: z.enum(['flat', 'reducing']).default('reducing'),
        interest_period: z.enum(['annual', 'monthly']).default('annual'),
        day_count_convention: z.enum(['actual_365', 'actual_360']).default('actual_365'),
        tenure_months: z.coerce.number().int().min(0).max(360).default(0),
        tenure_days: z.coerce.number().int().min(0).max(3650).default(0),
        repayment_frequency: z.enum(['daily', 'weekly', 'monthly']).default('monthly'),
        proposed_disbursement_date: z.string().optional().or(z.literal('')),
        interest_collection_policy: z.enum(['periodic', 'upfront_only', 'upfront_and_periodic']).default('periodic'),
        upfront_days: z.coerce.number().int().min(0).max(3650).optional(),
        applicable_charges: z.coerce.number().min(0).optional(),
      }),
      req.body,
    );

    if (data.tenure_months === 0 && data.tenure_days === 0) {
      throw badRequest('Loan tenure must be at least 1 month or 1 day.');
    }

    let product = null;
    if (data.product_id) {
      product = await queryOne('SELECT * FROM loan_products WHERE id = ? AND society_id = ?', [
        data.product_id,
        req.user.society_id,
      ]);
      if (!product) throw notFound('Loan product not found');
      if (product.max_amount != null && Number(data.principal_amount) > Number(product.max_amount)) {
        throw badRequest(`Loan amount exceeds product maximum of ₹${Number(product.max_amount).toLocaleString('en-IN')}`);
      }
      if (product.max_tenure_months != null && Number(data.tenure_months) > Number(product.max_tenure_months)) {
        throw badRequest(`Tenure months (${data.tenure_months}) exceeds product maximum of ${product.max_tenure_months} months`);
      }
      if (product.max_tenure_days != null && Number(data.tenure_days) > Number(product.max_tenure_days)) {
        throw badRequest(`Tenure days (${data.tenure_days}) exceeds product maximum of ${product.max_tenure_days} days`);
      }
    }

    const applicableCharges =
      data.applicable_charges != null
        ? money(data.applicable_charges)
        : product
          ? money((money(data.principal_amount) * Number(product.processing_fee_rate ?? 0)) / 100)
          : 0;

    const roundingConfig = await resolveEffectiveRoundingPolicy(
      req.user.society_id,
      product?.id || null,
      data.proposed_disbursement_date || today(),
    );
    const result = calculateEmiSchedulePreview({
      principalAmount: data.principal_amount,
      annualRate: data.interest_rate,
      interestMethod: data.interest_method,
      interestPeriod: data.interest_period,
      dayCountConvention: data.day_count_convention,
      tenureMonths: data.tenure_months,
      tenureDays: data.tenure_days,
      frequency: data.repayment_frequency,
      startDate: data.proposed_disbursement_date || today(),
      interestCollectionPolicy: data.interest_collection_policy,
      upfrontDays: data.upfront_days ?? null,
      applicableCharges,
      roundingConfig,
    });

    res.json({
      ...result,
      product: product
        ? {
            id: product.id,
            code: product.code,
            name: product.name,
            processing_fee_rate: Number(product.processing_fee_rate ?? 0),
            late_penalty_rate: Number(product.late_penalty_rate ?? 0),
          }
        : null,
    });
  }),
);

router.post(
  '/applications/pre-disbursement-preview',
  requirePermission('loans', 'disburse'),
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        application_id: z.string().uuid(),
        amount: z.coerce.number().finite().positive().optional(),
        net_amount: z.coerce.number().finite().positive().optional(),
        txn_date: z.string().optional().or(z.literal('')),
        upfront_interest_enabled: z.boolean().optional().default(false),
        upfront_interest_days: z.coerce.number().int().min(0).max(3650).optional(),
        interest_collection_policy: z.enum(['periodic', 'upfront_only', 'upfront_and_periodic']).optional().default('periodic'),
        day_count_convention: z.enum(['actual_365', 'actual_360']).optional(),
      }),
      req.body,
    );
    await requireApplication(req, data.application_id);
    const app = await queryOne(
      `SELECT la.*, lp.code AS product_code, lp.name AS product_name,
              m.member_number, m.full_name AS member_full_name, m.mobile AS member_mobile
         FROM loan_applications la
         JOIN members m ON m.id = la.member_id
         JOIN loan_products lp ON lp.id = la.product_id
        WHERE la.id = ? AND la.society_id = ?`,
      [data.application_id, req.user.society_id],
    );
    if (!app) throw notFound('Loan application not found');

    const sumRow = await queryOne(
      `SELECT COALESCE(SUM(amount), 0) AS total FROM loan_disbursements WHERE application_id = ? AND status = 'completed'`,
      [app.id],
    );
    const completedTotal = money(sumRow?.total ?? 0);
    const approved = money(app.approved_amount ?? app.requested_amount);
    const remainingBefore = money(Math.max(0, approved - completedTotal));
    const basePrincipal = remainingBefore > 0 ? remainingBefore : approved;

    const collectionPolicy = data.interest_collection_policy || app.interest_collection_policy || 'periodic';
    const upfrontEnabled = collectionPolicy !== 'periodic' && Boolean(data.upfront_interest_enabled);
    const dayCount = data.day_count_convention || app.day_count_convention || 'actual_365';
    const startDate = toIsoDate(data.txn_date) || toIsoDate(app.disbursed_date) || today();
    const maturityDate = computeMaturityDate(startDate, Number(app.tenure_months || 0), Number(app.tenure_days || 0));
    const totalTenureDays = Math.max(1, daysBetweenIso(startDate, maturityDate));
    const upfrontDays = upfrontEnabled
      ? Math.max(1, Math.round(Number(data.upfront_interest_days ?? (collectionPolicy === 'upfront_only' ? totalTenureDays : 30))))
      : 0;

    if (upfrontEnabled && collectionPolicy === 'upfront_and_periodic' && upfrontDays > totalTenureDays) {
      throw badRequest(`Upfront interest period (${upfrontDays} days) cannot exceed total loan tenure (${totalTenureDays} days).`);
    }

    let grossAmount = money(data.amount ?? basePrincipal);
    if (upfrontEnabled && data.net_amount != null) {
      const maxCalc = computeUpfrontInterest({
        principalAmount: basePrincipal,
        annualRate: Number(app.interest_rate),
        days: upfrontDays,
        dayCountConvention: dayCount,
      });
      const reqNet = money(data.net_amount);
      if (Math.abs(reqNet - maxCalc.netDisbursement) < 0.005) {
        grossAmount = basePrincipal;
      } else {
        const dayBasis = dayCount === 'actual_360' ? 360 : 365;
        const rateRatio = (Number(app.interest_rate) * upfrontDays) / (100 * dayBasis);
        if (rateRatio >= 1) {
          throw badRequest('Upfront interest rate/period cannot equal or exceed 100% of principal');
        }
        grossAmount = money(Math.min(basePrincipal, money(reqNet / (1 - rateRatio))));
      }
    } else if (grossAmount > basePrincipal) {
      grossAmount = basePrincipal;
    }

    const rawPeriod = app.interest_period || 'annual';
    const safePeriod = rawPeriod === 'monthly' && Number(app.interest_rate) * 12 <= 60 ? 'monthly' : 'annual';
    const effectivePolicy = upfrontEnabled ? collectionPolicy : 'periodic';

    const roundingConfig = app.emi_rounding_enabled
      ? {
          enabled: true,
          rounding_method: app.emi_rounding_method || 'ceil_rupee',
          treatment: app.emi_rounding_treatment || 'adjust_final_installment',
        }
      : await resolveEffectiveRoundingPolicy(req.user.society_id, app.product_id, startDate);

    const result = calculateEmiSchedulePreview({
      principalAmount: grossAmount,
      annualRate: Number(app.interest_rate),
      interestMethod: app.interest_method || 'reducing',
      interestPeriod: safePeriod,
      dayCountConvention: dayCount,
      tenureMonths: Number(app.tenure_months || 0),
      tenureDays: Number(app.tenure_days || 0),
      frequency: app.repayment_frequency || 'monthly',
      startDate,
      firstDueDate: toIsoDate(app.first_due_date) || null,
      weekday: app.repayment_weekday ?? null,
      dayOfMonth: app.repayment_day_of_month ?? null,
      interestCollectionPolicy: effectivePolicy,
      upfrontDays: upfrontEnabled ? upfrontDays : 0,
      applicableCharges: 0,
      roundingConfig,
    });

    res.json({
      ...result,
      application: {
        id: app.id,
        application_number: app.application_number,
        approved_amount: approved,
        disbursed_amount: completedTotal,
        remaining_amount: remainingBefore,
        member_number: app.member_number,
        member_full_name: app.member_full_name,
        product_code: app.product_code,
        product_name: app.product_name,
      },
    });
  }),
);

router.get(
  '/diagnostics',
  requireAnyPermission([
    ['loans', 'view'],
    ['ca_audit', 'view'],
  ]),
  wrap(async (req, res) => {
    const apps = await query(
      `SELECT la.*, m.member_number, m.full_name
         FROM loan_applications la
         JOIN members m ON m.id = la.member_id
        WHERE ${loanScope} AND la.status IN ('approved', 'partially_disbursed', 'disbursed', 'active')
        ORDER BY la.created_at DESC`, scopeParams(req),
    );

    const schedByApp = new Map();
    const repayByApp = new Map();
    const disbByApp = new Map();
    for (let i = 0; i < apps.length; i += 500) {
      const ids = apps.slice(i, i + 500).map((a) => a.id);
      const ph = ids.map(() => '?').join(',');
      const [allScheds, allRepays, allDisbs] = await Promise.all([
        query(
          `SELECT * FROM loan_schedules WHERE application_id IN (${ph}) ORDER BY application_id ASC, installment_no ASC`,
          ids,
        ),
        query(
          `SELECT application_id, COALESCE(SUM(principal_component), 0) AS prin, COALESCE(SUM(interest_component), 0) AS intr
             FROM loan_repayments WHERE application_id IN (${ph}) AND is_reversed = 0
            GROUP BY application_id`,
          ids,
        ),
        query(
          `SELECT application_id,
                  COALESCE(SUM(upfront_interest_amount), 0) AS upfront_deducted,
                  COALESCE(MAX(CASE WHEN upfront_interest_enabled = 1 THEN interest_period_days ELSE 0 END), 0) AS upfront_days
             FROM loan_disbursements WHERE application_id IN (${ph}) AND status = 'completed'
            GROUP BY application_id`,
          ids,
        ),
      ]);
      for (const s of allScheds) {
        if (!schedByApp.has(s.application_id)) schedByApp.set(s.application_id, []);
        schedByApp.get(s.application_id).push(s);
      }
      for (const r of allRepays) repayByApp.set(r.application_id, r);
      for (const d of allDisbs) disbByApp.set(d.application_id, d);
    }

    const diagnostics = [];
    for (const a of apps) {
      const scheds = schedByApp.get(a.id) ?? [];
      const repays = repayByApp.has(a.id) ? [repayByApp.get(a.id)] : [{ prin: 0, intr: 0 }];
      const disbs = disbByApp.has(a.id) ? [disbByApp.get(a.id)] : [{ upfront_deducted: 0, upfront_days: 0 }];
      const principalBase = Number(a.disbursed_amount ?? 0) > 0 ? Number(a.disbursed_amount) : Number(a.approved_amount ?? a.requested_amount);
      const existingInterest = money(scheds.reduce((s, r) => s + Number(r.interest ?? 0), 0));
      const upfrontDeducted = money(disbs[0]?.upfront_deducted ?? 0);
      const policy = a.interest_collection_policy || 'periodic';
      const upfrontDays = policy === 'upfront_and_periodic' ? Number(disbs[0]?.upfront_days ?? 0) : 0;
      const startAnchor = toIsoDate(a.disbursed_date) || toIsoDate(a.applied_date);
      const freq = a.repayment_frequency || 'monthly';
      const canonicalFirstDue = startAnchor
        ? (freq === 'daily' ? addDaysIso(startAnchor, 2) : freq === 'weekly' ? addDaysIso(startAnchor, 7) : addMonths(startAnchor, 1))
        : null;
      const expectedMaturity = startAnchor
        ? computeMaturityDate(startAnchor, Number(a.tenure_months || 0), Number(a.tenure_days || 0))
        : null;
      const recalc = buildScheduleRows({
        principalAmount: principalBase,
        annualRate: Number(a.interest_rate),
        interestMethod: a.interest_method || 'reducing',
        interestPeriod: 'annual',
        dayCountConvention: a.day_count_convention || 'actual_365',
        tenureMonths: Number(a.tenure_months || 0),
        tenureDays: Number(a.tenure_days || 0),
        frequency: freq,
        startDate: startAnchor,
        firstDueDate: canonicalFirstDue,
        interestCollectionPolicy: policy,
        upfrontDays,
      });
      const targetInterest = recalc.totalInterest;
      const diff = money(existingInterest - targetInterest);
      const existingFirstEmi = scheds[0]?.due_date ? toIsoDate(scheds[0].due_date) : toIsoDate(a.first_due_date);
      const existingLastEmi = scheds.at(-1)?.due_date ? toIsoDate(scheds.at(-1).due_date) : null;
      const dateMismatch = Boolean(
        scheds.length > 0 && (
          (canonicalFirstDue && existingFirstEmi && existingFirstEmi !== canonicalFirstDue) ||
          (expectedMaturity && existingLastEmi && existingLastEmi > expectedMaturity)
        ),
      );
      diagnostics.push({
        application_id: a.id,
        application_number: a.application_number,
        member_number: a.member_number,
        member_name: a.full_name,
        status: a.status,
        principal_base: principalBase,
        existing_interest_rate: Number(a.interest_rate),
        existing_interest_method: a.interest_method,
        interest_collection_policy: a.interest_collection_policy || 'periodic',
        upfront_interest_deducted: upfrontDeducted,
        repayment_frequency: freq,
        tenure_months: a.tenure_months,
        tenure_days: a.tenure_days ?? 0,
        existing_first_emi_date: existingFirstEmi,
        canonical_first_emi_date: canonicalFirstDue,
        existing_last_emi_date: existingLastEmi,
        expected_maturity_date: expectedMaturity,
        existing_installment_count: scheds.length,
        proposed_installment_count: recalc.installmentCount,
        existing_total_interest: existingInterest,
        recalculated_interest: targetInterest,
        difference: diff,
        date_mismatch: dateMismatch,
        collected_principal: money(repays[0]?.prin ?? 0),
        collected_interest: money(repays[0]?.intr ?? 0),
        needs_review: Math.abs(diff) > 5 || dateMismatch,
      });
    }
    res.json(diagnostics);
  }),
);

router.post(
  '/applications/recalculate-preview',
  requirePermission('loans', 'approve'),
  wrap(async (req, res) => {
    const data = parse(z.object({ application_id: z.string().uuid() }), req.body);
    await requireApplication(req, data.application_id);
    const app = await queryOne(`SELECT * FROM loan_applications WHERE id = ? LIMIT 1`, [data.application_id]);
    if (!app) throw notFound('Loan application not found');
    const [existingSched, disbRow] = await Promise.all([
      query(`SELECT * FROM loan_schedules WHERE application_id = ? ORDER BY installment_no ASC`, [app.id]),
      queryOne(
        `SELECT COALESCE(SUM(upfront_interest_amount), 0) AS upfront_deducted,
                COALESCE(MAX(CASE WHEN upfront_interest_enabled = 1 THEN interest_period_days ELSE 0 END), 0) AS upfront_days
           FROM loan_disbursements WHERE application_id = ? AND status = 'completed'`,
        [app.id],
      ),
    ]);
    const upfrontDeducted = money(disbRow?.upfront_deducted ?? 0);
    const policy = app.interest_collection_policy || 'periodic';
    const isUpfrontOnly = policy === 'upfront_only';
    const upfrontDays = policy === 'upfront_and_periodic' ? Number(disbRow?.upfront_days ?? 0) : 0;
    const principalBase = Number(app.disbursed_amount ?? 0) > 0 ? Number(app.disbursed_amount) : Number(app.approved_amount ?? app.requested_amount);
    const startAnchor = toIsoDate(app.disbursed_date) || toIsoDate(app.applied_date);
    const freq = app.repayment_frequency || 'monthly';
    const expectedMaturity = startAnchor
      ? computeMaturityDate(startAnchor, Number(app.tenure_months || 0), Number(app.tenure_days || 0))
      : null;
    const canonicalFirstDue = startAnchor
      ? (freq === 'daily' ? addDaysIso(startAnchor, 2) : freq === 'weekly' ? addDaysIso(startAnchor, 7) : addMonths(startAnchor, 1))
      : null;
    const rawCorrected = buildScheduleRows({
      principalAmount: principalBase,
      annualRate: Number(app.interest_rate),
      interestMethod: app.interest_method || 'reducing',
      interestPeriod: 'annual',
      dayCountConvention: app.day_count_convention || 'actual_365',
      tenureMonths: Number(app.tenure_months || 0),
      tenureDays: Number(app.tenure_days || 0),
      frequency: freq,
      startDate: startAnchor,
      firstDueDate: canonicalFirstDue,
      weekday: app.repayment_weekday ?? null,
      dayOfMonth: app.repayment_day_of_month ?? null,
      interestCollectionPolicy: policy,
      upfrontDays,
    });
    const correctedWarnings = [...(rawCorrected.warnings || [])];
    if (isUpfrontOnly) {
      correctedWarnings.push(
        `Upfront-only policy active${upfrontDeducted > 0 ? ` (₹${upfrontDeducted.toFixed(2)} deducted at disbursement)` : ''}: installment interest remains ₹0.00 to prevent duplicate interest collection.`,
      );
    } else if (policy === 'upfront_and_periodic' && upfrontDays > 0) {
      correctedWarnings.push(
        `Upfront + Remaining Periodic policy: first ${upfrontDays} days covered upfront (₹${upfrontDeducted.toFixed(2)}); periodic schedule charges only remaining tenure.`,
      );
    }
    const correctedRows = isUpfrontOnly
      ? rawCorrected.rows.map((r) => ({ ...r, interest: 0, total_due: r.principal }))
      : rawCorrected.rows;
    const correctedTotalInterest = isUpfrontOnly ? 0 : rawCorrected.totalInterest;
    const correctedTotalRepayment = isUpfrontOnly ? rawCorrected.totalPrincipal : rawCorrected.totalRepayment;
    const oldPrincipal = money(existingSched.reduce((s, r) => s + Number(r.principal ?? 0), 0));
    const oldInterest = money(existingSched.reduce((s, r) => s + Number(r.interest ?? 0), 0));
    const oldTotalRepayment = money(existingSched.reduce((s, r) => s + Number(r.total_due ?? 0), 0));
    const paidRows = existingSched.filter((r) => Number(r.paid_amount ?? 0) > 0);
    const paidTotal = money(paidRows.reduce((s, r) => s + Number(r.paid_amount ?? 0), 0));
    res.json({
      application_id: app.id,
      application_number: app.application_number,
      original: {
        interest_method: app.interest_method,
        interest_collection_policy: app.interest_collection_policy || 'periodic',
        upfront_interest_deducted: upfrontDeducted,
        first_emi_date: existingSched[0]?.due_date ? toIsoDate(existingSched[0].due_date) : toIsoDate(app.first_due_date),
        maturity_date: toIsoDate(app.maturity_date) || (existingSched.at(-1)?.due_date ? toIsoDate(existingSched.at(-1).due_date) : null),
        installments: existingSched.length,
        total_principal: oldPrincipal,
        total_interest: oldInterest,
        total_repayment: oldTotalRepayment,
        paid_installments: paidRows.length,
        paid_amount: paidTotal,
      },
      corrected: {
        ...rawCorrected,
        rows: correctedRows,
        totalInterest: correctedTotalInterest,
        totalRepayment: correctedTotalRepayment,
        warnings: correctedWarnings,
        first_emi_date: rawCorrected.firstEmiDate,
        maturity_date: rawCorrected.maturityDate,
      },
      interest_difference: money(correctedTotalInterest - oldInterest),
    });
  }),
);

router.post(
  '/applications/apply-recalculation',
  requirePermission('loans', 'approve'),
  wrap(async (req, res) => {
    const data = parse(z.object({ application_id: z.string().uuid(), reason: z.string().min(5) }), req.body);
    await requireApplication(req, data.application_id);
    const result = await transaction(async (tx) => {
      const app = await tx.queryOne(`SELECT * FROM loan_applications WHERE id = ? FOR UPDATE`, [data.application_id]);
      if (!app) throw notFound('Loan application not found');
      const existing = await tx.query(`SELECT * FROM loan_schedules WHERE application_id = ? ORDER BY installment_no ASC`, [app.id]);
      const revRow = await tx.queryOne(`SELECT COALESCE(MAX(revision_no), 0) AS max_rev FROM loan_schedule_revisions WHERE application_id = ?`, [app.id]);
      await tx.execute(
        `INSERT INTO loan_schedule_revisions (id, application_id, revision_no, reason, previous_terms_json, previous_schedule_json, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          newId(),
          app.id,
          Number(revRow?.max_rev ?? 0) + 1,
          `Admin approved recalculation: ${data.reason}`,
          JSON.stringify({ interest_method: app.interest_method, interest_period: app.interest_period, day_count_convention: app.day_count_convention }),
          JSON.stringify(existing),
          req.user.id,
        ],
      );
      const startAnchor = toIsoDate(app.disbursed_date) || toIsoDate(app.applied_date);
      const freq = app.repayment_frequency || 'monthly';
      const canonicalFirstDue = startAnchor
        ? (freq === 'daily' ? addDaysIso(startAnchor, 2) : freq === 'weekly' ? addDaysIso(startAnchor, 7) : addMonths(startAnchor, 1))
        : null;
      const expectedMaturity = startAnchor
        ? computeMaturityDate(startAnchor, Number(app.tenure_months || 0), Number(app.tenure_days || 0))
        : toIsoDate(app.maturity_date);
      const method = app.interest_method || 'reducing';

      await tx.execute(
        `UPDATE loan_applications
            SET interest_period = 'annual',
                day_count_convention = ?,
                first_due_date = COALESCE(?, first_due_date),
                maturity_date = COALESCE(?, maturity_date)
          WHERE id = ?`,
        [app.day_count_convention || 'actual_365', canonicalFirstDue, expectedMaturity, app.id],
      );

      const paidRows = existing.filter((r) => Number(r.paid_amount ?? 0) > 0);
      const paidTotalRow = await tx.queryOne(
        `SELECT COALESCE(SUM(principal_component), 0) AS prin_paid FROM loan_repayments WHERE application_id = ? AND is_reversed = 0`,
        [app.id],
      );
      const principalBase = Number(app.disbursed_amount ?? 0) > 0 ? Number(app.disbursed_amount) : Number(app.approved_amount ?? app.requested_amount);
      const remainingPrin = money(Math.max(0, principalBase - Number(paidTotalRow?.prin_paid ?? 0)));

      const upfrontRow = await tx.queryOne(
        `SELECT COALESCE(MAX(CASE WHEN upfront_interest_enabled = 1 THEN interest_period_days ELSE 0 END), 0) AS upfront_days
           FROM loan_disbursements WHERE application_id = ? AND status = 'completed'`,
        [app.id],
      );
      const policy = app.interest_collection_policy || 'periodic';
      const upfrontDays = policy === 'upfront_and_periodic' ? Number(upfrontRow?.upfront_days ?? 0) : 0;
      const isUpfrontOnly = policy === 'upfront_only';
      if (paidRows.length === 0) {
        const corrected = buildScheduleRows({
          principalAmount: principalBase,
          annualRate: Number(app.interest_rate),
          interestMethod: method,
          interestPeriod: 'annual',
          dayCountConvention: app.day_count_convention || 'actual_365',
          tenureMonths: Number(app.tenure_months || 0),
          tenureDays: Number(app.tenure_days || 0),
          frequency: freq,
          startDate: startAnchor,
          firstDueDate: canonicalFirstDue,
          weekday: app.repayment_weekday ?? null,
          dayOfMonth: app.repayment_day_of_month ?? null,
          interestCollectionPolicy: policy,
          upfrontDays,
        });
        await tx.execute(`DELETE FROM loan_schedules WHERE application_id = ? AND paid_amount = 0`, [app.id]);
        for (const r of corrected.rows) {
          const instInt = isUpfrontOnly ? 0 : r.interest;
          const instTot = isUpfrontOnly ? r.principal : r.total_due;
          await tx.execute(
            `INSERT INTO loan_schedules (id, application_id, installment_no, due_date, actual_days, opening_principal, principal, interest, total_due, outstanding)
             VALUES (?,?,?,?,?,?,?,?,?,?)`,
            [newId(), app.id, r.installment_no, r.due_date, r.actual_days, r.opening_principal, r.principal, instInt, instTot, r.outstanding],
          );
        }
        const finalTotalInt = isUpfrontOnly ? 0 : corrected.totalInterest;
        await writeAudit(tx, req.user, {
          action: 'recalculate',
          module: 'loans',
          recordId: app.id,
          description: `Applied ${method} schedule correction to ${app.application_number}: ${data.reason}`,
          newValue: { remaining_principal: remainingPrin, new_total_interest: finalTotalInt, first_emi_date: canonicalFirstDue, maturity_date: expectedMaturity, upfront_only: isUpfrontOnly },
          ip: clientIp(req),
        });
        return { ok: true, new_total_interest: finalTotalInt, installments: corrected.installmentCount };
      }

      // Historical protection: preserve paid rows untouched, only rebuild remaining unpaid future installments
      const maxPaidNo = Math.max(...paidRows.map((r) => Number(r.installment_no)));
      const lastPaidDate = toIsoDate(paidRows[paidRows.length - 1].due_date) || startAnchor;
      const fullCorrected = buildScheduleRows({
        principalAmount: principalBase,
        annualRate: Number(app.interest_rate),
        interestMethod: method,
        interestPeriod: 'annual',
        dayCountConvention: app.day_count_convention || 'actual_365',
        tenureMonths: Number(app.tenure_months || 0),
        tenureDays: Number(app.tenure_days || 0),
        frequency: freq,
        startDate: startAnchor,
        firstDueDate: canonicalFirstDue,
        weekday: app.repayment_weekday ?? null,
        dayOfMonth: app.repayment_day_of_month ?? null,
      });
      const futureDates = fullCorrected.rows
        .map((r) => r.due_date)
        .filter((d) => d > lastPaidDate && (!expectedMaturity || d <= expectedMaturity));
      await tx.execute(`DELETE FROM loan_schedules WHERE application_id = ? AND paid_amount = 0`, [app.id]);
      let newInterestSum = paidRows.reduce((s, r) => s + Number(r.interest ?? 0), 0);
      if (futureDates.length > 0 && remainingPrin > 0) {
        const remDays = Math.max(1, Math.round((new Date(`${expectedMaturity}T00:00:00Z`) - new Date(`${lastPaidDate}T00:00:00Z`)) / 86_400_000));
        const remSched = buildScheduleRows({
          principalAmount: remainingPrin,
          annualRate: Number(app.interest_rate),
          interestMethod: method,
          interestPeriod: 'annual',
          dayCountConvention: app.day_count_convention || 'actual_365',
          tenureMonths: 0,
          tenureDays: remDays,
          frequency: freq,
          startDate: lastPaidDate,
          firstDueDate: futureDates[0],
          weekday: app.repayment_weekday ?? null,
          dayOfMonth: app.repayment_day_of_month ?? null,
        });
        for (let idx = 0; idx < remSched.rows.length; idx += 1) {
          const r = remSched.rows[idx];
          const instInt = isUpfrontOnly ? 0 : r.interest;
          const instTot = isUpfrontOnly ? r.principal : r.total_due;
          newInterestSum += instInt;
          await tx.execute(
            `INSERT INTO loan_schedules (id, application_id, installment_no, due_date, actual_days, opening_principal, principal, interest, total_due, outstanding)
             VALUES (?,?,?,?,?,?,?,?,?,?)`,
            [newId(), app.id, maxPaidNo + idx + 1, r.due_date, r.actual_days, r.opening_principal, r.principal, instInt, instTot, r.outstanding],
          );
        }
      }
      await writeAudit(tx, req.user, {
        action: 'recalculate',
        module: 'loans',
        recordId: app.id,
        description: `Applied controlled ${method} correction to ${app.application_number} (preserved ${paidRows.length} paid rows): ${data.reason}`,
        newValue: { remaining_principal: remainingPrin, preserved_paid_installments: paidRows.length, new_total_interest: money(newInterestSum) },
        ip: clientIp(req),
      });
      return { ok: true, new_total_interest: money(newInterestSum), installments: paidRows.length + futureDates.length };
    });
    res.json(result);
  }),
);

router.post(
  '/applications/disburse',
  requirePermission('loans', 'disburse'),
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        application_id: z.string().uuid(),
        amount: z.coerce.number().finite().positive('Disbursement amount must be greater than zero').optional(),
        net_amount: z.coerce.number().finite().positive('Net disbursement amount must be greater than zero').optional(),
        payment_mode: z.enum(['cash', 'bank']).default('cash'),
        txn_date: z.string().optional().or(z.literal('')),
        remarks: z.string().optional().or(z.literal('')),
        status: z.enum(['completed', 'pending', 'failed']).default('completed'),
        reference_no: z.string().optional().or(z.literal('')),
        failure_reason: z.string().optional().or(z.literal('')),
        idempotency_key: z.string().max(120).optional().or(z.literal('')),
        override_balance: z.boolean().optional(),
        upfront_interest_enabled: z.boolean().optional().default(false),
        upfront_interest_days: z.coerce.number().int().min(1).max(3650).optional(),
        interest_destination_code: z.enum(['2410', '4000']).optional().default('2410'),
        interest_collection_policy: z.enum(['periodic', 'upfront_only', 'upfront_and_periodic']).optional().default('periodic'),
        day_count_convention: z.enum(['actual_365', 'actual_360']).optional(),
      }),
      req.body,
    );
    await requireApplication(req, data.application_id);
    const result = await transaction((tx) => disburseLoan(tx, req.user, data, clientIp(req)));
    res.json(result);
  }),
);

router.post(
  '/disbursements/resolve',
  requirePermission('loans', 'disburse'),
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        disbursement_id: z.string().uuid(),
        status: z.enum(['completed', 'failed', 'cancelled']),
        txn_date: z.string().optional().or(z.literal('')),
        reference_no: z.string().optional().or(z.literal('')),
        failure_reason: z.string().optional().or(z.literal('')),
        remarks: z.string().optional().or(z.literal('')),
        override_balance: z.boolean().optional(),
      }),
      req.body,
    );
    const linked = await queryOne('SELECT application_id FROM loan_disbursements WHERE id=?', [data.disbursement_id]);
    if (!linked) throw notFound('Loan record not found');
    await requireApplication(req, linked.application_id);
    const result = await transaction((tx) => resolveLoanDisbursement(tx, req.user, data, clientIp(req)));
    res.json(result);
  }),
);

/* ------------------------------------------------------------ repayments */

router.post(
  '/repayments/record',
  requireAnyPermission([
    ['loans', 'create'],
    ['collections', 'create'],
  ]),
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        application_id: z.string().uuid(),
        amount: z.coerce.number().min(0.01),
        penalty_component: z.coerce.number().min(0).default(0),
        payment_mode: z.enum(['cash', 'bank', 'transfer', 'adjustment']).default('cash'),
        txn_date: z.string().optional().or(z.literal('')),
        narration: z.string().optional().or(z.literal('')),
        reference_no: z.string().optional().or(z.literal('')),
        idempotency_key: z.string().max(120).optional().or(z.literal('')),
      }),
      req.body,
    );
    await requireApplication(req, data.application_id);
    const result = await transaction((tx) => recordLoanRepayment(tx, req.user, data, clientIp(req)));
    res.json(result);
  }),
);

router.post(
  '/member-active-loans',
  requirePermission('loans', 'view'),
  wrap(async (req, res) => {
    const data = parse(z.object({ member_id: z.string().uuid() }), req.body);
    await requireMember(req, data.member_id);
    const todayIso = new Date().toISOString().slice(0, 10);
    const apps = await query(
      `SELECT la.*, lp.code AS product_code, lp.name AS product_name
         FROM loan_applications la
         JOIN loan_products lp ON lp.id = la.product_id AND lp.society_id=la.society_id
        WHERE la.member_id = ? AND la.society_id=?
          AND la.status IN ('partially_disbursed', 'disbursed', 'active')
        ORDER BY la.created_at DESC`,
      [data.member_id, req.user.society_id],
    );
    if (apps.length === 0) return res.json([]);

    const appIds = apps.map((a) => a.id);
    const placeholders = appIds.map(() => '?').join(',');
    const [schedules, repays] = await Promise.all([
      query(
        `SELECT * FROM loan_schedules WHERE application_id IN (${placeholders}) ORDER BY installment_no ASC`,
        appIds,
      ),
      query(
        `SELECT application_id, COALESCE(SUM(principal_component), 0) AS principal_repaid,
                COALESCE(SUM(interest_component), 0) AS interest_repaid
           FROM loan_repayments
          WHERE application_id IN (${placeholders}) AND is_reversed = 0
          GROUP BY application_id`,
        appIds,
      ),
    ]);

    const repMap = new Map(repays.map((r) => [r.application_id, r]));
    const schByApp = new Map();
    for (const s of schedules) {
      const list = schByApp.get(s.application_id) || [];
      list.push(s);
      schByApp.set(s.application_id, list);
    }

    res.json(
      apps.map((a) => {
        const list = schByApp.get(a.id) || [];
        const rep = repMap.get(a.id);
        let principalOutstanding = 0;
        let interestOutstanding = 0;
        let overdueAmount = 0;
        let nextDueDate = null;
        let nextInstallmentAmount = 0;
        let nextOriginalEmi = 0;
        let nextRoundOff = 0;
        let nextPaidAmount = 0;
        let nextScheduledPayable = 0;

        for (const s of list) {
          if (s.status === 'paid') continue;
          const due = money(Number(s.total_due) - Number(s.paid_amount));
          if (due <= 0) continue;
          const ratio = Number(s.total_due) > 0 ? Number(s.principal) / Number(s.total_due) : 1;
          const duePrin = money(due * ratio);
          const dueInt = money(due - duePrin);
          principalOutstanding = money(principalOutstanding + duePrin);
          interestOutstanding = money(interestOutstanding + dueInt);
          if (String(s.due_date).slice(0, 10) < todayIso) {
            overdueAmount = money(overdueAmount + due);
          }
          if (!nextDueDate) {
            nextDueDate = s.due_date;
            nextInstallmentAmount = due;
            nextOriginalEmi = money(s.original_total_due ?? s.total_due);
            nextRoundOff = money(s.round_off_amount ?? 0);
            nextPaidAmount = money(s.paid_amount ?? 0);
            nextScheduledPayable = money(s.total_due);
          }
        }

        return {
          ...a,
          sanctioned_amount: money(a.approved_amount ?? a.requested_amount),
          disbursed_amount: money(a.disbursed_amount ?? 0),
          principal_repaid: money(rep?.principal_repaid ?? 0),
          interest_repaid: money(rep?.interest_repaid ?? 0),
          principal_outstanding: principalOutstanding,
          interest_outstanding: interestOutstanding,
          total_outstanding: money(principalOutstanding + interestOutstanding),
          overdue_amount: overdueAmount,
          next_due_date: nextDueDate,
          next_installment_amount: nextInstallmentAmount,
          next_original_emi: nextOriginalEmi,
          next_round_off: nextRoundOff,
          next_paid_amount: nextPaidAmount,
          next_scheduled_payable: nextScheduledPayable,
          emi_rounding_enabled: Boolean(a.emi_rounding_enabled),
          emi_rounding_treatment: a.emi_rounding_treatment || null,
        };
      }),
    );
  }),
);

router.post(
  '/repayments/preview',
  requirePermission('loans', 'view'),
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        application_id: z.string().uuid(),
        amount: z.coerce.number().positive(),
        penalty_component: z.coerce.number().min(0).default(0),
      }),
      req.body,
    );
    await requireApplication(req, data.application_id);
    const appRow = await queryOne(
      'SELECT emi_rounding_enabled, emi_rounding_treatment FROM loan_applications WHERE id = ? LIMIT 1',
      [data.application_id],
    );
    const roundingTreatment = appRow?.emi_rounding_enabled
      ? (appRow.emi_rounding_treatment || 'adjust_final_installment')
      : 'none';
    const schedules = await query(
      `SELECT * FROM loan_schedules WHERE application_id = ? AND status <> 'paid' ORDER BY installment_no ASC`,
      [data.application_id],
    );
    const alloc = computeRepaymentAllocation(schedules, money(data.amount), money(data.penalty_component), roundingTreatment);
    res.json({
      principal_allocation: alloc.principalTotal,
      interest_allocation: alloc.interestTotal,
      round_off_allocation: alloc.roundOffTotal ?? 0,
      penalty_allocation: alloc.penaltyTotal,
      total_collection: money(data.amount),
      installments_covered: alloc.installmentsCovered,
      total_outstanding_before: alloc.totalOutstandingBefore,
      remaining_principal: alloc.remainingPrincipal,
      remaining_interest: alloc.remainingInterest,
      remaining_outstanding: alloc.remainingOutstanding,
    });
  }),
);

router.post(
  '/repayments/list',
  requirePermission('loans', 'view'),
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        application_id: z.string().uuid().optional(),
        member_id: z.string().uuid().optional(),
        collector_id: z.string().uuid().optional(),
        status: z.enum(['all', 'completed', 'reversed']).optional().default('all'),
        from: z.string().optional(),
        to: z.string().optional(),
        payment_mode: z.string().optional(),
        search: z.string().optional(),
      }),
      req.body ?? {},
    );
    const where = [loanScope];
    const params = scopeParams(req);
    if (data.application_id) {
      where.push('lr.application_id = ?');
      params.push(data.application_id);
    }
    if (data.member_id) {
      where.push('lr.member_id = ?');
      params.push(data.member_id);
    }
    if (data.collector_id) {
      where.push('lr.created_by = ?');
      params.push(data.collector_id);
    }
    if (data.status === 'completed') {
      where.push('lr.is_reversed = 0');
    } else if (data.status === 'reversed') {
      where.push('lr.is_reversed = 1');
    }
    if (data.from) {
      where.push('DATE(lr.txn_date) >= ?');
      params.push(data.from);
    }
    if (data.to) {
      where.push('DATE(lr.txn_date) <= ?');
      params.push(data.to);
    }
    if (data.payment_mode && data.payment_mode !== 'all') {
      where.push('lr.payment_mode = ?');
      params.push(data.payment_mode);
    }
    if (data.search?.trim()) {
      const term = `%${data.search.trim()}%`;
      where.push(`(
        lr.receipt_number LIKE ?
        OR lr.txn_number LIKE ?
        OR COALESCE(lr.reference_no, '') LIKE ?
        OR m.full_name LIKE ?
        OR m.member_number LIKE ?
        OR la.application_number LIKE ?
        OR EXISTS (SELECT 1 FROM savings_accounts sa WHERE sa.member_id = m.id AND sa.account_number LIKE ?)
        OR EXISTS (SELECT 1 FROM deposit_accounts da WHERE da.member_id = m.id AND da.account_number LIKE ?)
      )`);
      params.push(term, term, term, term, term, term, term, term);
    }
    const rows = await query(
      `SELECT lr.*, m.member_number AS member_number, m.full_name AS member_full_name, m.mobile AS member_mobile,
              la.application_number AS application_number, lp.name AS product_name,
              COALESCE(u.full_name, u.email, 'Staff') AS collector_name,
              je.voucher_number AS voucher_number,
              (SELECT COALESCE(SUM(ls.total_due - ls.paid_amount), 0)
                 FROM loan_schedules ls
                WHERE ls.application_id = lr.application_id AND ls.status <> 'paid') AS remaining_outstanding
         FROM loan_repayments lr
         JOIN members m ON m.id = lr.member_id
         JOIN loan_applications la ON la.id = lr.application_id AND lr.society_id=la.society_id AND lr.member_id=la.member_id
         JOIN loan_products lp ON lp.id = la.product_id AND lp.society_id=la.society_id
         LEFT JOIN users u ON u.id = lr.created_by
         LEFT JOIN journal_entries je ON je.id = lr.journal_entry_id
         ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
        ORDER BY lr.txn_date DESC, lr.created_at DESC
        LIMIT 500`,
      params,
    );
    res.json(
      rows.map((r) => ({
        ...r,
        status: r.is_reversed ? 'reversed' : 'completed',
        remaining_outstanding: money(r.remaining_outstanding ?? 0),
        members: { member_number: r.member_number, full_name: r.member_full_name, mobile: r.member_mobile },
        loan_applications: { application_number: r.application_number, product_name: r.product_name },
      })),
    );
  }),
);

router.post(
  '/repayments/collectors',
  requirePermission('loans', 'view'),
  wrap(async (req, res) => {
    const rows = await query(
      `SELECT DISTINCT u.id, COALESCE(u.full_name, u.email) AS name
         FROM loan_repayments lr
         JOIN users u ON u.id=lr.created_by AND u.society_id=lr.society_id
         JOIN members m ON m.id=lr.member_id AND m.society_id=lr.society_id
        WHERE lr.society_id=? AND (? IS NULL OR m.branch_id=?) ORDER BY name ASC`, scopeParams(req),
    );
    res.json(rows);
  }),
);

router.post(
  '/repayments/receipt',
  requirePermission('loans', 'view'),
  wrap(async (req, res) => {
    const data = parse(z.object({ repayment_id: z.string().uuid() }), req.body);
    const row = await queryOne(
      `SELECT lr.*,
              m.member_number, m.full_name AS member_name, m.mobile AS member_mobile,
              la.application_number, la.requested_amount, la.approved_amount, la.disbursed_amount,
              lp.code AS product_code, lp.name AS product_name,
              COALESCE(u.full_name, u.email, 'Staff') AS collector_name,
              je.voucher_number AS voucher_number,
              s.name AS society_name, s.address AS society_address, s.city AS society_city,
              s.state AS society_state, s.registration_number AS society_reg_no, s.contact_number AS society_contact
         FROM loan_repayments lr
         JOIN members m ON m.id = lr.member_id
         JOIN loan_applications la ON la.id = lr.application_id AND lr.society_id=la.society_id AND lr.member_id=la.member_id
         JOIN loan_products lp ON lp.id = la.product_id AND lp.society_id=la.society_id
         JOIN societies s ON s.id = lr.society_id
         LEFT JOIN users u ON u.id = lr.created_by
         LEFT JOIN journal_entries je ON je.id = lr.journal_entry_id
        WHERE lr.id = ? AND ${loanScope}`,
      [data.repayment_id, ...scopeParams(req)],
    );
    if (!row) throw notFound('Loan repayment transaction not found');
    if (row.is_reversed) {
      throw badRequest(`Transaction ${row.receipt_number} has been reversed and cannot be issued as a payment receipt.`);
    }

    const schedRow = await queryOne(
      `SELECT COALESCE(SUM(total_due - paid_amount), 0) AS remaining_outstanding
         FROM loan_schedules
        WHERE application_id = ? AND status <> 'paid'`,
      [row.application_id],
    );
    const remainingOutstanding = money(schedRow?.remaining_outstanding ?? 0);
    const netAppliedToSchedule = money(Number(row.amount ?? 0) - Number(row.penalty_component ?? 0));
    const previousOutstanding = money(remainingOutstanding + netAppliedToSchedule);

    res.json({
      id: row.id,
      receipt_number: row.receipt_number,
      txn_number: row.txn_number,
      voucher_number: row.voucher_number ?? null,
      txn_date: row.txn_date,
      created_at: row.created_at,
      amount: money(row.amount),
      principal_component: money(row.principal_component),
      interest_component: money(row.interest_component),
      penalty_component: money(row.penalty_component ?? 0),
      round_off_component: money(row.round_off_component ?? 0),
      previous_outstanding: previousOutstanding,
      outstanding_after: remainingOutstanding,
      payment_mode: row.payment_mode,
      reference_no: row.reference_no ?? null,
      narration: row.narration ?? null,
      collector_id: row.created_by,
      collector_name: row.collector_name,
      member_name: row.member_name,
      member_number: row.member_number,
      member_mobile: row.member_mobile ?? null,
      application_number: row.application_number,
      product_code: row.product_code,
      product_name: row.product_name,
      sanctioned_amount: money(row.approved_amount ?? row.requested_amount),
      disbursed_amount: money(row.disbursed_amount ?? 0),
      society: {
        name: row.society_name,
        address: row.society_address,
        city: row.society_city,
        state: row.society_state,
        registration_number: row.society_reg_no,
        contact_number: row.society_contact,
      },
    });
  }),
);

router.post(
  '/documents/toggle',
  requirePermission('loans', 'create'),
  wrap(async (req, res) => {
    const data = parse(z.object({ id: z.string().uuid(), is_received: z.boolean() }), req.body);
    const linked = await queryOne('SELECT application_id FROM loan_documents WHERE id=?', [data.id]);
    if (!linked) throw notFound('Loan record not found');
    await requireApplication(req, linked.application_id);
    await execute('UPDATE loan_documents SET is_received = ? WHERE id = ?', [data.is_received ? 1 : 0, data.id]);
    res.json({ ok: true });
  }),
);

router.post(
  '/reports/profit',
  requireAnyPermission([
    ['loans', 'view'],
    ['reports', 'view'],
    ['ca_audit', 'view'],
  ]),
  wrap(async (req, res) => {
    const data = parse(z.object({ from: z.string().optional(), to: z.string().optional() }), req.body ?? {});
    const from = data.from || '2000-01-01';
    const to = data.to || '2099-12-31';

    const [apps, repays, scheds] = await Promise.all([
      query(
        `SELECT la.id, la.application_number, la.status, la.approved_amount, la.disbursed_amount, la.processing_fee_amount,
                m.member_number, m.full_name, lp.code AS product_code, lp.name AS product_name
           FROM loan_applications la
           JOIN members m ON m.id = la.member_id
           JOIN loan_products lp ON lp.id = la.product_id AND lp.society_id=la.society_id
          WHERE ${loanScope} ORDER BY la.created_at DESC`, scopeParams(req),
      ),
      query(
        `SELECT application_id,
                COALESCE(SUM(principal_component), 0) AS principal_recovered,
                COALESCE(SUM(interest_component), 0) AS interest_collected,
                COALESCE(SUM(penalty_component), 0) AS penalty_collected
           FROM loan_repayments
          WHERE society_id=? AND is_reversed = 0 AND txn_date >= ? AND txn_date <= ?
          GROUP BY application_id`,
        [req.user.society_id, from, to],
      ),
      query(
        `SELECT application_id,
                COALESCE(SUM(interest), 0) AS total_interest_scheduled
           FROM loan_schedules WHERE application_id IN (
             SELECT la.id FROM loan_applications la JOIN members m ON m.id=la.member_id WHERE ${loanScope})
          GROUP BY application_id`, scopeParams(req),
      ),
    ]);

    const repMap = new Map(repays.map((r) => [r.application_id, r]));
    const schMap = new Map(scheds.map((s) => [s.application_id, s]));

    let totalDisbursed = 0;
    let totalPrincipalRecovered = 0;
    let totalInterestCollected = 0;
    let totalPenaltyCollected = 0;
    let totalProcessingFees = 0;
    let totalInterestScheduled = 0;

    const loanRows = apps.map((a) => {
      const r = repMap.get(a.id);
      const s = schMap.get(a.id);
      const disb = money(a.disbursed_amount ?? 0);
      const prinRec = money(r?.principal_recovered ?? 0);
      const intCol = money(r?.interest_collected ?? 0);
      const penCol = money(r?.penalty_collected ?? 0);
      const procFee = money(a.processing_fee_amount ?? 0);
      const intSch = money(s?.total_interest_scheduled ?? 0);
      const outPrin = money(Math.max(0, disb - prinRec));
      const intRec = money(Math.max(0, intSch - intCol));
      totalDisbursed = money(totalDisbursed + disb);
      totalPrincipalRecovered = money(totalPrincipalRecovered + prinRec);
      totalInterestCollected = money(totalInterestCollected + intCol);
      totalPenaltyCollected = money(totalPenaltyCollected + penCol);
      totalProcessingFees = money(totalProcessingFees + procFee);
      totalInterestScheduled = money(totalInterestScheduled + intSch);
      return {
        application_id: a.id,
        application_number: a.application_number,
        member_number: a.member_number,
        member_name: a.full_name,
        product_code: a.product_code,
        product_name: a.product_name,
        status: a.status,
        disbursed: disb,
        principal_recovered: prinRec,
        outstanding_principal: outPrin,
        interest_collected: intCol,
        interest_receivable: intRec,
        penalty_collected: penCol,
        processing_fee: procFee,
        realized_income: money(intCol + penCol + procFee),
      };
    });

    res.json({
      from,
      to,
      summary: {
        totalPrincipalDisbursed: totalDisbursed,
        totalPrincipalRecovered,
        outstandingPrincipal: money(Math.max(0, totalDisbursed - totalPrincipalRecovered)),
        totalInterestEarned: totalInterestScheduled,
        totalInterestCollected,
        interestReceivable: money(Math.max(0, totalInterestScheduled - totalInterestCollected)),
        processingFeeIncome: totalProcessingFees,
        penaltyIncome: totalPenaltyCollected,
        netRealizedLoanIncome: money(totalInterestCollected + totalPenaltyCollected + totalProcessingFees),
      },
      loans: loanRows,
    });
  }),
);

router.get(
  '/documents/blank/pdf',
  requireAnyPermission([['loans', 'view'], ['loans', 'print']]),
  wrap(async (req, res) => {
    const disposition = req.query.disposition === 'attachment' ? 'attachment' : 'inline';
    const actionName = String(req.query.action || (disposition === 'attachment' ? 'download' : 'preview'));
    const pdfBytes = await generateLoanDocumentationPdf(null, 'blank');
    await transaction((tx) =>
      writeAudit(tx, req.user, {
        action: `loan_documents_blank_${actionName}`,
        module: 'loans',
        recordId: null,
        description: `Generated blank 3-page Loan Documentation PDF (${actionName})`,
        ip: clientIp(req),
      }),
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `${disposition}; filename="Unity_Loan_Documents_Blank.pdf"`);
    res.send(pdfBytes);
  }),
);

router.get(
  '/:id/documents/pdf',
  requireAnyPermission([['loans', 'view'], ['loans', 'print']]),
  wrap(async (req, res) => {
    const mode = req.query.mode === 'blank' ? 'blank' : 'prefilled';
    const disposition = req.query.disposition === 'attachment' ? 'attachment' : 'inline';
    const actionName = String(req.query.action || (disposition === 'attachment' ? 'download' : 'preview'));
    let data = null;
    let fileName = 'Unity_Loan_Documents_Blank.pdf';
    if (mode === 'prefilled') {
      data = await buildLoanDocumentationData(req.params.id, req.user.society_id, req.user.branch_id ?? null);
      fileName = `Unity_Loan_Documents_${data.loanRef || req.params.id}.pdf`;
    }
    const pdfBytes = await generateLoanDocumentationPdf(data, mode);
    await transaction((tx) =>
      writeAudit(tx, req.user, {
        action: `loan_documents_${mode}_${actionName}`,
        module: 'loans',
        recordId: req.params.id,
        description: `Generated ${mode} 3-page Loan Documentation PDF (${actionName})`,
        ip: clientIp(req),
      }),
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `${disposition}; filename="${fileName}"`);
    res.send(pdfBytes);
  }),
);

export default router;
