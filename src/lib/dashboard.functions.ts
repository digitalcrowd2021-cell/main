import { createServerFn } from "@tanstack/react-start";
import { requireApiAuth } from "./api-middleware";

export const getDashboardData = createServerFn({ method: "GET" })
  .middleware([requireApiAuth])
  .handler(async ({ context }) => context.api.get("/dashboard"));
