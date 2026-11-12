import { createStart, createCsrfMiddleware, createMiddleware } from "@tanstack/react-start";

import { renderErrorPage } from "./lib/error-page";
import { attachApiAuth } from "@/lib/api-middleware";
import {
  describeServerError,
  diagnosticResponseHeaders,
  logServerDiagnostic,
  makeRequestDiagnostic,
  requestDiagnosticsMiddleware,
  serverDiagnosticsMiddleware,
} from "./lib/server-diagnostics";

const errorMiddleware = createMiddleware().server(async ({ next }) => {
  try {
    return await next();
  } catch (error) {
    const statusCode = error != null && typeof error === "object" && "statusCode" in error
      ? Number((error as { statusCode: unknown }).statusCode)
      : undefined;
    if (typeof statusCode === "number" && statusCode < 500) {
      throw error;
    }
    const diagnostic = await makeRequestDiagnostic(undefined, "route");
    const line = logServerDiagnostic("error", diagnostic, {
      event: "request_middleware_error",
      error: describeServerError(error),
    });
    return new Response(renderErrorPage({
      requestId: diagnostic.requestId,
      endpoint: diagnostic.endpoint,
      ...(import.meta.env.DEV ? { details: describeServerError(error) } : {}),
      logLine: line,
      showDetails: import.meta.env.DEV,
    }), {
      status: 500,
      headers: diagnosticResponseHeaders(diagnostic, line),
    });
  }
});

// Start installs this automatically when src/start.ts is absent; defining the
// file opts out, so re-add it explicitly to keep server functions protected
// from cross-site requests.
const csrfMiddleware = createCsrfMiddleware({
  filter: (ctx) => ctx.handlerType === "serverFn",
});

export const startInstance = createStart(() => ({
  functionMiddleware: [serverDiagnosticsMiddleware, attachApiAuth],
  requestMiddleware: [requestDiagnosticsMiddleware, errorMiddleware, csrfMiddleware],
}));
