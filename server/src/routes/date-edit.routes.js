import { requireSocietyBooks, resolveSociety } from '../lib/society-scope.js';
import { Router } from 'express';
import { z } from 'zod';
import { query, queryOne, transaction } from '../db.js';
import { badRequest, forbidden, notFound, parse, wrap } from '../lib/http.js';
import { clientIp, dateOnly, newId, parseJson } from '../lib/util.js';
import { assertPeriodUnlocked, nextSeriesNumber, writeAudit } from '../services/core.js';

const router = Router();

/**
 * Backend enforcement: ONLY Super Admin accounts may access any endpoint here.
 * Normal admins, staff, employees, and members are strictly blocked.
 */
router.use((req, _res, next) => {
  const roles = req.access?.roles ?? [];
  if (!req.user || !Array.isArray(roles) || !roles.includes('super_admin')) {
    return next(forbidden('Only Super Admin is authorized to edit business dates or view date modification reports.'));
  }
  next();
});

router.use(resolveSociety, requireSocietyBooks);

const RECORD_TYPES = {
  member_joined: {
    label: 'Member Registration',
    module: 'members',
    table: 'members',
    dateCol: 'joined_date',
    checkClosedBatch: false,
    fetchSql: `
      SELECT m.id, m.joined_date AS current_date_val, m.member_number AS ref_no,
             m.full_name AS member_name, m.member_number AS account_number
        FROM members m
       WHERE m.id = ? AND m.society_id = ? AND m.deleted_at IS NULL
       FOR UPDATE`,
  },
  savings_txn: {
    label: 'Savings Transaction',
    module: 'savings',
    table: 'savings_transactions',
    dateCol: 'txn_date',
    checkClosedBatch: true,
    fetchSql: `
      SELECT st.id, st.journal_entry_id, st.txn_date AS current_date_val,
             COALESCE(st.receipt_number, st.txn_number) AS ref_no,
             m.full_name AS member_name, sa.account_number
        FROM savings_transactions st
        JOIN members m ON m.id = st.member_id
        JOIN savings_accounts sa ON sa.id = st.savings_account_id
       WHERE st.id = ? AND st.society_id = ?
       FOR UPDATE`,
  },
  deposit_account_opened: {
    label: 'Deposit Account Opened',
    module: 'deposits',
    table: 'deposit_accounts',
    dateCol: 'opened_date',
    checkClosedBatch: false,
    fetchSql: `
      SELECT da.id, da.opened_date AS current_date_val, da.account_number AS ref_no,
             m.full_name AS member_name, da.account_number
        FROM deposit_accounts da
        JOIN members m ON m.id = da.member_id
       WHERE da.id = ? AND da.society_id = ?
       FOR UPDATE`,
  },
  deposit_txn: {
    label: 'Deposit Transaction',
    module: 'deposits',
    table: 'deposit_transactions',
    dateCol: 'txn_date',
    checkClosedBatch: true,
    fetchSql: `
      SELECT dt.id, dt.journal_entry_id, dt.txn_date AS current_date_val,
             COALESCE(dt.receipt_number, dt.txn_number) AS ref_no,
             m.full_name AS member_name, da.account_number
        FROM deposit_transactions dt
        JOIN members m ON m.id = dt.member_id
        JOIN deposit_accounts da ON da.id = dt.deposit_account_id
       WHERE dt.id = ? AND dt.society_id = ?
       FOR UPDATE`,
  },
  share_txn: {
    label: 'Share Transaction',
    module: 'share_capital',
    table: 'share_transactions',
    dateCol: 'txn_date',
    checkClosedBatch: false,
    fetchSql: `
      SELECT st.id, st.journal_entry_id, st.txn_date AS current_date_val, st.txn_number AS ref_no,
             m.full_name AS member_name, sa.account_number
        FROM share_transactions st
        JOIN members m ON m.id = st.member_id
        JOIN share_accounts sa ON sa.id = st.share_account_id
       WHERE st.id = ? AND st.society_id = ?
       FOR UPDATE`,
  },
  share_certificate: {
    label: 'Share Certificate Issue',
    module: 'share_capital',
    table: 'share_certificates',
    dateCol: 'issued_date',
    checkClosedBatch: false,
    fetchSql: `
      SELECT sc.id, sc.issued_date AS current_date_val, sc.certificate_number AS ref_no,
             m.full_name AS member_name, sa.account_number
        FROM share_certificates sc
        JOIN members m ON m.id = sc.member_id
        JOIN share_accounts sa ON sa.id = sc.share_account_id
       WHERE sc.id = ? AND sc.society_id = ?
       FOR UPDATE`,
  },
  loan_application: {
    label: 'Loan Application',
    module: 'loans',
    table: 'loan_applications',
    dateCol: 'applied_date',
    checkClosedBatch: false,
    fetchSql: `
      SELECT la.id, la.applied_date AS current_date_val, la.application_number AS ref_no,
             m.full_name AS member_name, la.application_number AS account_number
        FROM loan_applications la
        JOIN members m ON m.id = la.member_id
       WHERE la.id = ? AND la.society_id = ?
       FOR UPDATE`,
  },
  loan_disbursement: {
    label: 'Loan Disbursement',
    module: 'loans',
    table: 'loan_disbursements',
    dateCol: 'txn_date',
    checkClosedBatch: false,
    fetchSql: `
      SELECT ld.id, ld.journal_entry_id, ld.txn_date AS current_date_val, ld.disbursement_number AS ref_no,
             m.full_name AS member_name, la.application_number AS account_number
        FROM loan_disbursements ld
        JOIN loan_applications la ON la.id = ld.application_id
        JOIN members m ON m.id = ld.member_id
       WHERE ld.id = ? AND ld.society_id = ?
       FOR UPDATE`,
  },
  loan_repayment: {
    label: 'Loan Repayment',
    module: 'loans',
    table: 'loan_repayments',
    dateCol: 'txn_date',
    checkClosedBatch: true,
    fetchSql: `
      SELECT lr.id, lr.journal_entry_id, lr.txn_date AS current_date_val,
             COALESCE(lr.receipt_number, lr.txn_number) AS ref_no,
             m.full_name AS member_name, la.application_number AS account_number
        FROM loan_repayments lr
        JOIN loan_applications la ON la.id = lr.application_id
        JOIN members m ON m.id = lr.member_id
       WHERE lr.id = ? AND lr.society_id = ?
       FOR UPDATE`,
  },
  membership_fee: {
    label: 'Membership Fee Collection',
    module: 'membership_fee',
    table: 'membership_fees',
    dateCol: 'collection_date',
    checkClosedBatch: false,
    fetchSql: `
      SELECT mf.id, mf.journal_entry_id, mf.collection_date AS current_date_val, mf.receipt_number AS ref_no,
             m.full_name AS member_name, m.member_number AS account_number
        FROM membership_fees mf
        JOIN members m ON m.id = mf.member_id
       WHERE mf.id = ? AND mf.society_id = ?
       FOR UPDATE`,
  },
  expense: {
    label: 'Expense Entry',
    module: 'expenses',
    table: 'expenses',
    dateCol: 'expense_date',
    checkClosedBatch: false,
    fetchSql: `
      SELECT e.id, e.journal_entry_id, e.expense_date AS current_date_val, e.voucher_number AS ref_no,
             e.paid_to AS member_name, e.voucher_number AS account_number
        FROM expenses e
       WHERE e.id = ? AND e.society_id = ?
       FOR UPDATE`,
  },
};

const updateSchema = z.object({
  recordType: z.enum(Object.keys(RECORD_TYPES)),
  recordId: z.string().min(1).max(64),
  newDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format'),
  reason: z.string().trim().min(5, 'Please provide a modification reason of at least 5 characters').max(500),
});

router.get(
  '/types',
  wrap(async (_req, res) => {
    res.json({
      types: Object.entries(RECORD_TYPES).map(([key, v]) => ({
        key,
        label: v.label,
        module: v.module,
      })),
    });
  }),
);

router.post(
  '/update',
  wrap(async (req, res) => {
    const data = parse(updateSchema, req.body);
    const cfg = RECORD_TYPES[data.recordType];

    // Validate calendar date (e.g., reject 2026-02-31)
    const parsedDate = new Date(`${data.newDate}T00:00:00Z`);
    if (Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== data.newDate) {
      throw badRequest('Invalid calendar date');
    }

    const result = await transaction(async (tx) => {
      let row;
      try {
        row = await tx.queryOne(cfg.fetchSql, [data.recordId, req.user.society_id]);
      } catch (err) {
        if (err?.code === 'ER_NO_SUCH_TABLE') {
          throw badRequest(`Module table ${cfg.table} is not initialized in this database.`);
        }
        throw err;
      }

      if (!row) throw notFound(`${cfg.label} record not found`);

      const oldDate = dateOnly(row.current_date_val);
      if (oldDate === data.newDate) {
        throw badRequest('New date must be different from the existing date');
      }

      const societyId = req.user.society_id;
      if (data.recordType !== 'member_joined') {
        if (oldDate) await assertPeriodUnlocked(tx, societyId, oldDate);
        await assertPeriodUnlocked(tx, societyId, data.newDate);
      }
      if (row.journal_entry_id) {
        const entry = await tx.queryOne(
          'SELECT entry_date FROM journal_entries WHERE society_id=? AND id=? FOR UPDATE',
          [societyId, row.journal_entry_id],
        );
        if (!entry || dateOnly(entry.entry_date) !== data.newDate) {
          throw badRequest('The new date must match the linked journal posting date.');
        }
      }

      // Enforce closed collection batch / reconciliation restrictions
      if (cfg.checkClosedBatch) {
        const closedBatch = await tx.queryOne(
          `SELECT batch_number, collection_date
             FROM collection_batches
            WHERE society_id = ? AND collection_date IN (?, ?) AND status = 'closed'
            LIMIT 1`,
          [societyId, oldDate || data.newDate, data.newDate],
        );
        if (closedBatch) {
          throw badRequest(
            `Cannot modify date: collection batch ${closedBatch.batch_number} for ${dateOnly(closedBatch.collection_date)} is closed.`,
          );
        }
      }

      // Financial integrity: update ONLY the business DATE column; never touch amounts, balances, journals, or created_at
      await tx.execute(`UPDATE \`${cfg.table}\` SET \`${cfg.dateCol}\` = ? WHERE id = ?`, [
        data.newDate,
        data.recordId,
      ]);

      // Mandatory immutable audit history in audit_logs
      const correctionNumber = await nextSeriesNumber(tx, societyId, 'correction');
      const meta = {
        society_id: societyId,
        correction_number: correctionNumber,
        record_type: data.recordType,
        record_label: cfg.label,
        record_id: data.recordId,
        reference: row.ref_no ?? data.recordId,
        member_name: row.member_name ?? null,
        account_number: row.account_number ?? null,
        date_column: cfg.dateCol,
      };

      await tx.execute(
        `INSERT INTO correction_history
          (id, society_id, correction_number, module, action_type, record_id, record_ref, original_values,
           corrected_values, reason, super_admin_id, super_admin_name, ip_address, status)
         VALUES (?, ?, ?, ?, 'date_edit', ?, ?, ?, ?, ?, ?, ?, ?, 'applied')`,
        [newId(), societyId, correctionNumber, cfg.module, data.recordId, meta.reference,
          JSON.stringify({ record_type: data.recordType, [cfg.dateCol]: oldDate }),
          JSON.stringify({ record_type: data.recordType, [cfg.dateCol]: data.newDate }),
          data.reason, req.user.id, req.user.full_name, clientIp(req)],
      );
      await writeAudit(tx, req.user, {
        action: 'date_edit',
        module: cfg.module,
        recordId: data.recordId,
        description: `Super Admin edited ${cfg.label} (${meta.reference}) date from ${oldDate} to ${data.newDate}. Reason: ${data.reason}`,
        oldValue: { ...meta, old_date: oldDate },
        newValue: { ...meta, old_date: oldDate, new_date: data.newDate, reason: data.reason },
        ip: clientIp(req),
      });

      return {
        ok: true,
        recordType: data.recordType,
        recordId: data.recordId,
        oldDate,
        newDate: data.newDate,
      };
    });

    res.json(result);
  }),
);

router.post(
  '/report',
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        from: z.string().optional(),
        to: z.string().optional(),
        module: z.string().optional(),
        adminId: z.string().optional(),
        search: z.string().optional(),
        page: z.number().int().min(1).default(1),
        pageSize: z.number().int().min(5).max(200).default(25),
      }),
      req.body ?? {},
    );

    const where = [`a.action = 'date_edit'`];
    where.push(`COALESCE(JSON_UNQUOTE(JSON_EXTRACT(a.new_value, '$.society_id')),
      (SELECT u.society_id FROM users u WHERE u.id=a.user_id)) = ?`);
    const params = [req.user.society_id];

    if (data.from) {
      where.push('a.created_at >= ?');
      params.push(`${data.from} 00:00:00`);
    }
    if (data.to) {
      where.push('a.created_at <= ?');
      params.push(`${data.to} 23:59:59`);
    }
    if (data.module && data.module !== 'all') {
      where.push('a.module = ?');
      params.push(data.module);
    }
    if (data.adminId && data.adminId !== 'all') {
      where.push('a.user_id = ?');
      params.push(data.adminId);
    }
    if (data.search && data.search.trim()) {
      const term = `%${data.search.trim()}%`;
      where.push('(a.record_id LIKE ? OR a.description LIKE ?)');
      params.push(term, term);
    }

    const whereSql = `WHERE ${where.join(' AND ')}`;
    const countRow = await queryOne(`SELECT COUNT(*) AS c FROM audit_logs a ${whereSql}`, params);
    const total = Number(countRow?.c ?? 0);

    const offset = (data.page - 1) * data.pageSize;
    const rows = await query(
      `SELECT a.id, a.user_id, a.user_name, a.module, a.record_id, a.description,
              a.old_value, a.new_value, a.ip_address, a.created_at
         FROM audit_logs a
        ${whereSql}
        ORDER BY a.created_at DESC
        LIMIT ? OFFSET ?`,
      [...params, data.pageSize, offset],
    );

    const superAdmins = await query(
      `SELECT DISTINCT u.id, u.full_name, u.email
         FROM users u
         JOIN user_roles ur ON ur.user_id = u.id
        WHERE ur.role_code = 'super_admin' AND u.society_id = ?
        ORDER BY u.full_name`, [req.user.society_id],
    );

    const items = (rows ?? []).map((r) => {
      const oldVal = parseJson(r.old_value) ?? {};
      const newVal = parseJson(r.new_value) ?? {};
      return {
        id: r.id,
        record_id: r.record_id,
        reference: newVal.reference ?? oldVal.reference ?? r.record_id,
        record_type: newVal.record_type ?? oldVal.record_type ?? null,
        record_label: newVal.record_label ?? oldVal.record_label ?? r.module,
        module: r.module,
        member_name: newVal.member_name ?? oldVal.member_name ?? '—',
        account_number: newVal.account_number ?? oldVal.account_number ?? '—',
        old_date: newVal.old_date ?? oldVal.old_date ?? '—',
        new_date: newVal.new_date ?? '—',
        reason: newVal.reason ?? r.description,
        modified_by_id: r.user_id,
        modified_by_name: r.user_name ?? 'Super Admin',
        ip_address: r.ip_address ?? '—',
        modified_at: r.created_at,
      };
    });

    res.json({
      items,
      total,
      page: data.page,
      pageSize: data.pageSize,
      superAdmins: superAdmins ?? [],
    });
  }),
);

export default router;
