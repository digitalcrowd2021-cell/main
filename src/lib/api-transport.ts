function resolveBrowserApiBaseUrl(): string {
  const configured = import.meta.env?.["VITE_API_URL"] as string | undefined;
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
    : ((process.env["API_URL"] as string | undefined) ??
      (import.meta.env?.["VITE_API_URL"] as string | undefined) ??
      "http://127.0.0.1:4000/api");

/** Resolve a backend `/api/...` asset/image path against `API_BASE_URL` for web, production, and Android. */
export function resolveApiAssetUrl(pathOrUrl: string | null | undefined): string {
  const raw = String(pathOrUrl ?? "").trim();
  if (!raw) return "";
  if (/^(https?:|data:|blob:)/i.test(raw)) return raw;
  const clean = raw.startsWith("/api/") ? raw.slice(4) : raw === "/api" ? "" : raw.startsWith("/") ? raw : `/${raw}`;
  return `${API_BASE_URL}${clean}`;
}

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

/** Decode JWT payload without verification to inspect `exp` in the browser. */
export function isJwtExpired(token: string | null | undefined): boolean {
  if (!token) return true;
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return true;
    const base64 = parts[1]!.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const json = typeof atob === "function" ? atob(padded) : Buffer.from(padded, "base64").toString("utf8");
    const payload = JSON.parse(json) as { exp?: number };
    if (typeof payload.exp !== "number") return false;
    return payload.exp * 1000 <= Date.now();
  } catch {
    return true;
  }
}
