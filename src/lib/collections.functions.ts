import { createServerFn } from "@tanstack/react-start";
import { requireApiAuth } from "./api-middleware";
import { z } from "zod";

export const listCollections = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) =>
    z
      .object({
        from: z.string().optional(),
        to: z.string().optional(),
        module: z.enum(["all", "savings", "deposits", "loans", "shares"]).default("all"),
        payment_mode: z.string().optional(),
        search: z.string().optional(),
      })
      .parse(input ?? {}),
  )
  .handler(async ({ data, context }) => context.api.post("/collections/list", data));
