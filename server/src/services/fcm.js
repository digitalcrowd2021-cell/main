import fs from 'node:fs';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';
import { execute } from '../db.js';

const expectedProject = 'unity-13156';
let app;
let initError = null;
let projectId = null;

function initFirebaseAdmin() {
  if (app) return true;
  try {
    const existing = getApps().find((candidate) => candidate.name === '[DEFAULT]');
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
    const path = process.env.FIREBASE_SERVICE_ACCOUNT_PATH || process.env.GOOGLE_APPLICATION_CREDENTIALS;
    let serviceAccount;
    if (!existing) {
      if (!raw && !path) {
        initError = 'Firebase Admin service account is not configured';
        return false;
      }
      const json = raw ? (raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8'))
        : fs.readFileSync(path, 'utf8');
      serviceAccount = JSON.parse(json);
    }
    projectId = existing ? existing.options.projectId : serviceAccount.project_id;
    if (projectId !== expectedProject) {
      initError = 'Firebase Admin project does not match the Android Firebase project';
      return false;
    }
    app = existing || initializeApp({ projectId, credential: cert(serviceAccount) });
    initError = null;
    return true;
  } catch {
    initError = 'Firebase Admin credential is unreadable or invalid';
    return false;
  }
}

export function pushChannel(eventType, fallback) {
  if (/^(qr_)?transfer_/.test(eventType)) return 'fund_transfers';
  if (eventType === 'emi_reminder' || eventType === 'emi_overdue') return 'emi_reminders';
  if (eventType === 'emi_paid' || eventType.startsWith('loan_')) return 'loan_payments';
  if (/^(fd_|rd_|daily_deposit_)/.test(eventType)) return 'deposit_reminders';
  if (eventType === 'announcement' || eventType === 'advertisement') return 'general_announcements';
  return fallback || 'transaction_alerts';
}

// Android may display this before authentication. Keep amounts, names, references
// and all free-form text exclusively in the authenticated notification centre.
export function buildFcmMessage({
  token,
  channelId,
  deepLink,
  eventType,
  notificationId,
  title,
  body,
  advertisementId,
}) {
  const channel = pushChannel(eventType, channelId);
  const urgent = ['transaction_alerts', 'fund_transfers', 'loan_payments'].includes(channel)
    || eventType === 'rd_instalment_paid';
  const previews = {
    transaction_alerts: 'You have a new account update.',
    fund_transfers: 'You have a new transfer update.',
    loan_payments: 'You have a new loan update.',
    emi_reminders: 'You have a payment reminder.',
    deposit_reminders: 'You have a deposit update.',
    general_announcements: 'You have a new society announcement.',
  };
  const isAd = eventType === 'advertisement';
  const resolvedTitle = isAd
    ? (String(title || '').trim().slice(0, 120) || 'New Offer from Unity Society')
    : 'Unity Credit';
  const resolvedBody = isAd
    ? (String(body || '').trim().slice(0, 220) || 'Explore our latest offers and services. Tap to view.')
    : (previews[channel] || 'You have a new notification.');

  return {
    token,
    notification: { title: resolvedTitle, body: resolvedBody },
    android: {
      priority: urgent ? 'high' : 'normal',
      ttl: 24 * 60 * 60 * 1000,
      notification: {
        channelId: channel, sound: 'default', defaultVibrateTimings: true, visibility: isAd ? 'public' : 'private',
        icon: 'ic_stat_unity', color: '#1D4ED8', priority: urgent ? 'high' : 'default',
        ...(notificationId ? { tag: 'unity-' + notificationId } : {}),
      },
    },
    data: {
      notification_id: String(notificationId || ''), event_type: String(eventType),
      channel_id: channel, deep_link: String(deepLink || '/member/notifications'),
      ...(advertisementId ? { advertisement_id: String(advertisementId) } : {}),
    },
  };
}

export function getFcmStatus() {
  const configured = initFirebaseAdmin();
  return {
    configured,
    project_id: projectId,
    ...(initError ? { reason: initError } : {}),
  };
}

export async function sendFcmPush({
  token,
  channelId = 'transaction_alerts',
  deepLink = '/member/notifications',
  eventType = 'general',
  notificationId = '',
  title = '',
  body = '',
  advertisementId = '',
}) {
  if (!initFirebaseAdmin()) {
    throw new Error(initError || 'Firebase Admin SDK is not configured');
  }

  try {
    const messageId = await getMessaging(app).send(
      buildFcmMessage({ token, channelId, deepLink, eventType, notificationId, title, body, advertisementId }),
    );
    // FCM acceptance does not confirm receipt by the device.
    return { providerRef: messageId, delivered: false };
  } catch (err) {
    const code = err?.code || '';
    if (
      code === 'messaging/registration-token-not-registered' ||
      code === 'messaging/invalid-registration-token'
    ) {
      err.permanent = true;
      // Automatically deactivate invalid/expired device tokens
      await execute(
        `UPDATE member_device_tokens SET is_active = 0, disabled_at = NOW(6) WHERE fcm_token = ?`,
        [token],
      ).catch(() => {});
    }
    throw err;
  }
}
