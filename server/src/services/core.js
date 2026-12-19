import { badRequest, notFound } from '../lib/http.js';
import { newId, money, toJson } from '../lib/util.js';

export function formatSeriesNumber(prefix, num, padding) {
  const pad = Math.max(1, Number(padding || 6));
  const n = Math.max(1, Math.trunc(Number(num || 1)));
  return `${String(prefix ?? '')}${String(n).padStart(pad, '0')}`;
}

/** next_series_number(): locks the series row and returns the next formatted number, self-healing against pre-existing rows. */
export async function nextSeriesNumber(tx, societyId, seriesKey) {
  let row = await tx.queryOne(
    'SELECT * FROM numbering_series WHERE society_id = ? AND series_key = ? FOR UPDATE',
    [societyId, seriesKey],
  );
  if (!row) {
    const DEFAULTS = {
      correction: { label: 'Correction Reference', prefix: 'COR-', padding: 6 },
      expense: { label: 'Expense Voucher', prefix: 'EXP-', padding: 4 },
      journal: { label: 'Journal Voucher', prefix: 'JV/', padding: 6 },
      member: { label: 'Member Number', prefix: 'MEM-', padding: 6 },
      receipt: { label: 'Receipt Number', prefix: 'RCP-', padding: 6 },
      loan: { label: 'Loan Account Number', prefix: 'LN-', padding: 6 },
      savings: { label: 'Savings Account Number', prefix: 'SB-', padding: 6 },
      deposit: { label: 'Deposit Account Number', prefix: 'DP-', padding: 6 },
      share: { label: 'Share Account', prefix: 'SHR/', padding: 6 },
      share_txn: { label: 'Share Transaction', prefix: 'STX/', padding: 6 },
      certificate: { label: 'Share Certificate', prefix: 'CERT/', padding: 6 },
      savings_txn: { label: 'Savings Transaction', prefix: 'STR/', padding: 6 },
      loan_app: { label: 'Loan Application', prefix: 'LA/', padding: 6 },
      daily_deposit: { label: 'Daily Deposit Accounts', prefix: 'DD-', padding: 6 },
      fixed_deposit: { label: 'Fixed Deposit Accounts', prefix: 'FD-', padding: 6 },
      recurring_deposit: { label: 'Recurring Deposit Accounts', prefix: 'RD-', padding: 6 },
      deposit_txn: { label: 'Deposit Transactions', prefix: 'DTX-', padding: 6 },
      collection_batch: { label: 'Collection Batches', prefix: 'COL-', padding: 6 },
      loan_repayment: { label: 'Loan Repayments', prefix: 'LRC-', padding: 6 },
      loan_disbursement: { label: 'Loan Disbursements', prefix: 'LDB-', padding: 6 },
      fund_transfer: { label: 'Fund Transfer Reference', prefix: 'FT-', padding: 6 },
    };

    const def = DEFAULTS[seriesKey];
    if (def) {
      const id = newId();
      await tx.execute(
        `INSERT INTO numbering_series (id, society_id, series_key, label, prefix, next_number, padding, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 1, ?, NOW(6), NOW(6))`,
        [id, societyId, seriesKey, def.label, def.prefix, def.padding],
      );
      row = await tx.queryOne(
        'SELECT * FROM numbering_series WHERE id = ? FOR UPDATE',
        [id],
      );
    }
  }
  if (!row) throw badRequest(`Numbering series ${seriesKey} not configured`);

  let nextNum = Number(row.next_number);

  // Auto-heal against pre-existing rows in target tables
  const SERIES_TARGETS = {
    correction: { table: 'correction_history', col: 'correction_number', hasSociety: true },
    journal: { table: 'journal_entries', col: 'voucher_number', hasSociety: true },
    expense: { table: 'expenses', col: 'voucher_number', hasSociety: true },
    savings_txn: { table: 'savings_transactions', col: 'txn_number', hasSociety: true },
    deposit_txn: { table: 'deposit_transactions', col: 'txn_number', hasSociety: true },
    share_txn: { table: 'share_transactions', col: 'txn_number', hasSociety: true },
    receipt: { table: 'savings_transactions', col: 'receipt_number', hasSociety: true },
    certificate: { table: 'share_certificates', col: 'certificate_number', hasSociety: true },
    member: { table: 'members', col: 'member_number', hasSociety: true },
    loan_app: { table: 'loan_applications', col: 'application_number', hasSociety: true },
    loan_repayment: { table: 'loan_repayments', col: 'txn_number', hasSociety: false },
    loan_disbursement: { table: 'loan_disbursements', col: 'disbursement_number', hasSociety: true },
    collection_batch: { table: 'collection_batches', col: 'batch_number', hasSociety: true },
    savings: { table: 'savings_accounts', col: 'account_number', hasSociety: false },
    deposit: { table: 'deposit_accounts', col: 'account_number', hasSociety: false },
    share: { table: 'share_accounts', col: 'account_number', hasSociety: false },
  };

  const target = SERIES_TARGETS[seriesKey];
  if (seriesKey === 'receipt') {
    const receiptTables = [
      'savings_transactions',
      'deposit_transactions',
      'loan_repayments',
      'share_transactions',
      'membership_fees',
    ];
    while (true) {
      const candidate = formatSeriesNumber(row.prefix, nextNum, row.padding);
      let taken = false;
      for (const tbl of receiptTables) {
        const exists = await tx.queryOne(
          `SELECT 1 FROM ${tbl} WHERE society_id = ? AND receipt_number = ? LIMIT 1`,
          [societyId, candidate],
        );
        if (exists) {
          taken = true;
          break;
        }
      }
      if (!taken) break;
      nextNum++;
    }
  } else if (target) {
    while (true) {
      const candidate = formatSeriesNumber(row.prefix, nextNum, row.padding);
      const sql = target.hasSociety
        ? `SELECT 1 FROM ${target.table} WHERE society_id = ? AND ${target.col} = ? LIMIT 1`
        : `SELECT 1 FROM ${target.table} WHERE ${target.col} = ? LIMIT 1`;
      const params = target.hasSociety ? [societyId, candidate] : [candidate];
      const exists = await tx.queryOne(sql, params);
      if (!exists) break;
      nextNum++;
    }
  }

  await tx.execute('UPDATE numbering_series SET next_number = ? WHERE id = ?', [nextNum + 1, row.id]);
  return formatSeriesNumber(row.prefix, nextNum, row.padding);
}

/** The society the app operates on (single-society deployment). */
export async function defaultSocietyId(tx) {
  const row = await tx.queryOne('SELECT id FROM societies ORDER BY created_at LIMIT 1');
  if (!row) throw notFound('No society configured');
  return row.id;
}

/** audit_logs insert, mirroring the old SECURITY DEFINER function behaviour. */
export async function writeAudit(tx, actor, entry) {
  await tx.execute(
    `INSERT INTO audit_logs (id, user_id, user_name, action, module, record_id, description, old_value, new_value, ip_address)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      newId(),
      actor?.id ?? null,
      actor?.full_name ?? null,
      entry.action,
      entry.module || entry.entityType || 'system',
      entry.recordId || entry.entityId || null,
      entry.description || entry.summary || null,
      toJson(entry.oldValue),
      toJson(entry.newValue),
      entry.ip ?? null,
    ],
  );
}

export async function assertPeriodUnlocked(tx, societyId, entryDate) {
  const date = new Date(entryDate + 'T00:00:00Z');
  if (!societyId || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== entryDate) {
    throw badRequest('A society and valid posting date are required');
  }
  const lockRow = await tx.queryOne(
    `SELECT lock_until_date, reason FROM financial_period_locks
      WHERE society_id = ? AND is_active = 1 AND lock_until_date >= ?
      ORDER BY lock_until_date DESC LIMIT 1 LOCK IN SHARE MODE`,
    [societyId, entryDate],
  );
  if (lockRow) {
    throw badRequest(`Financial period locked through ${lockRow.lock_until_date}${lockRow.reason ? ` (${lockRow.reason})` : ''}`);
  }
}

/** Double-entry posting. Debits must equal credits. */
export async function postJournal(tx, actorId, { societyId, entryDate, narration, module, referenceId, lines }) {
  await assertPeriodUnlocked(tx, societyId, entryDate);
  let debit = 0;
  let credit = 0;
  for (const line of lines) {
    debit += Number(line.debit || 0);
    credit += Number(line.credit || 0);
  }
  if (money(debit) !== money(credit)) {
    throw badRequest(`Journal not balanced: debit ${money(debit)} vs credit ${money(credit)}`);
  }

  const voucher = await nextSeriesNumber(tx, societyId, 'journal');
  const entryId = newId();
  await tx.execute(
    `INSERT INTO journal_entries (id, society_id, voucher_number, entry_date, narration, module, reference_id, amount, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [entryId, societyId, voucher, entryDate, narration ?? null, module || 'manual', referenceId ?? null, money(debit), actorId ?? null],
  );

  for (const line of lines) {
    const head = await tx.queryOne('SELECT id FROM account_heads WHERE society_id = ? AND code = ?', [
      societyId,
      line.code,
    ]);
    if (!head) throw badRequest(`Account head ${line.code} is not configured in the chart of accounts`);
    await tx.execute(
      `INSERT INTO journal_lines (id, entry_id, account_id, member_id, debit, credit, narration)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [newId(), entryId, head.id, line.member_id ?? null, money(line.debit || 0), money(line.credit || 0), line.narration ?? null],
    );
  }
  return entryId;
}

/** reverse_journal(): balanced contra entry against an existing voucher. */
export async function reverseJournal(tx, actor, entryId, entryDate, narration) {
  if (!actor?.society_id) throw badRequest('A society is required to reverse a journal');
  const src = await tx.queryOne(
    'SELECT * FROM journal_entries WHERE id = ? AND society_id = ? FOR UPDATE',
    [entryId, actor.society_id],
  );
  if (!src) throw notFound('Original journal not found');
  await assertPeriodUnlocked(tx, src.society_id, entryDate);
  const prior = await tx.queryOne('SELECT id FROM journal_entries WHERE reversal_of = ? LIMIT 1 FOR UPDATE', [entryId]);
  if (src.is_reversal || prior) throw badRequest('This journal cannot be reversed again');

  const lines = await tx.query(
    `SELECT jl.*, ah.society_id FROM journal_lines jl
       LEFT JOIN account_heads ah ON ah.id = jl.account_id WHERE jl.entry_id = ? FOR UPDATE`,
    [src.id],
  );
  const debit = money(lines.reduce((sum, line) => sum + Number(line.debit), 0));
  const credit = money(lines.reduce((sum, line) => sum + Number(line.credit), 0));
  if (lines.length < 2 || debit !== credit || debit !== money(src.amount) ||
      lines.some(line => line.society_id !== actor.society_id)) {
    throw badRequest('Original journal lines do not reconcile. Review before reversal.');
  }
  const voucher = await nextSeriesNumber(tx, src.society_id, 'journal');
  const newEntryId = newId();
  await tx.execute(
    `INSERT INTO journal_entries (id, society_id, voucher_number, entry_date, narration, module, reference_id, amount, created_by, is_reversal, reversal_of)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
    [
      newEntryId,
      src.society_id,
      voucher,
      entryDate,
      narration || `Reversal of ${src.voucher_number}`,
      src.module,
      src.reference_id,
      src.amount,
      actor.id ?? null,
      src.id,
    ],
  );

  for (const line of lines) {
    await tx.execute(
      `INSERT INTO journal_lines (id, entry_id, account_id, member_id, debit, credit, narration)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [newId(), newEntryId, line.account_id, line.member_id, line.credit, line.debit, narration || `Reversal of ${src.voucher_number}`],
    );
  }
  return newEntryId;
}
