import { createServerFn } from "@tanstack/react-start";
import { requireApiAuth } from "./api-middleware";
import { z } from "zod";

export type WalletBalances = {
  cash_available: number;
  bank_available: number;
  total_available: number;
};

export type DayFlowBreakdown = {
  total: number;
  cash: number;
  bank: number;
};

export type WalletTodayFlow = {
  credit: DayFlowBreakdown;
  expenditure: DayFlowBreakdown;
  net: number;
};

export type WalletTransaction = {
  id: string;
  voucher_number: string;
  entry_date: string;
  account_code: string;
  account_name: string;
  module: string;
  narration: string;
  in_amount: number;
  out_amount: number;
  created_at: string;
};

export type WalletSummaryResponse = {
  date: string;
  balances: WalletBalances;
  today: WalletTodayFlow;
  transactions: WalletTransaction[];
};

export const getWalletSummary = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      })
      .parse(input ?? {}),
  )
  .handler(async ({ data, context }) => {
    return context.api.post<WalletSummaryResponse>("/wallet/summary", data);
  });
