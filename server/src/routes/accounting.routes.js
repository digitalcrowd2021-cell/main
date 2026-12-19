import { trialBalance, cashBankBook } from '../services/accounting-reports.js';
import { Router } from 'express';
import { z } from 'zod';
import { query, transaction } from '../db.js';
import { parse, wrap, notFound } from '../lib/http.js';
import { requirePermission } from '../lib/auth.js';
import { clientIp, newId } from '../lib/util.js';
import { requireSocietyBooks, resolveSociety } from '../lib/society-scope.js';
import { writeAudit } from '../services/core.js';

const router = Router();
router.use(resolveSociety, requireSocietyBooks);

const accountHeadSchema = z.object({
  code: z.string().min(2, 'Code is required'),
  name: z.string().min(2, 'Name is required'),
  account_type: z.enum(['asset', 'liability', 'equity', 'income', 'expense']),
  is_cash: z.boolean().default(false),
  is_bank: z.boolean().default(false),
  is_active: z.boolean().default(true),
});

router.get(
  '/account-heads',
  requirePermission('accounting', 'view'),
  wrap(async (req, res) => {
    const rows = await query('SELECT * FROM account_heads WHERE society_id = ? ORDER BY code ASC', [req.user.society_id]);
    res.json(
      rows.map((r) => ({ ...r, is_cash: !!r.is_cash, is_bank: !!r.is_bank, is_system: !!r.is_system, is_active: !!r.is_active })),
    );
  }),
);

router.post(
  '/account-heads/save',
  requirePermission('accounting', 'manage'),
  wrap(async (req, res) => {
    const data = parse(z.object({ id: z.string().uuid().optional(), values: accountHeadSchema }), req.body);
    await transaction(async (tx) => {
      const societyId = req.user.society_id;
      if (data.id) {
        const head = await tx.queryOne('SELECT id FROM account_heads WHERE id = ? AND society_id = ? FOR UPDATE', [data.id, societyId]);
        if (!head) throw notFound('Account head not found');
        await tx.execute(
          `UPDATE account_heads SET code=?, name=?, account_type=?, is_cash=?, is_bank=?, is_active=? WHERE id=? AND society_id=?`,
          [
            data.values.code,
            data.values.name,
            data.values.account_type,
            data.values.is_cash ? 1 : 0,
            data.values.is_bank ? 1 : 0,
            data.values.is_active ? 1 : 0,
            data.id,
            societyId,
          ],
        );
      } else {
        await tx.execute(
          `INSERT INTO account_heads (id, society_id, code, name, account_type, is_cash, is_bank, is_active)
           VALUES (?,?,?,?,?,?,?,?)`,
          [
            newId(),
            societyId,
            data.values.code,
            data.values.name,
            data.values.account_type,
            data.values.is_cash ? 1 : 0,
            data.values.is_bank ? 1 : 0,
            data.values.is_active ? 1 : 0,
          ],
        );
      }
      await writeAudit(tx, req.user, {
        action: data.id ? 'update' : 'create',
        module: 'accounting',
        recordId: data.id ?? null,
        description: `Saved account head ${data.values.code}`,
        ip: clientIp(req),
      });
    });
    res.json({ ok: true });
  }),
);

router.post(
  '/journal-entries/list',
  requirePermission('accounting', 'view'),
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        from: z.string().optional(),
        to: z.string().optional(),
        module: z.string().optional(),
        search: z.string().optional(),
      }),
      req.body ?? {},
    );

    const where = ['je.society_id = ?'];
    const params = [req.user.society_id];
    if (data.from) {
      where.push('je.entry_date >= ?');
      params.push(data.from);
    }
    if (data.to) {
      where.push('je.entry_date <= ?');
      params.push(data.to);
    }
    if (data.module && data.module !== 'all') {
      where.push('je.module = ?');
      params.push(data.module);
    }
    const term = data.search?.trim();
    if (term) {
      where.push('(je.voucher_number LIKE ? OR je.narration LIKE ?)');
      params.push(`%${term}%`, `%${term}%`);
    }

    const entries = await query(
      `SELECT je.* FROM journal_entries je
       ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
       ORDER BY je.entry_date DESC, je.created_at DESC, je.id DESC`,
      params,
    );

    if (entries.length === 0) return res.json([]);

    const lines = await query(
      `SELECT jl.id, jl.entry_id, jl.debit, jl.credit, jl.narration, ah.code, ah.name
         FROM journal_entries je
         JOIN journal_lines jl ON jl.entry_id = je.id
         JOIN account_heads ah ON ah.id = jl.account_id AND ah.society_id = je.society_id
        WHERE ${where.join(' AND ')}
        ORDER BY je.id, jl.id`,
      params,
    );
    const byEntry = new Map();
    for (const l of lines) {
      const list = byEntry.get(l.entry_id) ?? [];
      list.push({
        id: l.id,
        debit: l.debit,
        credit: l.credit,
        narration: l.narration,
        account_heads: { code: l.code, name: l.name },
      });
      byEntry.set(l.entry_id, list);
    }

    res.json(entries.map((e) => ({ ...e, journal_lines: byEntry.get(e.id) ?? [] })));
  }),
);

router.post(
  '/trial-balance',
  requirePermission('accounting', 'view'),
  wrap(async (req, res) => {
    const data = parse(z.object({ from: z.string(), to: z.string() }), req.body);

    const report = await trialBalance(req.user.society_id, data);
    const withMovement = row => ({ ...row, debit: row.period_debit, credit: row.period_credit });
    res.json({ rows: report.rows.map(withMovement), totals: withMovement(report.totals) });
  }),
);

router.post(
  '/cash-bank-book',
  requirePermission('accounting', 'view'),
  wrap(async (req, res) => {
    const data = parse(z.object({ accountId: z.string().uuid().optional(), book: z.enum(['cash', 'bank']), from: z.string(), to: z.string() }), req.body);

    const report = await cashBankBook(req.user.society_id, data);
    res.json({
      openingBalance: report.openingBalance, closingBalance: report.closingBalance,
      head: report.head,
      heads: report.heads,
      rows: report.rows.map(row => ({
        account: row.account, debit: row.receipt, credit: row.payment, narration: row.narration,
        journal_entries: { voucher_number: row.voucher_number, entry_date: row.date, module: row.module, narration: row.narration },
      })),
      totals: { debit: report.totalReceipts, credit: report.totalPayments },
    });
  }),
);

export default router;
