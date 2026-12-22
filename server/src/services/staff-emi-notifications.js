import { execute, query, queryOne, transaction } from '../db.js';
import { badRequest, notFound } from '../lib/http.js';
import { money, newId, orNull } from '../lib/util.js';
import { writeAudit } from './core.js';

export function getIstDateAndTime(now = new Date()) {
  const dateStr = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  const timeStr = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(now);
  return { dateStr, timeStr };
}

export function addDaysIso(isoDate, days) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function parseIntList(csv, fallback = [1, 3, 7, 30]) {
  const nums = String(csv || '')
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isInteger(n) && n >= 0 && n <= 3650);
  return nums.length ? [...new Set(nums)].sort((a, b) => a - b) : fallback;
}

export function classifyOverdueSeverity(overdueDays, settings) {
  const d = Number(overdueDays || 0);
  if (d <= 0) return { code: 'none', label: 'On Time' };
  const minorMax = Number(settings?.minor_overdue_max_days ?? 3);
  const modMax = Number(settings?.moderate_overdue_max_days ?? 7);
  const serMax = Number(settings?.serious_overdue_max_days ?? 29);
  if (d <= minorMax) return { code: 'minor', label: 'Minor Overdue' };
  if (d <= modMax) return { code: 'moderate', label: 'Moderate Overdue' };
  if (d <= serMax) return { code: 'serious', label: 'Serious Overdue' };
  return { code: 'critical', label: 'Critical Overdue' };
}

export async function getStaffEmiSettings(societyId) {
  let row = await queryOne(
    'SELECT * FROM staff_emi_notification_settings WHERE society_id = ? LIMIT 1',
    [societyId],
  );
  if (!row) {
    await execute('INSERT IGNORE INTO staff_emi_notification_settings (id, society_id) VALUES (?, ?)', [
      newId(),
      societyId,
    ]);
    row = await queryOne(
      'SELECT * FROM staff_emi_notification_settings WHERE society_id = ? LIMIT 1',
      [societyId],
    );
  }
  return row;
}

function isRestrictedToAssigned(actor, roles, settings) {
  if (!settings || settings.staff_visibility !== 'assigned_only') return false;
  const r = Array.isArray(roles) ? roles : [];
  if (r.includes('super_admin') || r.includes('society_admin') || r.includes('manager')) return false;
  return Boolean(actor?.id);
}

function buildStaffVisibilitySql(actor, roles, settings, alias = 'la') {
  if (!isRestrictedToAssigned(actor, roles, settings)) {
    return { clause: '', params: [] };
  }
  return {
    clause: ` AND (${alias}.assigned_staff_id = ? OR (${alias}.assigned_staff_id IS NULL AND COALESCE(${alias}.disbursed_by, ${alias}.created_by) = ?))`,
    params: [actor.id, actor.id],
  };
}

export async function getStaffEmiSummary(societyId, actor, roles, branchId = null) {
  const settings = await getStaffEmiSettings(societyId);
  const { dateStr: istToday } = getIstDateAndTime();
  const upcomingDays = Math.max(1, Number(settings?.upcoming_days_before ?? 1));
  const tomorrowIso = addDaysIso(istToday, 1);
  const upcomingEndIso = addDaysIso(istToday, upcomingDays);

  const vis = buildStaffVisibilitySql(actor, roles, settings, 'la');
  const branchClause = branchId ? ' AND m.branch_id = ?' : '';
  const baseParams = [societyId, ...vis.params, ...(branchId ? [branchId] : [])];

  const todayRow = await queryOne(
    `SELECT
       COUNT(*) AS total_count,
       COALESCE(SUM(s.total_due), 0) AS total_amount,
       SUM(CASE WHEN (s.total_due - s.paid_amount) > 0.01 THEN 1 ELSE 0 END) AS remaining_count,
       COALESCE(SUM(CASE WHEN (s.total_due - s.paid_amount) > 0.01 THEN (s.total_due - s.paid_amount) ELSE 0 END), 0) AS remaining_amount
     FROM loan_schedules s
     JOIN loan_applications la ON la.id = s.application_id
     JOIN members m ON m.id = la.member_id
     WHERE la.society_id = ?
       AND la.status IN ('partially_disbursed', 'disbursed', 'active')
       AND m.deleted_at IS NULL AND m.status = 'active'
       AND s.total_due > 0
       AND s.due_date = ?
       ${vis.clause}${branchClause}`,
    [societyId, istToday, ...vis.params, ...(branchId ? [branchId] : [])],
  );

  const collectedTodayRow = await queryOne(
    `SELECT
       COUNT(*) AS collected_count,
       COALESCE(SUM(lr.amount), 0) AS collected_amount
     FROM loan_repayments lr
     JOIN loan_applications la ON la.id = lr.application_id
     JOIN members m ON m.id = lr.member_id
     WHERE lr.society_id = ?
       AND lr.is_reversed = 0 AND lr.reversal_of IS NULL
       AND lr.txn_date = ?
       AND m.deleted_at IS NULL
       ${vis.clause}${branchClause}`,
    [societyId, istToday, ...vis.params, ...(branchId ? [branchId] : [])],
  );

  const overdueRow = await queryOne(
    `SELECT
       COUNT(*) AS overdue_count,
       COUNT(DISTINCT la.member_id) AS overdue_members_count,
       COALESCE(SUM(s.total_due - s.paid_amount), 0) AS overdue_amount
     FROM loan_schedules s
     JOIN loan_applications la ON la.id = s.application_id
     JOIN members m ON m.id = la.member_id
     WHERE la.society_id = ?
       AND la.status IN ('partially_disbursed', 'disbursed', 'active')
       AND m.deleted_at IS NULL AND m.status = 'active'
       AND s.due_date < ?
       AND (s.total_due - s.paid_amount) > 0.01
       ${vis.clause}${branchClause}`,
    [societyId, istToday, ...vis.params, ...(branchId ? [branchId] : [])],
  );

  const upcomingRow = await queryOne(
    `SELECT
       COUNT(*) AS upcoming_count,
       COALESCE(SUM(s.total_due - s.paid_amount), 0) AS upcoming_amount,
       SUM(CASE WHEN s.due_date = ? THEN 1 ELSE 0 END) AS tomorrow_count,
       COALESCE(SUM(CASE WHEN s.due_date = ? THEN (s.total_due - s.paid_amount) ELSE 0 END), 0) AS tomorrow_amount
     FROM loan_schedules s
     JOIN loan_applications la ON la.id = s.application_id
     JOIN members m ON m.id = la.member_id
     WHERE la.society_id = ?
       AND la.status IN ('partially_disbursed', 'disbursed', 'active')
       AND m.deleted_at IS NULL AND m.status = 'active'
       AND s.due_date > ? AND s.due_date <= ?
       AND (s.total_due - s.paid_amount) > 0.01
       ${vis.clause}${branchClause}`,
    [tomorrowIso, tomorrowIso, societyId, istToday, upcomingEndIso, ...vis.params, ...(branchId ? [branchId] : [])],
  );

  const partialRow = await queryOne(
    `SELECT
       COUNT(*) AS partial_count,
       COALESCE(SUM(s.total_due - s.paid_amount), 0) AS partial_pending_amount
     FROM loan_schedules s
     JOIN loan_applications la ON la.id = s.application_id
     JOIN members m ON m.id = la.member_id
     WHERE la.society_id = ?
       AND la.status IN ('partially_disbursed', 'disbursed', 'active')
       AND m.deleted_at IS NULL AND m.status = 'active'
       AND s.paid_amount > 0.005
       AND (s.total_due - s.paid_amount) > 0.01
       ${vis.clause}${branchClause}`,
    baseParams,
  );

  return {
    ist_today: istToday,
    todays_total_scheduled_count: Number(todayRow?.total_count || 0),
    todays_total_scheduled_amount: money(todayRow?.total_amount || 0),
    todays_collected_count: Number(collectedTodayRow?.collected_count || 0),
    todays_collected_amount: money(collectedTodayRow?.collected_amount || 0),
    todays_remaining_count: Number(todayRow?.remaining_count || 0),
    todays_remaining_amount: money(todayRow?.remaining_amount || 0),
    overdue_count: Number(overdueRow?.overdue_count || 0),
    overdue_amount: money(overdueRow?.overdue_amount || 0),
    overdue_members_count: Number(overdueRow?.overdue_members_count || 0),
    upcoming_count: Number(upcomingRow?.upcoming_count || 0),
    upcoming_amount: money(upcomingRow?.upcoming_amount || 0),
    tomorrows_upcoming_count: Number(upcomingRow?.tomorrow_count || 0),
    tomorrows_upcoming_amount: money(upcomingRow?.tomorrow_amount || 0),
    partial_count: Number(partialRow?.partial_count || 0),
    partial_pending_amount: money(partialRow?.partial_pending_amount || 0),
  };
}

export async function listStaffEmiReminders(societyId, actor, roles, branchId = null, filters = {}) {
  const settings = await getStaffEmiSettings(societyId);
  const { dateStr: istToday } = getIstDateAndTime();
  const tab = String(filters.tab || 'today');
  const page = Math.max(1, Number(filters.page || 1));
  const limit = Math.min(100, Math.max(10, Number(filters.limit || 25)));
  const offset = (page - 1) * limit;

  const vis = buildStaffVisibilitySql(actor, roles, settings, 'la');
  const branchClause = branchId ? ' AND m.branch_id = ?' : '';
  const search = String(filters.search || '').trim();
  const productId = String(filters.product_id || '').trim();
  const frequency = String(filters.frequency || '').trim();
  const statusFilter = String(filters.status || '').trim();
  const overdueBucket = String(filters.overdue_bucket || '').trim();
  const assignedStaffId = String(filters.assigned_staff_id || '').trim();
  const dateFrom = String(filters.date_from || '').trim();
  const dateTo = String(filters.date_to || '').trim();

  if (tab === 'completed') {
    const where = [
      'lr.society_id = ?',
      'lr.is_reversed = 0',
      'lr.reversal_of IS NULL',
      'm.deleted_at IS NULL',
    ];
    const params = [societyId];
    if (vis.clause) {
      where.push(vis.clause.replace(/^\s*AND\s+/i, ''));
      params.push(...vis.params);
    }
    if (branchId) {
      where.push('m.branch_id = ?');
      params.push(branchId);
    }
    if (dateFrom && dateTo) {
      where.push('lr.txn_date BETWEEN ? AND ?');
      params.push(dateFrom, dateTo);
    } else if (dateFrom) {
      where.push('lr.txn_date >= ?');
      params.push(dateFrom);
    } else if (dateTo) {
      where.push('lr.txn_date <= ?');
      params.push(dateTo);
    } else {
      where.push('lr.txn_date = ?');
      params.push(istToday);
    }
    if (search) {
      const like = `%${search}%`;
      where.push('(m.full_name LIKE ? OR m.member_number LIKE ? OR m.mobile LIKE ? OR la.application_number LIKE ? OR lr.receipt_number LIKE ?)');
      params.push(like, like, like, like, like);
    }
    if (productId) {
      where.push('la.product_id = ?');
      params.push(productId);
    }
    if (frequency) {
      where.push('LOWER(COALESCE(la.repayment_frequency, lp.repayment_frequency)) = ?');
      params.push(frequency.toLowerCase());
    }
    if (assignedStaffId) {
      where.push('COALESCE(la.assigned_staff_id, la.disbursed_by, la.created_by) = ?');
      params.push(assignedStaffId);
    }

    const whereSql = where.join(' AND ');
    const countRow = await queryOne(
      `SELECT COUNT(*) AS c
         FROM loan_repayments lr
         JOIN loan_applications la ON la.id = lr.application_id
         JOIN members m ON m.id = lr.member_id
         JOIN loan_products lp ON lp.id = la.product_id
        WHERE ${whereSql}`,
      params,
    );

    const rows = await query(
      `SELECT
         lr.id AS id,
         lr.schedule_id AS schedule_id,
         la.id AS loan_id,
         m.id AS member_id,
         m.member_number,
         m.full_name AS member_name,
         m.mobile,
         la.application_number AS loan_account_number,
         lp.name AS loan_product_name,
         LOWER(COALESCE(la.repayment_frequency, lp.repayment_frequency)) AS repayment_frequency,
         lr.txn_date AS emi_date,
         lr.amount AS scheduled_emi_amount,
         lr.amount AS paid_amount,
         0 AS pending_amount,
         0 AS overdue_days,
         'paid' AS payment_status,
         'none' AS severity,
         'Completed' AS severity_label,
         lr.receipt_number,
         lr.payment_mode,
         COALESCE(la.assigned_staff_id, la.disbursed_by, la.created_by) AS assigned_staff_id,
         COALESCE(u_asg.full_name, u_col.full_name, 'Unassigned') AS assigned_staff_name
       FROM loan_repayments lr
       JOIN loan_applications la ON la.id = lr.application_id
       JOIN members m ON m.id = lr.member_id
       JOIN loan_products lp ON lp.id = la.product_id
       LEFT JOIN users u_asg ON u_asg.id = COALESCE(la.assigned_staff_id, la.disbursed_by, la.created_by)
       LEFT JOIN users u_col ON u_col.id = lr.created_by
       WHERE ${whereSql}
       ORDER BY lr.txn_date DESC, lr.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset],
    );

    return {
      tab,
      ist_today: istToday,
      total: Number(countRow?.c || 0),
      page,
      limit,
      rows: rows.map((r) => ({
        ...r,
        emi_date: String(r.emi_date).slice(0, 10),
        scheduled_emi_amount: money(r.scheduled_emi_amount),
        paid_amount: money(r.paid_amount),
        pending_amount: 0,
        overdue_days: 0,
      })),
    };
  }

  const upcomingDays = Math.max(1, Number(settings?.upcoming_days_before ?? 1));
  const upcomingEndIso = addDaysIso(istToday, Math.max(upcomingDays, 7));

  const where = [
    'la.society_id = ?',
    "la.status IN ('partially_disbursed', 'disbursed', 'active')",
    'm.deleted_at IS NULL',
    "m.status = 'active'",
    's.total_due > 0',
  ];
  const params = [societyId];
  if (vis.clause) {
    where.push(vis.clause.replace(/^\s*AND\s+/i, ''));
    params.push(...vis.params);
  }
  if (branchId) {
    where.push('m.branch_id = ?');
    params.push(branchId);
  }

  if (tab === 'today') {
    where.push('s.due_date = ?');
    params.push(istToday);
  } else if (tab === 'upcoming') {
    where.push('s.due_date > ? AND s.due_date <= ? AND (s.total_due - s.paid_amount) > 0.01');
    params.push(istToday, dateTo || upcomingEndIso);
  } else if (tab === 'overdue') {
    where.push('s.due_date < ? AND (s.total_due - s.paid_amount) > 0.01');
    params.push(istToday);
  } else if (tab === 'partial') {
    where.push('s.paid_amount > 0.005 AND (s.total_due - s.paid_amount) > 0.01');
  }

  if (dateFrom && tab !== 'today') {
    where.push('s.due_date >= ?');
    params.push(dateFrom);
  }
  if (dateTo && tab !== 'today' && tab !== 'upcoming') {
    where.push('s.due_date <= ?');
    params.push(dateTo);
  }
  if (search) {
    const like = `%${search}%`;
    where.push('(m.full_name LIKE ? OR m.member_number LIKE ? OR m.mobile LIKE ? OR la.application_number LIKE ?)');
    params.push(like, like, like, like);
  }
  if (productId) {
    where.push('la.product_id = ?');
    params.push(productId);
  }
  if (frequency) {
    where.push('LOWER(COALESCE(la.repayment_frequency, lp.repayment_frequency)) = ?');
    params.push(frequency.toLowerCase());
  }
  if (assignedStaffId) {
    where.push('COALESCE(la.assigned_staff_id, la.disbursed_by, la.created_by) = ?');
    params.push(assignedStaffId);
  }
  if (statusFilter) {
    if (statusFilter === 'paid') {
      where.push('(s.total_due - s.paid_amount) <= 0.01');
    } else if (statusFilter === 'partial') {
      where.push('s.paid_amount > 0.005 AND (s.total_due - s.paid_amount) > 0.01');
    } else if (statusFilter === 'overdue') {
      where.push('s.due_date < ? AND s.paid_amount <= 0.005 AND (s.total_due - s.paid_amount) > 0.01');
      params.push(istToday);
    } else if (statusFilter === 'due_today') {
      where.push('s.due_date = ? AND s.paid_amount <= 0.005 AND (s.total_due - s.paid_amount) > 0.01');
      params.push(istToday);
    } else if (statusFilter === 'upcoming') {
      where.push('s.due_date > ? AND s.paid_amount <= 0.005 AND (s.total_due - s.paid_amount) > 0.01');
      params.push(istToday);
    }
  }
  if (overdueBucket) {
    const minorMax = Number(settings?.minor_overdue_max_days ?? 3);
    const modMax = Number(settings?.moderate_overdue_max_days ?? 7);
    const serMax = Number(settings?.serious_overdue_max_days ?? 29);
    const critMin = Number(settings?.critical_overdue_min_days ?? 30);
    if (overdueBucket === 'minor') {
      where.push('DATEDIFF(?, s.due_date) BETWEEN 1 AND ?');
      params.push(istToday, minorMax);
    } else if (overdueBucket === 'moderate') {
      where.push('DATEDIFF(?, s.due_date) BETWEEN ? AND ?');
      params.push(istToday, minorMax + 1, modMax);
    } else if (overdueBucket === 'serious') {
      where.push('DATEDIFF(?, s.due_date) BETWEEN ? AND ?');
      params.push(istToday, modMax + 1, serMax);
    } else if (overdueBucket === 'critical') {
      where.push('DATEDIFF(?, s.due_date) >= ?');
      params.push(istToday, critMin);
    }
  }

  const whereSql = where.join(' AND ');
  const countRow = await queryOne(
    `SELECT COUNT(*) AS c
       FROM loan_schedules s
       JOIN loan_applications la ON la.id = s.application_id
       JOIN members m ON m.id = la.member_id
       JOIN loan_products lp ON lp.id = la.product_id
      WHERE ${whereSql}`,
    params,
  );

  const orderBy =
    tab === 'overdue'
      ? 'overdue_days DESC, s.due_date ASC, la.application_number ASC'
      : 's.due_date ASC, s.installment_no ASC, la.application_number ASC';

  const rows = await query(
    `SELECT
       s.id AS id,
       s.id AS schedule_id,
       s.installment_no,
       la.id AS loan_id,
       m.id AS member_id,
       m.member_number,
       m.full_name AS member_name,
       m.mobile,
       la.application_number AS loan_account_number,
       lp.id AS product_id,
       lp.name AS loan_product_name,
       LOWER(COALESCE(la.repayment_frequency, lp.repayment_frequency)) AS repayment_frequency,
       s.due_date AS emi_date,
       s.total_due AS scheduled_emi_amount,
       s.paid_amount AS paid_amount,
       ROUND(GREATEST(0, s.total_due - s.paid_amount), 2) AS pending_amount,
       CASE
         WHEN (s.total_due - s.paid_amount) > 0.01 AND s.due_date < ? THEN DATEDIFF(?, s.due_date)
         ELSE 0
       END AS overdue_days,
       COALESCE(la.assigned_staff_id, la.disbursed_by, la.created_by) AS assigned_staff_id,
       COALESCE(u_asg.full_name, 'Unassigned') AS assigned_staff_name
     FROM loan_schedules s
     JOIN loan_applications la ON la.id = s.application_id
     JOIN members m ON m.id = la.member_id
     JOIN loan_products lp ON lp.id = la.product_id
     LEFT JOIN users u_asg ON u_asg.id = COALESCE(la.assigned_staff_id, la.disbursed_by, la.created_by)
     WHERE ${whereSql}
     ORDER BY ${orderBy}
     LIMIT ? OFFSET ?`,
    [istToday, istToday, ...params, limit, offset],
  );

  return {
    tab,
    ist_today: istToday,
    total: Number(countRow?.c || 0),
    page,
    limit,
    rows: rows.map((r) => {
      const pending = money(r.pending_amount);
      const paid = money(r.paid_amount);
      const dueStr = String(r.emi_date).slice(0, 10);
      const odDays = Number(r.overdue_days || 0);
      let paymentStatus = 'upcoming';
      if (pending <= 0.01) paymentStatus = 'paid';
      else if (paid > 0.005) paymentStatus = 'partial';
      else if (dueStr < istToday) paymentStatus = 'overdue';
      else if (dueStr === istToday) paymentStatus = 'due_today';
      const sev = classifyOverdueSeverity(odDays, settings);
      return {
        ...r,
        emi_date: dueStr,
        scheduled_emi_amount: money(r.scheduled_emi_amount),
        paid_amount: paid,
        pending_amount: pending,
        overdue_days: odDays,
        payment_status: paymentStatus,
        severity: sev.code,
        severity_label: sev.label,
      };
    }),
  };
}

async function insertStaffNotificationIdempotent({
  societyId,
  targetUserId = null,
  notificationKey,
  eventType,
  severity = 'info',
  title,
  description,
  memberId = null,
  loanId = null,
  scheduleId = null,
  repaymentId = null,
  followupId = null,
  dueDate = null,
  amount = 0,
  overdueDays = 0,
  actionUrl = '/loans/emi-reminders',
}) {
  const res = await execute(
    `INSERT IGNORE INTO staff_emi_notifications
      (id, society_id, target_user_id, notification_key, event_type, severity, title, description,
       member_id, loan_id, schedule_id, repayment_id, followup_id, due_date, amount, overdue_days, action_url)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      newId(),
      societyId,
      targetUserId,
      notificationKey,
      eventType,
      severity,
      title,
      description,
      memberId,
      loanId,
      scheduleId,
      repaymentId,
      followupId,
      dueDate,
      money(amount),
      Number(overdueDays || 0),
      actionUrl,
    ],
  );
  return Number(res?.affectedRows || 0) > 0;
}

export async function runStaffEmiReminderCycleForSociety(societyId, now = new Date()) {
  const settings = await getStaffEmiSettings(societyId);
  if (!settings || settings.enabled === 0) return { created: 0, skipped: true };

  const retentionDays = Math.max(7, Number(settings.retention_days || 90));
  await execute(
    `DELETE FROM staff_emi_notifications
      WHERE society_id = ? AND created_at < DATE_SUB(NOW(6), INTERVAL ? DAY)`,
    [societyId, retentionDays],
  );

  const { dateStr: istToday, timeStr: istTime } = getIstDateAndTime(now);
  const upcomingDays = Math.max(1, Number(settings.upcoming_days_before || 1));
  const upcomingTargetDate = addDaysIso(istToday, upcomingDays);
  const overdueOffsets = parseIntList(settings.overdue_frequency_days, [1, 3, 7, 30]);
  const morningTime = String(settings.morning_reminder_time || '08:00');
  const eveningTime = String(settings.evening_pending_time || '17:00');

  let created = 0;

  // 1. Upcoming EMIs
  if (settings.upcoming_enabled !== 0) {
    const upcomingRows = await query(
      `SELECT s.id AS schedule_id, s.installment_no, s.due_date, s.total_due, s.paid_amount,
              la.id AS loan_id, la.application_number, la.assigned_staff_id, la.disbursed_by, la.created_by,
              m.id AS member_id, m.full_name AS member_name, m.member_number
         FROM loan_schedules s
         JOIN loan_applications la ON la.id = s.application_id
         JOIN members m ON m.id = la.member_id
        WHERE la.society_id = ?
          AND la.status IN ('partially_disbursed', 'disbursed', 'active')
          AND m.deleted_at IS NULL AND m.status = 'active'
          AND s.due_date = ?
          AND (s.total_due - s.paid_amount) > 0.01`,
      [societyId, upcomingTargetDate],
    );
    for (const r of upcomingRows) {
      const pending = money(Number(r.total_due) - Number(r.paid_amount));
      const targetUser =
        settings.staff_visibility === 'assigned_only'
          ? r.assigned_staff_id || r.disbursed_by || r.created_by || null
          : null;
      const inserted = await insertStaffNotificationIdempotent({
        societyId,
        targetUserId: targetUser,
        notificationKey: `staff:upcoming:${r.schedule_id}:${upcomingTargetDate}`,
        eventType: 'upcoming_emi',
        severity: 'upcoming',
        title: `Upcoming EMI Tomorrow — ${r.member_name}`,
        description: `Loan ${r.application_number} (${r.member_number}) EMI #${r.installment_no} of ₹${pending.toFixed(2)} is due on ${upcomingTargetDate}.`,
        memberId: r.member_id,
        loanId: r.loan_id,
        scheduleId: r.schedule_id,
        dueDate: upcomingTargetDate,
        amount: pending,
        actionUrl: `/loans/emi-reminders?tab=upcoming&search=${encodeURIComponent(r.application_number)}`,
      });
      if (inserted) created += 1;
    }
  }

  // 2. Due Today (Morning) & Pending Today (Evening)
  const todayRows = await query(
    `SELECT s.id AS schedule_id, s.installment_no, s.due_date, s.total_due, s.paid_amount,
            la.id AS loan_id, la.application_number, la.assigned_staff_id, la.disbursed_by, la.created_by,
            m.id AS member_id, m.full_name AS member_name, m.member_number
       FROM loan_schedules s
       JOIN loan_applications la ON la.id = s.application_id
       JOIN members m ON m.id = la.member_id
      WHERE la.society_id = ?
        AND la.status IN ('partially_disbursed', 'disbursed', 'active')
        AND m.deleted_at IS NULL AND m.status = 'active'
        AND s.due_date = ?
        AND (s.total_due - s.paid_amount) > 0.01`,
    [societyId, istToday],
  );
  for (const r of todayRows) {
    const pending = money(Number(r.total_due) - Number(r.paid_amount));
    const targetUser =
      settings.staff_visibility === 'assigned_only'
        ? r.assigned_staff_id || r.disbursed_by || r.created_by || null
        : null;
    if (istTime >= morningTime) {
      const ins = await insertStaffNotificationIdempotent({
        societyId,
        targetUserId: targetUser,
        notificationKey: `staff:due_today:${r.schedule_id}:${istToday}`,
        eventType: 'due_today',
        severity: 'info',
        title: `EMI Due Today — ${r.member_name}`,
        description: `Loan ${r.application_number} (${r.member_number}) EMI #${r.installment_no} of ₹${pending.toFixed(2)} is scheduled for collection today.`,
        memberId: r.member_id,
        loanId: r.loan_id,
        scheduleId: r.schedule_id,
        dueDate: istToday,
        amount: pending,
        actionUrl: `/loans/collect?member_id=${r.member_id}&loan_id=${r.loan_id}`,
      });
      if (ins) created += 1;
    }
    if (istTime >= eveningTime) {
      const ins = await insertStaffNotificationIdempotent({
        societyId,
        targetUserId: targetUser,
        notificationKey: `staff:pending_evening:${r.schedule_id}:${istToday}`,
        eventType: 'pending_evening',
        severity: 'warning',
        title: `Pending Today's EMI — ${r.member_name}`,
        description: `End-of-day alert: ₹${pending.toFixed(2)} is still pending for Loan ${r.application_number} EMI #${r.installment_no} due today.`,
        memberId: r.member_id,
        loanId: r.loan_id,
        scheduleId: r.schedule_id,
        dueDate: istToday,
        amount: pending,
        actionUrl: `/loans/collect?member_id=${r.member_id}&loan_id=${r.loan_id}`,
      });
      if (ins) created += 1;
    }
  }

  // 3. Overdue EMIs
  const overdueRows = await query(
    `SELECT s.id AS schedule_id, s.installment_no, s.due_date, s.total_due, s.paid_amount,
            DATEDIFF(?, s.due_date) AS overdue_days,
            la.id AS loan_id, la.application_number, la.assigned_staff_id, la.disbursed_by, la.created_by,
            m.id AS member_id, m.full_name AS member_name, m.member_number
       FROM loan_schedules s
       JOIN loan_applications la ON la.id = s.application_id
       JOIN members m ON m.id = la.member_id
      WHERE la.society_id = ?
        AND la.status IN ('partially_disbursed', 'disbursed', 'active')
        AND m.deleted_at IS NULL AND m.status = 'active'
        AND s.due_date < ?
        AND (s.total_due - s.paid_amount) > 0.01`,
    [istToday, societyId, istToday],
  );
  for (const r of overdueRows) {
    const odDays = Number(r.overdue_days || 0);
    if (!overdueOffsets.includes(odDays)) continue;
    const pending = money(Number(r.total_due) - Number(r.paid_amount));
    const sev = classifyOverdueSeverity(odDays, settings);
    const targetUser =
      settings.staff_visibility === 'assigned_only'
        ? r.assigned_staff_id || r.disbursed_by || r.created_by || null
        : null;
    const dueStr = String(r.due_date).slice(0, 10);
    const ins = await insertStaffNotificationIdempotent({
      societyId,
      targetUserId: targetUser,
      notificationKey: `staff:overdue:${r.schedule_id}:${dueStr}:${odDays}`,
      eventType: 'emi_overdue',
      severity: sev.code,
      title: `${sev.label} (${odDays}d) — ${r.member_name}`,
      description: `Loan ${r.application_number} EMI #${r.installment_no} (due ${dueStr}) is ${odDays} day${odDays === 1 ? '' : 's'} overdue. Pending: ₹${pending.toFixed(2)}.`,
      memberId: r.member_id,
      loanId: r.loan_id,
      scheduleId: r.schedule_id,
      dueDate: dueStr,
      amount: pending,
      overdueDays: odDays,
      actionUrl: `/loans/emi-reminders?tab=overdue&search=${encodeURIComponent(r.application_number)}`,
    });
    if (ins) created += 1;
  }

  // 4. Follow-up Due Reminders
  if (settings.followup_reminders_enabled !== 0) {
    const dueFollowups = await query(
      `SELECT f.id, f.member_id, f.loan_id, f.schedule_id, f.next_followup_date, f.followup_by, f.remarks,
              la.application_number, m.full_name AS member_name
         FROM loan_collection_followups f
         JOIN loan_applications la ON la.id = f.loan_id
         JOIN members m ON m.id = f.member_id
        WHERE f.society_id = ?
          AND f.next_followup_date = ?
          AND la.status IN ('partially_disbursed', 'disbursed', 'active')
          AND m.deleted_at IS NULL`,
      [societyId, istToday],
    );
    for (const f of dueFollowups) {
      const targetUser = settings.staff_visibility === 'assigned_only' ? f.followup_by : null;
      const ins = await insertStaffNotificationIdempotent({
        societyId,
        targetUserId: targetUser,
        notificationKey: `staff:followup_due:${f.id}:${istToday}`,
        eventType: 'followup_due',
        severity: 'warning',
        title: `Follow-up Due Today — ${f.member_name}`,
        description: `Scheduled collection follow-up for Loan ${f.application_number} is due today.${f.remarks ? ` Note: ${f.remarks}` : ''}`,
        memberId: f.member_id,
        loanId: f.loan_id,
        scheduleId: f.schedule_id,
        followupId: f.id,
        dueDate: istToday,
        actionUrl: `/loans/emi-reminders?tab=overdue&search=${encodeURIComponent(f.application_number)}`,
      });
      if (ins) created += 1;
    }
  }

  return { created, skipped: false };
}

export async function runAllSocietiesStaffEmiCycle(now = new Date()) {
  const societies = await query('SELECT id FROM societies');
  let total = 0;
  for (const s of societies) {
    const res = await runStaffEmiReminderCycleForSociety(s.id, now);
    total += Number(res?.created || 0);
  }
  return { created: total };
}

export async function notifyStaffLoanRepayment({
  societyId,
  repaymentId,
  loanId,
  memberId,
  applicationNumber,
  receiptNumber,
  amount,
  hasPartialRemaining,
  remainingLoanOutstanding,
}) {
  const settings = await getStaffEmiSettings(societyId);
  if (!settings || settings.enabled === 0) return;

  const member = await queryOne('SELECT full_name, member_number FROM members WHERE id = ? LIMIT 1', [memberId]);
  const loan = await queryOne('SELECT assigned_staff_id, disbursed_by, created_by FROM loan_applications WHERE id = ? LIMIT 1', [loanId]);
  const targetUser =
    settings.staff_visibility === 'assigned_only'
      ? loan?.assigned_staff_id || loan?.disbursed_by || loan?.created_by || null
      : null;

  if (settings.payment_confirmation_alerts !== 0) {
    await insertStaffNotificationIdempotent({
      societyId,
      targetUserId: targetUser,
      notificationKey: `staff:paid:${repaymentId}`,
      eventType: 'emi_paid',
      severity: 'success',
      title: `EMI Collected — ${member?.full_name || 'Member'}`,
      description: `₹${money(amount).toFixed(2)} collected for Loan ${applicationNumber} (Receipt ${receiptNumber}). Remaining loan outstanding: ₹${money(remainingLoanOutstanding).toFixed(2)}.`,
      memberId,
      loanId,
      repaymentId,
      amount,
      actionUrl: `/loans/${loanId}`,
    });
  }

  if (hasPartialRemaining && settings.partial_payment_alerts !== 0) {
    await insertStaffNotificationIdempotent({
      societyId,
      targetUserId: targetUser,
      notificationKey: `staff:partial:${repaymentId}`,
      eventType: 'emi_partial',
      severity: 'warning',
      title: `Partial EMI Recorded — ${member?.full_name || 'Member'}`,
      description: `Partial payment of ₹${money(amount).toFixed(2)} applied to Loan ${applicationNumber} (Receipt ${receiptNumber}). Installment still has remaining balance.`,
      memberId,
      loanId,
      repaymentId,
      amount,
      actionUrl: `/loans/emi-reminders?tab=partial&search=${encodeURIComponent(applicationNumber)}`,
    });
  }
}

export async function notifyStaffLoanReversal({
  societyId,
  reversalTxnId,
  originalTxnNumber,
  loanId,
  memberId,
  applicationNumber,
  amount,
  reason,
}) {
  const settings = await getStaffEmiSettings(societyId);
  if (!settings || settings.enabled === 0 || settings.reversal_alerts === 0) return;

  const member = await queryOne('SELECT full_name FROM members WHERE id = ? LIMIT 1', [memberId]);
  const loan = await queryOne('SELECT assigned_staff_id, disbursed_by, created_by FROM loan_applications WHERE id = ? LIMIT 1', [loanId]);
  const targetUser =
    settings.staff_visibility === 'assigned_only'
      ? loan?.assigned_staff_id || loan?.disbursed_by || loan?.created_by || null
      : null;

  await insertStaffNotificationIdempotent({
    societyId,
    targetUserId: targetUser,
    notificationKey: `staff:reversed:${reversalTxnId}`,
    eventType: 'emi_reversed',
    severity: 'critical',
    title: `Repayment Reversed — ${member?.full_name || 'Member'}`,
    description: `Repayment ${originalTxnNumber} (₹${money(amount).toFixed(2)}) for Loan ${applicationNumber} was reversed.${reason ? ` Reason: ${reason}` : ''}`,
    memberId,
    loanId,
    repaymentId: reversalTxnId,
    amount,
    actionUrl: `/loans/${loanId}`,
  });
}

export async function listStaffNotifications(societyId, actor, roles, opts = {}) {
  const settings = await getStaffEmiSettings(societyId);
  const limit = Math.min(100, Math.max(10, Number(opts.limit || 25)));
  const offset = Math.max(0, Number(opts.offset || 0));
  const unreadOnly = Boolean(opts.unread_only);
  const restricted = isRestrictedToAssigned(actor, roles, settings);

  const where = ['n.society_id = ?'];
  const params = [actor.id, societyId];

  if (restricted) {
    where.push('(n.target_user_id IS NULL OR n.target_user_id = ?)');
    params.push(actor.id);
  }
  if (unreadOnly) {
    where.push('r.id IS NULL');
  }

  const whereSql = where.join(' AND ');
  const unreadRow = await queryOne(
    `SELECT COUNT(*) AS c
       FROM staff_emi_notifications n
       LEFT JOIN staff_emi_notification_reads r
         ON r.notification_id = n.id AND r.user_id = ?
      WHERE n.society_id = ?
        ${restricted ? 'AND (n.target_user_id IS NULL OR n.target_user_id = ?)' : ''}
        AND r.id IS NULL`,
    restricted ? [actor.id, societyId, actor.id] : [actor.id, societyId],
  );

  const rows = await query(
    `SELECT n.*,
            CASE WHEN r.id IS NOT NULL THEN 1 ELSE 0 END AS is_read,
            r.read_at
       FROM staff_emi_notifications n
       LEFT JOIN staff_emi_notification_reads r
         ON r.notification_id = n.id AND r.user_id = ?
      WHERE ${whereSql}
      ORDER BY n.created_at DESC
      LIMIT ? OFFSET ?`,
    [...params, limit, offset],
  );

  return {
    bell_enabled: settings?.bell_enabled !== 0 && settings?.enabled !== 0,
    unread_count: Number(unreadRow?.c || 0),
    notifications: rows.map((r) => ({
      ...r,
      amount: money(r.amount),
      overdue_days: Number(r.overdue_days || 0),
      is_read: Boolean(r.is_read),
    })),
  };
}

export async function markStaffNotificationRead(societyId, userId, notificationId) {
  const existing = await queryOne(
    'SELECT id FROM staff_emi_notifications WHERE id = ? AND society_id = ? LIMIT 1',
    [notificationId, societyId],
  );
  if (!existing) throw notFound('Notification not found');
  await execute(
    `INSERT IGNORE INTO staff_emi_notification_reads (id, society_id, notification_id, user_id)
     VALUES (?, ?, ?, ?)`,
    [newId(), societyId, notificationId, userId],
  );
  return { ok: true };
}

export async function markAllStaffNotificationsRead(societyId, actor, roles) {
  const settings = await getStaffEmiSettings(societyId);
  const restricted = isRestrictedToAssigned(actor, roles, settings);
  const unread = await query(
    `SELECT n.id
       FROM staff_emi_notifications n
       LEFT JOIN staff_emi_notification_reads r
         ON r.notification_id = n.id AND r.user_id = ?
      WHERE n.society_id = ?
        ${restricted ? 'AND (n.target_user_id IS NULL OR n.target_user_id = ?)' : ''}
        AND r.id IS NULL`,
    restricted ? [actor.id, societyId, actor.id] : [actor.id, societyId],
  );
  for (const row of unread) {
    await execute(
      `INSERT IGNORE INTO staff_emi_notification_reads (id, society_id, notification_id, user_id)
       VALUES (?, ?, ?, ?)`,
      [newId(), societyId, row.id, actor.id],
    );
  }
  return { marked: unread.length };
}

export async function getStaffPopupPayload(societyId, actor, roles, branchId = null) {
  const settings = await getStaffEmiSettings(societyId);
  const summary = await getStaffEmiSummary(societyId, actor, roles, branchId);
  const hasRelevantEmis =
    summary.todays_remaining_count > 0 ||
    summary.overdue_count > 0 ||
    summary.tomorrows_upcoming_count > 0;

  if (!settings || settings.enabled === 0 || settings.login_popup_enabled === 0 || settings.popup_frequency === 'disabled') {
    return { should_show: false, reason: 'disabled', summary, default_snooze_minutes: 30 };
  }
  if (!hasRelevantEmis) {
    return { should_show: false, reason: 'no_pending_emis', summary, default_snooze_minutes: Number(settings.default_snooze_minutes || 30) };
  }

  const state = await queryOne(
    `SELECT last_shown_date, dismissed_date, snoozed_until,
            CASE WHEN snoozed_until IS NOT NULL AND snoozed_until > NOW(6) THEN 1 ELSE 0 END AS is_snoozed_active,
            CASE WHEN snoozed_until IS NOT NULL AND snoozed_until <= NOW(6) THEN 1 ELSE 0 END AS is_snooze_due
       FROM staff_emi_popup_state
      WHERE society_id = ? AND user_id = ? LIMIT 1`,
    [societyId, actor.id],
  );

  const { dateStr: istToday } = getIstDateAndTime();
  const lastShown = state?.last_shown_date ? String(state.last_shown_date).slice(0, 10) : null;
  const dismissedDate = state?.dismissed_date ? String(state.dismissed_date).slice(0, 10) : null;

  let shouldShow = true;
  let reason = 'due';
  if (state?.is_snoozed_active) {
    shouldShow = false;
    reason = 'snoozed';
  } else if (state?.is_snooze_due) {
    shouldShow = true;
    reason = 'snooze_due';
  } else if (dismissedDate === istToday) {
    shouldShow = false;
    reason = 'dismissed_today';
  } else if (settings.popup_frequency === 'once_per_day' && lastShown === istToday) {
    shouldShow = false;
    reason = 'already_shown_today';
  }

  return {
    should_show: shouldShow,
    reason,
    default_snooze_minutes: Number(settings.default_snooze_minutes || 30),
    summary,
  };
}

export async function recordStaffPopupAction(societyId, userId, action, snoozeMinutes = null) {
  const settings = await getStaffEmiSettings(societyId);
  const { dateStr: istToday } = getIstDateAndTime();
  const mins = Math.max(1, Math.min(480, Number(snoozeMinutes || settings?.default_snooze_minutes || 30)));

  await execute(
    `INSERT IGNORE INTO staff_emi_popup_state (id, society_id, user_id) VALUES (?, ?, ?)`,
    [newId(), societyId, userId],
  );

  if (action === 'snooze') {
    await execute(
      `UPDATE staff_emi_popup_state
          SET last_shown_date = ?, snoozed_until = DATE_ADD(NOW(6), INTERVAL ? MINUTE)
        WHERE society_id = ? AND user_id = ?`,
      [istToday, mins, societyId, userId],
    );
  } else if (action === 'dismiss') {
    await execute(
      `UPDATE staff_emi_popup_state
          SET last_shown_date = ?, dismissed_date = ?, snoozed_until = NULL
        WHERE society_id = ? AND user_id = ?`,
      [istToday, istToday, societyId, userId],
    );
  } else {
    await execute(
      `UPDATE staff_emi_popup_state
          SET last_shown_date = ?, snoozed_until = NULL
        WHERE society_id = ? AND user_id = ?`,
      [istToday, societyId, userId],
    );
  }
  return { ok: true };
}

export async function listLoanFollowups(societyId, loanId) {
  return query(
    `SELECT f.*, m.full_name AS member_name, m.member_number, la.application_number
       FROM loan_collection_followups f
       JOIN members m ON m.id = f.member_id
       JOIN loan_applications la ON la.id = f.loan_id
      WHERE f.society_id = ? AND f.loan_id = ?
      ORDER BY f.created_at DESC`,
    [societyId, loanId],
  );
}

export async function createLoanFollowup(societyId, actor, payload, ip) {
  const loan = await queryOne(
    `SELECT la.id, la.member_id, la.application_number, m.full_name AS member_name
       FROM loan_applications la
       JOIN members m ON m.id = la.member_id
      WHERE la.id = ? AND la.society_id = ? LIMIT 1`,
    [payload.loan_id, societyId],
  );
  if (!loan) throw notFound('Loan application not found');

  const id = newId();
  await transaction(async (tx) => {
    await tx.execute(
      `INSERT INTO loan_collection_followups
        (id, society_id, member_id, loan_id, schedule_id, status, remarks, promised_payment_date, next_followup_date, followup_by, followup_by_name)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        societyId,
        loan.member_id,
        loan.id,
        orNull(payload.schedule_id),
        payload.status,
        orNull(payload.remarks),
        orNull(payload.promised_payment_date),
        orNull(payload.next_followup_date),
        actor.id,
        actor.full_name || actor.email || 'Staff',
      ],
    );
    await writeAudit(tx, actor, {
      action: 'create',
      module: 'loans',
      recordId: id,
      description: `Collection follow-up (${payload.status}) on ${loan.application_number}`,
      newValue: payload,
      ip,
    });
  });

  const { dateStr: istToday } = getIstDateAndTime();
  if (payload.next_followup_date && payload.next_followup_date === istToday) {
    const settings = await getStaffEmiSettings(societyId);
    if (settings?.enabled !== 0 && settings?.followup_reminders_enabled !== 0) {
      await insertStaffNotificationIdempotent({
        societyId,
        targetUserId: settings?.staff_visibility === 'assigned_only' ? actor.id : null,
        notificationKey: `staff:followup_due:${id}:${istToday}`,
        eventType: 'followup_due',
        severity: 'warning',
        title: `Follow-up Due Today — ${loan.member_name}`,
        description: `Scheduled collection follow-up for Loan ${loan.application_number} is due today.${payload.remarks ? ` Note: ${payload.remarks}` : ''}`,
        memberId: loan.member_id,
        loanId: loan.id,
        scheduleId: orNull(payload.schedule_id),
        followupId: id,
        dueDate: istToday,
        actionUrl: `/loans/emi-reminders?tab=overdue&search=${encodeURIComponent(loan.application_number)}`,
      });
    }
  }

  return queryOne('SELECT * FROM loan_collection_followups WHERE id = ? LIMIT 1', [id]);
}

export async function updateStaffEmiSettings(societyId, actor, payload, ip) {
  const minor = Number(payload.minor_overdue_max_days);
  const mod = Number(payload.moderate_overdue_max_days);
  const ser = Number(payload.serious_overdue_max_days);
  const crit = Number(payload.critical_overdue_min_days);
  if (!(minor >= 1 && minor < mod && mod < ser && crit > ser)) {
    throw badRequest('Overdue severity thresholds must increase strictly (Minor < Moderate < Serious < Critical).');
  }

  const prev = await getStaffEmiSettings(societyId);
  await transaction(async (tx) => {
    await tx.execute(
      `UPDATE staff_emi_notification_settings
          SET enabled = ?,
              login_popup_enabled = ?,
              bell_enabled = ?,
              upcoming_enabled = ?,
              upcoming_days_before = ?,
              morning_reminder_time = ?,
              evening_pending_time = ?,
              overdue_frequency_days = ?,
              minor_overdue_max_days = ?,
              moderate_overdue_max_days = ?,
              serious_overdue_max_days = ?,
              critical_overdue_min_days = ?,
              partial_payment_alerts = ?,
              payment_confirmation_alerts = ?,
              reversal_alerts = ?,
              followup_reminders_enabled = ?,
              default_snooze_minutes = ?,
              auto_refresh_seconds = ?,
              popup_frequency = ?,
              retention_days = ?,
              staff_visibility = ?,
              updated_by = ?
        WHERE society_id = ?`,
      [
        payload.enabled ? 1 : 0,
        payload.login_popup_enabled ? 1 : 0,
        payload.bell_enabled ? 1 : 0,
        payload.upcoming_enabled ? 1 : 0,
        Number(payload.upcoming_days_before),
        payload.morning_reminder_time,
        payload.evening_pending_time,
        payload.overdue_frequency_days,
        minor,
        mod,
        ser,
        crit,
        payload.partial_payment_alerts ? 1 : 0,
        payload.payment_confirmation_alerts ? 1 : 0,
        payload.reversal_alerts ? 1 : 0,
        payload.followup_reminders_enabled ? 1 : 0,
        Number(payload.default_snooze_minutes),
        Number(payload.auto_refresh_seconds),
        payload.popup_frequency,
        Number(payload.retention_days),
        payload.staff_visibility,
        actor.id,
        societyId,
      ],
    );
    await writeAudit(tx, actor, {
      action: 'update',
      module: 'staff_emi_settings',
      recordId: prev.id,
      description: 'Updated Staff EMI Notification Settings',
      oldValue: prev,
      newValue: payload,
      ip,
    });
  });

  return getStaffEmiSettings(societyId);
}
