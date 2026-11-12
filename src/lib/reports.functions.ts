import { createServerFn } from "@tanstack/react-start";
import { requireApiAuth } from "./api-middleware";
import { z } from "zod";

export const getDepositReport = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .inputValidator((input: unknown) => z.object({ from: z.string().optional(), to: z.string().optional() }).parse(input ?? {}))
  .handler(async ({ data, context }) => context.api.post("/reports/deposits", data));

export const getLoanReport = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .inputValidator((input: unknown) =>
    z.object({ asOf: z.string().optional(), from: z.string().optional(), to: z.string().optional() }).parse(input ?? {}),
  )
  .handler(async ({ data, context }) => context.api.post("/reports/loans", data));
