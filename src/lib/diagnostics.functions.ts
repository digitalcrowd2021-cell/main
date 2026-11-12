import { createServerFn } from "@tanstack/react-start";
import { requireApiAuth } from "./api-middleware";
import { runServerHealthCheckCore } from "./diagnostics.server";

export const runServerHealthCheck = createServerFn({ method: "GET" })
  .middleware([requireApiAuth])
  .handler(async ({ context }) => runServerHealthCheckCore({ api: context.api }));
