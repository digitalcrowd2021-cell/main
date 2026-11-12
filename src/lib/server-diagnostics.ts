import { createMiddleware } from "@tanstack/react-start";

type RequestKind = "serverFn" | "route" | "ssr";

export type RequestDiagnostic = {
  requestId: string;
  endpoint: string;
  kind: RequestKind;
  method: string;
  path: string;
  paramsHash: string;
  userId: string;
  role: string;
};

let lastServerLogLine = "No server diagnostics have been recorded yet.";

export const serverDiagnosticsMiddleware = createMiddleware({ type: "function" })
  .client(async ({ next }) => {
    return next({
      headers: {
        "x-request-id": makeRequestId(),
      },
    });
  })
  .server(async ({ next }) => {
    return next();
  });

export const requestDiagnosticsMiddleware = createMiddleware().server(async ({ next, request }) => {
  const diagnostic = await makeRequestDiagnostic(request, "route");
  const startedAt = Date.now();
  logServerDiagnostic("info", diagnostic, { event: "start" });

  try {
    const response = await next();
    if (!(response instanceof Response)) return response;

    const line = logServerDiagnostic(response.status >= 500 ? "error" : "info", diagnostic, {
      event: response.status >= 500 ? "response_500" : "ok",
      status: response.status,
      durationMs: Date.now() - startedAt,
    });
    return withDiagnosticHeaders(response, diagnostic, line);
  } catch (error) {
    const line = logServerDiagnostic("error", diagnostic, {
      event: "route_error",
      durationMs: Date.now() - startedAt,
      error: describeServerError(error),
    });
    throw error;
  }
});

export async function makeRequestDiagnostic(
  request: Request | undefined,
  fallbackKind: RequestKind = "route",
): Promise<RequestDiagnostic> {
  const url = request ? new URL(request.url) : undefined;
  const path = url?.pathname ?? "unknown";
  const decoded = decodeEndpoint(path);
  const auth = parseAuthorization(request?.headers.get("authorization"));

  return {
    requestId: getExistingRequestId(request) ?? makeRequestId(),
    endpoint: decoded.endpoint,
    kind: decoded.kind ?? fallbackKind,
    method: request?.method ?? "UNKNOWN",
    path,
    paramsHash: await paramsHash(request, url),
    userId: auth.userId,
    role: auth.role,
  };
}

export function diagnosticResponseHeaders(diagnostic: RequestDiagnostic, logLine?: string) {
  return {
    "content-type": "text/html; charset=utf-8",
    "x-request-id": diagnostic.requestId,
    "x-server-endpoint": diagnostic.endpoint,
    ...(logLine ? { "x-last-server-log-line": headerSafe(logLine) } : {}),
  };
}

function withDiagnosticHeaders(response: Response, diagnostic: RequestDiagnostic, logLine?: string) {
  const headers = new Headers(response.headers);
  headers.set("x-request-id", diagnostic.requestId);
  headers.set("x-server-endpoint", diagnostic.endpoint);
  if (logLine) headers.set("x-last-server-log-line", headerSafe(logLine));
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export function logServerDiagnostic(
  level: "info" | "error",
  diagnostic: RequestDiagnostic,
  details: Record<string, unknown>,
) {
  const line = safeStringify({
    ts: new Date().toISOString(),
    level,
    requestId: diagnostic.requestId,
    userId: diagnostic.userId,
    role: diagnostic.role,
    endpoint: diagnostic.endpoint,
    kind: diagnostic.kind,
    method: diagnostic.method,
    paramsHash: diagnostic.paramsHash,
    ...details,
  });
  lastServerLogLine = `[server-diagnostics] ${line}`;
  if (level === "error") console.error(lastServerLogLine);
  else console.log(lastServerLogLine);
  return lastServerLogLine;
}

export function getLastServerLogLine() {
  return lastServerLogLine;
}

export function describeServerError(error: unknown): string {
  if (error instanceof Error) return `${error.stack ?? `${error.name}: ${error.message}`}`.slice(0, 6_000);
  if (error instanceof Response) return `Response ${error.status}${error.statusText ? ` ${error.statusText}` : ""}`;
  return safeStringify(error).slice(0, 6_000);
}

export function makeRequestId() {
  const random = globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  return `req_${random}`;
}

function getExistingRequestId(request: Request | undefined) {
  return request?.headers.get("x-request-id") ?? undefined;
}

function decodeEndpoint(path: string): { endpoint: string; kind?: RequestKind } {
  if (!isServerFnPath(path)) return { endpoint: path || "unknown", kind: "route" };

  const encoded = path.split("/").filter(Boolean).at(1);
  if (!encoded) return { endpoint: "unknown serverFn", kind: "serverFn" };

  try {
    const payload = JSON.parse(decodeBase64Url(encoded)) as { file?: unknown; export?: unknown };
    const file = typeof payload.file === "string" ? cleanFileName(payload.file) : "unknown-file";
    const exported = typeof payload.export === "string" ? cleanExportName(payload.export) : "unknown-export";
    return { endpoint: `${file}:${exported}`, kind: "serverFn" };
  } catch {
    return { endpoint: "unreadable serverFn endpoint", kind: "serverFn" };
  }
}

function isServerFnPath(path: string) {
  return path.startsWith("/_serverFn/");
}

function cleanFileName(file: string) {
  return file.split("?")[0]?.replace(/^\/src\//, "") ?? file;
}

function cleanExportName(exported: string) {
  return exported.replace(/_createServerFn.*$/, "");
}

async function paramsHash(request: Request | undefined, url: URL | undefined) {
  if (!request) return "none";
  if (request.method === "GET") return stableHash(url?.search ?? "");
  try {
    return stableHash((await request.clone().text()).slice(0, 64_000));
  } catch {
    return "unreadable";
  }
}

function parseAuthorization(authHeader: string | null | undefined) {
  if (!authHeader?.startsWith("Bearer ")) return { userId: "anonymous", role: "anonymous" };
  const token = authHeader.slice("Bearer ".length);
  const payload = token.split(".").at(1);
  if (!payload) return { userId: "unknown", role: "unknown" };
  try {
    const decoded = JSON.parse(decodeBase64Url(payload)) as { sub?: unknown; role?: unknown; app_metadata?: { role?: unknown } };
    return {
      userId: typeof decoded.sub === "string" ? decoded.sub : "unknown",
      role:
        typeof decoded.app_metadata?.role === "string"
          ? decoded.app_metadata.role
          : typeof decoded.role === "string"
            ? decoded.role
            : "authenticated",
    };
  } catch {
    return { userId: "unknown", role: "unknown" };
  }
}

function decodeBase64Url(value: string) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
  const binary = globalThis.atob(normalized);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function stableHash(value: string) {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index++) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return `fnv1a_${(hash >>> 0).toString(16).padStart(8, "0")}`;
}

function headerSafe(value: string) {
  return value.replace(/[\r\n]+/g, " ").slice(0, 1_500);
}

function safeStringify(value: unknown) {
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}