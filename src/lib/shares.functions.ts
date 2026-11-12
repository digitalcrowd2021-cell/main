import { createServerFn } from "@tanstack/react-start";
import { requireApiAuth } from "./api-middleware";
import { z } from "zod";

export const shareTransactionSchema = z.object({
  member_id: z.string().uuid(),
  txn_type: z.enum(["purchase", "transfer_out", "refund", "cancellation"]),
  shares_count: z.coerce.number().int().min(1),
  share_value: z.coerce.number().min(1),
  payment_mode: z.enum(["cash", "bank", "adjustment"]).default("cash"),
  counterparty_member_id: z.string().uuid().optional().or(z.literal("")),
  txn_date: z.string().optional().or(z.literal("")),
  remarks: z.string().optional().or(z.literal("")),
});

export type ShareTransactionValues = z.input<typeof shareTransactionSchema>;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ShareAccountRow = Record<string, any> & {
  shares_count: number;
  total_amount: number | string;
  account_number: string;
  members: { member_number: string; full_name: string; mobile: string };
};

export const listShareAccounts = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .inputValidator((input: unknown) =>
    z.object({ search: z.string().optional() }).parse(input ?? {}),
  )
  .handler(async ({ data, context }) => {
    return context.api.post<{ items: ShareAccountRow[]; totals: { shares: number; amount: number } }>(
      "/shares/list",
      data,
    );
  });

export const listShareTransactions = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .inputValidator((input: unknown) =>
    z
      .object({ memberId: z.string().uuid().optional(), from: z.string().optional(), to: z.string().optional() })
      .parse(input ?? {}),
  )
  .handler(async ({ data, context }) => {
    return context.api.post("/shares/transactions", data);
  });

export const listShareCertificates = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .inputValidator((input: unknown) =>
    z.object({ memberId: z.string().uuid().optional(), status: z.string().optional() }).parse(input ?? {}),
  )
  .handler(async ({ data, context }) => {
    return context.api.post("/shares/certificates", data);
  });

export const recordShareTransaction = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .inputValidator((input: unknown) => shareTransactionSchema.parse(input))
  .handler(async ({ data, context }) => {
    return context.api.post<{
      id: string;
      txn_number: string;
      certificate_number: string | null;
      balance_shares: number;
    }>("/shares/record", data);
  });
