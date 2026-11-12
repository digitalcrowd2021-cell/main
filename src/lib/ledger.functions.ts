import { createServerFn } from "@tanstack/react-start";
import { requireApiAuth } from "./api-middleware";
import { z } from "zod";

export type LedgerRow = {
  date: string;
  section: "share" | "savings" | "loan";
  particulars: string;
  reference: string;
  debit: number;
  credit: number;
  balance: number;
};

/**
 * Consolidated member ledger for a financial-year window: share capital,
 * savings movements and sanctioned loan instalments.
 */
export const getMemberLedger = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .inputValidator((input: unknown) =>
    z.object({ memberId: z.string().uuid(), from: z.string(), to: z.string() }).parse(input),
  )
  .handler(async ({ data, context }) => context.api.post("/ledger/member", data));
