import { execute, query, queryOne } from '../db.js';
import { newId } from '../lib/util.js';

let workerTimer = null;

/**
 * Returns safe, non-secret provider configuration status for the Admin UI.
 * Never exposes API keys, SMTP passwords, or tokens.
 */
export function getNotificationProviderStatus() {
  const emailConfigured = !!(process.env.EMAIL_WEBHOOK_URL && process.env.EMAIL_API_KEY);
  const smsConfigured = !!(process.env.SMS_API_URL && process.env.SMS_API_KEY);
  const waConfigured = !!(process.env.WHATSAPP_API_URL && process.env.WHATSAPP_ACCESS_TOKEN);

  return {
    in_app: { enabled: true, provider: 'internal_db', configured: true },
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
  recipientAddress = null,
  title,
  message,
  idempotencyKey = null,
  maxAttempts = 5,
}) {
  try {
    const safeTitle = sanitizeNotificationContent(title).slice(0, 190);
    const safeMessage = sanitizeNotificationContent(message);
    const status = channel === 'in_app' ? 'sent' : 'pending';
    const sentAtSql = channel === 'in_app' ? 'NOW(6)' : 'NULL';
    const id = newId();

    await execute(
      `INSERT IGNORE INTO transaction_notifications (
         id, member_id, transfer_id, channel, event_type, recipient_address,
         idempotency_key, title, message, status, max_attempts, sent_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ${sentAtSql})`,
      [
        id,
        memberId,
        transferId,
        channel,
        eventType || null,
        recipientAddress,
        idempotencyKey,
        safeTitle,
        safeMessage,
        status,
        maxAttempts,
      ],
    );
    return { ok: true, id };
  } catch (err) {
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

async function dispatchExternalRow(row, customSenders = null) {
  if (customSenders && typeof customSenders[row.channel] === 'function') {
    return await customSenders[row.channel](row);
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
export async function processNotificationQueue({ limit = 25, customSenders = null } = {}) {
  const pending = await query(
    `SELECT * FROM transaction_notifications
      WHERE channel != 'in_app'
        AND status = 'pending'
        AND attempt_count < max_attempts
        AND (next_retry_at IS NULL OR next_retry_at <= NOW(6))
      ORDER BY created_at ASC
      LIMIT ?`,
    [limit],
  );

  let sent = 0;
  let failed = 0;
  let retried = 0;

  for (const row of pending) {
    const nextAttempt = Number(row.attempt_count || 0) + 1;
    try {
      const result = await dispatchExternalRow(row, customSenders);
      const finalStatus = result?.delivered ? 'delivered' : 'sent';
      await execute(
        `UPDATE transaction_notifications
            SET status = ?,
                provider_name = ?,
                provider_ref = ?,
                attempt_count = ?,
                error_message = NULL,
                sent_at = NOW(6),
                delivered_at = ${result?.delivered ? 'NOW(6)' : 'NULL'}
          WHERE id = ?`,
        [
          finalStatus,
          process.env[`${row.channel.toUpperCase()}_PROVIDER`] || 'custom',
          result?.providerRef || null,
          nextAttempt,
          row.id,
        ],
      );
      sent += 1;
    } catch (err) {
      const exhausted = nextAttempt >= Number(row.max_attempts || 5);
      const backoffSeconds = Math.min(3600, 30 * Math.pow(2, nextAttempt - 1));
      await execute(
        `UPDATE transaction_notifications
            SET status = ?,
                attempt_count = ?,
                error_message = ?,
                next_retry_at = ${exhausted ? 'NULL' : 'DATE_ADD(NOW(6), INTERVAL ? SECOND)'}
          WHERE id = ?`,
        exhausted
          ? ['failed', nextAttempt, String(err.message).slice(0, 500), row.id]
          : ['pending', nextAttempt, String(err.message).slice(0, 500), backoffSeconds, row.id],
      );
      if (exhausted) failed += 1;
      else retried += 1;
    }
  }

  return { processed: pending.length, sent, retried, failed };
}

/**
 * Queues in-app + configured external channels (email, sms, optional whatsapp) for a member event.
 */
export async function dispatchMemberEventNotification({
  memberId,
  transferId = null,
  eventType,
  title,
  message,
  idempotencyBase,
}) {
  try {
    const member = await queryOne(`SELECT email, mobile FROM members WHERE id = ? LIMIT 1`, [memberId]);
    const providers = getNotificationProviderStatus();

    const tasks = [
      enqueueNotification({
        memberId,
        transferId,
        channel: 'in_app',
        eventType,
        title,
        message,
        idempotencyKey: idempotencyBase ? `${idempotencyBase}:in_app` : null,
      }),
    ];

    if (providers.email.enabled && member?.email) {
      tasks.push(
        enqueueNotification({
          memberId,
          transferId,
          channel: 'email',
          eventType,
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
          recipientAddress: member.mobile,
          title,
          message,
          idempotencyKey: idempotencyBase ? `${idempotencyBase}:whatsapp` : null,
        }),
      );
    }

    await Promise.all(tasks);
    setImmediate(() => {
      processNotificationQueue({ limit: 10 }).catch(() => {});
    });
  } catch (err) {
    console.error('[notifications] dispatch error:', err.message);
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
