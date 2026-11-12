export type DiagnosticFailure = {
  id: string;
  at: string;
  endpoint: string;
  route: string;
  requestId: string;
  status: number;
  lastServerLogLine: string;
  responsePreview: string;
  recommendation: string;
};

export type DiagnosticRetry = {
  endpoint: string;
  requestId: string;
  attempt: number;
  maxAttempts: number;
};

export const DIAGNOSTIC_FAILURE_EVENT = "coops:diagnostic-failure";
export const DIAGNOSTIC_RETRY_EVENT = "coops:diagnostic-retry";

const STORAGE_KEY = "coops.diagnostics.failures";
const MAX_FAILURES = 12;
let installed = false;

export function installDiagnosticsFetchInterceptor() {
  if (typeof window === "undefined" || installed) return;
  installed = true;

  const originalFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const targetUrl = getUrl(input);
    const endpoint = describeEndpoint(targetUrl);
    const isServerFn = endpoint.kind === "serverFn";
    const requestId = getRequestId(input, init);
    const maxAttempts = isServerFn ? 3 : 1;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const [nextInput, nextInit] = withDiagnosticHeaders(input, init, requestId, attempt);
      try {
        const response = await originalFetch(nextInput, nextInit);
        if (isServerFn && response.status >= 500 && response.status < 600 && attempt < maxAttempts) {
          emitRetry({ endpoint: endpoint.name, requestId, attempt, maxAttempts });
          await wait(300 * 2 ** (attempt - 1));
          continue;
        }
        if (response.status >= 500) await recordFailure(response, endpoint, requestId);
        return response;
      } catch (error) {
        if (isServerFn && attempt < maxAttempts) {
          emitRetry({ endpoint: endpoint.name, requestId, attempt, maxAttempts });
          await wait(300 * 2 ** (attempt - 1));
          continue;
        }
        recordFailureFromThrown(error, endpoint, requestId);
        throw error;
      }
    }

    return originalFetch(input, init);
  };
}

export function readDiagnosticFailures(): DiagnosticFailure[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as DiagnosticFailure[]) : [];
  } catch {
    return [];
  }
}

export function clearDiagnosticFailures() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(STORAGE_KEY);
}

async function recordFailure(response: Response, endpoint: EndpointDescription, requestId: string) {
  const responsePreview = await response.clone().text().catch(() => "Response body could not be read.");
  const failure: DiagnosticFailure = {
    id: makeClientId(),
    at: new Date().toISOString(),
    endpoint: endpoint.name,
    route: endpoint.route,
    requestId: response.headers.get("x-request-id") ?? requestId,
    status: response.status,
    lastServerLogLine: response.headers.get("x-last-server-log-line") ?? "No server log line was attached to the response.",
    responsePreview: responsePreview.slice(0, 1_000),
    recommendation: endpoint.kind === "serverFn"
      ? "Run the server health check. If this appeared immediately after edits, refresh once; if the request id points to a stale serverFn id, restart the preview server."
      : "Check the route loader/action for this path, then refresh after the server rebuilds.",
  };
  persistFailure(failure);
  window.dispatchEvent(new CustomEvent<DiagnosticFailure>(DIAGNOSTIC_FAILURE_EVENT, { detail: failure }));
}

function recordFailureFromThrown(error: unknown, endpoint: EndpointDescription, requestId: string) {
  const failure: DiagnosticFailure = {
    id: makeClientId(),
    at: new Date().toISOString(),
    endpoint: endpoint.name,
    route: endpoint.route,
    requestId,
    status: 0,
    lastServerLogLine: "The request failed before a server response was received.",
    responsePreview: error instanceof Error ? error.message : String(error),
    recommendation: "Check network connectivity and whether the preview server is still running, then retry.",
  };
  persistFailure(failure);
  window.dispatchEvent(new CustomEvent<DiagnosticFailure>(DIAGNOSTIC_FAILURE_EVENT, { detail: failure }));
}

function persistFailure(failure: DiagnosticFailure) {
  const failures = [failure, ...readDiagnosticFailures()].slice(0, MAX_FAILURES);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(failures));
  } catch {
    // Ignore private-mode storage failures; the panel still receives the event.
  }
}

function emitRetry(retry: DiagnosticRetry) {
  window.dispatchEvent(new CustomEvent<DiagnosticRetry>(DIAGNOSTIC_RETRY_EVENT, { detail: retry }));
}

type EndpointDescription = { name: string; route: string; kind: "serverFn" | "route" };

function describeEndpoint(url: string): EndpointDescription {
  const parsed = new URL(url, window.location.origin);
  if (parsed.pathname.startsWith("/_serverFn/")) {
    const encoded = parsed.pathname.split("/").filter(Boolean).at(1);
    if (encoded) {
      try {
        const payload = JSON.parse(decodeBase64Url(encoded)) as { file?: unknown; export?: unknown };
        const file = typeof payload.file === "string" ? payload.file.split("?")[0]?.replace(/^\/src\//, "") : "unknown-file";
        const exported = typeof payload.export === "string" ? payload.export.replace(/_createServerFn.*$/, "") : "unknown-export";
        return { name: `${file}:${exported}`, route: parsed.pathname, kind: "serverFn" };
      } catch {
        return { name: "unreadable serverFn endpoint", route: parsed.pathname, kind: "serverFn" };
      }
    }
  }
  return { name: parsed.pathname, route: parsed.pathname, kind: "route" };
}

function withDiagnosticHeaders(
  input: RequestInfo | URL,
  init: RequestInit | undefined,
  requestId: string,
  attempt: number,
): [RequestInfo | URL, RequestInit | undefined] {
  if (input instanceof Request) {
    const headers = new Headers(input.headers);
    headers.set("x-request-id", requestId);
    headers.set("x-diagnostics-attempt", String(attempt));
    return [new Request(input.clone(), { headers }), init];
  }
  const headers = new Headers(init?.headers);
  headers.set("x-request-id", requestId);
  headers.set("x-diagnostics-attempt", String(attempt));
  return [input, { ...init, headers }];
}

function getRequestId(input: RequestInfo | URL, init: RequestInit | undefined) {
  const headers = input instanceof Request ? new Headers(input.headers) : new Headers(init?.headers);
  return headers.get("x-request-id") ?? makeClientId("req");
}

function getUrl(input: RequestInfo | URL) {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

function decodeBase64Url(value: string) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
  const binary = window.atob(normalized);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function makeClientId(prefix = "diag") {
  const random = window.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  return `${prefix}_${random}`;
}

function wait(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}