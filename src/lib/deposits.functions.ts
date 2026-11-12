import { createServerFn } from "@tanstack/react-start";
import { requireApiAuth } from "./api-middleware";
import { z } from "zod";

export const listDepositProducts = createServerFn({ method: "GET" })
  .middleware([requireApiAuth])
  .handler(async ({ context }) => context.api.post("/deposits/products/list", {}));

export const saveDepositProduct = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string().uuid().optional(),
        values: z.object({
          product_type: z.enum(["daily", "fixed", "recurring"]),
          code: z.string().min(1),
          name: z.string().min(2),
          interest_rate: z.coerce.number().min(0).max(60),
          min_amount: z.coerce.number().min(0).default(0),
          max_amount: z.coerce.number().min(0).optional().nullable(),
          min_tenure_months: z.coerce.number().int().min(1).optional().nullable(),
          max_tenure_months: z.coerce.number().int().min(1).optional().nullable(),
          installment_frequency: z.enum(["daily", "weekly", "monthly", "onetime"]),
          premature_penalty_rate: z.coerce.number().min(0).max(30).default(0),
          is_active: z.boolean().default(true),
        }),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => context.api.post("/deposits/products/save", data));

export const listDepositAccounts = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        type: z.enum(["all", "daily", "fixed", "recurring"]).default("all"),
        status: z.string().optional(),
        search: z.string().optional(),
      })
      .parse(input ?? {}),
  )
  .handler(async ({ data, context }) => context.api.post("/deposits/accounts/list", data));

export const getDepositStatement = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .inputValidator((input: unknown) =>
    z.object({ accountId: z.string().uuid(), from: z.string().optional(), to: z.string().optional() }).parse(input),
  )
  .handler(async ({ data, context }) => context.api.post("/deposits/accounts/statement", data));

export const openDepositAccount = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        member_id: z.string().uuid(),
        product_id: z.string().uuid(),
        amount: z.coerce.number().min(0).default(0),
        installment_amount: z.coerce.number().min(0).optional(),
        tenure_months: z.coerce.number().int().min(1).max(240).optional(),
        opened_date: z.string().optional().or(z.literal("")),
        payment_mode: z.enum(["cash", "bank"]).default("cash"),
        nominee_name: z.string().optional().or(z.literal("")),
        remarks: z.string().optional().or(z.literal("")),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) =>
    context.api.post<{ id: string; account_number: string; maturity_date?: string; maturity_amount?: number }>(
      "/deposits/accounts/open",
      data,
    ),
  );

export const postDepositTransaction = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        deposit_account_id: z.string().uuid(),
        txn_type: z.enum(["collection", "installment", "deposit", "interest", "maturity", "closure", "refund", "penalty"]),
        amount: z.coerce.number().min(0.01),
        payment_mode: z.enum(["cash", "bank", "transfer", "adjustment"]).default("cash"),
        collector_id: z.string().uuid().optional().or(z.literal("")),
        collection_date: z.string().optional().or(z.literal("")),
        txn_date: z.string().optional().or(z.literal("")),
        narration: z.string().optional().or(z.literal("")),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) =>
    context.api.post<{ id: string; txn_number: string; receipt_number: string; balance: number }>(
      "/deposits/transactions/post",
      data,
    ),
  );

export const reverseDepositTransaction = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        transaction_id: z.string().uuid(),
        reason: z.string().min(5, "Give a clear reason (at least 5 characters)"),
        txn_date: z.string().optional().or(z.literal("")),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) =>
    context.api.post<{ id: string; txn_number: string; receipt_number: string; balance: number }>(
      "/deposits/transactions/reverse",
      data,
    ),
  );
