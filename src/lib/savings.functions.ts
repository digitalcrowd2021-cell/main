import { createServerFn } from "@tanstack/react-start";
import { requireApiAuth } from "./api-middleware";
import { z } from "zod";

export const openSavingsSchema = z.object({
  member_id: z.string().uuid(),
  interest_rate: z.coerce.number().min(0).max(30).default(4),
  opened_date: z.string().optional().or(z.literal("")),
  opening_amount: z.coerce.number().min(0).default(0),
  payment_mode: z.enum(["cash", "bank"]).default("cash"),
});

export const savingsTxnSchema = z.object({
  savings_account_id: z.string().uuid(),
  txn_type: z.enum(["deposit", "withdrawal", "transfer_out", "interest", "charge"]),
  amount: z.coerce.number().min(0.01),
  payment_mode: z.enum(["cash", "bank", "transfer", "adjustment"]).default("cash"),
  counterparty_account_id: z.string().uuid().optional().or(z.literal("")),
  txn_date: z.string().optional().or(z.literal("")),
  narration: z.string().optional().or(z.literal("")),
  idempotency_key: z.string().max(120).optional().or(z.literal("")),
  photo_verified: z.boolean().optional(),
  signature_verified: z.boolean().optional(),
  verification_token: z.string().optional(),
});

export type OpenSavingsValues = z.input<typeof openSavingsSchema>;
export type SavingsTxnValues = z.input<typeof savingsTxnSchema>;

export const listSavingsAccounts = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) =>
    z
      .object({
        search: z.string().optional(),
        status: z.string().optional(),
        member_id: z.string().uuid().optional(),
      })
      .parse(input ?? {}),
  )
  .handler(async ({ data, context }) => {
    return context.api.post("/savings/list", data);
  });

export const getSavingsStatement = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) =>
    z
      .object({ accountId: z.string().uuid(), from: z.string().optional(), to: z.string().optional() })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    return context.api.post("/savings/statement", data);
  });

/** Transaction types that increase the savings balance (reversal contras included). */
export const CREDIT_TYPES = ["deposit", "interest", "transfer_in", "reversal_credit"];

export const openSavingsAccount = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) => openSavingsSchema.parse(input))
  .handler(async ({ data, context }) => {
    return context.api.post<{ id: string; account_number: string }>("/savings/open", data);
  });

export type WithdrawalContextPayload = {
  account: {
    id: string;
    account_number: string;
    balance: number;
    interest_rate: number;
    status: string;
    opened_date: string;
    minimum_balance: number;
    available_withdrawal_balance: number;
  };
  member: {
    id: string;
    member_number: string;
    full_name: string;
    mobile: string | null;
    status: string;
    photo_version: number;
    signature_version: number;
  };
  photo_data_url: string | null;
  signature_data_url: string | null;
  verification_token?: string;
  idempotency_key?: string;
};

export const getWithdrawalContext = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) => z.object({ savings_account_id: z.string().uuid(), purpose: z.enum(["deposit", "withdrawal"]) }).parse(input))
  .handler(async ({ data, context }) => {
    return context.api.post<WithdrawalContextPayload>("/savings/withdrawal-context", data);
  });

export const postSavingsTransaction = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) => savingsTxnSchema.parse(input))
  .handler(async ({ data, context }) => {
    return context.api.post<{ id: string; txn_number: string; receipt_number: string; balance: number }>(
      "/savings/transaction",
      data,
    );
  });
