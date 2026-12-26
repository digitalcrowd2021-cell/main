import { execute, query, queryOne, transaction } from '../db.js';
import { newId, parseJson } from '../lib/util.js';
import { getFcmStatus, pushChannel, sendFcmPush } from './fcm.js';

let workerTimer = null;

const EVENT_METADATA = {
  savings_deposit: { category: 'transaction', channelId: 'transaction_alerts', deepLink: '/member/savings' },
  savings_withdrawal: { category: 'transaction', channelId: 'transaction_alerts', deepLink: '/member/savings' },
  savings_reversed: { category: 'transaction', channelId: 'transaction_alerts', deepLink: '/member/savings' },
  transfer_sent: { category: 'transaction', channelId: 'transaction_alerts', deepLink: '/member/fund-transfer' },
  transfer_received: { category: 'transaction', channelId: 'transaction_alerts', deepLink: '/member/fund-transfer' },
  qr_transfer_sent: { category: 'transaction', channelId: 'transaction_alerts', deepLink: '/member/fund-transfer' },
  transfer_reversed: { category: 'transaction', channelId: 'transaction_alerts', deepLink: '/member/fund-transfer' },
  loan_approved: { category: 'loan', channelId: 'loan_emi_reminders', deepLink: '/member/loan' },
  loan_rejected: { category: 'loan', channelId: 'loan_emi_reminders', deepLink: '/member/loan' },
  loan_disbursed: { category: 'loan', channelId: 'loan_emi_reminders', deepLink: '/member/loan' },
  emi_paid: { category: 'loan', channelId: 'loan_emi_reminders', deepLink: '/member/payment-history' },
  emi_reminder: { category: 'loan', channelId: 'loan_emi_reminders', deepLink: '/member/loan' },
  emi_overdue: { category: 'loan', channelId: 'loan_emi_reminders', deepLink: '/member/loan' },
  loan_fully_repaid: { category: 'loan', channelId: 'loan_emi_reminders', deepLink: '/member/loan' },
  loan_closed: { category: 'loan', channelId: 'loan_emi_reminders', deepLink: '/member/loan' },
  fd_created: { category: 'deposit', channelId: 'deposit_reminders', deepLink: '/member/fd' },
  fd_maturity_reminder: { category: 'deposit', channelId: 'deposit_reminders', deepLink: '/member/fd' },
  fd_matured: { category: 'deposit', channelId: 'deposit_reminders', deepLink: '/member/fd' },
  fd_closed: { category: 'deposit', channelId: 'deposit_reminders', deepLink: '/member/fd' },
  daily_deposit_created: { category: 'deposit', channelId: 'deposit_reminders', deepLink: '/member/rd' },
  daily_deposit_closed: { category: 'deposit', channelId: 'deposit_reminders', deepLink: '/member/rd' },
  daily_deposit_reminder: { category: 'deposit', channelId: 'deposit_reminders', deepLink: '/member/rd' },
  rd_created: { category: 'deposit', channelId: 'deposit_reminders', deepLink: '/member/rd' },
  rd_instalment_reminder: { category: 'deposit', channelId: 'deposit_reminders', deepLink: '/member/rd' },
  rd_instalment_paid: { category: 'deposit', channelId: 'deposit_reminders', deepLink: '/member/rd' },
  rd_instalment_overdue: { category: 'deposit', channelId: 'deposit_reminders', deepLink: '/member/rd' },
  rd_matured: { category: 'deposit', channelId: 'deposit_reminders', deepLink: '/member/rd' },
  membership_approved: { category: 'general', channelId: 'general_announcements', deepLink: '/member/profile' },
  membership_fee_paid: { category: 'transaction', channelId: 'transaction_alerts', deepLink: '/member/profile' },
  share_purchased: { category: 'transaction', channelId: 'transaction_alerts', deepLink: '/member/dashboard' },
  ucs_loan_eligible: { category: 'loan', channelId: 'general_announcements', deepLink: '/member/notifications' },
  announcement: { category: 'general', channelId: 'general_announcements', deepLink: '/member/notifications' },
  advertisement: { category: 'ADVERTISEMENT', channelId: 'general_announcements', deepLink: '/member/dashboard' },
};

/**
 * Returns safe, non-secret provider configuration status for the Admin UI.
 */
export function getNotificationProviderStatus() {
  const emailConfigured = !!(process.env.EMAIL_WEBHOOK_URL && process.env.EMAIL_API_KEY);
  const smsConfigured = !!(process.env.SMS_API_URL && process.env.SMS_API_KEY);
  const waConfigured = !!(process.env.WHATSAPP_API_URL && process.env.WHATSAPP_ACCESS_TOKEN);
  const fcm = getFcmStatus();

  return {
    in_app: { enabled: true, provider: 'internal_db', configured: true },
    push: {
      enabled: fcm.configured,
      provider: 'firebase_fcm',
      configured: fcm.configured,
      project_id: fcm.project_id,
      reason: fcm.reason,
    },
    email: {
      enabled: (process.env.EMAIL_PROVIDER || 'disabled') !== 'disabled',
      provider: process.env.EMAIL_PROVIDER || 'disabled',
      configured: emailConfigured,
      from: process.env.EMAIL_FROM || null,
    },
    sms: {
      enabled: (process.env.SMS_PROVIDER || 'disabled') !== 'disabled',
      provider: process.env.SMS_PROVIDER || 'disabled',
      configured: smsConfigured,
      sender_id: process.env.SMS_SENDER_ID || null,
    },
    whatsapp: {
      enabled: (process.env.WHATSAPP_PROVIDER || 'disabled') !== 'disabled',
      provider: process.env.WHATSAPP_PROVIDER || 'disabled',
      configured: waConfigured,
    },
  };
}

export function sanitizeNotificationContent(text) {
  return String(text || '')
    .replace(/(mpin|pin|password|token|secret)\s*(?:[:=]|\bis\b)\s*\S+/gi, '$1: [REDACTED]')
    .slice(0, 1000);
}

/**
 * Enqueues a notification idempotently. Never throws to callers.
 */
export async function enqueueNotification({
  memberId = null,
  transferId = null,
  channel = 'in_app',
  eventType = 'general',
  category = null,
  channelId = null,
  deepLink = null,
  recipientAddress = null,
  title,
  message,
  idempotencyKey = null,
  maxAttempts = 5,
  inAppId = null,
}, tx = null) {
  try {
    const meta = EVENT_METADATA[eventType] || {
      category: 'general',
      channelId: 'general_announcements',
      deepLink: '/member/notifications',
    };
    const safeTitle = sanitizeNotificationContent(title).slice(0, 190);
    const safeMessage = sanitizeNotificationContent(message);
    const status = channel === 'in_app' ? 'sent' : 'pending';
    const sentAtSql = channel === 'in_app' ? 'NOW(6)' : 'NULL';
    const id = newId();

    const write = tx ? tx.execute : execute;
    await write(
      `INSERT INTO transaction_notifications (
         id, member_id, transfer_id, channel, event_type, category, channel_id, deep_link,
         recipient_address, idempotency_key, title, message, status, max_attempts, in_app_id, sent_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ${sentAtSql})
       ON DUPLICATE KEY UPDATE id = id`,
      [
        id,
        memberId,
        transferId,
        channel,
        eventType || null,
        category || meta.category,
        channelId || meta.channelId,
        deepLink || meta.deepLink,
        recipientAddress,
        idempotencyKey,
        safeTitle,
        safeMessage,
        status,
        maxAttempts,
        inAppId,
      ],
    );
    if (tx && channel === 'in_app' && idempotencyKey) {
      const saved = await tx.queryOne(
        "SELECT id FROM transaction_notifications WHERE idempotency_key = ? AND member_id = ? AND channel = 'in_app'",
        [idempotencyKey, memberId],
      );
      if (!saved) throw new Error("Notification key conflict");
      return { ok: true, id: saved.id, duplicate: saved.id !== id };
    }
    return { ok: true, id };
  } catch (err) {
    if (tx) throw err;
    console.error('[notifications] enqueue error:', err.message);
    return { ok: false, error: err.message };
  }
}

async function sendViaWebhook(url, token, payload) {
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Provider HTTP ${res.status}: ${text.slice(0, 150)}`);
  }
  const data = await res.json().catch(() => ({}));
  return {
    providerRef: data.messageId || data.id || data.sid || `ext_${Date.now()}`,
    delivered: !!data.delivered,
  };
}

// A device can outlive its login. Check again when a queued retry is actually sent.
const liveSession = `EXISTS (
  SELECT 1 FROM refresh_tokens rt WHERE rt.subject_type = 'member'
    AND rt.subject_id = d.member_id AND rt.family_id = d.session_family_id
    AND rt.revoked_at IS NULL AND rt.expires_at > NOW(6)
)`;

async function dispatchExternalRow(row, customSenders = null) {
  if (row.channel !== 'push' && typeof customSenders?.[row.channel] === 'function') {
    return await customSenders[row.channel](row);
  }

  if (row.channel === 'push') {
    // Legacy pending rows used the raw token. New rows reference a device ID.
    const device = await queryOne(
      `SELECT d.fcm_token FROM member_device_tokens d
         JOIN members m ON m.id = d.member_id AND m.deleted_at IS NULL AND m.status = 'active'
         LEFT JOIN notification_settings ns ON ns.society_id = m.society_id
         LEFT JOIN notification_templates nt ON nt.event_key = ?
        WHERE d.member_id = ? AND d.is_active = 1 AND ${liveSession}
          AND COALESCE(ns.push_enabled, 1) = 1 AND COALESCE(nt.is_enabled, 1) = 1
          AND NOT JSON_CONTAINS(COALESCE(ns.disabled_events_json, '[]'), JSON_QUOTE(?))
          AND ${row.in_app_id ? 'd.id' : 'd.fcm_token'} = ? LIMIT 1`,
      [row.event_type || 'general', row.member_id, row.event_type || 'general', row.recipient_address],
    );
    if (!device) throw Object.assign(new Error('Push no longer eligible'), { permanent: true, code: 'push/ineligible' });
    if (customSenders?.push) return customSenders.push(row);
    return sendFcmPush({
      token: device.fcm_token, channelId: row.channel_id || 'transaction_alerts',
      deepLink: row.deep_link || '/member/notifications', eventType: row.event_type || 'general',
      notificationId: row.in_app_id || '',
      ...(row.event_type === 'advertisement'
        ? {
            title: row.title,
            body: row.message,
            advertisementId: row.transfer_id || '',
          }
        : {}),
    });
  }

  if (row.channel === 'email') {
    const provider = process.env.EMAIL_PROVIDER || 'disabled';
    if (provider === 'disabled' || !process.env.EMAIL_WEBHOOK_URL) {
      throw new Error('Email provider is not configured (set EMAIL_PROVIDER and EMAIL_WEBHOOK_URL)');
    }
    if (!row.recipient_address) throw new Error('Member email address is missing');
    return await sendViaWebhook(process.env.EMAIL_WEBHOOK_URL, process.env.EMAIL_API_KEY, {
      from: process.env.EMAIL_FROM || 'noreply@unitycredit.in',
      to: row.recipient_address,
      subject: row.title,
      text: row.message,
      event_type: row.event_type,
    });
  }

  if (row.channel === 'sms') {
    const provider = process.env.SMS_PROVIDER || 'disabled';
    if (provider === 'disabled' || !process.env.SMS_API_URL) {
      throw new Error('SMS provider is not configured (set SMS_PROVIDER and SMS_API_URL)');
    }
    if (!row.recipient_address) throw new Error('Member mobile number is missing');
    return await sendViaWebhook(process.env.SMS_API_URL, process.env.SMS_API_KEY, {
      sender_id: process.env.SMS_SENDER_ID || 'UNITYC',
      to: row.recipient_address,
      message: `${row.title}: ${row.message}`,
      event_type: row.event_type,
    });
  }

  if (row.channel === 'whatsapp') {
    const provider = process.env.WHATSAPP_PROVIDER || 'disabled';
    if (provider === 'disabled' || !process.env.WHATSAPP_API_URL) {
      throw new Error('WhatsApp provider is not configured (set WHATSAPP_PROVIDER and WHATSAPP_API_URL)');
    }
    if (!row.recipient_address) throw new Error('Member mobile number is missing');
    return await sendViaWebhook(process.env.WHATSAPP_API_URL, process.env.WHATSAPP_ACCESS_TOKEN, {
      to: row.recipient_address,
      phone_number_id: process.env.WHATSAPP_PHONE_NUMBER_ID || null,
      title: row.title,
      body: row.message,
    });
  }

  throw new Error(`Unsupported channel: ${row.channel}`);
}

/**
 * Processes pending external notifications with exponential backoff retries.
 */
export async function processNotificationQueue({ limit = 25, customSenders = null, inAppId = null, societyId = null } = {}) {
  const pending = await query(
    `SELECT * FROM transaction_notifications
      WHERE channel != 'in_app'
        ${inAppId ? 'AND in_app_id = ?' : ''}
        ${societyId ? 'AND member_id IN (SELECT id FROM members WHERE society_id=?)' : ''}
        AND status = 'pending'
        AND attempt_count < max_attempts
        AND (next_retry_at IS NULL OR next_retry_at <= NOW(6))
      ORDER BY created_at ASC
      LIMIT ?`,
    [...(inAppId ? [inAppId] : []), ...(societyId ? [societyId] : []), limit],
  );

  let sent = 0;
  let failed = 0;
  let retried = 0;

  for (const row of pending) {
    // Concurrent event callbacks and the periodic worker can select the same row.
    // Lease it before sending so a crashed worker can be retried later.
    const claim = await execute(
      `UPDATE transaction_notifications SET next_retry_at = DATE_ADD(NOW(6), INTERVAL 5 MINUTE)
        WHERE id = ? AND status = 'pending' AND attempt_count = ?
          AND (next_retry_at IS NULL OR next_retry_at <= NOW(6))`,
      [row.id, row.attempt_count],
    );
    if (!claim.affectedRows) continue;
    const nextAttempt = Number(row.attempt_count || 0) + 1;
    try {
      const result = await dispatchExternalRow(row, customSenders);
      const finalStatus = result?.delivered ? 'delivered' : 'sent';
      const providerName =
        row.channel === 'push'
          ? 'firebase_fcm'
          : process.env[`${row.channel.toUpperCase()}_PROVIDER`] || 'custom';
      await execute(
        `UPDATE transaction_notifications
            SET status = ?,
                provider_name = ?,
                provider_ref = ?,
                attempt_count = ?,
                error_message = NULL,
                next_retry_at = NULL,
                sent_at = NOW(6),
                delivered_at = ${result?.delivered ? 'NOW(6)' : 'NULL'}
          WHERE id = ?`,
        [finalStatus, providerName, result?.providerRef || null, nextAttempt, row.id],
      );
      sent += 1;
    } catch (err) {
      const errorMessage = row.channel === 'push'
        ? (err.code || (err.permanent ? 'Device inactive' : getFcmStatus().reason || 'FCM request failed'))
        : String(err.message).slice(0, 500);
      if (row.channel === 'push') console.warn('[push] delivery attempt failed', row.id, errorMessage);
      const exhausted = err.permanent || nextAttempt >= Number(row.max_attempts || 5);
      const backoffSeconds = Math.min(3600, 30 * Math.pow(2, nextAttempt - 1));
      await execute(
        `UPDATE transaction_notifications
            SET status = ?,
                attempt_count = ?,
                error_message = ?,
                next_retry_at = ${exhausted ? 'NULL' : 'DATE_ADD(NOW(6), INTERVAL ? SECOND)'}
          WHERE id = ?`,
        exhausted
          ? ['failed', nextAttempt, errorMessage, row.id]
          : ['pending', nextAttempt, errorMessage, backoffSeconds, row.id],
      );
      if (exhausted) failed += 1;
      else retried += 1;
    }
  }

  return { processed: pending.length, sent, retried, failed };
}

/**
 * Queues in-app + FCM push (for all active member devices) + configured external channels.
 * Never throws; notification failures never block or reverse financial transactions.
 */
export async function dispatchMemberEventNotification({
  memberId,
  transferId = null,
  eventType,
  title,
  message,
  idempotencyBase,
  deepLink = null,
  category = null,
  channelId = null,
}) {
  try {
    if (!memberId) return;
    const member = await queryOne(
      'SELECT society_id, email, mobile FROM members WHERE id = ? AND deleted_at IS NULL LIMIT 1', [memberId],
    );
    if (!member) return { ok: false, reason: 'Member not found' };
    const [settings, tpl] = await Promise.all([
      queryOne('SELECT push_enabled, disabled_events_json FROM notification_settings WHERE society_id = ?', [member.society_id]),
      queryOne('SELECT is_enabled, category, channel_id FROM notification_templates WHERE event_key = ?', [eventType]),
    ]);

    const disabledEvents = parseJson(settings?.disabled_events_json) ?? [];
    if (tpl && tpl.is_enabled === 0) return;
    if (Array.isArray(disabledEvents) && disabledEvents.includes(eventType)) return;

    const meta = EVENT_METADATA[eventType] || {
      category: 'general',
      channelId: 'general_announcements',
      deepLink: '/member/notifications',
    };
    const resolvedCategory = category || tpl?.category || meta.category;
    const resolvedChannelId = pushChannel(eventType, channelId || tpl?.channel_id || meta.channelId);
    const resolvedDeepLink = deepLink || meta.deepLink;

    const providers = getNotificationProviderStatus();

    // The financial operation has committed. Store the bell item and all device
    // deliveries atomically, then send only once this separate transaction commits.
    const event = { memberId, transferId, eventType, category: resolvedCategory,
      channelId: resolvedChannelId, deepLink: resolvedDeepLink, title, message };
    const outcome = await transaction(async (tx) => {
      const item = await enqueueNotification({
        ...event, channel: 'in_app', idempotencyKey: idempotencyBase ? `${idempotencyBase}:in_app` : null,
      }, tx);
      if (item.duplicate) return { id: item.id, queued: 0, reason: 'duplicate' };
      if (settings?.push_enabled === 0) return { id: item.id, queued: 0, reason: 'push_disabled' };
      const devices = await tx.query(
        `SELECT d.id FROM member_device_tokens d WHERE d.member_id = ? AND d.platform = 'android'
         AND d.is_active = 1 AND ${liveSession}`, [memberId],
      );
      for (const dev of devices) {
        await enqueueNotification({
          ...event, channel: 'push', inAppId: item.id, recipientAddress: dev.id,
          idempotencyKey: `push:${item.id}:${dev.id}`,
        }, tx);
      }
      return { id: item.id, queued: devices.length,
        reason: !devices.length ? 'no_registered_device' : providers.push.reason };
    });
    if (outcome.reason === 'duplicate') return { ok: true, ...outcome };
    const push = outcome.queued ? processNotificationQueue({ inAppId: outcome.id, limit: outcome.queued }) : null;
    const tasks = [];
    if (providers.email.enabled && member?.email) {
      tasks.push(
        enqueueNotification({
          memberId,
          transferId,
          channel: 'email',
          eventType,
          category: resolvedCategory,
          channelId: resolvedChannelId,
          deepLink: resolvedDeepLink,
          recipientAddress: member.email,
          title,
          message,
          idempotencyKey: idempotencyBase ? `${idempotencyBase}:email` : null,
        }),
      );
    }

    if (providers.sms.enabled && member?.mobile) {
      tasks.push(
        enqueueNotification({
          memberId,
          transferId,
          channel: 'sms',
          eventType,
          category: resolvedCategory,
          channelId: resolvedChannelId,
          deepLink: resolvedDeepLink,
          recipientAddress: member.mobile,
          title,
          message,
          idempotencyKey: idempotencyBase ? `${idempotencyBase}:sms` : null,
        }),
      );
    }

    if (providers.whatsapp.enabled && member?.mobile) {
      tasks.push(
        enqueueNotification({
          memberId,
          transferId,
          channel: 'whatsapp',
          eventType,
          category: resolvedCategory,
          channelId: resolvedChannelId,
          deepLink: resolvedDeepLink,
          recipientAddress: member.mobile,
          title,
          message,
          idempotencyKey: idempotencyBase ? `${idempotencyBase}:whatsapp` : null,
        }),
      );
    }

    const [delivery] = await Promise.all([push, ...tasks]);
    if (tasks.length) void processNotificationQueue({ limit: 15 }).catch(() => {});
    return { ok: true, ...outcome, delivery };
  } catch (err) {
    console.error('[notifications] dispatch error:', err.code || err.message);
    return { ok: false, reason: 'notification_dispatch_failed' };
  }
}

export function startNotificationWorker() {
  if (workerTimer) clearInterval(workerTimer);
  workerTimer = setInterval(() => {
    processNotificationQueue({ limit: 25 }).catch((err) =>
      console.error('[notifications] worker error:', err.message),
    );
  }, 30_000);
}
