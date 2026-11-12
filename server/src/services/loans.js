import { badRequest, notFound } from '../lib/http.js';
import { addMonths, cashOrBankCode, money, newId, orNull, today } from '../lib/util.js';
import { nextSeriesNumber, postJournal, reverseJournal, writeAudit } from './core.js';

/** create_loan_application() */
export async function createLoanApplication(tx, actor, payload, ip) {
  const member = await tx.queryOne('SELECT society_id FROM members WHERE id = ?', [payload.member_id]);
  if (!member) throw notFound('Member not found');
  const societyId = member.society_id;

  const product = await tx.queryOne('SELECT * FROM loan_products WHERE id = ?', [payload.product_id]);
  if (!product) throw notFound('Loan product not found');
  if (product.max_amount != null && Number(payload.requested_amount) > Number(product.max_amount)) {
    throw badRequest(`Requested amount exceeds product maximum of ${product.max_amount}`);
  }

  const applicationNumber = await nextSeriesNumber(tx, societyId, 'loan_app');
  const applicationId = newId();
  await tx.execute(
    `INSERT INTO loan_applications (id, society_id, member_id, product_id, application_number, requested_amount,
        tenure_months, interest_rate, interest_method, purpose, status, applied_date, first_due_date, created_by)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      applicationId,
      societyId,
      payload.member_id,
      product.id,
      applicationNumber,
      money(payload.requested_amount),
      Number(payload.tenure_months),
      Number(payload.interest_rate ?? product.interest_rate),
      product.interest_method,
      orNull(payload.purpose),
      payload.status || 'submitted',
      payload.applied_date || today(),
      orNull(payload.first_due_date),
      actor.id,
    ],
  );

  for (const g of Array.isArray(payload.guarantors) ? payload.guarantors : []) {
    await tx.execute(
      `INSERT INTO loan_guarantors (id, application_id, member_id, full_name, relationship, mobile, address)
       VALUES (?,?,?,?,?,?,?)`,
      [newId(), applicationId, orNull(g.member_id), g.full_name, orNull(g.relationship), orNull(g.mobile), orNull(g.address)],
    );
  }

  for (const d of Array.isArray(payload.documents) ? payload.documents : []) {
    await tx.execute(
      `INSERT INTO loan_documents (id, application_id, doc_type, party, reference, is_received, remarks, uploaded_by)
       VALUES (?,?,?,?,?,?,?,?)`,
      [newId(), applicationId, d.doc_type, d.party || 'borrower', orNull(d.reference), d.is_received ? 1 : 0, orNull(d.remarks), actor.id],
    );
  }

  await writeAudit(tx, actor, {
    action: 'create',
    module: 'loans',
    recordId: applicationId,
    description: `Loan application ${applicationNumber}`,
    newValue: payload,
    ip,
  });

  return { id: applicationId, application_number: applicationNumber };
}

/** decide_loan_application(): approve (with schedule generation), reject or send back for review. */
export async function decideLoanApplication(tx, actor, payload, ip) {
  const decision = payload.decision;
  const app = await tx.queryOne('SELECT * FROM loan_applications WHERE id = ? FOR UPDATE', [payload.application_id]);
  if (!app) throw notFound('Application not found');
  if (['approved', 'rejected', 'disbursed', 'closed'].includes(app.status)) {
    throw badRequest(`Application already ${app.status}`);
  }

  if (decision === 'reject') {
    await tx.execute(
      `UPDATE loan_applications SET status = 'rejected', decided_by = ?, decided_at = NOW(6), decision_remarks = ? WHERE id = ?`,
      [actor.id, orNull(payload.remarks), app.id],
    );
    return { status: 'rejected' };
  }
  if (decision === 'review') {
    await tx.execute(
      `UPDATE loan_applications SET status = 'under_review', decision_remarks = ? WHERE id = ?`,
      [orNull(payload.remarks), app.id],
    );
    return { status: 'under_review' };
  }
  if (decision !== 'approve') throw badRequest(`Unknown decision ${decision}`);

  const amount = money(payload.approved_amount ?? app.requested_amount);
  const rate = Number(app.interest_rate);
  const n = Number(app.tenure_months);
  const firstDue = payload.first_due_date || app.first_due_date || addMonths(today(), 1);

  await tx.execute(
    `UPDATE loan_applications SET status = 'approved', approved_amount = ?, decided_by = ?, decided_at = NOW(6),
        decision_remarks = ?, first_due_date = ? WHERE id = ?`,
    [amount, actor.id, orNull(payload.remarks), firstDue, app.id],
  );

  await tx.execute('DELETE FROM loan_schedules WHERE application_id = ?', [app.id]);

  let outstanding = amount;
  let principal = money(amount / n);
  let interest = 0;
  if (app.interest_method === 'flat') {
    interest = money(money((amount * rate * n) / 100 / 12) / n);
  }

  for (let i = 1; i <= n; i += 1) {
    if (app.interest_method === 'reducing') interest = money((outstanding * rate) / 100 / 12);
    if (i === n) principal = money(outstanding);
    outstanding = money(outstanding - principal);
    await tx.execute(
      `INSERT INTO loan_schedules (id, application_id, installment_no, due_date, principal, interest, total_due, outstanding)
       VALUES (?,?,?,?,?,?,?,?)`,
      [newId(), app.id, i, addMonths(firstDue, i - 1), principal, interest, money(principal + interest), outstanding],
    );
  }

  await writeAudit(tx, actor, {
    action: 'approve',
    module: 'loans',
    recordId: app.id,
    description: `Approved loan ${app.application_number}`,
    newValue: payload,
    ip,
  });

  return { status: 'approved', approved_amount: amount, installments: n };
}

/** record_loan_repayment(): FIFO allocation across unpaid schedules + double-entry posting. */
export async function recordLoanRepayment(tx, actor, payload, ip) {
  const amount = money(payload.amount);
  const mode = payload.payment_mode || 'cash';
  const date = payload.txn_date || today();
  if (!Number.isFinite(amount) || amount <= 0) throw badRequest('Amount must be greater than zero');

  const app = await tx.queryOne('SELECT * FROM loan_applications WHERE id = ? FOR UPDATE', [payload.application_id]);
  if (!app) throw notFound('Loan application not found');
  if (!['disbursed', 'active'].includes(app.status)) {
    throw badRequest('Collections can only be recorded on a disbursed loan');
  }

  let remaining = amount;
  let principalTotal = 0;
  let interestTotal = 0;

  const schedules = await tx.query(
    `SELECT * FROM loan_schedules WHERE application_id = ? AND status <> 'paid' ORDER BY installment_no FOR UPDATE`,
    [app.id],
  );

  for (const schedule of schedules) {
    if (remaining <= 0) break;
    const due = money(Number(schedule.total_due) - Number(schedule.paid_amount));
    if (due <= 0) continue;
    const applied = money(Math.min(remaining, due));
    const principal = Number(schedule.total_due) > 0 ? money(applied * (Number(schedule.principal) / Number(schedule.total_due))) : applied;
    const interest = money(applied - principal);
    principalTotal = money(principalTotal + principal);
    interestTotal = money(interestTotal + interest);
    const paid = money(Number(schedule.paid_amount) + applied);
    await tx.execute('UPDATE loan_schedules SET paid_amount = ?, status = ? WHERE id = ?', [
      paid,
      paid >= Number(schedule.total_due) ? 'paid' : 'partial',
      schedule.id,
    ]);
    remaining = money(remaining - applied);
  }

  if (remaining > 0) principalTotal = money(principalTotal + remaining);

  const txnNumber = await nextSeriesNumber(tx, app.society_id, 'loan_repayment');
  const receiptNumber = await nextSeriesNumber(tx, app.society_id, 'receipt');
  const journalId = await postJournal(tx, actor.id, {
    societyId: app.society_id,
    entryDate: date,
    narration: payload.narration || 'Loan repayment collection',
    module: 'loans',
    referenceId: txnNumber,
    lines: [
      { code: cashOrBankCode(mode), debit: amount, credit: 0 },
      { code: '1200', credit: principalTotal, debit: 0, member_id: app.member_id },
      { code: '4000', credit: interestTotal, debit: 0, member_id: app.member_id },
    ],
  });

  const txnId = newId();
  await tx.execute(
    `INSERT INTO loan_repayments (id, society_id, application_id, member_id, schedule_id, receipt_number, txn_number,
        amount, principal_component, interest_component, payment_mode, txn_date, narration, journal_entry_id, created_by)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      txnId,
      app.society_id,
      app.id,
      app.member_id,
      orNull(payload.schedule_id),
      receiptNumber,
      txnNumber,
      amount,
      principalTotal,
      interestTotal,
      mode,
      date,
      orNull(payload.narration),
      journalId,
      actor.id,
    ],
  );

  const open = await tx.queryOne(
    `SELECT COUNT(*) AS c FROM loan_schedules WHERE application_id = ? AND status <> 'paid'`,
    [app.id],
  );
  if (Number(open.c) === 0) {
    await tx.execute(`UPDATE loan_applications SET status = 'closed' WHERE id = ?`, [app.id]);
  }

  await writeAudit(tx, actor, {
    action: 'create',
    module: 'loans',
    recordId: txnId,
    description: `Loan repayment ${txnNumber} / receipt ${receiptNumber}`,
    newValue: payload,
    ip,
  });

  return {
    id: txnId,
    txn_number: txnNumber,
    receipt_number: receiptNumber,
    principal_component: principalTotal,
    interest_component: interestTotal,
  };
}

/** Reverse a loan repayment: unwind schedule allocations and contra-post the journal. */
export async function reverseLoanRepayment(tx, actor, payload, ip) {
  const reason = payload.reason?.trim();
  if (!reason) throw badRequest('A reason is required for every reversal');
  const date = payload.txn_date || today();

  const src = await tx.queryOne('SELECT * FROM loan_repayments WHERE id = ? FOR UPDATE', [payload.transaction_id]);
  if (!src) throw notFound('Transaction not found');
  if (src.is_reversed) throw badRequest(`Transaction ${src.txn_number} is already reversed`);
  if (src.reversal_of) throw badRequest('A reversal entry cannot itself be reversed');

  let remaining = money(src.amount);
  const schedules = await tx.query(
    `SELECT * FROM loan_schedules WHERE application_id = ? AND paid_amount > 0 ORDER BY installment_no DESC FOR UPDATE`,
    [src.application_id],
  );
  for (const schedule of schedules) {
    if (remaining <= 0) break;
    const undo = money(Math.min(remaining, Number(schedule.paid_amount)));
    const paid = money(Number(schedule.paid_amount) - undo);
    await tx.execute('UPDATE loan_schedules SET paid_amount = ?, status = ? WHERE id = ?', [
      paid,
      paid <= 0 ? 'pending' : paid >= Number(schedule.total_due) ? 'paid' : 'partial',
      schedule.id,
    ]);
    remaining = money(remaining - undo);
  }

  await tx.execute(
    `UPDATE loan_applications SET status = 'disbursed' WHERE id = ? AND status = 'closed'`,
    [src.application_id],
  );

  const txnNumber = await nextSeriesNumber(tx, src.society_id, 'loan_repayment');
  const receiptNumber = await nextSeriesNumber(tx, src.society_id, 'receipt');
  const narration = `Reversal of ${src.txn_number} — ${reason}`;
  let journalId = null;
  if (src.journal_entry_id) {
    journalId = await reverseJournal(tx, actor.id, src.journal_entry_id, date, narration);
  }

  const txnId = newId();
  await tx.execute(
    `INSERT INTO loan_repayments (id, society_id, application_id, member_id, receipt_number, txn_number,
        amount, principal_component, interest_component, payment_mode, txn_date, narration, journal_entry_id,
        created_by, reversal_of, reversal_reason)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      txnId,
      src.society_id,
      src.application_id,
      src.member_id,
      receiptNumber,
      txnNumber,
      money(-Number(src.amount)),
      money(-Number(src.principal_component)),
      money(-Number(src.interest_component)),
      src.payment_mode,
      date,
      narration,
      journalId,
      actor.id,
      src.id,
      reason,
    ],
  );

  await tx.execute(
    'UPDATE loan_repayments SET is_reversed = 1, reversed_by = ?, reversed_at = NOW(6), reversal_reason = ? WHERE id = ?',
    [actor.id, reason, src.id],
  );

  await writeAudit(tx, actor, {
    action: 'reverse',
    module: 'loans',
    recordId: src.id,
    description: `Reversed loan repayment ${src.txn_number}`,
    oldValue: src,
    newValue: { reversal_txn: txnNumber, reason },
    ip,
  });

  return { id: txnId, txn_number: txnNumber, receipt_number: receiptNumber };
}

/**
 * disburse_loan(): approval and disbursement are separate steps.
 * Approval never looks at the cash position — this does, at the moment the
 * money actually leaves the cash box or bank account.
 */
export async function disburseLoan(tx, actor, payload, ip) {
  const app = await tx.queryOne('SELECT * FROM loan_applications WHERE id = ? FOR UPDATE', [payload.application_id]);
  if (!app) throw notFound('Loan application not found');
  if (app.status !== 'approved') throw badRequest(`Only approved loans can be disbursed (currently ${app.status})`);

  const amount = money(payload.amount ?? app.approved_amount ?? app.requested_amount);
  if (!Number.isFinite(amount) || amount <= 0) throw badRequest('Disbursement amount must be greater than zero');
  if (amount > money(app.approved_amount ?? amount)) {
    throw badRequest('Disbursement cannot exceed the sanctioned amount');
  }

  const mode = payload.payment_mode === 'bank' ? 'bank' : 'cash';
  const date = payload.txn_date || today();
  const code = cashOrBankCode(mode);

  // Cash / bank availability check — only at disbursement time.
  const balanceRow = await tx.queryOne(
    `SELECT COALESCE(SUM(jl.debit) - SUM(jl.credit), 0) AS balance
       FROM journal_lines jl
       JOIN account_heads ah ON ah.id = jl.account_id
      WHERE ah.society_id = ? AND ah.code = ?`,
    [app.society_id, code],
  );
  const available = money(balanceRow?.balance ?? 0);
  if (available < amount && !payload.override_balance) {
    throw badRequest(
      `Insufficient ${mode} balance for disbursement. Available ${available.toFixed(2)}, required ${amount.toFixed(2)}.`,
    );
  }

  const journalId = await postJournal(tx, actor.id, {
    societyId: app.society_id,
    entryDate: date,
    narration: payload.remarks || `Loan disbursement ${app.application_number}`,
    module: 'loans',
    referenceId: app.application_number,
    lines: [
      { code: '1200', debit: amount, credit: 0, member_id: app.member_id },
      { code, credit: amount, debit: 0 },
    ],
  });

  await tx.execute(
    `UPDATE loan_applications SET status = 'disbursed', disbursed_amount = ?, disbursed_date = ?, disbursement_mode = ?,
        disbursement_journal_id = ?, disbursed_by = ?, disbursed_at = NOW(6), disbursement_remarks = ? WHERE id = ?`,
    [amount, date, mode, journalId, actor.id, orNull(payload.remarks), app.id],
  );

  await writeAudit(tx, actor, {
    action: 'disburse',
    module: 'loans',
    recordId: app.id,
    description: `Disbursed ${amount.toFixed(2)} for loan ${app.application_number} by ${mode}`,
    newValue: { amount, mode, date, available_before: available },
    ip,
  });

  return { status: 'disbursed', amount, payment_mode: mode, available_before: available };
}

/**
 * resolveLoanDisbursement(): transitions a pending/processing loan_disbursements
 * record to completed, failed, or cancelled.
 */
export async function resolveLoanDisbursement(tx, actor, payload, ip) {
  const disb = await tx.queryOne('SELECT * FROM loan_disbursements WHERE id = ? FOR UPDATE', [payload.disbursement_id]);
  if (!disb) throw notFound('Loan disbursement not found');
  if (['completed', 'failed', 'cancelled'].includes(disb.status)) {
    throw badRequest(`Disbursement ${disb.disbursement_number} is already ${disb.status}`);
  }

  const nextStatus = payload.status;
  const date = payload.txn_date || disb.txn_date || today();

  if (nextStatus === 'completed') {
    const app = await tx.queryOne('SELECT * FROM loan_applications WHERE id = ? FOR UPDATE', [disb.application_id]);
    if (!app) throw notFound('Loan application not found');

    const amount = money(disb.amount);
    const mode = disb.payment_mode === 'bank' ? 'bank' : 'cash';
    const code = cashOrBankCode(mode);

    const balanceRow = await tx.queryOne(
      `SELECT COALESCE(SUM(jl.debit) - SUM(jl.credit), 0) AS balance
         FROM journal_lines jl
         JOIN account_heads ah ON ah.id = jl.account_id
        WHERE ah.society_id = ? AND ah.code = ?`,
      [disb.society_id, code],
    );
    const available = money(balanceRow?.balance ?? 0);
    if (available < amount && !payload.override_balance) {
      throw badRequest(
        `Insufficient ${mode} balance for disbursement. Available ${available.toFixed(2)}, required ${amount.toFixed(2)}.`,
      );
    }

    let journalId = disb.journal_entry_id;
    if (!journalId) {
      journalId = await postJournal(tx, actor.id, {
        societyId: disb.society_id,
        entryDate: date,
        narration: payload.remarks || disb.remarks || `Loan disbursement ${app.application_number}`,
        module: 'loans',
        referenceId: disb.disbursement_number,
        lines: [
          { code: '1200', debit: amount, credit: 0, member_id: disb.member_id },
          { code, credit: amount, debit: 0 },
        ],
      });
    }

    await tx.execute(
      `UPDATE loan_disbursements
          SET status = 'completed', txn_date = ?, reference_no = COALESCE(?, reference_no),
              remarks = COALESCE(?, remarks), journal_entry_id = ?, disbursed_by = ?
        WHERE id = ?`,
      [date, orNull(payload.reference_no), orNull(payload.remarks), journalId, actor.id, disb.id],
    );

    const sumRow = await tx.queryOne(
      `SELECT COALESCE(SUM(amount), 0) AS total FROM loan_disbursements WHERE application_id = ? AND status = 'completed'`,
      [app.id],
    );
    const totalDisbursed = money(sumRow?.total ?? amount);
    const approved = money(app.approved_amount ?? totalDisbursed);
    const remaining = money(Math.max(0, approved - totalDisbursed));
    const appStatus = remaining <= 0 ? 'disbursed' : 'partially_disbursed';

    await tx.execute(
      `UPDATE loan_applications
          SET status = ?, disbursed_amount = ?, remaining_disbursement_amount = ?,
              disbursed_date = ?, disbursement_mode = ?, disbursement_journal_id = ?,
              disbursed_by = ?, disbursed_at = NOW(6)
        WHERE id = ?`,
      [appStatus, totalDisbursed, remaining, date, mode, journalId, actor.id, app.id],
    );
  } else {
    await tx.execute(
      `UPDATE loan_disbursements
          SET status = ?, failure_reason = COALESCE(?, failure_reason), remarks = COALESCE(?, remarks)
        WHERE id = ?`,
      [nextStatus, orNull(payload.failure_reason), orNull(payload.remarks), disb.id],
    );
  }

  await writeAudit(tx, actor, {
    action: 'resolve',
    module: 'loans',
    recordId: disb.id,
    description: `Resolved disbursement ${disb.disbursement_number} as ${nextStatus}`,
    newValue: payload,
    ip,
  });

  return { id: disb.id, status: nextStatus, application_id: disb.application_id };
}
