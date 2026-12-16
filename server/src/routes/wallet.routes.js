import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { parse, wrap } from '../lib/http.js';
import { requirePermission } from '../lib/auth.js';

const router = Router();

/**
 * POST /wallet/summary
 * Computes life-to-date balances for Cash in Hand (1000) and all Bank Accounts,
 * today's breakdown, and ledger transactions affecting Cash & Bank.
 */
router.post(
  '/summary',
  requirePermission('accounting', 'view'),
  wrap(async (req, res) => {
    const todayStr = new Date().toISOString().slice(0, 10);
    const data = parse(
      z.object({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format').optional(),
      }),
      req.body ?? {},
    );
    const selectedDate = data.date || todayStr;

    // 1. Life-to-date balance on accounts 1000 (Cash) and 1010 (Bank)
    const balancesRaw = await query(
      `SELECT ah.code, ah.name,
              COALESCE(SUM(CASE WHEN je.id IS NOT NULL THEN jl.debit ELSE 0 END), 0) AS total_debit,
              COALESCE(SUM(CASE WHEN je.id IS NOT NULL THEN jl.credit ELSE 0 END), 0) AS total_credit,
              COALESCE(SUM(CASE WHEN je.id IS NOT NULL THEN (jl.debit - jl.credit) ELSE 0 END), 0) AS balance
         FROM account_heads ah
         LEFT JOIN journal_lines jl ON jl.account_id = ah.id
         LEFT JOIN journal_entries je ON je.id = jl.entry_id
               AND je.is_reversal = 0
               AND je.module <> 'fund_transfer'
               AND NOT EXISTS (SELECT 1 FROM journal_entries rev WHERE rev.reversal_of = je.id)
        WHERE ah.code IN ('1000', '1010')
        GROUP BY ah.id, ah.code, ah.name`,
    );

    let cashAvailable = 0;
    let bankAvailable = 0;
    for (const row of balancesRaw) {
      const net = Number(row.balance || 0);
      if (row.code === '1000') cashAvailable = net;
      if (row.code === '1010') bankAvailable = net;
    }
    const totalAvailable = cashAvailable + bankAvailable;

    // 2. Selected date inflow (debits) and outflow (credits) across Cash (1000) & Bank accounts
    const allIds = [cash_account?.id, ...bank_accounts.map((b) => b.id)].filter(Boolean);
    let todayCashCredit = 0;
    let todayCashExpenditure = 0;
    let todayBankCredit = 0;
    let todayBankExpenditure = 0;
    let transactionsRaw = [];

    if (allIds.length > 0) {
      const placeholders = allIds.map(() => '?').join(',');
      const todayBreakdownRaw = await query(
        `SELECT ah.code,
                COALESCE(SUM(jl.debit), 0) AS day_debit,
                COALESCE(SUM(jl.credit), 0) AS day_credit
           FROM account_heads ah
           JOIN journal_lines jl ON jl.account_id = ah.id
           JOIN journal_entries je ON je.id = jl.entry_id
          WHERE ah.id IN (${placeholders})
            AND je.society_id = ?
            AND je.entry_date = ?
            AND je.is_reversal = 0
            AND je.module <> 'fund_transfer'
            AND NOT EXISTS (SELECT 1 FROM journal_entries rev WHERE rev.reversal_of = je.id)
          GROUP BY ah.id, ah.code`,
        [...allIds, societyId, selectedDate],
      );

      for (const row of todayBreakdownRaw) {
        const debit = Number(row.day_debit || 0);
        const credit = Number(row.day_credit || 0);
        if (row.code === '1000') {
          todayCashCredit += debit;
          todayCashExpenditure += credit;
        } else {
          todayBankCredit += debit;
          todayBankExpenditure += credit;
        }
      }

      transactionsRaw = await query(
        `SELECT jl.id,
                jl.debit,
                jl.credit,
                jl.narration AS line_narration,
                je.voucher_number,
                je.entry_date,
                je.narration AS entry_narration,
                je.module,
                je.created_at,
                ah.code AS account_code,
                ah.name AS account_name
           FROM journal_lines jl
           JOIN journal_entries je ON je.id = jl.entry_id
           JOIN account_heads ah ON ah.id = jl.account_id
          WHERE ah.id IN (${placeholders})
            AND je.society_id = ?
            AND je.entry_date = ?
            AND je.is_reversal = 0
            AND je.module <> 'fund_transfer'
            AND NOT EXISTS (SELECT 1 FROM journal_entries rev WHERE rev.reversal_of = je.id)
          ORDER BY je.created_at DESC, jl.id DESC`,
        [...allIds, societyId, selectedDate],
      );
    }

    const todayTotalCredit = todayCashCredit + todayBankCredit;
    const todayTotalExpenditure = todayCashExpenditure + todayBankExpenditure;
    const todayNet = todayTotalCredit - todayTotalExpenditure;

    const transactions = transactionsRaw.map((t) => ({
      id: t.id,
      voucher_number: t.voucher_number,
      entry_date: t.entry_date,
      account_code: t.account_code,
      account_name: t.account_name,
      module: t.module,
      narration: t.line_narration || t.entry_narration || '—',
      in_amount: Number(t.debit || 0),
      out_amount: Number(t.credit || 0),
      created_at: t.created_at,
    }));

    res.json({
      date: selectedDate,
      balances: {
        cash_available: cashAvailable,
        bank_available: bankAvailable,
        total_available: totalAvailable,
      },
      cash_account,
      bank_accounts,
      today: {
        credit: {
          total: todayTotalCredit,
          cash: todayCashCredit,
          bank: todayBankCredit,
        },
        expenditure: {
          total: todayTotalExpenditure,
          cash: todayCashExpenditure,
          bank: todayBankExpenditure,
        },
        net: todayNet,
      },
      transactions,
    });
  }),
);

router.get(
  '/accounts',
  requirePermission('accounting', 'view'),
  wrap(async (req, res) => {
    const accounts = await listCashAndBankAccounts(null, req.user.society_id);
    res.json(accounts);
  }),
);

router.get(
  '/transfers',
  requirePermission('accounting', 'view'),
  wrap(async (req, res) => {
    const filters = parse(
      z.object({
        from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        transfer_type: z.enum(['all', 'wallet_to_bank', 'bank_to_wallet']).optional(),
        status: z.enum(['all', 'posted', 'reversed']).optional(),
        bank_account_id: z.string().optional(),
        search: z.string().max(100).optional(),
        page: z.coerce.number().int().min(1).optional(),
        pageSize: z.coerce.number().int().min(1).max(100).optional(),
      }),
      req.query ?? {},
    );
    const result = await listWalletBankTransfers(req.user.society_id, filters);
    res.json(result);
  }),
);

router.get(
  '/transfers/:id',
  requirePermission('accounting', 'view'),
  wrap(async (req, res) => {
    const { id } = parse(z.object({ id: z.string().uuid('Invalid transfer ID') }), req.params);
    const transfer = await getWalletBankTransferById(req.user.society_id, id);
    res.json({ transfer });
  }),
);

router.post(
  '/transfers',
  requirePermission('accounting', 'view'),
  wrap(async (req, res) => {
    assertCanCreateTransfer(req.access);
    const data = parse(
      z.object({
        transfer_type: z.enum(['wallet_to_bank', 'bank_to_wallet']),
        source_account_id: z.string().uuid('Invalid source account ID'),
        destination_account_id: z.string().uuid('Invalid destination account ID'),
        amount: z.coerce.number().positive('Amount must be greater than zero'),
        transaction_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Transaction date must be YYYY-MM-DD'),
        bank_reference: z.string().trim().max(120).optional(),
        narration: z.string().trim().max(500).optional(),
        document_data_url: z.string().optional(),
        document_name: z.string().trim().max(180).optional(),
        idempotency_key: z.string().trim().max(120).optional(),
      }),
      req.body ?? {},
    );

    const transfer = await transaction((tx) =>
      createWalletBankTransfer(tx, req.user, data, clientIp(req)),
    );
    res.status(201).json({ ok: true, transfer });
  }),
);

router.post(
  '/transfers/:id/reverse',
  requirePermission('accounting', 'view'),
  wrap(async (req, res) => {
    assertCanReverseTransfer(req.access);
    const { id } = parse(z.object({ id: z.string().uuid('Invalid transfer ID') }), req.params);
    const { reason } = parse(
      z.object({ reason: z.string().trim().min(3, 'Reversal reason is required').max(500) }),
      req.body ?? {},
    );
    const transfer = await transaction((tx) =>
      reverseWalletBankTransfer(tx, req.user, id, reason, clientIp(req)),
    );
    res.json({ ok: true, transfer });
  }),
);

router.get(
  '/transfers/:id/voucher-pdf',
  requirePermission('accounting', 'view'),
  wrap(async (req, res) => {
    const { id } = parse(z.object({ id: z.string().uuid('Invalid transfer ID') }), req.params);
    const { mode } = parse(
      z.object({ mode: z.enum(['preview', 'download', 'print']).default('download') }),
      req.query ?? {},
    );
    const transfer = await getWalletBankTransferById(req.user.society_id, id);
    const pdfBytes = await generateContraVoucherPdfBuffer(transfer);

    await transaction((tx) =>
      writeAudit(tx, req.user, {
        action: `contra_voucher_${mode}`,
        module: 'accounting',
        recordId: transfer.id,
        description: `Contra Voucher ${transfer.contra_voucher_number} (${mode})`,
        ip: clientIp(req),
      }),
    );

    const safeNo = String(transfer.contra_voucher_number || 'CV').replace(/[^a-zA-Z0-9._-]+/g, '-');
    const filename = `Contra_Voucher_${safeNo}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader(
      'Content-Disposition',
      mode === 'download' ? `attachment; filename="${filename}"` : `inline; filename="${filename}"`,
    );
    res.send(pdfBytes);
  }),
);

export default router;
