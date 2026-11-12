import { createServerFn } from "@tanstack/react-start";
import { requireApiAuth } from "./api-middleware";
import { societySchema } from "./schemas";
import { z } from "zod";

export const getSociety = createServerFn({ method: "GET" })
  .middleware([requireApiAuth])
  .handler(async ({ context }) => {
    return context.api.get("/society");
  });

export const updateSociety = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .inputValidator((input: unknown) =>
    z.object({ id: z.string().uuid(), values: societySchema }).parse(input),
  )
  .handler(async ({ data, context }) => {
    return context.api.post("/society/update", data);
  });

export const updateNumberingSeries = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        prefix: z.string().max(10),
        next_number: z.coerce.number().int().min(1),
        padding: z.coerce.number().int().min(1).max(12),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    return context.api.post("/society/numbering-series/update", data);
  });
