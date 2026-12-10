/**
 * Single gateway to the Express + MySQL backend.
 *
 * The browser and the app's server functions both talk to this API only —
 * there is no database driver or database credential anywhere in this project.
 */

import type { QueryClient } from "@tanstack/react-query";

const TOKEN_KEY = "cs.auth.token";
const STAFF_REFRESH_KEY = "cs.auth.refresh";
const MEMBER_REFRESH_KEY = "cs.member.refresh";
const EXPIRED_FLAG_KEY = "cs.session.expired";
const DEFAULT_TIMEOUT_MS = 25_000;

function resolveBrowserApiBaseUrl(): string {
  const configured = import.meta.env?.['VITE_API_URL'] as string | undefined;
  if (configured) return configured;
  const host = window.location.hostname;
  if (host === "unitycredit.in" || host === "www.unitycredit.in") {
    return "https://api.unitycredit.in/api";
  }
  return "/api";
}

export const API_BASE_URL: string =
  typeof window !== "undefined"
    ? resolveBrowserApiBaseUrl()
    : (process.env["API_URL"] as string | undefined) ??
      (import.meta.env?.['VITE_API_URL'] as string | undefined) ??
      "http://127.0.0.1:4000/api";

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
};

export class ApiError extends Error {
  status: number;
  details?: unknown;
  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

/* ------------------------------------------------------------------ tokens */

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null) {
  if (typeof window === "undefined") return;
  try {
    if (token) window.localStorage.setItem(TOKEN_KEY, token);
    else window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage unavailable — session stays in memory only */
  }
  authListeners.forEach((listener) => listener(token));
}

type AuthListener = (token: string | null) => void;
const authListeners = new Set<AuthListener>();

export function onAuthTokenChange(listener: AuthListener) {
  authListeners.add(listener);
  return () => authListeners.delete(listener);
}

let registeredQueryClient: QueryClient | null = null;
let expiryInFlight: { staff: boolean; member: boolean } = { staff: false, member: false };
let refreshInFlight: { staff: Promise<string | null> | null; member: Promise<string | null> | null } = {
  staff: null,
  member: null,
};

export function registerAuthQueryClient(qc: QueryClient) {
  registeredQueryClient = qc;
}

export function setStoredRefreshToken(portal: "staff" | "member", token: string | null) {
  if (typeof window === "undefined") return;
  const key = portal === "member" ? MEMBER_REFRESH_KEY : STAFF_REFRESH_KEY;
  try {
    if (token) window.localStorage.setItem(key, token);
    else window.localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

export function getStoredRefreshToken(portal: "staff" | "member"): string | null {
  if (typeof window === "undefined") return null;
  const key = portal === "member" ? MEMBER_REFRESH_KEY : STAFF_REFRESH_KEY;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

/**
 * Single-flight token refresh: if multiple requests fail with 401 simultaneously,
 * only one /refresh request is sent and all callers await the same promise.
 */
export async function refreshAccessToken(portal: "staff" | "member"): Promise<string | null> {
  if (typeof window === "undefined") return null;
  if (refreshInFlight[portal]) return refreshInFlight[portal];

  const promise = (async (): Promise<string | null> => {
    try {
      const endpoint = portal === "member" ? "/member-auth/refresh" : "/auth/refresh";
      const fallbackRt = getStoredRefreshToken(portal);
      const res = await fetch(`${API_BASE_URL}${endpoint}`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(fallbackRt ? { refreshToken: fallbackRt } : {}),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { token?: string; refreshToken?: string };
      if (!data?.token) return null;

      if (data.refreshToken) {
        setStoredRefreshToken(portal, data.refreshToken);
      }

      if (portal === "member") {
        try {
          window.localStorage.setItem("cs.member.token", data.token);
        } catch {
          /* ignore */
        }
      } else {
        setStoredToken(data.token);
      }
      resetSessionExpiryLock(portal);
      return data.token;
    } catch {
      return null;
    } finally {
      refreshInFlight[portal] = null;
    }
  })();

  refreshInFlight[portal] = promise;
  return promise;
}

/** Decode JWT payload without verification to inspect `exp` in the browser. */
export function isJwtExpired(token: string | null | undefined): boolean {
  if (!token) return true;
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return true;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const json = typeof atob === "function" ? atob(padded) : Buffer.from(padded, "base64").toString("utf8");
    const payload = JSON.parse(json) as { exp?: number };
    if (typeof payload.exp !== "number") return false;
    return payload.exp * 1000 <= Date.now();
  } catch {
    return true;
  }
}

export function consumeSessionExpiredNotice(portal: "staff" | "member"): boolean {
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
export function handleSessionExpired(portal: "staff" | "member", redirectPath?: string) {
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

  if (portal === "member") {
    try {
      window.localStorage.removeItem("cs.member.token");
      Object.keys(window.localStorage)
        .filter((k) => k.startsWith("cs.member."))
        .forEach((k) => window.localStorage.removeItem(k));
      Object.keys(window.sessionStorage)
        .filter((k) => k.startsWith("cs.member."))
        .forEach((k) => window.sessionStorage.removeItem(k));
    } catch {
      /* ignore */
    }
    if (!window.location.pathname.startsWith("/member/login")) {
      window.location.replace("/member/login?expired=1");
    } else {
      expiryInFlight.member = false;
    }
    return;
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

export function resetSessionExpiryLock(portal?: "staff" | "member") {
  if (!portal || portal === "staff") expiryInFlight.staff = false;
  if (!portal || portal === "member") expiryInFlight.member = false;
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
  const token = options.token !== undefined ? options.token : getStoredToken();

  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error("Request timed out")), timeoutMs);
  if (signal) {
    if (signal.aborted) controller.abort(signal.reason);
    else signal.addEventListener("abort", () => controller.abort(signal.reason), { once: true });
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`, {
      method,
      credentials: "include",
      headers,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      signal: controller.signal,
    });
  } catch (error) {
    clearTimeout(timer);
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

    if (response.status === 401 && typeof window !== "undefined" && !_isRetry) {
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
        const isMemberPortal =
          normalizedPath === "/member" ||
          normalizedPath.startsWith("/member/") ||
          window.location.pathname === "/member" ||
          window.location.pathname.startsWith("/member/");
        const portal = isMemberPortal ? "member" : "staff";
        const freshToken = await refreshAccessToken(portal);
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

export async function signIn(email: string, password: string): Promise<ApiSession & { refreshToken?: string }> {
  const session = await apiRequest<ApiSession & { refreshToken?: string }>("/auth/login", {
    method: "POST",
    body: { email, password },
    token: null,
  });
  resetSessionExpiryLock("staff");
  if (session.refreshToken) setStoredRefreshToken("staff", session.refreshToken);
  setStoredToken(session.token);
  return session;
}

export async function signUp(fullName: string, email: string, password: string): Promise<ApiSession & { refreshToken?: string }> {
  const session = await apiRequest<ApiSession & { refreshToken?: string }>("/auth/register", {
    method: "POST",
    body: { full_name: fullName, email, password },
    token: null,
  });
  resetSessionExpiryLock("staff");
  if (session.refreshToken) setStoredRefreshToken("staff", session.refreshToken);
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
  const rt = getStoredRefreshToken("staff");
  setStoredRefreshToken("staff", null);
  setStoredToken(null);
  if (typeof window !== "undefined") {
    void fetch(`${API_BASE_URL}/auth/logout`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(rt ? { refreshToken: rt } : {}),
    }).catch(() => {});
  }
  if (registeredQueryClient) {
    try {
      void registeredQueryClient.cancelQueries();
      registeredQueryClient.clear();
    } catch {
      /* ignore */
    }
  }
}

export const isSignedIn = () => {
  const token = getStoredToken();
  return !!token && !isJwtExpired(token);
};
