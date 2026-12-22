import { execute, query, queryOne, transaction } from '../db.js';
import { badRequest } from '../lib/http.js';
import { money, newId, orNull, parseJson, today, toJson } from '../lib/util.js';
import { writeAudit } from './core.js';
import { toIsoDate } from './loan-math.js';

export async function getEmiRoundingSettings(societyId) {
  let row = await queryOne(
    'SELECT * FROM emi_rounding_settings WHERE society_id = ? LIMIT 1',
    [societyId],
  );
  if (!row) {
    await execute(
      `INSERT IGNORE INTO emi_rounding_settings
        (id, society_id, enabled, rounding_method, scope, round_off_account_code, treatment)
       VALUES (?, ?, 0, 'ceil_rupee', 'global', '4400', 'adjust_final_installment')`,
      [newId(), societyId],
    );
    row = await queryOne(
      'SELECT * FROM emi_rounding_settings WHERE society_id = ? LIMIT 1',
      [societyId],
    );
  }
  const productIds = parseJson(row?.product_ids_json);
  return {
    ...row,
    enabled: Boolean(row?.enabled),
    product_ids: Array.isArray(productIds) ? productIds : [],
    effective_date: row?.effective_date ? String(row.effective_date).slice(0, 10) : null,
  };
}

/**
 * Resolve whether EMI rounding applies to a newly approved loan or preview,
 * honoring enabled flag, effective date, and global/selected_products scope.
 */
export async function resolveEffectiveRoundingPolicy(societyId, productId = null, asOfDate = today()) {
  const s = await getEmiRoundingSettings(societyId);
  if (!s.enabled) {
    return {
      enabled: false,
      rounding_method: 'ceil_rupee',
      treatment: s.treatment || 'adjust_final_installment',
      round_off_account_code: s.round_off_account_code || '4400',
      effective_date: s.effective_date,
    };
  }
  const checkDate = toIsoDate(asOfDate) || today();
  if (s.effective_date && checkDate < s.effective_date) {
    return {
      enabled: false,
      rounding_method: 'ceil_rupee',
      treatment: s.treatment || 'adjust_final_installment',
      round_off_account_code: s.round_off_account_code || '4400',
      effective_date: s.effective_date,
    };
  }
  if (s.scope === 'selected_products') {
    const allowed = productId && Array.isArray(s.product_ids) && s.product_ids.includes(productId);
    if (!allowed) {
      return {
        enabled: false,
        rounding_method: 'ceil_rupee',
        treatment: s.treatment || 'adjust_final_installment',
        round_off_account_code: s.round_off_account_code || '4400',
        effective_date: s.effective_date,
      };
    }
  }
  return {
    enabled: true,
    rounding_method: s.rounding_method || 'ceil_rupee',
    treatment: s.treatment === 'recognize_gain' ? 'recognize_gain' : 'adjust_final_installment',
    round_off_account_code: s.round_off_account_code || '4400',
    effective_date: s.effective_date,
  };
}

export async function updateEmiRoundingSettings(societyId, actor, payload, ip) {
  const prev = await getEmiRoundingSettings(societyId);
  const accountCode = String(payload.round_off_account_code || '4400').trim();
  const acct = await queryOne(
    `SELECT id, code, name, account_type FROM account_heads
      WHERE society_id = ? AND code = ? AND is_active = 1 LIMIT 1`,
    [societyId, accountCode],
  );
  if (!acct) {
    throw badRequest(`Round-off account head (${accountCode}) not found or inactive.`);
  }
  if (acct.account_type !== 'income') {
    throw badRequest(`Round-off account head (${accountCode}) must be an Income account.`);
  }
  if (payload.scope === 'selected_products' && (!Array.isArray(payload.product_ids) || payload.product_ids.length === 0)) {
    throw badRequest('Select at least one loan product when scope is set to Selected Products.');
  }

  await transaction(async (tx) => {
    await tx.execute(
      `UPDATE emi_rounding_settings
          SET enabled = ?,
              rounding_method = 'ceil_rupee',
              scope = ?,
              product_ids_json = ?,
              round_off_account_code = ?,
              effective_date = ?,
              treatment = ?,
              updated_by = ?
        WHERE society_id = ?`,
      [
        payload.enabled ? 1 : 0,
        payload.scope,
        toJson(Array.isArray(payload.product_ids) ? payload.product_ids : []),
        accountCode,
        orNull(payload.effective_date),
        payload.treatment,
        actor.id,
        societyId,
      ],
    );
    await writeAudit(tx, actor, {
      action: 'update',
      module: 'emi_rounding_settings',
      recordId: prev.id,
      description: `Updated EMI Rounding settings (enabled=${Boolean(payload.enabled)}, treatment=${payload.treatment})`,
      oldValue: prev,
      newValue: payload,
      ip,
    });
  });

  return getEmiRoundingSettings(societyId);
}

export async function getEmiRoundingAudit(societyId) {
  return query(
    `SELECT al.id, al.action, al.description, al.old_value, al.new_value, al.created_at,
            u.full_name AS actor_name
       FROM audit_logs al
       LEFT JOIN users u ON u.id = al.actor_id
      WHERE al.society_id = ? AND al.module = 'emi_rounding_settings'
      ORDER BY al.created_at DESC
      LIMIT 40`,
    [societyId],
  );
}

export async function getRoundOffReport(societyId, filters = {}) {
  const from = toIsoDate(filters.from) || '2000-01-01';
  const to = toIsoDate(filters.to) || '2099-12-31';
  const memberId = String(filters.member_id || '').trim();
  const productId = String(filters.product_id || '').trim();
  const frequency = String(filters.frequency || '').trim().toLowerCase();
  const staffId = String(filters.staff_id || '').trim();
  const search = String(filters.search || '').trim();

  const where = [
    'lr.society_id = ?',
    'lr.txn_date BETWEEN ? AND ?',
    '(lr.round_off_component <> 0 OR la.emi_rounding_enabled = 1)',
  ];
  const params = [societyId, from, to];

  if (memberId) {
    where.push('lr.member_id = ?');
    params.push(memberId);
  }
  if (productId) {
    where.push('la.product_id = ?');
    params.push(productId);
  }
  if (frequency) {
    where.push('LOWER(COALESCE(la.repayment_frequency, lp.repayment_frequency)) = ?');
    params.push(frequency);
  }
  if (staffId) {
    where.push('lr.created_by = ?');
    params.push(staffId);
  }
  if (search) {
    const like = `%${search}%`;
    where.push('(m.full_name LIKE ? OR m.member_number LIKE ? OR la.application_number LIKE ? OR lr.receipt_number LIKE ?)');
    params.push(like, like, like, like);
  }

  const rows = await query(
    `SELECT
       lr.id,
       lr.txn_date,
       lr.txn_number,
       lr.receipt_number,
       lr.amount,
       lr.principal_component,
       lr.interest_component,
       lr.penalty_component,
       lr.round_off_component,
       lr.round_off_account_code,
       lr.round_off_treatment,
       lr.is_reversed,
       lr.reversal_of,
       m.id AS member_id,
       m.member_number,
       m.full_name AS member_name,
       la.id AS loan_id,
       la.application_number AS loan_account_number,
       lp.name AS loan_product_name,
       LOWER(COALESCE(la.repayment_frequency, lp.repayment_frequency)) AS repayment_frequency,
       je.voucher_number AS journal_reference,
       COALESCE(u.full_name, 'Staff') AS collected_by,
       (SELECT COALESCE(SUM(COALESCE(s.original_total_due, s.total_due)), 0)
          FROM loan_schedules s WHERE s.application_id = la.id) AS loan_original_total,
       (SELECT COALESCE(SUM(s.total_due), 0)
          FROM loan_schedules s WHERE s.application_id = la.id) AS loan_rounded_total,
       (SELECT s.installment_no FROM loan_schedules s
         WHERE s.application_id = la.id ORDER BY s.installment_no LIMIT 1) AS first_inst_no
     FROM loan_repayments lr
     JOIN loan_applications la ON la.id = lr.application_id
     JOIN members m ON m.id = lr.member_id
     JOIN loan_products lp ON lp.id = la.product_id
     LEFT JOIN journal_entries je ON je.id = lr.journal_entry_id
     LEFT JOIN users u ON u.id = lr.created_by
     WHERE ${where.join(' AND ')}
     ORDER BY lr.txn_date DESC, lr.created_at DESC
     LIMIT 500`,
    params,
  );

  let totalRealizedGain = 0;
  let totalReversedAmount = 0;
  const formatted = rows.map((r) => {
    const rawRo = money(r.round_off_component || 0);
    const isRev = Boolean(r.reversal_of);
    const realized = !isRev && rawRo > 0 ? rawRo : 0;
    const reversed = isRev && rawRo < 0 ? Math.abs(rawRo) : (r.is_reversed && rawRo > 0 ? rawRo : 0);
    if (!isRev) totalRealizedGain = money(totalRealizedGain + rawRo);
    if (isRev) totalReversedAmount = money(totalReversedAmount + Math.abs(rawRo));

    const roundedEmi = money(Number(r.amount) - Number(r.penalty_component || 0));
    const origEmi = money(roundedEmi - rawRo);

    return {
      id: r.id,
      txn_date: String(r.txn_date).slice(0, 10),
      txn_number: r.txn_number,
      receipt_number: r.receipt_number,
      member_id: r.member_id,
      member_number: r.member_number,
      member_name: r.member_name,
      loan_id: r.loan_id,
      loan_account_number: r.loan_account_number,
      loan_product_name: r.loan_product_name,
      repayment_frequency: r.repayment_frequency,
      installment_reference: r.txn_number,
      original_emi_amount: origEmi,
      rounded_emi_amount: roundedEmi,
      realized_round_off_gain: realized,
      reversed_round_off_amount: reversed,
      net_round_off_gain: isRev ? -Math.abs(rawRo) : rawRo,
      journal_reference: r.journal_reference || '—',
      collected_by: r.collected_by,
      is_reversed: Boolean(r.is_reversed),
      is_reversal_entry: isRev,
    };
  });

  return {
    rows: formatted,
    summary: {
      count: formatted.length,
      total_realized_gain: totalRealizedGain,
      total_reversed_amount: totalReversedAmount,
      net_round_off_gain: money(totalRealizedGain - totalReversedAmount),
    },
  };
}
