import { Router } from 'express';
import { query, queryOne } from '../db.js';
import { wrap } from '../lib/http.js';
import { requirePermission } from '../lib/auth.js';

const router = Router();

router.get(
  '/',
  requirePermission('dashboard', 'view'),
  wrap(async (_req, res) => {
    const now = new Date();
    const monthStartStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
    const twelveMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 11, 1);
    const windowStartStr = `${twelveMonthsAgo.getFullYear()}-${String(twelveMonthsAgo.getMonth() + 1).padStart(2, '0')}-01`;

    let statusRows = [];
    let growthRows = [];
    let baselineRow = { c: 0 };
    let kycRow = { c: 0 };
    let recentActivity = [];
    let loanAgg = null;

    try {
      statusRows = await query(
        `SELECT status,
                COUNT(*) AS c,
                SUM(CASE WHEN COALESCE(joined_date, DATE(created_at)) >= ? THEN 1 ELSE 0 END) AS new_this_month
           FROM members
          WHERE deleted_at IS NULL
          GROUP BY status`,
        [monthStartStr],
      );
    } catch {
      try {
        statusRows = await query(
          `SELECT status, COUNT(*) AS c, 0 AS new_this_month FROM members GROUP BY status`,
        );
      } catch {
        statusRows = [];
      }
    }

    try {
      growthRows = await query(
        `SELECT DATE_FORMAT(COALESCE(joined_date, DATE(created_at)), '%Y-%m') AS ym,
                COUNT(*) AS c
           FROM members
          WHERE deleted_at IS NULL
            AND COALESCE(joined_date, DATE(created_at)) >= ?
          GROUP BY ym`,
        [windowStartStr],
      );
    } catch {
      growthRows = [];
    }

    try {
      baselineRow = await queryOne(
        `SELECT COUNT(*) AS c
           FROM members
          WHERE deleted_at IS NULL
            AND COALESCE(joined_date, DATE(created_at)) < ?`,
        [windowStartStr],
      );
    } catch {
      baselineRow = { c: 0 };
    }

    try {
      kycRow = await queryOne(`SELECT COUNT(*) AS c FROM member_kyc WHERE kyc_status = 'verified'`);
    } catch {
      kycRow = { c: 0 };
    }

    try {
      recentActivity = await query(`SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 8`);
    } catch {
      recentActivity = [];
    }

    try {
      loanAgg = await queryOne(
        `SELECT
           COUNT(*) AS totalLoans,
           SUM(CASE WHEN la.status IN ('approved', 'partially_disbursed', 'disbursed', 'closed') THEN 1 ELSE 0 END) AS approvedLoans,
           SUM(CASE WHEN la.status = 'partially_disbursed' THEN 1 ELSE 0 END) AS partiallyDisbursedLoans,
           SUM(CASE WHEN la.status = 'disbursed' THEN 1 ELSE 0 END) AS disbursedLoans,
           COALESCE(SUM(la.requested_amount), 0) AS requestedAmount,
           COALESCE(SUM(la.approved_amount), 0) AS approvedAmount,
           COALESCE(SUM(COALESCE(ld_agg.completed_total, 0)), 0) AS disbursedAmount,
           COALESCE(SUM(CASE WHEN la.approved_amount IS NOT NULL THEN GREATEST(0, la.approved_amount - COALESCE(ld_agg.completed_total, 0)) ELSE 0 END), 0) AS remainingDisbursementAmount
         FROM loan_applications la
         LEFT JOIN (
           SELECT application_id, SUM(CASE WHEN status = 'completed' THEN amount ELSE 0 END) AS completed_total
             FROM loan_disbursements
            GROUP BY application_id
         ) ld_agg ON ld_agg.application_id = la.id`,
      );
    } catch {
      try {
        loanAgg = await queryOne(
          `SELECT
             COUNT(*) AS totalLoans,
             SUM(CASE WHEN status IN ('approved', 'partially_disbursed', 'disbursed', 'closed') THEN 1 ELSE 0 END) AS approvedLoans,
             SUM(CASE WHEN status = 'partially_disbursed' THEN 1 ELSE 0 END) AS partiallyDisbursedLoans,
             SUM(CASE WHEN status = 'disbursed' THEN 1 ELSE 0 END) AS disbursedLoans,
             COALESCE(SUM(requested_amount), 0) AS requestedAmount,
             COALESCE(SUM(approved_amount), 0) AS approvedAmount,
             COALESCE(SUM(disbursed_amount), 0) AS disbursedAmount,
             COALESCE(SUM(remaining_disbursement_amount), 0) AS remainingDisbursementAmount
           FROM loan_applications`,
        );
      } catch {
        loanAgg = null;
      }
    }

    const byMonth = new Map();
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      byMonth.set(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, 0);
    }
    for (const r of growthRows) {
      if (byMonth.has(r.ym)) byMonth.set(r.ym, Number(r.c ?? 0));
    }

    let running = Number(baselineRow?.c ?? 0);
    const growth = Array.from(byMonth.entries()).map(([key, joined]) => {
      running += joined;
      const [y, mm] = key.split('-');
      return {
        month: new Intl.DateTimeFormat('en-IN', { month: 'short' }).format(new Date(Number(y), Number(mm) - 1, 1)),
        joined,
        total: running,
      };
    });

    const statusCounts = {};
    let totalMembers = 0;
    let newThisMonth = 0;
    for (const r of statusRows) {
      const cnt = Number(r.c ?? 0);
      statusCounts[r.status] = cnt;
      totalMembers += cnt;
      newThisMonth += Number(r.new_this_month ?? 0);
    }

    const kycVerified = Number(kycRow?.c ?? 0);

    res.json({
      stats: {
        totalMembers,
        activeMembers: statusCounts['active'] ?? 0,
        inactiveMembers: (statusCounts['inactive'] ?? 0) + (statusCounts['suspended'] ?? 0),
        closedMembers: (statusCounts['closed'] ?? 0) + (statusCounts['deceased'] ?? 0),
        newThisMonth,
        kycVerified,
        kycPending: totalMembers - kycVerified,
      },
      statusCounts,
      growth,
      recentActivity,
      loanStats: {
        totalLoans: Number(loanAgg?.totalLoans ?? 0),
        approvedLoans: Number(loanAgg?.approvedLoans ?? 0),
        partiallyDisbursedLoans: Number(loanAgg?.partiallyDisbursedLoans ?? 0),
        disbursedLoans: Number(loanAgg?.disbursedLoans ?? 0),
        requestedAmount: Number(loanAgg?.requestedAmount ?? 0),
        approvedAmount: Number(loanAgg?.approvedAmount ?? 0),
        disbursedAmount: Number(loanAgg?.disbursedAmount ?? 0),
        remainingDisbursementAmount: Number(loanAgg?.remainingDisbursementAmount ?? 0),
      },
    });
  }),
);

/**
 * Diagnostics used to be RLS/RPC probes against Supabase. Now: does the
 * table exist and can we read from it, per module dependency.
 */
const ENDPOINTS = [
  { name: 'getSessionContext', file: 'session.functions.ts', method: 'GET', mode: 'read', dependencies: ['users', 'user_roles', 'societies', 'permissions', 'role_permissions'] },
  { name: 'touchLastLogin', file: 'session.functions.ts', method: 'POST', mode: 'dependency', dependencies: ['users'] },
  { name: 'getDashboardData', file: 'dashboard.functions.ts', method: 'GET', mode: 'read', dependencies: ['members', 'member_kyc', 'audit_logs'] },
  { name: 'getSociety', file: 'society.functions.ts', method: 'GET', mode: 'read', dependencies: ['societies'] },
  { name: 'updateSociety', file: 'society.functions.ts', method: 'POST', mode: 'dependency', dependencies: ['societies', 'audit_logs'] },
  { name: 'updateNumberingSeries', file: 'society.functions.ts', method: 'POST', mode: 'dependency', dependencies: ['numbering_series', 'audit_logs'] },
  { name: 'listMembers', file: 'members.functions.ts', method: 'POST', mode: 'read', dependencies: ['members', 'member_kyc', 'member_nominees'] },
  { name: 'getMember', file: 'members.functions.ts', method: 'POST', mode: 'dependency', dependencies: ['members', 'member_kyc', 'member_nominees', 'member_documents'] },
  { name: 'createMember', file: 'members.functions.ts', method: 'POST', mode: 'dependency', dependencies: ['members', 'member_kyc', 'member_nominees', 'member_documents', 'numbering_series', 'audit_logs'] },
  { name: 'updateMember', file: 'members.functions.ts', method: 'POST', mode: 'dependency', dependencies: ['members', 'member_kyc', 'member_nominees', 'member_documents', 'audit_logs'] },
  { name: 'setMemberStatus', file: 'members.functions.ts', method: 'POST', mode: 'dependency', dependencies: ['members', 'audit_logs'] },
  { name: 'setKycStatus', file: 'members.functions.ts', method: 'POST', mode: 'dependency', dependencies: ['member_kyc', 'audit_logs'] },
  { name: 'searchEverything', file: 'members.functions.ts', method: 'POST', mode: 'read', dependencies: ['members'] },
  { name: 'listRolesAndPermissions', file: 'rbac.functions.ts', method: 'GET', mode: 'read', dependencies: ['roles', 'permissions', 'role_permissions'] },
  { name: 'toggleRolePermission', file: 'rbac.functions.ts', method: 'POST', mode: 'dependency', dependencies: ['role_permissions', 'audit_logs'] },
  { name: 'listUsers', file: 'rbac.functions.ts', method: 'GET', mode: 'read', dependencies: ['users', 'user_roles'] },
  { name: 'setUserRole', file: 'rbac.functions.ts', method: 'POST', mode: 'dependency', dependencies: ['user_roles', 'audit_logs'] },
  { name: 'setUserActive', file: 'rbac.functions.ts', method: 'POST', mode: 'dependency', dependencies: ['users', 'audit_logs'] },
  { name: 'listAuditLogs', file: 'audit.functions.ts', method: 'POST', mode: 'read', dependencies: ['audit_logs'] },
  { name: 'logClientAudit', file: 'audit.functions.ts', method: 'POST', mode: 'dependency', dependencies: ['audit_logs'] },
  { name: 'listShareAccounts', file: 'shares.functions.ts', method: 'POST', mode: 'read', dependencies: ['share_accounts', 'members'] },
  { name: 'listShareTransactions', file: 'shares.functions.ts', method: 'POST', mode: 'read', dependencies: ['share_transactions', 'share_accounts'] },
  { name: 'listShareCertificates', file: 'shares.functions.ts', method: 'POST', mode: 'read', dependencies: ['share_certificates', 'share_accounts'] },
  { name: 'recordShareTransaction', file: 'shares.functions.ts', method: 'POST', mode: 'dependency', dependencies: ['share_transactions', 'share_accounts', 'share_certificates', 'journal_entries', 'audit_logs'] },
  { name: 'reverseShareTransaction', file: 'reversals.functions.ts', method: 'POST', mode: 'dependency', dependencies: ['share_transactions', 'journal_entries', 'audit_logs'] },
  { name: 'listSavingsAccounts', file: 'savings.functions.ts', method: 'POST', mode: 'read', dependencies: ['savings_accounts', 'members'] },
  { name: 'getSavingsStatement', file: 'savings.functions.ts', method: 'POST', mode: 'dependency', dependencies: ['savings_accounts', 'savings_transactions'] },
  { name: 'openSavingsAccount', file: 'savings.functions.ts', method: 'POST', mode: 'dependency', dependencies: ['savings_accounts', 'numbering_series', 'audit_logs'] },
  { name: 'postSavingsTransaction', file: 'savings.functions.ts', method: 'POST', mode: 'dependency', dependencies: ['savings_transactions', 'savings_accounts', 'journal_entries', 'audit_logs'] },
  { name: 'reverseSavingsTransaction', file: 'reversals.functions.ts', method: 'POST', mode: 'dependency', dependencies: ['savings_transactions', 'journal_entries', 'audit_logs'] },
  { name: 'listDepositProducts', file: 'deposits.functions.ts', method: 'GET', mode: 'read', dependencies: ['deposit_products'] },
  { name: 'listDepositAccounts', file: 'deposits.functions.ts', method: 'POST', mode: 'read', dependencies: ['deposit_accounts', 'deposit_products', 'members'] },
  { name: 'getDepositStatement', file: 'deposits.functions.ts', method: 'POST', mode: 'dependency', dependencies: ['deposit_accounts', 'deposit_transactions'] },
  { name: 'postDepositTransaction', file: 'deposits.functions.ts', method: 'POST', mode: 'dependency', dependencies: ['deposit_transactions', 'deposit_accounts', 'journal_entries', 'audit_logs'] },
  { name: 'reverseDepositTransaction', file: 'deposits.functions.ts', method: 'POST', mode: 'dependency', dependencies: ['deposit_transactions', 'journal_entries', 'audit_logs'] },
  { name: 'listCollections', file: 'collections.functions.ts', method: 'POST', mode: 'read', dependencies: ['savings_transactions', 'deposit_transactions', 'loan_repayments'] },
  { name: 'listCorrections', file: 'reversals.functions.ts', method: 'POST', mode: 'read', dependencies: ['savings_transactions', 'share_transactions', 'deposit_transactions', 'journal_entries'] },
  { name: 'listAccountHeads', file: 'accounting.functions.ts', method: 'GET', mode: 'read', dependencies: ['account_heads'] },
  { name: 'saveAccountHead', file: 'accounting.functions.ts', method: 'POST', mode: 'dependency', dependencies: ['account_heads', 'audit_logs'] },
  { name: 'listJournalEntries', file: 'accounting.functions.ts', method: 'POST', mode: 'read', dependencies: ['journal_entries', 'journal_lines', 'account_heads'] },
  { name: 'getTrialBalance', file: 'accounting.functions.ts', method: 'POST', mode: 'read', dependencies: ['journal_lines', 'account_heads'] },
  { name: 'getCashBankBook', file: 'accounting.functions.ts', method: 'POST', mode: 'read', dependencies: ['journal_lines', 'account_heads'] },
  { name: 'listLoanProducts', file: 'loans.functions.ts', method: 'GET', mode: 'read', dependencies: ['loan_products'] },
  { name: 'saveLoanProduct', file: 'loans.functions.ts', method: 'POST', mode: 'dependency', dependencies: ['loan_products', 'audit_logs'] },
  { name: 'listLoanApplications', file: 'loans.functions.ts', method: 'POST', mode: 'read', dependencies: ['loan_applications', 'members', 'loan_products'] },
  { name: 'getLoanApplication', file: 'loans.functions.ts', method: 'POST', mode: 'dependency', dependencies: ['loan_applications', 'loan_guarantors', 'loan_documents', 'loan_schedules', 'loan_disbursements'] },
  { name: 'createLoanApplication', file: 'loans.functions.ts', method: 'POST', mode: 'dependency', dependencies: ['loan_applications', 'loan_guarantors', 'loan_documents', 'loan_schedules', 'numbering_series', 'audit_logs'] },
  { name: 'decideLoanApplication', file: 'loans.functions.ts', method: 'POST', mode: 'dependency', dependencies: ['loan_applications', 'loan_schedules', 'journal_entries', 'audit_logs'] },
  { name: 'recordLoanRepayment', file: 'loans.functions.ts', method: 'POST', mode: 'dependency', dependencies: ['loan_repayments', 'loan_schedules', 'journal_entries', 'audit_logs'] },
  { name: 'toggleLoanDocument', file: 'loans.functions.ts', method: 'POST', mode: 'dependency', dependencies: ['loan_documents', 'audit_logs'] },
  { name: 'getDepositReport', file: 'reports.functions.ts', method: 'POST', mode: 'read', dependencies: ['deposit_accounts', 'deposit_transactions'] },
  { name: 'getLoanReport', file: 'reports.functions.ts', method: 'POST', mode: 'read', dependencies: ['loan_applications', 'loan_disbursements', 'loan_schedules', 'loan_repayments'] },
  { name: 'getMemberLedger', file: 'ledger.functions.ts', method: 'POST', mode: 'dependency', dependencies: ['members', 'share_transactions', 'savings_transactions', 'loan_applications', 'loan_disbursements', 'loan_schedules'] },
];

router.post(
  '/health-check',
  wrap(async (req, res) => {
    const requestId = req.headers['x-request-id']?.toString() || `req_${Date.now().toString(36)}`;
    const dependencyStatus = new Map();
    const tables = Array.from(new Set(ENDPOINTS.flatMap((e) => e.dependencies))).sort();

    await Promise.all(
      tables.map(async (table) => {
        try {
          await query(`SELECT 1 FROM \`${table}\` LIMIT 1`);
        } catch (error) {
          dependencyStatus.set(table, error.message);
        }
      }),
    );

    const endpoints = ENDPOINTS.map((endpoint) => {
      const failures = endpoint.dependencies.filter((dep) => dependencyStatus.has(dep));
      const status = failures.length > 0 ? 'failing' : endpoint.mode === 'dependency' ? 'warning' : 'ok';
      return {
        name: endpoint.name,
        file: endpoint.file,
        method: endpoint.method,
        mode: endpoint.mode,
        status,
        requestId,
        message:
          failures.length > 0
            ? failures.map((dep) => `${dep}: ${dependencyStatus.get(dep)}`).join('; ')
            : endpoint.mode === 'dependency'
              ? 'Dependencies are reachable; mutation was not executed by health check.'
              : 'Read path dependencies are reachable.',
        recommendation:
          failures.length > 0
            ? 'Check role permissions and recent backend migrations for the failed dependency, then refresh the app.'
            : endpoint.mode === 'dependency'
              ? 'If this endpoint fails during use, inspect the request id and the Corrections/Audit registers for rejected business rules.'
              : 'No action needed.',
      };
    });

    const summary = endpoints.reduce(
      (acc, e) => {
        acc.total += 1;
        if (e.status === 'ok') acc.ok += 1;
        if (e.status === 'failing') acc.failing += 1;
        if (e.status === 'warning') acc.warnings += 1;
        return acc;
      },
      { total: 0, ok: 0, failing: 0, warnings: 0 },
    );

    res.json({
      checkedAt: new Date().toISOString(),
      requestId,
      lastServerLogLine: '',
      summary,
      restartActions: [
        'Refresh the page to clear stale serverFn route hashes after code changes.',
        'If failures reference old /_serverFn ids, restart the preview server and run the health check again.',
        'If dependency errors remain, verify the latest backend migration and role permissions before retrying the workflow.',
      ],
      endpoints,
    });
  }),
);

export default router;
