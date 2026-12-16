import { Capacitor } from "@capacitor/core";
import { PushNotifications, type PermissionStatus } from "@capacitor/push-notifications";
import { toast } from "sonner";
import { apiRequest } from "./api";
import { getMemberToken } from "./member-api";

const FCM_TOKEN_KEY = "cs.member.fcm_token";
let listenersBound = false;

export const isNativeAndroid = () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";

export function getStoredFcmToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(FCM_TOKEN_KEY);
  } catch {
    return null;
  }
}

function setStoredFcmToken(token: string | null) {
  if (typeof window === "undefined") return;
  try {
    if (token) window.localStorage.setItem(FCM_TOKEN_KEY, token);
    else window.localStorage.removeItem(FCM_TOKEN_KEY);
  } catch {
    /* ignore */
  }
}

export async function ensureAndroidNotificationChannels() {
  if (!isNativeAndroid()) return;
  const channels = [
    { id: "transaction_alerts", name: "Transaction Alerts", description: "Deposits, withdrawals, transfers & receipts", importance: 4 as const },
    { id: "loan_emi_reminders", name: "Loan and EMI Reminders", description: "EMI due dates, overdue alerts & loan updates", importance: 4 as const },
    { id: "deposit_reminders", name: "Deposit Reminders", description: "FD maturity & RD instalment reminders", importance: 3 as const },
    { id: "general_announcements", name: "General Announcements", description: "Important notices from Unity Credit", importance: 3 as const },
  ];
  for (const ch of channels) {
    try {
      await PushNotifications.createChannel({
        id: ch.id,
        name: ch.name,
        description: ch.description,
        importance: ch.importance,
        visibility: 1,
        vibration: true,
      });
    } catch {
      /* channel creation best-effort */
    }
  }
}

export async function checkPushPermission(): Promise<PermissionStatus["receive"]> {
  if (!Capacitor.isNativePlatform()) {
    if (typeof Notification !== "undefined") {
      return Notification.permission === "granted" ? "granted" : Notification.permission === "denied" ? "denied" : "prompt";
    }
    return "denied";
  }
  const status = await PushNotifications.checkPermissions();
  return status.receive;
}

export async function requestPushPermissionAndRegister(): Promise<PermissionStatus["receive"]> {
  if (!Capacitor.isNativePlatform()) {
    if (typeof Notification !== "undefined") {
      const res = await Notification.requestPermission();
      return res === "granted" ? "granted" : "denied";
    }
    return "denied";
  }

  await ensureAndroidNotificationChannels();
  const res = await PushNotifications.requestPermissions();
  if (res.receive === "granted") {
    await PushNotifications.register();
  }
  return res.receive;
}

export async function initPushListeners(onNavigate: (path: string) => void, onRefreshNotifications: () => void) {
  if (!Capacitor.isNativePlatform() || listenersBound) return;
  listenersBound = true;

  await ensureAndroidNotificationChannels();

  await PushNotifications.addListener("registration", async (token) => {
    setStoredFcmToken(token.value);
    const memberToken = getMemberToken();
    if (!memberToken) return;
    try {
      await apiRequest("/member/devices/register", {
        method: "POST",
        token: memberToken,
        body: {
          fcm_token: token.value,
          platform: Capacitor.getPlatform() === "ios" ? "ios" : "android",
          device_name: typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 100) : "Android Device",
        },
      });
    } catch {
      /* retry on next login/session */
    }
  });

  await PushNotifications.addListener("registrationError", (err) => {
    console.warn("[push] registration error:", err);
  });

  await PushNotifications.addListener("pushNotificationReceived", (notification) => {
    toast.info(notification.title || "Unity Credit Alert", {
      description: notification.body || "",
    });
    onRefreshNotifications();
  });

  await PushNotifications.addListener("pushNotificationActionPerformed", (action) => {
    const deepLink = action.notification?.data?.deep_link;
    onRefreshNotifications();
    if (typeof deepLink === "string" && deepLink.startsWith("/member")) {
      onNavigate(deepLink);
    } else {
      onNavigate("/member/notifications");
    }
  });

  const perm = await PushNotifications.checkPermissions();
  if (perm.receive === "granted") {
    await PushNotifications.register();
  }
}

export async function unregisterDevicePushToken() {
  const fcmToken = getStoredFcmToken();
  const memberToken = getMemberToken();
  setStoredFcmToken(null);
  if (!memberToken) return;
  try {
    await apiRequest("/member/devices/unregister", {
      method: "POST",
      token: memberToken,
      body: fcmToken ? { fcm_token: fcmToken } : {},
    });
  } catch {
    /* best effort on logout */
  }
}
