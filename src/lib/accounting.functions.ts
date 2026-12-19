import { createServerFn } from "@tanstack/react-start";
import { requireApiAuth } from "./api-middleware";
import { z } from "zod";

export const accountHeadSchema = z.object({
  code: z.string().min(2, "Code is required"),
  name: z.string().min(2, "Name is required"),
  account_type: z.enum(["asset", "liability", "equity", "income", "expense"]),
  is_cash: z.boolean().default(false),
  is_bank: z.boolean().default(false),
  is_active: z.boolean().default(true),
});

export type AccountHeadValues = z.input<typeof accountHeadSchema>;

export const listAccountHeads = createServerFn({ method: "GET" })
  .middleware([requireApiAuth])
  .handler(async ({ context }) => context.api.get("/accounting/account-heads"));

export const saveAccountHead = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) =>
    z.object({ id: z.string().uuid().optional(), values: accountHeadSchema }).parse(input),
  )
  .handler(async ({ data, context }) => context.api.post("/accounting/account-heads/save", data));

export const listJournalEntries = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) =>
    z
      .object({
        from: z.string().optional(),
        to: z.string().optional(),
        module: z.string().optional(),
        search: z.string().optional(),
      })
      .parse(input ?? {}),
  )
  .handler(async ({ data, context }) => context.api.post("/accounting/journal-entries/list", data));

export const getTrialBalance = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) => z.object({ from: z.string(), to: z.string() }).parse(input))
  .handler(async ({ data, context }) => context.api.post("/accounting/trial-balance", data));

export const getCashBankBook = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) =>
    z.object({ accountId: z.string().uuid().optional(), book: z.enum(["cash", "bank"]), from: z.string(), to: z.string() }).parse(input),
  )
  .handler(async ({ data, context }) => context.api.post("/accounting/cash-bank-book", data));
