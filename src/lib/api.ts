/**
 * Single gateway to the Express + MySQL backend.
 *
 * The browser and the app's server functions both talk to this API only —
 * there is no database driver or database credential anywhere in this project.
 */

import type { QueryClient } from "@tanstack/react-query";

const TOKEN_KEY = "cs.auth.token";
const STAFF_REFRESH_KEY = "cs.auth.refresh";
const EXPIRED_FLAG_KEY = "cs.session.expired";
const DEFAULT_TIMEOUT_MS = 25_000;

import { API_BASE_URL, ApiError, isJwtExpired, resolveApiAssetUrl } from "./api-transport";
import { memberFetch } from "./member-session";
export { API_BASE_URL, ApiError, isJwtExpired, resolveApiAssetUrl };

export type ApiSession = {
  token: string;
  user: {
    id: string;
    society_id: string | null;
    branch_id: string | null;
    full_name: string;
    email: string;
    phone: string | null;
    is_active: boolean;
    must_change_password: boolean;
    last_login_at: string | null;
  };
  roles: string[];
  permissions: string[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  society?: any | null;
};

/* ------------------------------------------------------------------ tokens */

// Only a non-secret session-change marker is shared between tabs.
let accessToken: string | null = null;
let generation = 0;
const sessionEvent = "cs.staff.event";
const logoutPending = "cs.staff.logout";

export function getStoredToken(): string | null {
  return typeof window === "undefined" ? null : accessToken;
}

function setStoredToken(token: string | null) {
  if (typeof window === "undefined") return;
  accessToken = token;
  authListeners.forEach(listener => listener(token));
}

function publishSessionChange(event: "login" | "logout") {
  generation++;
  try {
    if (event === "login") localStorage.removeItem(logoutPending);
    else localStorage.setItem(logoutPending, "1");
    localStorage.setItem(sessionEvent, `${event}-${Date.now()}-${Math.random()}`);
  } catch { /* Storage may be disabled. */ }
}

if (typeof window !== "undefined") {
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(STAFF_REFRESH_KEY);
  } catch { /* Legacy credentials are never read. */ }
  window.addEventListener("storage", event => {
    if (event.key !== sessionEvent || !event.newValue) return;
    generation++;
    if (location.pathname.startsWith("/member")) {
      accessToken = null;
      return;
    }
    setStoredToken(null);
    registeredQueryClient?.clear();
    if (event.newValue.startsWith("logout-")) location.replace("/auth");
    else location.reload();
  });
}

type AuthListener = (token: string | null) => void;
const authListeners = new Set<AuthListener>();

export function onAuthTokenChange(listener: AuthListener) {
  authListeners.add(listener);
  return () => authListeners.delete(listener);
}

let registeredQueryClient: QueryClient | null = null;
const expiryInFlight = { staff: false };
const refreshInFlight: { staff: Promise<string | null> | null } = { staff: null };

export function registerAuthQueryClient(qc: QueryClient) {
  registeredQueryClient = qc;
}

// Refresh tokens rotate on every use. Serialize cookie changes across tabs.
async function withStaffLock<T>(task: () => Promise<T>): Promise<T> {
  return navigator.locks ? navigator.locks.request("cs.staff.cookie", task) : task();
}

export function refreshAccessToken(portal: "staff"): Promise<string | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (refreshInFlight[portal]) return refreshInFlight[portal];
  const epoch = generation;
  const request = withStaffLock(async () => {
    if (epoch !== generation) return null;
    try {
      if (localStorage.getItem(logoutPending)) return null;
    } catch { /* Cookies may still be available. */ }
    const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: "POST", credentials: "include",
      headers: { "Content-Type": "application/json", "X-Unity-Staff": "1" },
      body: "{}", signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS),
    });
    if (!response.ok) return null;
    const data = await response.json() as {
      token?: string;
      user?: ApiSession["user"];
      roles?: string[];
      permissions?: string[];
      society?: unknown;
    };
    if (!data.token || epoch !== generation) return null;
    setStoredToken(data.token);
    resetSessionExpiryLock(portal);
    if (registeredQueryClient && data.user) {
      registeredQueryClient.setQueryData(["session"], {
        userId: data.user.id,
        profile: data.user,
        roles: data.roles ?? [],
        permissions: data.permissions ?? [],
        society: data.society ?? null,
      });
    }
    return data.token;
  }).catch(() => null).finally(() => {
    if (refreshInFlight[portal] === request) refreshInFlight[portal] = null;
  });
  refreshInFlight[portal] = request;
  return request;
}

export function consumeSessionExpiredNotice(portal: "staff"): boolean {
  if (typeof window === "undefined") return false;
  try {
    const val = window.sessionStorage.getItem(EXPIRED_FLAG_KEY);
    if (val === portal) {
      window.sessionStorage.removeItem(EXPIRED_FLAG_KEY);
      return true;
    }
  } catch {
    /* ignore */
  }
  return false;
}

/**
 * Concurrency-safe global automatic logout on token expiry or 401 Unauthorized.
 * Ensures multiple simultaneous failing requests trigger only a single logout & redirect.
 */
export function handleSessionExpired(portal: "staff", redirectPath?: string) {
  if (typeof window === "undefined") return;
  if (expiryInFlight[portal]) return;
  expiryInFlight[portal] = true;

  try {
    window.sessionStorage.setItem(EXPIRED_FLAG_KEY, portal);
  } catch {
    /* ignore */
  }

  if (registeredQueryClient) {
    try {
      void registeredQueryClient.cancelQueries();
      registeredQueryClient.clear();
    } catch {
      /* ignore */
    }
  }

  setStoredToken(null);
  try {
    Object.keys(window.localStorage)
      .filter((k) => k.startsWith("cs.auth."))
      .forEach((k) => window.localStorage.removeItem(k));
  } catch {
    /* ignore */
  }

  if (!window.location.pathname.startsWith("/auth")) {
    const target = redirectPath ?? window.location.pathname;
    window.location.replace(`/auth?expired=1&redirect=${encodeURIComponent(target)}`);
  } else {
    expiryInFlight.staff = false;
  }
}

export function resetSessionExpiryLock(portal?: "staff") {
  if (!portal || portal === "staff") expiryInFlight.staff = false;
}

/* ----------------------------------------------------------------- request */

export type ApiRequestOptions = {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  token?: string | null | undefined;
  signal?: AbortSignal;
  timeoutMs?: number;
  _isRetry?: boolean;
};

export async function apiRequest<T = unknown>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const { method = "GET", body, signal, timeoutMs = DEFAULT_TIMEOUT_MS, _isRetry = false } = options;
  const member = path.startsWith("/member/") || path === "/member-auth/change-password";
  const token = options.token !== undefined ? options.token : getStoredToken();

  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;
  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined && !isFormData) headers["Content-Type"] = "application/json";
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error("Request timed out")), timeoutMs);
  if (signal) {
    if (signal.aborted) controller.abort(signal.reason);
    else signal.addEventListener("abort", () => controller.abort(signal.reason), { once: true });
  }

  let response: Response;
  try {
    const init: RequestInit = {
      method,
      credentials: "include",
      headers,
      ...(body !== undefined ? { body: isFormData ? (body as FormData) : JSON.stringify(body) } : {}),
      signal: controller.signal,
    };
    response = member
      ? await memberFetch(path, init)
      : await fetch(`${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`, init);
  } catch (error) {
    clearTimeout(timer);
    if (error instanceof ApiError) throw error;
    if (controller.signal.aborted && !signal?.aborted) {
      throw new ApiError(408, "Request timed out. Please try again.");
    }
    throw new ApiError(
      0,
      `Cannot reach the API at ${API_BASE_URL}. Make sure the backend server and MySQL are running.`,
      error instanceof Error ? error.message : error,
    );
  }
  clearTimeout(timer);

  const text = await response.text();
  const payload = text ? safeJson(text) : null;

  if (!response.ok) {
    const message =
      (payload && typeof payload === "object" && "error" in payload
        ? String((payload as { error: unknown }).error)
        : null) ?? `Request failed with status ${response.status}`;

    const renew = (payload as { details?: { code?: string } } | null)?.details?.code === "STAFF_RENEW";
    if (renew && !member && response.status === 401 && typeof window !== "undefined" && !_isRetry) {
      const normalizedPath = path.startsWith("/") ? path : `/${path}`;
      const isAuthEndpoint =
        normalizedPath.startsWith("/auth/login") ||
        normalizedPath.startsWith("/auth/register") ||
        normalizedPath.startsWith("/auth/refresh") ||
        normalizedPath.startsWith("/auth/logout") ||
        normalizedPath.startsWith("/member-auth/login") ||
        normalizedPath.startsWith("/member-auth/refresh") ||
        normalizedPath.startsWith("/member-auth/logout") ||
        normalizedPath.startsWith("/member-auth/forgot-password");
      if (!isAuthEndpoint) {
        const portal = "staff";
        const current = getStoredToken();
        const freshToken = current && current !== token ? current : await refreshAccessToken(portal);
        if (freshToken && method !== "GET") {
          throw new ApiError(401, "Session renewed. Check the result before submitting again.");
        }
        if (freshToken) {
          return apiRequest<T>(path, { ...options, token: freshToken, _isRetry: true });
        }
        handleSessionExpired(portal);
      }
    }

    throw new ApiError(response.status, message, (payload as { details?: unknown } | null)?.details);
  }

  return payload as T;
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return { error: text };
  }
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export const api = {
  get: <T = any>(path: string, token?: string | null) => apiRequest<T>(path, { method: "GET", token }),
  post: <T = any>(path: string, body?: unknown, token?: string | null) =>
    apiRequest<T>(path, { method: "POST", body: body ?? {}, token }),
  patch: <T = any>(path: string, body?: unknown, token?: string | null) =>
    apiRequest<T>(path, { method: "PATCH", body: body ?? {}, token }),
  del: <T = any>(path: string, token?: string | null) => apiRequest<T>(path, { method: "DELETE", token }),
};

/* -------------------------------------------------------------------- auth */

export async function signIn(email: string, password: string): Promise<ApiSession> {
  const session = await apiRequest<ApiSession>("/auth/login", {
    method: "POST",
    body: { email, password },
    token: null,
  });
  resetSessionExpiryLock("staff");
  publishSessionChange("login");
  setStoredToken(session.token);
  return session;
}

export async function signUp(fullName: string, email: string, password: string): Promise<ApiSession> {
  const session = await apiRequest<ApiSession>("/auth/register", {
    method: "POST",
    body: { full_name: fullName, email, password },
    token: null,
  });
  resetSessionExpiryLock("staff");
  publishSessionChange("login");
  setStoredToken(session.token);
  return session;
}

export async function isSignupOpen(): Promise<boolean> {
  try {
    const res = await apiRequest<{ open: boolean }>("/auth/signup-open", { token: null });
    return res.open;
  } catch {
    return false;
  }
}

export function signOut() {
  if (typeof window === "undefined") return;
  publishSessionChange("logout");
  setStoredToken(null);
  const logout = withStaffLock(async () => {
    await fetch(`${API_BASE_URL}/auth/logout`, {
      method: "POST", credentials: "include", keepalive: true,
      headers: { "Content-Type": "application/json", "X-Unity-Staff": "1" },
      body: "{}", signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS),
    });
  }).catch(() => {});
  if (registeredQueryClient) {
    try {
      void registeredQueryClient.cancelQueries();
      registeredQueryClient.clear();
    } catch {
      /* ignore */
    }
  }
  return logout;
}

export const isSignedIn = () => {
  const token = getStoredToken();
  return !!token && !isJwtExpired(token);
};
