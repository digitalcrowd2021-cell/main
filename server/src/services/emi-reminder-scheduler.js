import { execute, query, queryOne } from '../db.js';
import { depositProgress, installmentCount, isCollectionDay } from './deposit-progress.js';
import { newId, parseJson } from '../lib/util.js';
import { dispatchMemberEventNotification } from './notifications.js';
import { runAllSocietiesStaffEmiCycle } from './staff-emi-notifications.js';
import { runScheduledUcsAssessments } from './ucs.service.js';

let schedulerTimer = null;
let isRunning = false;

/** Returns current date (YYYY-MM-DD) and time (HH:MM) in Asia/Kolkata timezone. */
export function getIstNow() {
  const now = new Date();
  const dateFmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const timeFmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return {
    date: dateFmt.format(now),
    time: timeFmt.format(now),
  };
}

function addDaysIso(isoDate, days) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function parseOffsetList(csv, fallback) {
  const list = String(csv || fallback)
    .split(',')
    .map((s) => parseInt(s.trim(), 10))
    .filter((n) => Number.isFinite(n) && n >= 0 && n <= 60);
  return list.length > 0 ? list : [0];
}

async function claimReminder({ reminderKey, memberId, entityType, entityId, eventType, dueDate, offset }) {
  const res = await execute(
    `INSERT IGNORE INTO scheduled_reminders
       (id, reminder_key, member_id, entity_type, entity_id, event_type, due_date, reminder_offset)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [newId(), reminderKey, memberId, entityType, entityId, eventType, dueDate, offset],
  );
  return (res?.affectedRows ?? 0) > 0;
}

/**
 * Runs EMI, FD maturity, and RD instalment/maturity reminder checks for Asia/Kolkata today.
 * Safe and idempotent across restarts via scheduled_reminders unique key.
 */
export async function runReminderCycle({ force = false, societyId = null, now = getIstNow(), notify = dispatchMemberEventNotification } = {}) {
  if (isRunning) return { skipped: true, reason: 'already_running' };
  isRunning = true;

  try {
    const { date: istToday, time: istTime } = now;
    const societies = await query(
      `SELECT ns.*, s.id AS scope_id, s.working_days, s.holidays, dd.setting_value AS daily_enabled
         FROM societies s LEFT JOIN notification_settings ns ON ns.society_id=s.id
         LEFT JOIN system_settings dd ON dd.society_id=s.id AND dd.setting_key='daily_deposit_reminders'
        WHERE s.is_active=1 AND (? IS NULL OR s.id=?)`, [societyId, societyId]);
    const totals = { ok: true, istToday, istTime, emiSent: 0, fdSent: 0, rdSent: 0, dailySent: 0 };
    for (const settings of societies) {
      if (!force && istTime < (settings.reminder_time_ist || '09:00').slice(0, 5)) continue;
      const result = await checkSociety(settings, istToday, notify);
      for (const key of ['emiSent', 'fdSent', 'rdSent', 'dailySent']) totals[key] += result[key];
    }
    const staffRes = await runAllSocietiesStaffEmiCycle().catch((err) => {
      console.error('[staff-emi-scheduler] error:', err.message);
      return { created: 0 };
    });
    totals.staffCreated = staffRes?.created || 0;
    return totals;
  } catch (err) {
    console.error('[emi-scheduler] cycle error:', err.message);
    return { ok: false, error: err.message };
  } finally {
    isRunning = false;
  }
}

async function checkSociety(settings, istToday, notify) {
  const societyId = settings.scope_id;
  let dailySent = 0;
  let emiSent = 0;
  let fdSent = 0;
  let rdSent = 0;

  // 1. EMI Reminders (supports daily, weekly, monthly schedules; skips paid/closed/cancelled)
  if (!settings || settings.emi_reminders_enabled !== 0) {
    const beforeOffsets = parseOffsetList(settings?.emi_days_before, '3,1,0');
    const overdueOffsets = parseOffsetList(settings?.emi_overdue_days, '1');

    const minDate = addDaysIso(istToday, -Math.max(...overdueOffsets, 1));
    const maxDate = addDaysIso(istToday, Math.max(...beforeOffsets, 3));

    const schedules = await query(
      `SELECT ls.id AS schedule_id, ls.application_id, ls.installment_no, ls.due_date,
              ls.total_due, ls.paid_amount, ls.status AS schedule_status,
              la.member_id, la.application_number, la.status AS loan_status,
              COALESCE(la.repayment_frequency, lp.repayment_frequency, 'monthly') AS frequency
         FROM loan_schedules ls
         JOIN loan_applications la ON la.id = ls.application_id
         JOIN loan_products lp ON lp.id = la.product_id
         JOIN members m ON m.id = la.member_id
        WHERE m.deleted_at IS NULL
          AND m.status = 'active'
          AND la.society_id=? AND m.society_id=la.society_id
          AND la.status IN ('partially_disbursed', 'disbursed')
          AND ls.status <> 'paid'
          AND ls.due_date >= ? AND ls.due_date <= ?`,
      [societyId, minDate, maxDate],
    );

    for (const s of schedules) {
      const remaining = Math.max(0, Number(s.total_due || 0) - Number(s.paid_amount || 0));
      if (remaining <= 0) continue;

      const dueStr = String(s.due_date).slice(0, 10);
      const diffDays = Math.round(
        (new Date(`${dueStr}T00:00:00Z`).getTime() - new Date(`${istToday}T00:00:00Z`).getTime()) / 86_400_000,
      );

      const freq = String(s.frequency || 'monthly').toLowerCase();
      // For daily loans, only send due-today (0) or 1-day overdue (-1) to prevent notification spam
      const allowedBefore = freq === 'daily' ? [0] : beforeOffsets;
      const allowedOverdue = freq === 'daily' ? [1] : overdueOffsets;

      let eventType = null;
      if (diffDays >= 0 && allowedBefore.includes(diffDays)) {
        eventType = 'emi_reminder';
      } else if (diffDays < 0 && allowedOverdue.includes(Math.abs(diffDays))) {
        eventType = 'emi_overdue';
      }
      if (!eventType) continue;

      const reminderKey = `emi:${s.schedule_id}:${dueStr}:${diffDays}`;
      const claimed = await claimReminder({
        reminderKey,
        memberId: s.member_id,
        entityType: 'loan_schedule',
        entityId: s.schedule_id,
        eventType,
        dueDate: dueStr,
        offset: diffDays,
      });
      if (!claimed) continue;

      const amtStr = remaining.toFixed(2);
      const title =
        eventType === 'emi_overdue'
          ? 'EMI Overdue Reminder'
          : diffDays === 0
            ? 'EMI Due Today'
            : 'EMI Payment Reminder';
      const message =
        eventType === 'emi_overdue'
          ? `Your EMI #${s.installment_no} of ₹${amtStr} for Loan ${s.application_number} was due on ${dueStr}. Please pay at the earliest.`
          : diffDays === 0
            ? `Your EMI #${s.installment_no} of ₹${amtStr} for Loan ${s.application_number} is due today (${dueStr}).`
            : `Reminder: Your EMI #${s.installment_no} of ₹${amtStr} for Loan ${s.application_number} is due on ${dueStr} (in ${diffDays} day${diffDays > 1 ? 's' : ''}).`;

      await notify({
        memberId: s.member_id,
        eventType,
        title,
        message,
        idempotencyBase: reminderKey,
        deepLink: '/member/loan',
      });
      emiSent += 1;
    }
  }

  // 2. Fixed Deposit Maturity Reminders
  if (!settings || settings.fd_reminders_enabled !== 0) {
    const fdOffsets = parseOffsetList(settings?.fd_days_before, '7,1,0');
    const maxFdDate = addDaysIso(istToday, Math.max(...fdOffsets, 7));

    const fds = await query(
      `SELECT da.id, da.member_id, da.account_number, da.maturity_date, da.maturity_amount, da.balance
         FROM deposit_accounts da
         JOIN members m ON m.id = da.member_id
        WHERE m.deleted_at IS NULL
          AND m.status = 'active'
          AND da.society_id=? AND m.society_id=da.society_id
          AND da.deposit_type = 'fixed'
          AND da.status = 'active'
          AND da.maturity_date IS NOT NULL
          AND da.maturity_date >= ? AND da.maturity_date <= ?`,
      [societyId, istToday, maxFdDate],
    );

    for (const fd of fds) {
      const matStr = String(fd.maturity_date).slice(0, 10);
      const diffDays = Math.round(
        (new Date(`${matStr}T00:00:00Z`).getTime() - new Date(`${istToday}T00:00:00Z`).getTime()) / 86_400_000,
      );
      if (!fdOffsets.includes(diffDays)) continue;

      const eventType = diffDays === 0 ? 'fd_matured' : 'fd_maturity_reminder';
      const reminderKey = `fd:${fd.id}:${matStr}:${diffDays}`;
      const claimed = await claimReminder({
        reminderKey,
        memberId: fd.member_id,
        entityType: 'deposit_account',
        entityId: fd.id,
        eventType,
        dueDate: matStr,
        offset: diffDays,
      });
      if (!claimed) continue;

      const valStr = Number(fd.maturity_amount || fd.balance || 0).toFixed(2);
      await notify({
        memberId: fd.member_id,
        eventType,
        title: diffDays === 0 ? 'Fixed Deposit Matured' : 'Fixed Deposit Maturity Reminder',
        message:
          diffDays === 0
            ? `Your Fixed Deposit ${fd.account_number} (₹${valStr}) has matured today (${matStr}).`
            : `Your Fixed Deposit ${fd.account_number} (₹${valStr}) matures on ${matStr}.`,
        idempotencyBase: reminderKey,
        deepLink: '/member/fd',
      });
      fdSent += 1;
    }
  }

  // 3. Use the same scheduled installment as the member portal.
  if (settings.rd_reminders_enabled !== 0) {
    const rdOffsets = parseOffsetList(settings.rd_days_before, '3,1,0');
    const rds = await query(
      `SELECT da.id, da.member_id, da.account_number, da.installment_amount, da.opened_date,
              da.deposit_type, da.tenure_months, da.maturity_date, da.status,
              dp.installment_frequency, ${installmentCount} AS payment_count
         FROM deposit_accounts da
         JOIN deposit_products dp ON dp.id=da.product_id AND dp.society_id=da.society_id
         JOIN members m ON m.id=da.member_id AND m.society_id=da.society_id
        WHERE m.deleted_at IS NULL AND m.status='active'
          AND da.deposit_type='recurring' AND da.status='active' AND da.society_id=?
          AND da.opened_date<=?`, [societyId, istToday]);

    for (const rd of rds) {
      const nextDue = depositProgress(rd, istToday).next_installment_date;
      if (!nextDue) continue;
      const diffDays = Math.round(
        (new Date(`${nextDue}T00:00:00Z`).getTime() - new Date(`${istToday}T00:00:00Z`).getTime()) / 86_400_000,
      );

      let eventType = null;
      if (diffDays >= 0 && rdOffsets.includes(diffDays)) {
        eventType = 'rd_instalment_reminder';
      } else if (diffDays === -1) {
        eventType = 'rd_instalment_overdue';
      }

      if (eventType) {
        const reminderKey = `rd:${rd.id}:${nextDue}:${diffDays}`;
        const claimed = await claimReminder({
          reminderKey,
          memberId: rd.member_id,
          entityType: 'deposit_account',
          entityId: rd.id,
          eventType,
          dueDate: nextDue,
          offset: diffDays,
        });
        if (claimed) {
          const instAmt = Number(rd.installment_amount || 0).toFixed(2);
          await notify({
            memberId: rd.member_id,
            eventType,
            title: eventType === 'rd_instalment_overdue' ? 'RD Instalment Overdue' : 'RD Instalment Reminder',
            message:
              eventType === 'rd_instalment_overdue'
                ? `Your RD instalment of ₹${instAmt} for ${rd.account_number} was due on ${nextDue}.`
                : `Your RD instalment of ₹${instAmt} for ${rd.account_number} is due on ${nextDue}.`,
            idempotencyBase: reminderKey,
            deepLink: '/member/rd',
          });
          rdSent += 1;
        }
      }
    }
  }

  // Daily deposits are flexible. Only remind on an unpaid working day, never claim arrears.
  const eventType = 'daily_deposit_reminder';
  const disabled = parseJson(settings.disabled_events_json) ?? [];
  if (parseJson(settings.daily_enabled) === true && Array.isArray(disabled) && !disabled.includes(eventType) && isCollectionDay(istToday, settings)
      && await queryOne('SELECT id FROM notification_templates WHERE event_key=? AND is_enabled=1', [eventType])) {
    const unpaid = await query(
      `SELECT da.id, da.member_id, da.account_number FROM deposit_accounts da
         JOIN members m ON m.id=da.member_id AND m.society_id=da.society_id
        WHERE da.society_id=? AND da.deposit_type='daily' AND da.status='active'
          AND m.status='active' AND m.deleted_at IS NULL AND da.opened_date<=?
          AND (da.maturity_date IS NULL OR da.maturity_date>?)
          AND NOT EXISTS (
            SELECT 1 FROM deposit_transactions dt WHERE dt.deposit_account_id=da.id
              AND dt.member_id=da.member_id AND dt.society_id=da.society_id
              AND dt.txn_type IN ('opening','installment','collection','deposit') AND dt.amount>0
              AND dt.is_reversed=0 AND dt.reversal_of IS NULL AND dt.consolidated_into_txn_id IS NULL
              AND COALESCE(dt.collection_date, dt.txn_date)=?)`,
      [societyId, istToday, istToday, istToday]);
    for (const account of unpaid) {
      const reminderKey = `daily:${account.id}:${istToday}`;
      if (!await claimReminder({ reminderKey, memberId: account.member_id, entityType: 'deposit_account',
        entityId: account.id, eventType, dueDate: istToday, offset: 0 })) continue;
      const result = await notify({
        memberId: account.member_id, eventType, title: 'Daily Deposit Reminder',
        message: `No collection has been recorded today for daily deposit ${account.account_number}.`,
        idempotencyBase: reminderKey, deepLink: '/member/rd',
      });
      if (result?.ok) dailySent++;
      else await execute('DELETE FROM scheduled_reminders WHERE reminder_key=?', [reminderKey]);
    }
  }
  return { emiSent, fdSent, rdSent, dailySent };
}

export function startEmiReminderScheduler() {
  if (schedulerTimer) clearInterval(schedulerTimer);
  // Check every 5 minutes; idempotent per (entity, due_date, offset)
  schedulerTimer = setInterval(() => {
    runReminderCycle().catch(() => {});
    runScheduledUcsAssessments().catch(() => {});
  }, 5 * 60 * 1000);
  // Also run once 15 seconds after boot in case server was down at 09:00 IST
  setTimeout(() => {
    runReminderCycle().catch(() => {});
    runScheduledUcsAssessments().catch(() => {});
  }, 15_000);
}
