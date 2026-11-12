import { createServerFn } from "@tanstack/react-start";
import { requireApiAuth } from "./api-middleware";
import { z } from "zod";

const reversalSchema = z.object({
  transaction_id: z.string().uuid(),
  reason: z.string().min(5, "Give a clear reason (at least 5 characters)"),
  txn_date: z.string().optional().or(z.literal("")),
});

export type ReversalValues = z.input<typeof reversalSchema>;

/** Authorized reversal of a savings transaction — contra entry, contra voucher, audit log. */
export const reverseSavingsTransaction = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .inputValidator((input: unknown) => reversalSchema.parse(input))
  .handler(async ({ data, context }) => {
    return context.api.post<{ id: string; txn_number: string; receipt_number: string; balance: number }>(
      "/savings/reverse",
      data,
    );
  });

/** Authorized reversal of a share transaction — restores holding, cancels certificates. */
export const reverseShareTransaction = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .inputValidator((input: unknown) => reversalSchema.parse(input))
  .handler(async ({ data, context }) => {
    return context.api.post<{ id: string; txn_number: string; balance_shares: number }>("/shares/reverse", data);
  });

/** Authorized reversal of a fixed/recurring/daily deposit transaction. */
export const reverseDepositTransaction = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .inputValidator((input: unknown) => reversalSchema.parse(input))
  .handler(async ({ data, context }) => {
    return context.api.post<{ id: string; txn_number: string; receipt_number: string; balance: number }>(
      "/deposits/reverse",
      data,
    );
  });

type CorrectionRow = {
  id: string;
  module: string;
  txn_number: string;
  receipt_number: string | null;
  txn_type: string;
  amount: number;
  txn_date: string;
  reason: string | null;
  created_at: string;
  member: { member_number: string; full_name: string } | null;
};

/** Every correction made across savings, share capital, deposits and loan repayments, newest first. */
export const listCorrections = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .inputValidator((input: unknown) =>
    z.object({ from: z.string().optional(), to: z.string().optional() }).parse(input ?? {}),
  )
  .handler(async ({ data, context }) => {
    return context.api.post<CorrectionRow[]>("/savings/corrections-register", data);
  });
