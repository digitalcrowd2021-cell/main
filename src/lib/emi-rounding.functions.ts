import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireApiAuth } from "./api-middleware";

export type EmiRoundingSettingsData = {
  id: string;
  society_id: string;
  enabled: boolean;
  rounding_method: string;
  scope: "global" | "selected_products";
  product_ids: string[];
  round_off_account_code: string;
  effective_date: string | null;
  treatment: "adjust_final_installment" | "recognize_gain";
};

export type RoundOffReportRow = {
  id: string;
  txn_date: string;
  txn_number: string;
  receipt_number: string;
  member_id: string;
  member_number: string;
  member_name: string;
  loan_id: string;
  loan_account_number: string;
  loan_product_name: string;
  repayment_frequency: string;
  installment_reference: string;
  original_emi_amount: number;
  rounded_emi_amount: number;
  realized_round_off_gain: number;
  reversed_round_off_amount: number;
  net_round_off_gain: number;
  journal_reference: string;
  collected_by: string;
  is_reversed: boolean;
  is_reversal_entry: boolean;
};

export const getEmiRoundingSettingsAdmin = createServerFn({ method: "GET" })
  .middleware([requireApiAuth])
  .handler(async ({ context }) =>
    context.api.get<{
      settings: EmiRoundingSettingsData;
      income_heads: Array<{ id: string; code: string; name: string }>;
      products: Array<{ id: string; code: string; name: string; repayment_frequency: string; interest_method: string }>;
    }>("/emi-rounding/settings"),
  );

export const updateEmiRoundingSettingsAdmin = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) =>
    z
      .object({
        enabled: z.boolean(),
        scope: z.enum(["global", "selected_products"]),
        product_ids: z.array(z.string().uuid()).default([]),
        round_off_account_code: z.string().min(1),
        effective_date: z.string().nullable().optional(),
        treatment: z.enum(["adjust_final_installment", "recognize_gain"]),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => context.api.patch<EmiRoundingSettingsData>("/emi-rounding/settings", data));

export const getEmiRoundingAuditAdmin = createServerFn({ method: "GET" })
  .middleware([requireApiAuth])
  .handler(async ({ context }) =>
    context.api.get<
      Array<{
        id: string;
        action: string;
        description: string;
        created_at: string;
        actor_name: string | null;
      }>
    >("/emi-rounding/settings/audit"),
  );

export const getRoundOffReport = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) =>
    z
      .object({
        from: z.string().optional(),
        to: z.string().optional(),
        product_id: z.string().optional(),
        frequency: z.string().optional(),
        staff_id: z.string().optional(),
        search: z.string().optional(),
      })
      .parse(input ?? {}),
  )
  .handler(async ({ data, context }) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(data)) {
      if (v) qs.set(k, String(v));
    }
    return context.api.get<{
      rows: RoundOffReportRow[];
      summary: {
        count: number;
        total_realized_gain: number;
        total_reversed_amount: number;
        net_round_off_gain: number;
      };
    }>(`/emi-rounding/report?${qs.toString()}`);
  });
