/* eslint-disable @typescript-eslint/no-explicit-any */
import { createServerFn } from "@tanstack/react-start";
import { requireApiAuth } from "./api-middleware";
import { z } from "zod";

type Expected = { cash: number; bank: number; transfer: number; total: number; adjustment: number; count: number };

const dateSchema = z.object({ collection_date: z.string().min(8) });

/** Day sheet: system-expected totals, saved batch and the underlying entries. */
export const getReconciliation = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .inputValidator((input: unknown) => dateSchema.parse(input))
  .handler(async ({ data, context }) =>
    context.api.post<{
      expected: Expected | null;
      batch: any;
      breakdown: any[];
      collectors: any[];
    }>("/collections/reconciliation/get", data),
  );

/** Saves, closes or reopens the day's reconciliation (permission checked by the API). */
export const saveReconciliation = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        collection_date: z.string().min(8),
        counted_cash: z.number().min(0).default(0),
        counted_bank: z.number().min(0).default(0),
        counted_transfer: z.number().min(0).default(0),
        collector_id: z.string().uuid().optional(),
        remarks: z.string().max(500).optional(),
        action: z.enum(["save", "close", "reopen"]).default("save"),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) =>
    context.api.post<{ id: string; status: string; difference?: number }>("/collections/reconciliation/save", data),
  );

/** Recent reconciliation history for audit review. */
export const listReconciliations = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .inputValidator((input: unknown) =>
    z.object({ from: z.string().optional(), to: z.string().optional() }).parse(input ?? {}),
  )
  .handler(async ({ data, context }) => context.api.post("/collections/reconciliation/list", data));
