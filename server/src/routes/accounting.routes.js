import { Router } from 'express';
import { z } from 'zod';
import { query, queryOne, execute, transaction } from '../db.js';
import { parse, wrap, badRequest, notFound } from '../lib/http.js';
import { requirePermission } from '../lib/auth.js';
import { newId } from '../lib/util.js';
import { defaultSocietyId, writeAudit } from '../services/core.js';
import { clientIp } from '../lib/util.js';

const router = Router();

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
  wrap(async (_req, res) => {
    const rows = await query('SELECT * FROM account_heads ORDER BY code ASC');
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
      if (data.id) {
        await tx.execute(
          `UPDATE account_heads SET code=?, name=?, account_type=?, is_cash=?, is_bank=?, is_active=? WHERE id=?`,
          [
            data.values.code,
            data.values.name,
            data.values.account_type,
            data.values.is_cash ? 1 : 0,
            data.values.is_bank ? 1 : 0,
            data.values.is_active ? 1 : 0,
            data.id,
          ],
        );
      } else {
        const societyId = await defaultSocietyId(tx);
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

    const where = [];
    const params = [];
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
       ORDER BY je.entry_date DESC, je.created_at DESC
       LIMIT 300`,
      params,
    );

    if (entries.length === 0) return res.json([]);

    const ids = entries.map((e) => e.id);
    const placeholders = ids.map(() => '?').join(',');
    const lines = await query(
      `SELECT jl.id, jl.entry_id, jl.debit, jl.credit, jl.narration, ah.code, ah.name
         FROM journal_lines jl
         JOIN account_heads ah ON ah.id = jl.account_id
        WHERE jl.entry_id IN (${placeholders})`,
      ids,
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

    const heads = await query('SELECT id, code, name, account_type FROM account_heads ORDER BY code');
    const lines = await query(
      `SELECT jl.account_id, SUM(jl.debit) AS debit, SUM(jl.credit) AS credit
         FROM journal_lines jl
         JOIN journal_entries je ON je.id = jl.entry_id
        WHERE je.entry_date >= ? AND je.entry_date <= ?
        GROUP BY jl.account_id`,
      [data.from, data.to],
    );
    const byAccount = new Map(lines.map((l) => [l.account_id, l]));

    const rows = heads.map((h) => {
      const agg = byAccount.get(h.id);
      const debit = Number(agg?.debit ?? 0);
      const credit = Number(agg?.credit ?? 0);
      const net = debit - credit;
      return {
        ...h,
        debit,
        credit,
        closing_debit: net > 0 ? net : 0,
        closing_credit: net < 0 ? -net : 0,
      };
    });

    const filtered = rows.filter((r) => r.debit !== 0 || r.credit !== 0);
    res.json({
      rows: filtered,
      totals: {
        debit: filtered.reduce((s, r) => s + r.debit, 0),
        credit: filtered.reduce((s, r) => s + r.credit, 0),
      },
    });
  }),
);

router.post(
  '/cash-bank-book',
  requirePermission('accounting', 'view'),
  wrap(async (req, res) => {
    const data = parse(z.object({ book: z.enum(['cash', 'bank']), from: z.string(), to: z.string() }), req.body);

    const head = await queryOne(
      `SELECT id, code, name FROM account_heads WHERE ${data.book === 'cash' ? 'is_cash' : 'is_bank'} = 1 LIMIT 1`,
    );
    if (!head) return res.json({ head: null, rows: [], totals: { debit: 0, credit: 0 } });

    const rows = await query(
      `SELECT jl.debit, jl.credit, jl.narration,
              je.voucher_number, je.entry_date, je.narration AS entry_narration, je.module
         FROM journal_lines jl
         JOIN journal_entries je ON je.id = jl.entry_id
        WHERE jl.account_id = ? AND je.entry_date >= ? AND je.entry_date <= ?
        ORDER BY je.entry_date ASC
        LIMIT 1000`,
      [head.id, data.from, data.to],
    );

    const shaped = rows.map((r) => ({
      debit: r.debit,
      credit: r.credit,
      narration: r.narration,
      journal_entries: { voucher_number: r.voucher_number, entry_date: r.entry_date, narration: r.entry_narration, module: r.module },
    }));

    res.json({
      head,
      rows: shaped,
      totals: {
        debit: shaped.reduce((s, r) => s + Number(r.debit), 0),
        credit: shaped.reduce((s, r) => s + Number(r.credit), 0),
      },
    });
  }),
);

export default router;
