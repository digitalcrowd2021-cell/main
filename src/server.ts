import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import {
  describeServerError,
  diagnosticResponseHeaders,
  getLastServerLogLine,
  logServerDiagnostic,
  makeRequestDiagnostic,
} from "./lib/server-diagnostics";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(request: Request, response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  const diagnostic = await makeRequestDiagnostic(request, "ssr");
  const captured = consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`);
  const line = logServerDiagnostic("error", diagnostic, {
    event: "catastrophic_ssr_response",
    error: describeServerError(captured),
  });
  return new Response(renderErrorPage(), {
    status: 500,
    headers: diagnosticResponseHeaders(diagnostic, line),
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    try {
      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      const normalized = await normalizeCatastrophicSsrResponse(request, response);
      const pathname = new URL(request.url).pathname;

      const headers = new Headers(normalized.headers);
      if (!headers.has("x-frame-options")) headers.set("X-Frame-Options", "SAMEORIGIN");
      if (!headers.has("x-content-type-options")) headers.set("X-Content-Type-Options", "nosniff");
      if (!headers.has("referrer-policy")) headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
      // The member portal is an SPA. The login document's policy applies after navigation to Scan & Pay.
      if (!headers.has("permissions-policy")) {
        headers.set("Permissions-Policy", "camera=(self), microphone=(), geolocation=()");
      }

      if (normalized.status === 200 && !headers.has("cache-control")) {
        if (pathname.startsWith("/assets/")) {
          headers.set("Cache-Control", "public, max-age=31536000, immutable");
        } else if (
          pathname.startsWith("/ads/") ||
          pathname.endsWith(".webp") ||
          pathname.endsWith(".jpeg") ||
          pathname.endsWith(".jpg") ||
          pathname.endsWith(".png") ||
          pathname === "/favicon.ico"
        ) {
          headers.set("Cache-Control", "public, max-age=604800, stale-while-revalidate=86400");
        }
      }
      return new Response(normalized.body, {
        status: normalized.status,
        statusText: normalized.statusText,
        headers,
      });
    } catch (error) {
      const diagnostic = await makeRequestDiagnostic(request, "ssr");
      const line = logServerDiagnostic("error", diagnostic, {
        event: "server_entry_error",
        error: describeServerError(error),
      });
      return new Response(renderErrorPage({
        requestId: diagnostic.requestId,
        endpoint: diagnostic.endpoint,
        ...(import.meta.env.DEV ? { details: describeServerError(error) } : {}),
        logLine: getLastServerLogLine(),
        showDetails: import.meta.env.DEV,
      }), {
        status: 500,
        headers: diagnosticResponseHeaders(diagnostic, line),
      });
    }
  },
};
