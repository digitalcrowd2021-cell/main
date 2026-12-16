import { createServerFn } from "@tanstack/react-start";
import { requireApiAuth } from "./api-middleware";
import { z } from "zod";
import { API_BASE_URL, api, getStoredToken } from "@/lib/api";

export type WalletBalances = {
  cash_available: number;
  bank_available: number;
  total_available: number;
};

export type CashOrBankAccount = {
  id: string;
  code: string;
  name: string;
  is_active: boolean;
  balance: number;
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
  cash_account?: CashOrBankAccount | null;
  bank_accounts?: CashOrBankAccount[];
  today: WalletTodayFlow;
  transactions: WalletTransaction[];
};

export type WalletBankTransfer = {
  id: string;
  society_id: string;
  transfer_number: string;
  contra_voucher_number: string;
  transfer_type: "wallet_to_bank" | "bank_to_wallet";
  source_account_id: string;
  destination_account_id: string;
  source_code: string;
  source_name: string;
  destination_code: string;
  destination_name: string;
  amount: number | string;
  transaction_date: string;
  bank_reference: string | null;
  narration: string | null;
  document_path: string | null;
  document_name: string | null;
  journal_entry_id: string | null;
  journal_voucher_number: string | null;
  reversal_journal_id: string | null;
  reversal_voucher_number?: string | null;
  status: "posted" | "reversed";
  source_balance_before: number | string;
  source_balance_after: number | string;
  destination_balance_before: number | string;
  destination_balance_after: number | string;
  created_by_name: string | null;
  reversed_by_name?: string | null;
  reversed_at?: string | null;
  reversal_reason?: string | null;
  created_at: string;
};

export const getWalletSummary = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) =>
    z
      .object({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      })
      .parse(input ?? {}),
  )
  .handler(async ({ data, context }) => {
    return context.api.post<WalletSummaryResponse>("/wallet/summary", data);
  });

export const walletTransfersApi = {
  accounts: () =>
    api.get<{ cash_account: CashOrBankAccount | null; bank_accounts: CashOrBankAccount[] }>("/wallet/accounts"),

  list: (params: {
    from?: string;
    to?: string;
    transfer_type?: string;
    status?: string;
    bank_account_id?: string;
    search?: string;
    page?: number;
    pageSize?: number;
  }) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== "" && v !== "all") qs.set(k, String(v));
    });
    const q = qs.toString();
    return api.get<{ transfers: WalletBankTransfer[]; total: number; page: number; pageSize: number }>(
      `/wallet/transfers${q ? `?${q}` : ""}`,
    );
  },

  get: (id: string) => api.get<{ transfer: WalletBankTransfer }>(`/wallet/transfers/${id}`),

  create: (payload: {
    transfer_type: "wallet_to_bank" | "bank_to_wallet";
    source_account_id: string;
    destination_account_id: string;
    amount: number;
    transaction_date: string;
    bank_reference?: string;
    narration?: string;
    document_data_url?: string;
    document_name?: string;
    idempotency_key: string;
  }) => api.post<{ ok: boolean; transfer: WalletBankTransfer }>("/wallet/transfers", payload),

  reverse: (id: string, reason: string) =>
    api.post<{ ok: boolean; transfer: WalletBankTransfer }>(`/wallet/transfers/${id}/reverse`, { reason }),

  fetchVoucherPdfBlob: async (id: string, mode: "preview" | "download" | "print" = "download"): Promise<Blob> => {
    const token = getStoredToken();
    const res = await fetch(`${API_BASE_URL}/wallet/transfers/${id}/voucher-pdf?mode=${mode}`, {
      method: "GET",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      let msg = `Failed to load Contra Voucher (${res.status})`;
      try {
        const body = await res.json();
        if (body?.message) msg = body.message;
      } catch {
        /* ignore */
      }
      throw new Error(msg);
    }
    return res.blob();
  },
};
