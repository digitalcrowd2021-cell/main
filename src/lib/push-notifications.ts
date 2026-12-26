import { Capacitor, registerPlugin } from "@capacitor/core";
import { PushNotifications, type PermissionStatus } from "@capacitor/push-notifications";
import { toast } from "sonner";
import { apiRequest } from "./api";
import { getMemberToken } from "./member-api";

interface UnityPushGuardPlugin {
  isFirebaseReady(): Promise<{ ready: boolean; reason?: string }>;
  openNotificationSettings(): Promise<void>;
  dismissRead(options: { id?: string; all?: boolean }): Promise<void>;
}

const UnityPushGuard = registerPlugin<UnityPushGuardPlugin>("UnityPushGuard");

const FCM_TOKEN_KEY = "cs.member.fcm_token";
let listeners: Promise<void> | undefined;
let memberId = "";
let navigate: (path: string) => void;
let refresh: () => void;
let pendingTap: string | undefined;
let opening = false;
let saved: { member: string; token: string; session: string | null } | undefined;
let registration = Promise.resolve();
let signingOut = false;
let registerInFlight = false;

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

export async function dismissReadPush(id?: string) {
  if (!isNativeAndroid()) return;
  await UnityPushGuard.dismissRead(id ? { id } : { all: true }).catch(() => {});
}

export async function checkPushPermission(): Promise<PermissionStatus["receive"]> {
  if (!Capacitor.isNativePlatform()) {
    if (typeof Notification !== "undefined") {
      return Notification.permission === "granted"
        ? "granted"
        : Notification.permission === "denied"
          ? "denied"
          : "prompt";
    }
    return "denied";
  }
  const status = await PushNotifications.checkPermissions();
  return status.receive;
}

export async function safeRegisterPush(): Promise<boolean> {
  if (!Capacitor.isNativePlatform() || registerInFlight) return false;
  registerInFlight = true;
  try {
    if (isNativeAndroid()) {
      const check = await UnityPushGuard.isFirebaseReady().catch(() => ({
        ready: false,
        reason: "Native guard unavailable",
      }));
      if (!check.ready) {
        console.warn(
          "[push] Firebase is not ready on Android; skipping PushNotifications.register():",
          check.reason,
        );
        return false;
      }
    }
    await PushNotifications.register();
    return true;
  } catch (err) {
    console.warn("[push] PushNotifications.register() failed safely:", err);
    return false;
  } finally {
    registerInFlight = false;
  }
}

export async function openAndroidNotificationSettings(): Promise<void> {
  if (isNativeAndroid()) {
    try {
      await UnityPushGuard.openNotificationSettings();
      return;
    } catch {
      /* fallback below */
    }
  }
  toast.info("Open Android Settings → Apps → Unity Credit → Notifications → Allow notifications");
}

export async function requestPushPermissionAndRegister(): Promise<PermissionStatus["receive"]> {
  if (!Capacitor.isNativePlatform()) {
    if (typeof Notification !== "undefined") {
      const res = await Notification.requestPermission();
      return res === "granted" ? "granted" : "denied";
    }
    return "denied";
  }

  const res = await PushNotifications.requestPermissions();
  if (res.receive === "granted") {
    await safeRegisterPush();
  }
  return res.receive;
}

function saveRegistration(token: string) {
  const member = memberId;
  const session = localStorage.getItem("cs.member.sessionId");
  registration = registration
    .then(async () => {
      const access = getMemberToken();
      if (
        !access ||
        !member ||
        signingOut ||
        member !== memberId ||
        session !== localStorage.getItem("cs.member.sessionId")
      )
        return;
      if (saved?.token === token && saved.member === member && saved.session === session) return;
      await apiRequest("/member/devices/register", {
        method: "POST",
        token: access,
        body: {
          fcm_token: token,
          platform: Capacitor.getPlatform(),
          device_name: navigator.userAgent.slice(0, 100),
        },
      });
      saved = { member, session, token };
      setStoredFcmToken(token);
    })
    .catch(() => {
      saved = undefined;
      console.warn("[push] Device registration failed. Will retry on resume.");
    });
  return registration;
}

const destinations = new Set([
  "/member/dashboard",
  "/member/notifications",
  "/member/savings",
  "/member/fund-transfer",
  "/member/loan",
  "/member/payment-history",
  "/member/fd",
  "/member/rd",
  "/member/profile",
]);

const AD_DEEP_LINK_RE = /^\/member\/dashboard\?ad=[0-9a-f-]{36}$/i;

export function notificationDestination(link?: string | null) {
  if (!link) return "/member/notifications";
  if (destinations.has(link) || AD_DEEP_LINK_RE.test(link)) return link;
  return "/member/notifications";
}

export function parseNotificationRoute(link?: string | null): {
  to: string;
  search?: Record<string, string>;
} {
  const dest = notificationDestination(link);
  const qIdx = dest.indexOf("?");
  if (qIdx === -1) return { to: dest };
  const to = dest.slice(0, qIdx);
  const params = new URLSearchParams(dest.slice(qIdx + 1));
  const search: Record<string, string> = {};
  params.forEach((v, k) => {
    search[k] = v;
  });
  return { to, search };
}

async function openPendingTap() {
  if (!pendingTap || !getMemberToken() || signingOut || opening) return;
  const id = pendingTap;
  const member = memberId;
  pendingTap = undefined;
  opening = true;
  try {
    // The server checks ownership and returns the canonical destination. Never navigate from intent text.
    const item = await apiRequest<{ deep_link?: string }>(`/member/notifications/${id}/read`, {
      method: "POST",
      token: getMemberToken(),
      body: {},
    });
    if (!getMemberToken() || member !== memberId || signingOut) return;
    void dismissReadPush(id);
    refresh();
    navigate(notificationDestination(item.deep_link));
  } catch {
    if (!getMemberToken() && !signingOut && member === memberId) pendingTap ??= id;
    else if (getMemberToken() && member === memberId && !signingOut) navigate("/member/notifications");
  } finally {
    opening = false;
    if (pendingTap && pendingTap !== id) void openPendingTap();
  }
}

async function resumePush() {
  if (!getMemberToken() || signingOut) return;
  refresh();
  void openPendingTap();
  if ((await checkPushPermission()) === "granted") await safeRegisterPush();
}

async function bindListeners() {
  await PushNotifications.addListener("registration", (token) => void saveRegistration(token.value));
  await PushNotifications.addListener("registrationError", () => {
    console.warn("[push] FCM registration failed");
  });
  await PushNotifications.addListener("pushNotificationReceived", () => {
    if (getMemberToken() && !signingOut) refresh();
  });
  await PushNotifications.addListener("pushNotificationActionPerformed", (action) => {
    const id = action.notification?.data?.notification_id;
    if (signingOut) return;
    if (typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id)) {
      pendingTap = id;
      void openPendingTap();
    } else if (getMemberToken()) {
      navigate("/member/notifications");
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void resumePush().catch(() => {});
  });
  window.addEventListener("online", () => void resumePush().catch(() => {}));
}

export async function initPushListeners(
  member: string,
  onNavigate: (path: string) => void,
  onRefreshNotifications: () => void,
) {
  if (!Capacitor.isNativePlatform() || !getMemberToken()) return;
  memberId = member;
  signingOut = false;
  navigate = onNavigate;
  refresh = onRefreshNotifications;
  listeners ??= bindListeners();
  await listeners;
  await resumePush();
}

export async function unregisterDevicePushToken() {
  if (!Capacitor.isNativePlatform()) return;
  signingOut = true;
  pendingTap = undefined;
  await registration;
  saved = undefined;
  const fcmToken = getStoredFcmToken();
  const memberToken = getMemberToken();
  setStoredFcmToken(null);
  void dismissReadPush();
  if (!memberToken) return;
  try {
    await apiRequest("/member/devices/unregister", {
      method: "POST",
      token: memberToken,
      body: fcmToken ? { fcm_token: fcmToken } : {},
    });
  } catch {
    // Server logout also revokes the registration by authenticated session family.
  }
}
