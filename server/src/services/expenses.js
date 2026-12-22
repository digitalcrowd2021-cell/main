import { query } from '../db.js';
import { badRequest, notFound } from '../lib/http.js';
import { cashOrBankCode, money, newId, orNull, parseJson, today } from '../lib/util.js';
import { assertPeriodUnlocked, nextSeriesNumber, postJournal, reverseJournal, writeAudit } from './core.js';
import { assertSufficientLiquidBalance, getLiquidBalances } from './accounting-balance.js';

function baseVoucherRoot(voucherNumber) {
  return String(voucherNumber || '').replace(/-R\d+$/, '');
}

function buildExpenseSnapshot(row, head = null) {
  return {
    expense_number: row.expense_number || row.voucher_number,
    voucher_number: row.voucher_number,
    expense_date: String(row.expense_date).slice(0, 10),
    account_id: row.account_id,
    account_code: head?.code ?? row.account_code ?? null,
    account_name: head?.name ?? row.account_name ?? null,
    expense_category: row.expense_category ?? head?.name ?? row.account_name ?? null,
    amount: money(row.amount),
    payment_mode: row.payment_mode,
    payment_instrument: row.payment_instrument || row.payment_mode,
    paid_to: row.paid_to || null,
    reference_no: row.reference_no || null,
    remarks: row.remarks || null,
    supporting_doc_name: row.supporting_doc_name || null,
    status: row.status || (row.is_reversed ? 'cancelled' : 'posted'),
  };
}

export async function createExpenseEntry(tx, actor, payload, ip) {
  const societyId = actor.society_id;
  const idem = orNull(String(payload.idempotency_key || '').trim());
  if (idem) {
    const existing = await tx.queryOne(
      `SELECT id, expense_number, voucher_number, reference_no, amount, expense_date, account_id
         FROM expenses WHERE society_id = ? AND idempotency_key = ? LIMIT 1`,
      [societyId, idem],
    );
    if (existing) {
      return {
        id: existing.id,
        expense_number: existing.expense_number || existing.voucher_number,
        voucher_number: existing.voucher_number,
        reference_no: existing.reference_no,
        amount: money(existing.amount),
        expense_date: String(existing.expense_date).slice(0, 10),
        idempotent: true,
      };
    }
  }

  const amount = money(payload.amount);
  const date = payload.expense_date || today();
  await assertPeriodUnlocked(tx, societyId, date);

  const expenseHead = await tx.queryOne(
    `SELECT id, code, name, account_type, is_active
       FROM account_heads
      WHERE id = ? AND society_id = ?`,
    [payload.account_id, societyId],
  );
  if (!expenseHead) throw notFound('Expense account head not found');
  if (!expenseHead.is_active) throw badRequest('Selected expense account head is deactivated');

  const { head: paymentHead } = await assertSufficientLiquidBalance(
    tx,
    societyId,
    payload.payment_mode,
    amount,
  );

  const expenseNumber = await nextSeriesNumber(tx, societyId, 'expense');
  const voucherSeriesKey = payload.payment_mode === 'bank' ? 'bank_payment_voucher' : 'cash_payment_voucher';
  const voucherNumber = await nextSeriesNumber(tx, societyId, voucherSeriesKey);
  const expenseId = newId();
  const refNo = payload.reference_no?.trim() ? payload.reference_no.trim() : `REF-${voucherNumber}`;
  const category = payload.expense_category?.trim() || expenseHead.name;
  const instrument = payload.payment_instrument?.trim() || (payload.payment_mode === 'bank' ? 'bank_transfer' : 'cash');

  const paymentCode = paymentHead.code || cashOrBankCode(payload.payment_mode);
  const narration = payload.remarks?.trim()
    ? `${payload.remarks} (${payload.paid_to ? `Paid to: ${payload.paid_to}` : `Voucher: ${voucherNumber}`})`
    : `Expense: ${expenseHead.name} (${voucherNumber}${payload.paid_to ? ` - Paid to: ${payload.paid_to}` : ''})`;

  const journalId = await postJournal(tx, actor?.id, {
    societyId,
    entryDate: date,
    narration,
    module: 'expense',
    referenceId: voucherNumber,
    lines: [
      {
        code: expenseHead.code,
        debit: amount,
        credit: 0,
        narration: payload.remarks || `Expense: ${expenseHead.name}`,
      },
      {
        code: paymentCode,
        debit: 0,
        credit: amount,
        narration: payload.paid_to ? `Paid to: ${payload.paid_to}` : `Paid via ${payload.payment_mode}`,
      },
    ],
  });

  await tx.execute(
    `INSERT INTO expenses (
        id, society_id, voucher_number, expense_number, expense_date, account_id, expense_category,
        amount, payment_mode, payment_instrument, paid_to, reference_no, remarks,
        supporting_doc_name, supporting_doc_data, idempotency_key,
        journal_entry_id, is_reversed, status, created_by, updated_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'posted', ?, ?)`,
    [
      expenseId,
      societyId,
      voucherNumber,
      expenseNumber,
      date,
      expenseHead.id,
      category,
      amount,
      payload.payment_mode,
      instrument,
      orNull(payload.paid_to),
      refNo,
      orNull(payload.remarks),
      orNull(payload.supporting_doc_name),
      orNull(payload.supporting_doc_data),
      idem,
      journalId,
      actor?.id || null,
      actor?.id || null,
    ],
  );

  const snapshot = buildExpenseSnapshot(
    {
      expense_number: expenseNumber,
      voucher_number: voucherNumber,
      expense_date: date,
      account_id: expenseHead.id,
      expense_category: category,
      amount,
      payment_mode: payload.payment_mode,
      payment_instrument: instrument,
      paid_to: payload.paid_to,
      reference_no: refNo,
      remarks: payload.remarks,
      supporting_doc_name: payload.supporting_doc_name,
      status: 'posted',
    },
    expenseHead,
  );

  await tx.execute(
    `INSERT INTO expense_revisions
      (id, society_id, expense_id, revision_no, voucher_number, edit_type, is_superseded,
       previous_values_json, new_values_json, edit_reason, original_journal_id, edited_by, edited_by_name)
     VALUES (?, ?, ?, 1, ?, 'create', 0, NULL, ?, 'Initial expense entry', ?, ?, ?)`,
    [
      newId(),
      societyId,
      expenseId,
      voucherNumber,
      JSON.stringify(snapshot),
      journalId,
      actor?.id || null,
      actor?.full_name || actor?.email || 'Staff',
    ],
  );

  await writeAudit(tx, actor, {
    action: 'create',
    module: 'expenses',
    recordId: expenseId,
    description: `Recorded expense ${expenseNumber} / ${voucherNumber} for ₹${amount.toFixed(2)} under ${expenseHead.name} (${payload.payment_mode.toUpperCase()})`,
    newValue: snapshot,
    ip,
  });

  return {
    id: expenseId,
    expense_number: expenseNumber,
    voucher_number: voucherNumber,
    reference_no: refNo,
    amount,
    expense_date: date,
    account_name: expenseHead.name,
    payment_mode: payload.payment_mode,
  };
}

export async function editExpenseEntry(tx, actor, payload, ip) {
  const societyId = actor.society_id;
  const reason = String(payload.edit_reason || '').trim();
  if (reason.length < 5) {
    throw badRequest('An edit reason (at least 5 characters) is required.');
  }

  const existing = await tx.queryOne(
    `SELECT e.*, ah.code AS account_code, ah.name AS account_name
       FROM expenses e
       JOIN account_heads ah ON ah.id = e.account_id AND ah.society_id = e.society_id
      WHERE e.id = ? AND e.society_id = ? FOR UPDATE`,
    [payload.expense_id, societyId],
  );
  if (!existing) throw notFound('Expense record not found');
  if (existing.is_reversed || existing.status === 'cancelled') {
    throw badRequest(`Cancelled expense ${existing.voucher_number} cannot be edited.`);
  }

  const oldDate = String(existing.expense_date).slice(0, 10);
  const newDate = payload.expense_date || oldDate;
  await assertPeriodUnlocked(tx, societyId, oldDate);
  if (newDate !== oldDate) {
    await assertPeriodUnlocked(tx, societyId, newDate);
  }

  const oldAmount = money(existing.amount);
  const newAmount = money(payload.amount);
  const oldMode = existing.payment_mode;
  const newMode = payload.payment_mode;
  const oldAccountId = existing.account_id;
  const newAccountId = payload.account_id;

  const newHead = await tx.queryOne(
    `SELECT id, code, name, account_type, is_active
       FROM account_heads WHERE id = ? AND society_id = ?`,
    [newAccountId, societyId],
  );
  if (!newHead) throw notFound('Selected expense account head not found');
  if (!newHead.is_active) throw badRequest('Selected expense account head is deactivated');

  const isFinancialChange =
    Math.abs(newAmount - oldAmount) >= 0.005 ||
    newAccountId !== oldAccountId ||
    newMode !== oldMode ||
    newDate !== oldDate;

  const prevSnapshot = buildExpenseSnapshot(existing);
  const revRow = await tx.queryOne(
    `SELECT COALESCE(MAX(revision_no), 0) AS max_rev FROM expense_revisions WHERE expense_id = ?`,
    [existing.id],
  );
  const nextRev = Math.max(Number(revRow?.max_rev ?? 0), Number(existing.revision_count ?? 1)) + 1;

  const newCategory = payload.expense_category?.trim() || newHead.name;
  const newInstrument = payload.payment_instrument?.trim() || (newMode === 'bank' ? 'bank_transfer' : 'cash');
  const newRefNo = payload.reference_no?.trim() || existing.reference_no;
  const newPaidTo = payload.paid_to !== undefined ? orNull(payload.paid_to) : existing.paid_to;
  const newRemarks = payload.remarks !== undefined ? orNull(payload.remarks) : existing.remarks;
  const newDocName = payload.supporting_doc_name !== undefined ? orNull(payload.supporting_doc_name) : existing.supporting_doc_name;
  const newDocData = payload.supporting_doc_data !== undefined ? orNull(payload.supporting_doc_data) : existing.supporting_doc_data;

  let nextVoucherNumber = existing.voucher_number;
  let reversalJournalId = existing.reversal_journal_id || null;
  let replacementJournalId = existing.journal_entry_id || null;
  let editType = 'non_financial_edit';

  if (isFinancialChange) {
    editType = 'financial_edit';
    // Lock liquid heads and validate available balance accounting for reversal of original expense
    const liquid = await getLiquidBalances(tx, societyId, { lock: true });
    const currentNewModeBal = newMode === 'bank' ? liquid.bank : liquid.cash;
    const effectiveAvailable =
      newMode === oldMode ? money(currentNewModeBal + oldAmount) : money(currentNewModeBal);
    const label = newMode === 'bank' ? 'Bank Account' : 'Cash in Hand';

    if (newAmount > effectiveAvailable + 0.005) {
      throw badRequest(
        `Insufficient ${label} balance for edited expense. Available (after reversal adjustment): ₹${effectiveAvailable.toFixed(2)}, required: ₹${newAmount.toFixed(2)}.`,
      );
    }

    // Reverse original journal entry (immutable audit trail)
    if (existing.journal_entry_id) {
      reversalJournalId = await reverseJournal(
        tx,
        actor,
        existing.journal_entry_id,
        newDate,
        `Reversal for edited expense ${existing.expense_number || existing.voucher_number} — ${reason}`,
      );
    }

    // Generate linked voucher number: new series if payment source changed, else -R{nextRev}
    if (newMode !== oldMode) {
      const seriesKey = newMode === 'bank' ? 'bank_payment_voucher' : 'cash_payment_voucher';
      nextVoucherNumber = await nextSeriesNumber(tx, societyId, seriesKey);
    } else {
      nextVoucherNumber = `${baseVoucherRoot(existing.voucher_number)}-R${nextRev}`;
    }

    const paymentHead = newMode === 'bank' ? liquid.bankHead : liquid.cashHead;
    const paymentCode = paymentHead?.code || cashOrBankCode(newMode);
    const narration = newRemarks
      ? `${newRemarks} (${newPaidTo ? `Paid to: ${newPaidTo}` : `Revised Voucher: ${nextVoucherNumber}`})`
      : `Revised Expense: ${newHead.name} (${nextVoucherNumber}${newPaidTo ? ` - Paid to: ${newPaidTo}` : ''})`;

    replacementJournalId = await postJournal(tx, actor?.id, {
      societyId,
      entryDate: newDate,
      narration,
      module: 'expense',
      referenceId: nextVoucherNumber,
      lines: [
        {
          code: newHead.code,
          debit: newAmount,
          credit: 0,
          narration: newRemarks || `Revised Expense: ${newHead.name}`,
        },
        {
          code: paymentCode,
          debit: 0,
          credit: newAmount,
          narration: newPaidTo ? `Paid to: ${newPaidTo}` : `Paid via ${newMode}`,
        },
      ],
    });
  }

  await tx.execute(
    `UPDATE expenses
        SET voucher_number = ?,
            expense_date = ?,
            account_id = ?,
            expense_category = ?,
            amount = ?,
            payment_mode = ?,
            payment_instrument = ?,
            paid_to = ?,
            reference_no = ?,
            remarks = ?,
            supporting_doc_name = ?,
            supporting_doc_data = ?,
            journal_entry_id = ?,
            reversal_journal_id = ?,
            status = 'revised',
            is_revised = 1,
            revision_count = ?,
            updated_by = ?
      WHERE id = ?`,
    [
      nextVoucherNumber,
      newDate,
      newAccountId,
      newCategory,
      newAmount,
      newMode,
      newInstrument,
      newPaidTo,
      newRefNo,
      newRemarks,
      newDocName,
      newDocData,
      replacementJournalId,
      reversalJournalId,
      nextRev,
      actor?.id || null,
      existing.id,
    ],
  );

  // Mark prior revisions superseded if financial change or voucher revised
  if (isFinancialChange) {
    await tx.execute(
      `UPDATE expense_revisions SET is_superseded = 1 WHERE expense_id = ?`,
      [existing.id],
    );
  }

  const newSnapshot = buildExpenseSnapshot(
    {
      expense_number: existing.expense_number || existing.voucher_number,
      voucher_number: nextVoucherNumber,
      expense_date: newDate,
      account_id: newAccountId,
      expense_category: newCategory,
      amount: newAmount,
      payment_mode: newMode,
      payment_instrument: newInstrument,
      paid_to: newPaidTo,
      reference_no: newRefNo,
      remarks: newRemarks,
      supporting_doc_name: newDocName,
      status: 'revised',
    },
    newHead,
  );

  await tx.execute(
    `INSERT INTO expense_revisions
      (id, society_id, expense_id, revision_no, voucher_number, edit_type, is_superseded,
       previous_values_json, new_values_json, edit_reason,
       original_journal_id, reversal_journal_id, replacement_journal_id, edited_by, edited_by_name)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      newId(),
      societyId,
      existing.id,
      nextRev,
      nextVoucherNumber,
      editType,
      JSON.stringify(prevSnapshot),
      JSON.stringify(newSnapshot),
      reason,
      existing.journal_entry_id,
      isFinancialChange ? reversalJournalId : null,
      isFinancialChange ? replacementJournalId : null,
      actor?.id || null,
      actor?.full_name || actor?.email || 'Staff',
    ],
  );

  await writeAudit(tx, actor, {
    action: 'update',
    module: 'expenses',
    recordId: existing.id,
    description: `Edited expense ${existing.expense_number || existing.voucher_number} (${editType}): ${reason}`,
    oldValue: prevSnapshot,
    newValue: newSnapshot,
    ip,
  });

  return {
    id: existing.id,
    expense_number: existing.expense_number || existing.voucher_number,
    voucher_number: nextVoucherNumber,
    edit_type: editType,
    revision_no: nextRev,
    amount: newAmount,
    payment_mode: newMode,
  };
}

export async function cancelExpenseEntry(tx, actor, payload, ip) {
  const societyId = actor.society_id;
  const reason = String(payload.reason || '').trim();
  if (reason.length < 5) {
    throw badRequest('A cancellation reason (at least 5 characters) is required.');
  }
  const date = payload.txn_date || today();

  const expense = await tx.queryOne(
    `SELECT e.*, ah.code AS account_code, ah.name AS account_name
       FROM expenses e
       JOIN account_heads ah ON ah.id = e.account_id AND ah.society_id = e.society_id
      WHERE e.id = ? AND e.society_id = ? FOR UPDATE`,
    [payload.expense_id, societyId],
  );
  if (!expense) throw notFound('Expense record not found');
  if (expense.is_reversed || expense.status === 'cancelled') {
    throw badRequest(`Expense ${expense.voucher_number} is already cancelled.`);
  }

  await assertPeriodUnlocked(tx, societyId, String(expense.expense_date).slice(0, 10));
  await assertPeriodUnlocked(tx, societyId, date);

  const narration = `Cancellation of expense ${expense.voucher_number} — ${reason}`;
  let reversalJournalId = null;
  if (expense.journal_entry_id) {
    reversalJournalId = await reverseJournal(tx, actor, expense.journal_entry_id, date, narration);
  }

  await tx.execute(
    `UPDATE expenses
        SET is_reversed = 1,
            status = 'cancelled',
            reversed_by = ?,
            reversed_at = NOW(6),
            reversal_reason = ?,
            reversal_journal_id = ?,
            updated_by = ?
      WHERE id = ?`,
    [actor?.id || null, reason, reversalJournalId, actor?.id || null, expense.id],
  );

  await tx.execute(`UPDATE expense_revisions SET is_superseded = 1 WHERE expense_id = ?`, [expense.id]);

  const revRow = await tx.queryOne(
    `SELECT COALESCE(MAX(revision_no), 0) AS max_rev FROM expense_revisions WHERE expense_id = ?`,
    [expense.id],
  );
  const nextRev = Number(revRow?.max_rev ?? 0) + 1;
  const prevSnap = buildExpenseSnapshot(expense);

  await tx.execute(
    `INSERT INTO expense_revisions
      (id, society_id, expense_id, revision_no, voucher_number, edit_type, is_superseded,
       previous_values_json, new_values_json, edit_reason,
       original_journal_id, reversal_journal_id, edited_by, edited_by_name)
     VALUES (?, ?, ?, ?, ?, 'cancel', 1, ?, ?, ?, ?, ?, ?, ?)`,
    [
      newId(),
      societyId,
      expense.id,
      nextRev,
      expense.voucher_number,
      JSON.stringify(prevSnap),
      JSON.stringify({ ...prevSnap, status: 'cancelled' }),
      reason,
      expense.journal_entry_id,
      reversalJournalId,
      actor?.id || null,
      actor?.full_name || actor?.email || 'Staff',
    ],
  );

  await writeAudit(tx, actor, {
    action: 'reverse',
    module: 'expenses',
    recordId: expense.id,
    description: `Cancelled expense ${expense.expense_number || expense.voucher_number} (₹${expense.amount}): ${reason}`,
    oldValue: prevSnap,
    newValue: { status: 'cancelled', cancellation_reason: reason, reversal_journal_id: reversalJournalId },
    ip,
  });

  return {
    id: expense.id,
    voucher_number: expense.voucher_number,
    is_reversed: true,
    status: 'cancelled',
    reversal_journal_id: reversalJournalId,
  };
}

export async function getExpenseDetails(societyId, expenseId) {
  const expense = await query(
    `SELECT e.*,
            ah.code AS account_code,
            ah.name AS account_name,
            je.voucher_number AS journal_voucher_number,
            rje.voucher_number AS reversal_journal_voucher_number,
            u.full_name AS created_by_name,
            uu.full_name AS updated_by_name,
            ru.full_name AS reversed_by_name
       FROM expenses e
       JOIN account_heads ah ON ah.id = e.account_id AND ah.society_id = e.society_id
       LEFT JOIN journal_entries je ON je.id = e.journal_entry_id
       LEFT JOIN journal_entries rje ON rje.id = e.reversal_journal_id
       LEFT JOIN users u ON u.id = e.created_by
       LEFT JOIN users uu ON uu.id = e.updated_by
       LEFT JOIN users ru ON ru.id = e.reversed_by
      WHERE e.id = ? AND e.society_id = ? LIMIT 1`,
    [expenseId, societyId],
  );
  if (!expense[0]) throw notFound('Expense record not found');

  const revisions = await query(
    `SELECT er.*,
            oje.voucher_number AS original_journal_ref,
            rje.voucher_number AS reversal_journal_ref,
            nje.voucher_number AS replacement_journal_ref
       FROM expense_revisions er
       LEFT JOIN journal_entries oje ON oje.id = er.original_journal_id
       LEFT JOIN journal_entries rje ON rje.id = er.reversal_journal_id
       LEFT JOIN journal_entries nje ON nje.id = er.replacement_journal_id
      WHERE er.expense_id = ? AND er.society_id = ?
      ORDER BY er.revision_no DESC`,
    [expenseId, societyId],
  );

  const journalLines = expense[0].journal_entry_id
    ? await query(
        `SELECT jl.debit, jl.credit, jl.narration, ah.code AS account_code, ah.name AS account_name
           FROM journal_lines jl
           JOIN account_heads ah ON ah.id = jl.account_id
          WHERE jl.entry_id = ?`,
        [expense[0].journal_entry_id],
      )
    : [];

  return {
    expense: {
      ...expense[0],
      amount: money(expense[0].amount),
      is_reversed: Boolean(expense[0].is_reversed),
    },
    revisions: revisions.map((rv) => ({
      ...rv,
      is_superseded: Boolean(rv.is_superseded),
      previous_values: parseJson(rv.previous_values_json),
      new_values: parseJson(rv.new_values_json),
    })),
    journal_lines: journalLines,
  };
}
