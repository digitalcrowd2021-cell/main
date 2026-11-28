/**
 * Single gateway to the Express + MySQL backend.
 *
 * The browser and the app's server functions both talk to this API only —
 * there is no database driver or database credential anywhere in this project.
 */

const TOKEN_KEY = "cs.auth.token";

function resolveBrowserApiBaseUrl(): string {
  const configured = import.meta.env['VITE_API_URL'] as string | undefined;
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
      (import.meta.env['VITE_API_URL'] as string | undefined) ??
      "https://api.unitycredit.in/api";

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

/* ----------------------------------------------------------------- request */

export type ApiRequestOptions = {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  token?: string | null | undefined;
  signal?: AbortSignal;
};

export async function apiRequest<T = unknown>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const { method = "GET", body, signal } = options;
  const token = options.token !== undefined ? options.token : getStoredToken();

  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers["Authorization"] = `Bearer ${token}`;

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`, {
      method,
      headers,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      ...(signal ? { signal } : {}),
    });
  } catch (error) {
    throw new ApiError(
      0,
      `Cannot reach the API at ${API_BASE_URL}. Start the backend with "npm run dev" inside the server folder and make sure XAMPP MySQL is running.`,
      error instanceof Error ? error.message : error,
    );
  }

  const text = await response.text();
  const payload = text ? safeJson(text) : null;

  if (!response.ok) {
    const message =
      (payload && typeof payload === "object" && "error" in payload
        ? String((payload as { error: unknown }).error)
        : null) ?? `Request failed with status ${response.status}`;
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
  setStoredToken(session.token);
  return session;
}

export async function signUp(fullName: string, email: string, password: string): Promise<ApiSession> {
  const session = await apiRequest<ApiSession>("/auth/register", {
    method: "POST",
    body: { full_name: fullName, email, password },
    token: null,
  });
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
  setStoredToken(null);
}

export const isSignedIn = () => !!getStoredToken();
