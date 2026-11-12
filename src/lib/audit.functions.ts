import { createServerFn } from "@tanstack/react-start";
import { requireApiAuth } from "./api-middleware";
import { z } from "zod";

export const listAuditLogs = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        search: z.string().optional(),
        module: z.string().optional(),
        action: z.string().optional(),
        from: z.string().optional(),
        to: z.string().optional(),
        page: z.number().int().min(1).default(1),
        pageSize: z.number().int().min(5).max(200).default(25),
      })
      .parse(input ?? {}),
  )
  .handler(async ({ data, context }) => {
    return context.api.post("/audit/list", data);
  });

export const logClientAudit = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        action: z.string().min(1),
        module: z.string().min(1),
        description: z.string().min(1),
        recordId: z.string().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    return context.api.post("/audit/log", data);
  });
