import fs from 'node:fs';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';
import { execute } from '../db.js';

let initialized = false;
let initError = null;
let projectId = null;

function initFirebaseAdmin() {
  if (initialized) return !initError;
  initialized = true;

  try {
    const existingApps = getApps();
    if (existingApps.length > 0) {
      projectId = existingApps[0]?.options?.projectId ?? null;
      return true;
    }

    let serviceAccount = null;
    if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
      const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON.trim();
      const decoded = raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
      serviceAccount = JSON.parse(decoded);
    } else if (process.env.FIREBASE_SERVICE_ACCOUNT_PATH && fs.existsSync(process.env.FIREBASE_SERVICE_ACCOUNT_PATH)) {
      serviceAccount = JSON.parse(fs.readFileSync(process.env.FIREBASE_SERVICE_ACCOUNT_PATH, 'utf8'));
    }

    if (!serviceAccount) {
      initError = 'FIREBASE_SERVICE_ACCOUNT_JSON or FIREBASE_SERVICE_ACCOUNT_PATH is not configured';
      return false;
    }

    projectId = serviceAccount.project_id ?? null;
    initializeApp({
      credential: cert(serviceAccount),
    });
    return true;
  } catch (err) {
    initError = err.message;
    console.error('[fcm] Firebase Admin init error:', err.message);
    return false;
  }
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
  title,
  body,
  channelId = 'transaction_alerts',
  deepLink = '/member/notifications',
  eventType = 'general',
  notificationId = '',
}) {
  if (!initFirebaseAdmin()) {
    throw new Error(initError || 'Firebase Admin SDK is not configured');
  }

  try {
    const messageId = await getMessaging().send({
      token,
      notification: {
        title: String(title).slice(0, 180),
        body: String(body).slice(0, 500),
      },
      android: {
        priority: 'high',
        notification: {
          channelId: channelId || 'transaction_alerts',
          sound: 'default',
        },
      },
      data: {
        deep_link: String(deepLink || '/member/notifications'),
        event_type: String(eventType || 'general'),
        notification_id: String(notificationId || ''),
        channel_id: String(channelId || 'transaction_alerts'),
      },
    });
    // FCM acceptance does not confirm receipt by the device.
    return { providerRef: messageId, delivered: false };
  } catch (err) {
    const code = err?.code || '';
    if (
      code === 'messaging/registration-token-not-registered' ||
      code === 'messaging/invalid-registration-token'
    ) {
      // Automatically deactivate invalid/expired device tokens
      await execute(
        `UPDATE member_device_tokens SET is_active = 0, disabled_at = NOW(6) WHERE fcm_token = ?`,
        [token],
      ).catch(() => {});
    }
    throw err;
  }
}
