import { requireSocietyBooks, resolveSociety } from '../lib/society-scope.js';
import { Router } from 'express';
import { z } from 'zod';
import { execute, query, queryOne, transaction } from '../db.js';
import { hasPermission, requirePermission } from '../lib/auth.js';
import { badRequest, forbidden, notFound, parse, wrap } from '../lib/http.js';
import { logSecurityEvent } from '../lib/mpin.js';
import { clientIp, newId } from '../lib/util.js';
import { defaultSocietyId, writeAudit } from '../services/core.js';
import { getEffectiveSettings, maskAccountNumber, reverseFundTransfer } from '../services/fund-transfers.js';

const router = Router();

/* --------------------------------------------------------------- Dashboard */

router.get(
  '/transfers/dashboard',
  requirePermission('fund_transfer', 'view'),
  wrap(async (_req, res) => {
    const [stats, recentAlerts, settingsRow] = await Promise.all([
      queryOne(`
        SELECT
          COUNT(*) AS totalTransactions,
          COALESCE(SUM(CASE WHEN status = 'SUCCESS' THEN amount ELSE 0 END), 0) AS totalTransferredAmount,
          SUM(CASE WHEN status = 'SUCCESS' THEN 1 ELSE 0 END) AS successfulTransactions,
          SUM(CASE WHEN status = 'FAILED' THEN 1 ELSE 0 END) AS failedTransactions,
          SUM(CASE WHEN status IN ('INITIATED', 'PROCESSING') THEN 1 ELSE 0 END) AS pendingTransactions,
          SUM(CASE WHEN status = 'UNDER_REVIEW' THEN 1 ELSE 0 END) AS underReviewTransactions,
          SUM(CASE WHEN status = 'REVERSED' THEN 1 ELSE 0 END) AS reversedTransactions
        FROM fund_transfers
      `),
      query(`
        SELECT tsl.*, m.full_name AS member_name, m.member_number
          FROM transfer_security_logs tsl
          LEFT JOIN members m ON m.id = tsl.member_id
         WHERE tsl.severity IN ('warning', 'critical')
         ORDER BY tsl.created_at DESC
         LIMIT 15
      `),
      queryOne(`SELECT min_balance_lock_enabled, min_balance_lock_amount FROM fund_transfer_settings LIMIT 1`),
    ]);

    const lockEnabled = settingsRow?.min_balance_lock_enabled === undefined ? true : !!settingsRow.min_balance_lock_enabled;
    const lockAmount = Number(settingsRow?.min_balance_lock_amount ?? 500);
    const lockStats = await queryOne(
      `SELECT
         SUM(CASE WHEN sa.balance <= ? THEN 1 ELSE 0 END) AS at_or_below,
         SUM(CASE WHEN sa.balance > ? THEN 1 ELSE 0 END) AS transferable
       FROM savings_accounts sa
       JOIN members m ON m.id = sa.member_id
      WHERE sa.status = 'active' AND m.status = 'active' AND m.deleted_at IS NULL`,
      [lockAmount, lockAmount],
    );

    res.json({
      stats: {
        totalTransactions: Number(stats?.totalTransactions ?? 0),
        totalTransferredAmount: Number(stats?.totalTransferredAmount ?? 0),
        successfulTransactions: Number(stats?.successfulTransactions ?? 0),
        failedTransactions: Number(stats?.failedTransactions ?? 0),
        pendingTransactions: Number(stats?.pendingTransactions ?? 0),
        underReviewTransactions: Number(stats?.underReviewTransactions ?? 0),
        reversedTransactions: Number(stats?.reversedTransactions ?? 0),
      },
      minimumBalanceLock: {
        enabled: lockEnabled,
        amount: lockAmount,
        currency: 'INR',
        membersAtOrBelowMinBalance: Number(lockStats?.at_or_below ?? 0),
        membersWithTransferableBalance: Number(lockStats?.transferable ?? 0),
      },
      suspiciousAlerts: recentAlerts,
    });
  }),
);

/* --------------------------------------------------------- Member Security */

router.get(
  '/transfers/security',
  requirePermission('fund_transfer', 'security'),
  wrap(async (req, res) => {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const where = ['m.deleted_at IS NULL'];
    const params = [];
    if (search) {
      const t = `%${search}%`;
      where.push('(m.full_name LIKE ? OR m.member_number LIKE ? OR m.mobile LIKE ?)');
      params.push(t, t, t);
    }

    const [members, logs] = await Promise.all([
      query(
        `SELECT m.id AS member_id, m.member_number, m.full_name, m.mobile, m.status AS member_status,
                CASE WHEN mp.id IS NOT NULL THEN 1 ELSE 0 END AS mpin_configured,
                COALESCE(mp.failed_attempts, 0) AS failed_attempts,
                mp.locked_until,
                COALESCE(mp.is_transfer_suspended, 0) AS is_transfer_suspended,
                mp.suspension_reason,
                mp.last_verified_at
           FROM members m
           LEFT JOIN member_mpin mp ON mp.member_id = m.id
          WHERE ${where.join(' AND ')}
          ORDER BY mp.locked_until DESC, mp.failed_attempts DESC, m.full_name ASC
          LIMIT 200`,
        params,
      ),
      query(
        `SELECT tsl.*, m.full_name AS member_name, m.member_number
           FROM transfer_security_logs tsl
           LEFT JOIN members m ON m.id = tsl.member_id
          ORDER BY tsl.created_at DESC
          LIMIT 100`,
      ),
    ]);

    res.json({
      members: members.map((r) => ({
        ...r,
        mpin_configured: !!r.mpin_configured,
        is_transfer_suspended: !!r.is_transfer_suspended,
        is_locked: !!(r.locked_until && new Date(r.locked_until).getTime() > Date.now()),
      })),
      logs,
    });
  }),
);

router.post(
  '/transfers/security/:memberId/suspend',
  requirePermission('fund_transfer', 'security'),
  wrap(async (req, res) => {
    const data = parse(z.object({ reason: z.string().trim().min(3).max(500) }), req.body);
    const { memberId } = req.params;

    await transaction(async (tx) => {
      const existing = await tx.queryOne(`SELECT id FROM member_mpin WHERE member_id = ? LIMIT 1`, [memberId]);
      if (existing) {
        await tx.execute(
          `UPDATE member_mpin SET is_transfer_suspended = 1, suspension_reason = ? WHERE member_id = ?`,
          [data.reason, memberId],
        );
      } else {
        const limitRow = await tx.queryOne(`SELECT id FROM member_transfer_limits WHERE member_id = ? LIMIT 1`, [memberId]);
        if (limitRow) {
          await tx.execute(`UPDATE member_transfer_limits SET is_suspended = 1, suspension_reason = ? WHERE member_id = ?`, [
            data.reason,
            memberId,
          ]);
        } else {
          await tx.execute(
            `INSERT INTO member_transfer_limits (id, member_id, is_suspended, suspension_reason, updated_by) VALUES (?, ?, 1, ?, ?)`,
            [newId(), memberId, data.reason, req.user.id],
          );
        }
      }

      await logSecurityEvent(tx, {
        memberId,
        eventType: 'admin_transfer_suspended',
        severity: 'warning',
        description: `Transfer access suspended by ${req.user.full_name}: ${data.reason}`,
        ip: clientIp(req),
      });

      await writeAudit(tx, req.user, {
        action: 'update',
        module: 'fund_transfer',
        recordId: memberId,
        description: `Suspended fund transfer access for member ${memberId}: ${data.reason}`,
        ip: clientIp(req),
      });
    });

    res.json({ ok: true });
  }),
);

router.post(
  '/transfers/security/:memberId/unlock',
  requirePermission('fund_transfer', 'security'),
  wrap(async (req, res) => {
    const { memberId } = req.params;

    await transaction(async (tx) => {
      await tx.execute(
        `UPDATE member_mpin SET failed_attempts = 0, locked_until = NULL, is_transfer_suspended = 0, suspension_reason = NULL WHERE member_id = ?`,
        [memberId],
      );
      await tx.execute(
        `UPDATE member_transfer_limits SET is_suspended = 0, suspension_reason = NULL, updated_by = ? WHERE member_id = ?`,
        [req.user.id, memberId],
      );

      await logSecurityEvent(tx, {
        memberId,
        eventType: 'admin_transfer_unlocked',
        severity: 'info',
        description: `Transfer & MPIN lock cleared by ${req.user.full_name}`,
        ip: clientIp(req),
      });

      await writeAudit(tx, req.user, {
        action: 'update',
        module: 'fund_transfer',
        recordId: memberId,
        description: `Unlocked fund transfer / MPIN access for member ${memberId}`,
        ip: clientIp(req),
      });
    });

    res.json({ ok: true });
  }),
);

/* ---------------------------------------------------------------- Disputes */

router.get(
  '/transfers/disputes',
  requirePermission('fund_transfer', 'view'),
  wrap(async (_req, res) => {
    const rows = await query(`
      SELECT td.*,
             ft.reference_number, ft.amount, ft.status AS transfer_status, ft.created_at AS transfer_date,
             rm.full_name AS raised_by_name, rm.member_number AS raised_by_member_number,
             sm.full_name AS sender_name, recm.full_name AS receiver_name
        FROM transfer_disputes td
        JOIN fund_transfers ft ON ft.id = td.transfer_id
        JOIN members rm ON rm.id = td.raised_by_member_id
        JOIN members sm ON sm.id = ft.sender_member_id
        JOIN members recm ON recm.id = ft.receiver_member_id
       ORDER BY td.created_at DESC
       LIMIT 200
    `);
    res.json(rows);
  }),
);

/* ----------------------------------------------------------------- Reports */

router.get(
  '/transfers/reports',
  requirePermission('fund_transfer', 'view'),
  wrap(async (req, res) => {
    const from = typeof req.query.from === 'string' && req.query.from ? req.query.from : '1900-01-01';
    const to = typeof req.query.to === 'string' && req.query.to ? req.query.to : '2999-12-31';

    const [daily, monthly, memberWise, accountWise, failed, reversed] = await Promise.all([
      query(
        `SELECT DATE(created_at) AS report_date,
                COUNT(*) AS total_count,
                SUM(CASE WHEN status = 'SUCCESS' THEN 1 ELSE 0 END) AS success_count,
                COALESCE(SUM(CASE WHEN status = 'SUCCESS' THEN amount ELSE 0 END), 0) AS total_amount,
                COALESCE(SUM(CASE WHEN status = 'SUCCESS' THEN fee_amount ELSE 0 END), 0) AS total_fee
           FROM fund_transfers
          WHERE created_at >= CONCAT(?, ' 00:00:00') AND created_at < DATE_ADD(?, INTERVAL 1 DAY)
          GROUP BY DATE(created_at)
          ORDER BY report_date DESC
          LIMIT 90`,
        [from, to],
      ),
      query(
        `SELECT DATE_FORMAT(created_at, '%Y-%m') AS ym,
                COUNT(*) AS total_count,
                SUM(CASE WHEN status = 'SUCCESS' THEN 1 ELSE 0 END) AS success_count,
                COALESCE(SUM(CASE WHEN status = 'SUCCESS' THEN amount ELSE 0 END), 0) AS total_amount
           FROM fund_transfers
          WHERE created_at >= CONCAT(?, ' 00:00:00') AND created_at < DATE_ADD(?, INTERVAL 1 DAY)
          GROUP BY ym
          ORDER BY ym DESC
          LIMIT 24`,
        [from, to],
      ),
      query(
        `SELECT m.id AS member_id, m.member_number, m.full_name,
                COALESCE(SUM(CASE WHEN ft.sender_member_id = m.id AND ft.status = 'SUCCESS' THEN ft.total_debit ELSE 0 END), 0) AS total_debited,
                COALESCE(SUM(CASE WHEN ft.receiver_member_id = m.id AND ft.status = 'SUCCESS' THEN ft.amount ELSE 0 END), 0) AS total_credited,
                COUNT(DISTINCT ft.id) AS txn_count
           FROM members m
           JOIN fund_transfers ft ON ft.sender_member_id = m.id OR ft.receiver_member_id = m.id
          WHERE ft.created_at >= CONCAT(?, ' 00:00:00') AND ft.created_at < DATE_ADD(?, INTERVAL 1 DAY)
          GROUP BY m.id, m.member_number, m.full_name
          ORDER BY total_debited DESC
          LIMIT 100`,
        [from, to],
      ),
      query(
        `SELECT sa.id AS account_id, sa.account_number, m.full_name,
                COALESCE(SUM(CASE WHEN ft.sender_account_id = sa.id AND ft.status = 'SUCCESS' THEN ft.total_debit ELSE 0 END), 0) AS total_debited,
                COALESCE(SUM(CASE WHEN ft.receiver_account_id = sa.id AND ft.status = 'SUCCESS' THEN ft.amount ELSE 0 END), 0) AS total_credited
           FROM savings_accounts sa
           JOIN members m ON m.id = sa.member_id
           JOIN fund_transfers ft ON ft.sender_account_id = sa.id OR ft.receiver_account_id = sa.id
          WHERE ft.created_at >= CONCAT(?, ' 00:00:00') AND ft.created_at < DATE_ADD(?, INTERVAL 1 DAY)
          GROUP BY sa.id, sa.account_number, m.full_name
          ORDER BY total_debited DESC
          LIMIT 100`,
        [from, to],
      ),
      query(
        `SELECT ft.id, ft.reference_number, ft.amount, ft.failure_reason, ft.created_at,
                sm.full_name AS sender_name, rm.full_name AS receiver_name
           FROM fund_transfers ft
           JOIN members sm ON sm.id = ft.sender_member_id
           JOIN members rm ON rm.id = ft.receiver_member_id
          WHERE ft.status = 'FAILED' AND ft.created_at >= CONCAT(?, ' 00:00:00') AND ft.created_at < DATE_ADD(?, INTERVAL 1 DAY)
          ORDER BY ft.created_at DESC
          LIMIT 100`,
        [from, to],
      ),
      query(
        `SELECT ft.id, ft.reference_number, ft.amount, ft.reversal_reason, ft.reversed_at,
                sm.full_name AS sender_name, rm.full_name AS receiver_name, u.full_name AS reversed_by_name
           FROM fund_transfers ft
           JOIN members sm ON sm.id = ft.sender_member_id
           JOIN members rm ON rm.id = ft.receiver_member_id
           LEFT JOIN users u ON u.id = ft.reversed_by
          WHERE ft.status = 'REVERSED' AND ft.created_at >= CONCAT(?, ' 00:00:00') AND ft.created_at < DATE_ADD(?, INTERVAL 1 DAY)
          ORDER BY ft.reversed_at DESC
          LIMIT 100`,
        [from, to],
      ),
    ]);

    res.json({ daily, monthly, memberWise, accountWise, failed, reversed });
  }),
);

/* --------------------------------------------------- Transaction Management */

router.get(
  '/transfers',
  requirePermission('fund_transfer', 'view'),
  wrap(async (req, res) => {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status : 'all';
    const from = typeof req.query.from === 'string' ? req.query.from : '';
    const to = typeof req.query.to === 'string' ? req.query.to : '';
    const minAmount = req.query.minAmount ? Number(req.query.minAmount) : null;
    const maxAmount = req.query.maxAmount ? Number(req.query.maxAmount) : null;
    const page = Math.max(1, Number(req.query.page || 1));
    const pageSize = Math.min(200, Math.max(5, Number(req.query.pageSize || 20)));
    const offset = (page - 1) * pageSize;

    const where = ['1=1'];
    const params = [];

    if (search) {
      const term = `%${search}%`;
      where.push(
        `(ft.reference_number LIKE ? OR sm.full_name LIKE ? OR rm.full_name LIKE ? OR sm.mobile LIKE ? OR rm.mobile LIKE ? OR sa.account_number LIKE ? OR ra.account_number LIKE ?)`,
      );
      params.push(term, term, term, term, term, term, term);
    }
    if (status && status !== 'all') {
      where.push('ft.status = ?');
      params.push(status);
    }
    const source = typeof req.query.source === 'string' ? req.query.source : null;
    if (source && source !== 'all') {
      where.push('ft.transfer_source = ?');
      params.push(source);
    }
    if (from) {
      where.push('DATE(ft.created_at) >= ?');
      params.push(from);
    }
    if (to) {
      where.push('DATE(ft.created_at) <= ?');
      params.push(to);
    }
    if (minAmount !== null && Number.isFinite(minAmount)) {
      where.push('ft.amount >= ?');
      params.push(minAmount);
    }
    if (maxAmount !== null && Number.isFinite(maxAmount)) {
      where.push('ft.amount <= ?');
      params.push(maxAmount);
    }

    const whereSql = `WHERE ${where.join(' AND ')}`;
    const countRow = await queryOne(
      `SELECT COUNT(*) AS c
         FROM fund_transfers ft
         JOIN members sm ON sm.id = ft.sender_member_id
         JOIN savings_accounts sa ON sa.id = ft.sender_account_id
         JOIN members rm ON rm.id = ft.receiver_member_id
         JOIN savings_accounts ra ON ra.id = ft.receiver_account_id
       ${whereSql}`,
      params,
    );

    const rows = await query(
      `SELECT ft.*,
              sm.full_name AS sender_name, sm.member_number AS sender_member_number, sm.mobile AS sender_mobile, sa.account_number AS sender_account_number,
              rm.full_name AS receiver_name, rm.member_number AS receiver_member_number, rm.mobile AS receiver_mobile, ra.account_number AS receiver_account_number,
              je.voucher_number
         FROM fund_transfers ft
         JOIN members sm ON sm.id = ft.sender_member_id
         JOIN savings_accounts sa ON sa.id = ft.sender_account_id
         JOIN members rm ON rm.id = ft.receiver_member_id
         JOIN savings_accounts ra ON ra.id = ft.receiver_account_id
         LEFT JOIN journal_entries je ON je.id = ft.journal_entry_id
       ${whereSql}
        ORDER BY ft.created_at DESC
        LIMIT ? OFFSET ?`,
      [...params, pageSize, offset],
    );

    res.json({
      total: Number(countRow?.c ?? 0),
      page,
      pageSize,
      rows: rows.map((r) => ({
        ...r,
        amount: Number(r.amount),
        fee_amount: Number(r.fee_amount),
        total_debit: Number(r.total_debit),
        sender_masked_account: maskAccountNumber(r.sender_account_number),
        receiver_masked_account: maskAccountNumber(r.receiver_account_number),
      })),
    });
  }),
);

router.get(
  '/transfers/:id',
  requirePermission('fund_transfer', 'view'),
  wrap(async (req, res) => {
    const r = await queryOne(
      `SELECT ft.*,
              sm.full_name AS sender_name, sm.member_number AS sender_member_number, sa.account_number AS sender_account_number,
              rm.full_name AS receiver_name, rm.member_number AS receiver_member_number, ra.account_number AS receiver_account_number,
              je.voucher_number
         FROM fund_transfers ft
         JOIN members sm ON sm.id = ft.sender_member_id
         JOIN savings_accounts sa ON sa.id = ft.sender_account_id
         JOIN members rm ON rm.id = ft.receiver_member_id
         JOIN savings_accounts ra ON ra.id = ft.receiver_account_id
         LEFT JOIN journal_entries je ON je.id = ft.journal_entry_id
        WHERE ft.id = ? LIMIT 1`,
      [req.params.id],
    );
    if (!r) throw notFound('Transfer not found');

    const [journalLines, disputes] = await Promise.all([
      r.journal_entry_id
        ? query(
            `SELECT jl.*, ah.code, ah.name
               FROM journal_lines jl
               JOIN account_heads ah ON ah.id = jl.account_id
              WHERE jl.entry_id = ?`,
            [r.journal_entry_id],
          )
        : [],
      query(`SELECT * FROM transfer_disputes WHERE transfer_id = ? ORDER BY created_at DESC`, [r.id]),
    ]);

    res.json({
      transfer: {
        ...r,
        amount: Number(r.amount),
        fee_amount: Number(r.fee_amount),
        total_debit: Number(r.total_debit),
      },
      journalLines,
      disputes,
    });
  }),
);

router.post(
  '/transfers/:id/review',
  requirePermission('fund_transfer', 'manage'),
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        decision: z.enum(['approve', 'flag']),
        notes: z.string().trim().min(3).max(500),
      }),
      req.body,
    );

    const ft = await queryOne(`SELECT * FROM fund_transfers WHERE id = ? LIMIT 1`, [req.params.id]);
    if (!ft) throw notFound('Transfer not found');
    if (ft.status === 'REVERSED' || ft.status === 'FAILED') {
      throw badRequest(`Cannot review transfer in ${ft.status} state`);
    }

    const nextStatus = data.decision === 'flag' ? 'UNDER_REVIEW' : 'SUCCESS';
    await transaction(async (tx) => {
      await tx.execute(
        `UPDATE fund_transfers SET status = ?, reviewed_by = ?, reviewed_at = NOW(6), review_notes = ? WHERE id = ?`,
        [nextStatus, req.user.id, data.notes, ft.id],
      );
      if (data.decision === 'approve') {
        await tx.execute(
          `UPDATE transfer_disputes SET status = 'resolved', resolution_notes = ?, resolved_by = ?, resolved_at = NOW(6)
            WHERE transfer_id = ? AND status IN ('open', 'investigating')`,
          [data.notes, req.user.id, ft.id],
        );
      }
      await writeAudit(tx, req.user, {
        action: 'update',
        module: 'fund_transfer',
        recordId: ft.id,
        description: `Reviewed transfer ${ft.reference_number} -> ${nextStatus}: ${data.notes}`,
        ip: clientIp(req),
      });
    });

    res.json({ ok: true, status: nextStatus });
  }),
);

router.post(
  '/transfers/:id/reverse',
  requirePermission('fund_transfer', 'reverse'),
  resolveSociety,
  requireSocietyBooks,
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        reason: z.string().trim().min(3).max(500),
        dispute_id: z.string().uuid().optional(),
      }),
      req.body,
    );

    const ft = await queryOne(`SELECT * FROM fund_transfers WHERE id = ? AND society_id = ? LIMIT 1`, [req.params.id, req.user.society_id]);
    if (!ft) throw notFound('Transfer not found');
    if (!['SUCCESS', 'UNDER_REVIEW'].includes(ft.status)) throw badRequest('Transfer cannot be reversed.');

    const settings = await getEffectiveSettings(null, ft.society_id, null);
    const isHighRisk = Number(ft.amount) >= Number(settings.high_risk_threshold || 25000);

    // Dual approval check for high-risk reversals
    if (isHighRisk) {
      let dispute = data.dispute_id
        ? await queryOne(`SELECT * FROM transfer_disputes WHERE id = ? AND transfer_id = ? AND status IN ('open', 'investigating')`, [data.dispute_id, ft.id])
        : await queryOne(`SELECT * FROM transfer_disputes WHERE transfer_id = ? AND status IN ('open', 'investigating') LIMIT 1`, [ft.id]);

      if (data.dispute_id && !dispute) throw notFound('Active dispute not found');
      if (!dispute) {
        const dId = newId();
        await execute(
          `INSERT INTO transfer_disputes (id, transfer_id, raised_by_member_id, reason, status, first_approved_by, first_approved_at)
           VALUES (?, ?, ?, ?, 'investigating', ?, NOW(6))`,
          [dId, ft.id, ft.sender_member_id, data.reason, req.user.id],
        );
        return res.json({
          ok: true,
          pending_dual_approval: true,
          dispute_id: dId,
          message: 'High-risk reversal first approval recorded. A second authorized administrator must confirm.',
        });
      }

      if (!dispute.first_approved_by) {
        await execute(
          `UPDATE transfer_disputes SET status = 'investigating', first_approved_by = ?, first_approved_at = NOW(6) WHERE id = ?`,
          [req.user.id, dispute.id],
        );
        return res.json({
          ok: true,
          pending_dual_approval: true,
          dispute_id: dispute.id,
          message: 'First approval recorded. A second authorized administrator must confirm.',
        });
      }

      if (dispute.first_approved_by === req.user.id) {
        throw forbidden('Dual approval required: a different authorized administrator must perform the second approval.');
      }
      if (!hasPermission(req, 'fund_transfer', 'approve_reversal')) {
        throw forbidden('fund_transfer:approve_reversal permission is required for second-level reversal approval');
      }

      const reversed = await transaction(async (tx) => {
        await tx.execute(
          `UPDATE transfer_disputes SET second_approved_by = ?, second_approved_at = NOW(6) WHERE id = ?`,
          [req.user.id, dispute.id],
        );
        return reverseFundTransfer(tx, req.user, {
          transferId: ft.id,
          reason: data.reason,
          disputeId: dispute.id,
          ip: clientIp(req),
        });
      });

      return res.json({ ok: true, transfer: reversed });
    }

    const reversed = await transaction((tx) =>
      reverseFundTransfer(tx, req.user, {
        transferId: ft.id,
        reason: data.reason,
        disputeId: data.dispute_id,
        ip: clientIp(req),
      }),
    );
    res.json({ ok: true, transfer: reversed });
  }),
);

/* ------------------------------------------------------- Transfer Settings */

router.get(
  '/transfer-settings',
  requirePermission('fund_transfer', 'view'),
  wrap(async (_req, res) => {
    const row = await queryOne(`SELECT * FROM fund_transfer_settings LIMIT 1`);
    res.json(
      row
        ? {
            ...row,
            is_enabled: !!row.is_enabled,
            require_mpin: !!row.require_mpin,
            min_amount: Number(row.min_amount),
            max_amount: Number(row.max_amount),
            daily_limit: Number(row.daily_limit),
            monthly_limit: Number(row.monthly_limit),
            charge_value: Number(row.charge_value),
            high_risk_threshold: Number(row.high_risk_threshold),
            min_balance_lock_enabled: row.min_balance_lock_enabled === undefined ? true : !!row.min_balance_lock_enabled,
            min_balance_lock_amount: Number(row.min_balance_lock_amount ?? 500),
            qr_transfer_enabled: row.qr_transfer_enabled === undefined ? true : !!row.qr_transfer_enabled,
            qr_generation_enabled: row.qr_generation_enabled === undefined ? true : !!row.qr_generation_enabled,
            qr_gallery_scan_enabled: row.qr_gallery_scan_enabled === undefined ? true : !!row.qr_gallery_scan_enabled,
            currency: 'INR',
          }
        : null,
    );
  }),
);

router.put(
  '/transfer-settings',
  requirePermission('fund_transfer', 'settings'),
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        is_enabled: z.boolean(),
        min_amount: z.coerce.number().min(1),
        max_amount: z.coerce.number().min(1),
        daily_limit: z.coerce.number().min(1),
        monthly_limit: z.coerce.number().min(1),
        daily_txn_limit: z.coerce.number().int().min(1),
        monthly_txn_limit: z.coerce.number().int().min(1),
        charge_type: z.enum(['flat', 'percent']),
        charge_value: z.coerce.number().min(0),
        require_mpin: z.boolean(),
        beneficiary_cooling_minutes: z.coerce.number().int().min(0),
        high_risk_threshold: z.coerce.number().min(1),
        min_balance_lock_enabled: z.boolean().optional().default(true),
        min_balance_lock_amount: z.coerce.number().min(0).optional().default(500),
        qr_transfer_enabled: z.boolean().optional().default(true),
        qr_generation_enabled: z.boolean().optional().default(true),
        qr_gallery_scan_enabled: z.boolean().optional().default(true),
      }),
      req.body,
    );

    if (data.min_amount > data.max_amount) {
      throw badRequest('Minimum amount cannot exceed maximum single transfer amount');
    }
    if (data.max_amount > data.daily_limit || data.daily_limit > data.monthly_limit) {
      throw badRequest('Limits must satisfy: Max Single <= Daily Limit <= Monthly Limit');
    }

    await transaction(async (tx) => {
      const societyId = await defaultSocietyId(tx);
      const oldSettings = await tx.queryOne(`SELECT * FROM fund_transfer_settings WHERE society_id = ? LIMIT 1`, [societyId]);
      await tx.execute(
        `UPDATE fund_transfer_settings
            SET is_enabled = ?,
                min_amount = ?,
                max_amount = ?,
                daily_limit = ?,
                monthly_limit = ?,
                daily_txn_limit = ?,
                monthly_txn_limit = ?,
                charge_type = ?,
                charge_value = ?,
                require_mpin = ?,
                beneficiary_cooling_minutes = ?,
                high_risk_threshold = ?,
                min_balance_lock_enabled = ?,
                min_balance_lock_amount = ?,
                qr_transfer_enabled = ?,
                qr_generation_enabled = ?,
                qr_gallery_scan_enabled = ?,
                updated_by = ?
          WHERE society_id = ?`,
        [
          data.is_enabled ? 1 : 0,
          data.min_amount,
          data.max_amount,
          data.daily_limit,
          data.monthly_limit,
          data.daily_txn_limit,
          data.monthly_txn_limit,
          data.charge_type,
          data.charge_value,
          data.require_mpin ? 1 : 0,
          data.beneficiary_cooling_minutes,
          data.high_risk_threshold,
          data.min_balance_lock_enabled ? 1 : 0,
          data.min_balance_lock_amount,
          data.qr_transfer_enabled ? 1 : 0,
          data.qr_generation_enabled ? 1 : 0,
          data.qr_gallery_scan_enabled ? 1 : 0,
          req.user.id,
          societyId,
        ],
      );

      await writeAudit(tx, req.user, {
        action: 'update',
        module: 'fund_transfer',
        recordId: societyId,
        description: `Updated fund transfer policy & minimum balance lock (enabled=${data.min_balance_lock_enabled}, amount=₹${data.min_balance_lock_amount})`,
        oldValue: oldSettings || null,
        newValue: data,
        ip: clientIp(req),
      });
    });

    res.json({ ok: true });
  }),
);

export default router;
