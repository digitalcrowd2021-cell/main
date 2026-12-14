import type { QueryClient } from "@tanstack/react-query";
import { API_BASE_URL, ApiError, isJwtExpired } from "./api-transport";
import { isAndroidNative, UnityAppLock, type AppLockStatus } from "./android-app-lock";
import { deviceProof, forgetDevice, prepareDevice } from "./member-device";

type State = {
  phase: "initializing" | "locked" | "restoring" | "authenticated" | "anonymous" | "expired" | "retry" | "update";
  message?: string;
  lock?: AppLockStatus;
};

const marker = "cs.member.sessionId";
const attemptKey = "cs.member.rotationId";
const activity = "cs.member.activity";
const pendingLogout = "cs.member.logout";
const expired = "Your session has expired or was revoked. Please sign in again.";
const offline = "Check your internet connection and try again.";
const unavailable = "The member service is temporarily unavailable. Please try again.";
const listeners = new Set<() => void>();
const initial: State = { phase: "initializing" };
let state = initial;
let access: string | null = null;
let sessionId: string | null = null;
let client: QueryClient;
let generation = 0;
let renewal: Promise<string> | undefined;
let initializing: Promise<void> | undefined;

export const memberState = () => state;
export const getMemberToken = () => (state.phase === "authenticated" ? access : null);
export function subscribeMember(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function publish(next: State) {
  state = next;
  listeners.forEach((listener) => listener());
}

function clearMemory() {
  generation++;
  access = null;
  renewal = undefined;
  client?.clear();
}

function check(epoch: number) {
  if (epoch !== generation || sessionId !== localStorage.getItem(marker)) {
    throw new ApiError(409, "Member session changed. Please try again.");
  }
}

function claims(token: string): { sub: string; sid: string } {
  return JSON.parse(atob(token.split(".")[1]!.replace(/-/g, "+").replace(/_/g, "/")));
}

// Serialise cookie changes across tabs as well as callers in one document.
async function exclusive<T>(fn: () => Promise<T>): Promise<T> {
  if (navigator.locks) return await navigator.locks.request("unity-member-session", fn);
  return fn();
}

async function request(path: string, init: RequestInit) {
  try {
    return await fetch(API_BASE_URL + path, {
      ...init,
      credentials: "include",
      cache: "no-store",
      signal: init.signal ?? AbortSignal.timeout(20000),
    });
  } catch {
    throw new ApiError(0, navigator.onLine ? unavailable : offline);
  }
}

async function auth<T>(path: string, body: unknown = {}): Promise<T> {
  const res = await request("/member-auth/" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Unity-Member": "1" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    throw new ApiError(res.status, res.status >= 500 ? unavailable : data?.error || unavailable, data?.details);
  }
  return data;
}

async function finishLogout() {
  await forgetDevice();
  await auth("logout");
  localStorage.removeItem(pendingLogout);
}

export async function memberLogout(message?: string) {
  clearMemory();
  publish({ phase: "restoring" });
  const epoch = generation;
  try {
    await exclusive(async () => {
      if (sessionId !== localStorage.getItem(marker)) return;
      localStorage.setItem(pendingLogout, "1");
      localStorage.removeItem(marker);
      localStorage.removeItem(attemptKey);
      localStorage.removeItem(activity);
      sessionId = null;
      await finishLogout();
    });
    if (epoch === generation) publish(message ? { phase: "expired", message } : { phase: "anonymous" });
  } catch {
    if (epoch === generation)
      publish({ phase: "retry", message: "Sign-out pending. Reconnect and retry to finish signing out." });
  }
}

function rejected(error: unknown) {
  return error instanceof ApiError && (error.details as { code?: string } | undefined)?.code === "MEMBER_EXPIRED";
}

function renew(epoch: number) {
  check(epoch);
  if (renewal) return renewal;
  renewal = exclusive(async () => {
    check(epoch);
    const { challenge } = await auth<{ challenge: string }>("challenge");
    check(epoch);
    // A non-secret operation ID survives a lost response. A fresh device
    // signature is still required to finish that same rotation.
    const attempt = localStorage.getItem(attemptKey) || crypto.randomUUID();
    localStorage.setItem(attemptKey, attempt);
    const proof = await deviceProof(challenge, attempt);
    if (!proof) throw new ApiError(401, expired, { code: "MEMBER_EXPIRED" });
    check(epoch);
    const { token } = await auth<{ token: string }>("refresh", { challenge, attempt, ...proof });
    if (isAndroidNative()) await UnityAppLock.persistCookies();
    check(epoch);
    if (claims(token).sid !== sessionId) throw new ApiError(401, expired, { code: "MEMBER_EXPIRED" });
    localStorage.removeItem(attemptKey);
    access = token;
    return token;
  }).finally(() => {
    if (generation === epoch) renewal = undefined;
  });
  return renewal;
}

async function authorized(path: string, init: RequestInit, epoch: number) {
  check(epoch);
  const send = async (token: string) => {
    check(epoch);
    const headers = new Headers(init.headers);
    headers.set("Authorization", "Bearer " + token);
    const response = await request(path, { ...init, headers });
    check(epoch);
    return response;
  };
  const token = access && !isJwtExpired(access) ? access : await renew(epoch);
  let res = await send(token);
  if (res.status !== 401) return res;
  const code = (
    await res
      .clone()
      .json()
      .catch(() => null)
  )?.details?.code;
  if (code === "MEMBER_RENEW") {
    const fresh = access && access !== token ? access : await renew(epoch);
    if ((init.method || "GET") !== "GET")
      throw new ApiError(409, "Session renewed. Please confirm and submit again.");
    res = await send(fresh);
    if (res.status !== 401) return res;
  } else if (code !== "MEMBER_EXPIRED") {
    return res; // e.g. wrong portal password during transaction PIN setup
  }
  throw new ApiError(401, expired, { code: "MEMBER_EXPIRED" });
}

export async function memberFetch(path: string, init: RequestInit = {}) {
  if (!getMemberToken()) throw new ApiError(401, "Unlock your account first.");
  const epoch = generation;
  try {
    return await authorized(path, init, epoch);
  } catch (error) {
    if (epoch === generation && rejected(error)) await memberLogout(expired);
    else if (epoch === generation && (!access || isJwtExpired(access))) showRetry(error);
    throw error;
  }
}

function showRetry(error: unknown) {
  clearMemory();
  publish({ phase: "retry", message: error instanceof ApiError ? error.message : unavailable });
}

async function restore(lock?: AppLockStatus) {
  const epoch = generation;
  publish({ phase: "restoring" });
  try {
    const res = await authorized("/member/me", {}, epoch);
    if (!res.ok) throw new ApiError(res.status, unavailable);
    const profile = await res.json();
    check(epoch);
    const id = profile?.member?.id;
    if (!id || !access || id !== claims(access).sub || (lock && id !== lock.boundUserId)) {
      await memberLogout(expired);
      return;
    }
    if (isAndroidNative()) {
      const latest = await UnityAppLock.getStatus();
      check(epoch);
      if (latest.boundUserId !== id) return memberLogout(expired);
      if (latest.isLocked) return handleLock(latest);
    }
    client.setQueryData(["member-me"], profile);
    localStorage.setItem(activity, String(Date.now()));
    publish({ phase: "authenticated" });
  } catch (error) {
    if (epoch !== generation) return;
    if (rejected(error)) await memberLogout(expired);
    else showRetry(error);
  }
}

export function handleLock(lock: AppLockStatus) {
  if (lock.reason === "password_required" || lock.failedAttempts >= 5) {
    void memberLogout("Too many incorrect PIN attempts. Please sign in with your password.");
  } else if (lock.isLocked) {
    clearMemory();
    publish({ phase: "locked", lock });
  }
}

export function afterUnlock(lock: AppLockStatus) {
  if (state.phase === "locked" && !lock.isLocked && lock.boundUserId === state.lock?.boundUserId) {
    localStorage.setItem(activity, String(Date.now()));
    void restore(lock);
  }
}

export function initializeMember(qc: QueryClient) {
  client = qc;
  if (initializing) return initializing;
  if (state.phase !== "initializing" && state.phase !== "retry") return;
  const epoch = generation;
  publish(initial);
  initializing = (async () => {
    const legacy = localStorage.getItem("cs.member.token") || localStorage.getItem("cs.member.refresh");
    localStorage.removeItem("cs.member.token");
    localStorage.removeItem("cs.member.refresh");
    sessionId = localStorage.getItem(marker);
    const lock = isAndroidNative() ? await UnityAppLock.getStatus() : undefined;
    if (epoch !== generation) return;
    if (lock && lock.sessionVersion !== 3) {
      publish({ phase: "update", message: "Update the Unity Credit app to use secure sign-in." });
      return;
    }
    if (localStorage.getItem(pendingLogout)) await exclusive(finishLogout);
    if (epoch !== generation) return;
    if (!sessionId || (lock && !lock.hasDevice)) {
      if (legacy || lock?.boundUserId || sessionId) {
        await memberLogout(
          "Security update. Please sign in once to link this device. Your App PIN settings are preserved.",
        );
      } else publish({ phase: "anonymous" });
      return;
    }
    if (lock?.enabled && (lock.isLocked || lock.failedAttempts >= 5)) return handleLock(lock);
    if (!lock?.enabled && Date.now() - Number(localStorage.getItem(activity)) >= 300000) {
      await memberLogout("Signed out after five minutes of inactivity. Please sign in again.");
      return;
    }
    await restore(lock);
  })()
    .catch((error) => {
      if (epoch === generation) showRetry(error);
    })
    .finally(() => {
      initializing = undefined;
    });
  return initializing;
}

export async function memberLogin(mobile: string, password: string) {
  await exclusive(async () => {
    if (localStorage.getItem(pendingLogout)) await finishLogout();
    const device = await prepareDevice();
    const result = await auth<{ token: string; member: { id: string } }>("login", {
      mobile,
      password,
      deviceKey: device.deviceKey,
    });
    clearMemory();
    try {
      await device.activate(result.member.id);
      sessionId = claims(result.token).sid;
      localStorage.setItem(marker, sessionId!);
      localStorage.removeItem(attemptKey);
      localStorage.setItem(activity, String(Date.now()));
      access = result.token;
      publish({ phase: "authenticated" });
    } catch (error) {
      await finishLogout();
      throw error;
    }
  });
}

export function watchMemberActivity() {
  const touch = () => {
    if (state.phase !== "authenticated") return;
    if (Date.now() - Number(localStorage.getItem(activity)) >= 300000) checkNow();
    else localStorage.setItem(activity, String(Date.now()));
  };
  const checkIdle = async () => {
    if (state.phase !== "authenticated" && state.phase !== "retry") return;
    if (localStorage.getItem(pendingLogout)) return;
    const lock = isAndroidNative() ? await UnityAppLock.getStatus() : undefined;
    if (state.phase !== "authenticated" && state.phase !== "retry") return;
    if (lock?.isLocked) return handleLock(lock);
    const idle = Date.now() - Number(localStorage.getItem(activity));
    if (idle >= (lock?.enabled ? lock.inactivityTimeoutSeconds : 300) * 1000) {
      if (lock?.enabled) handleLock(await UnityAppLock.lockNow());
      else await memberLogout("Signed out after five minutes of inactivity. Please sign in again.");
    }
  };
  const checkNow = () => {
    void checkIdle().catch(showRetry);
  };
  const changed = (event: StorageEvent) => {
    if (event.key === marker || event.key === null) {
      clearMemory();
      window.location.reload();
    }
  };
  const timer = window.setInterval(checkNow, 2000);
  const events = ["pointerdown", "keydown", "touchstart"];
  events.forEach((name) => window.addEventListener(name, touch, { passive: true }));
  window.addEventListener("storage", changed);
  window.addEventListener("pageshow", checkNow);
  document.addEventListener("visibilitychange", checkNow);
  return () => {
    window.clearInterval(timer);
    events.forEach((name) => window.removeEventListener(name, touch));
    window.removeEventListener("storage", changed);
    window.removeEventListener("pageshow", checkNow);
    document.removeEventListener("visibilitychange", checkNow);
  };
}
