import { createServerFn } from "@tanstack/react-start";
import { requireApiAuth } from "./api-middleware";
import { z } from "zod";

export const loanProductSchema = z.object({
  code: z.string().min(1, "Code is required"),
  name: z.string().min(2, "Name is required"),
  interest_method: z.enum(["flat", "reducing"]),
  interest_rate: z.coerce.number().min(0).max(60),
  max_amount: z.coerce.number().min(0).optional(),
  tenure_months: z.coerce.number().int().min(0).max(360).optional(),
  tenure_days: z.coerce.number().int().min(0).max(3650).optional(),
  max_tenure_months: z.coerce.number().int().min(0).max(360).optional(),
  max_tenure_days: z.coerce.number().int().min(0).max(3650).optional(),
  repayment_frequency: z.enum(["daily", "weekly", "monthly"]).optional(),
  is_active: z.boolean().default(true),
});

export const guarantorSchema = z.object({
  member_id: z.string().uuid().optional().or(z.literal("")),
  full_name: z.string().min(2, "Guarantor name is required"),
  relationship: z.string().optional().or(z.literal("")),
  mobile: z.string().optional().or(z.literal("")),
  address: z.string().optional().or(z.literal("")),
});

export const loanDocumentSchema = z.object({
  doc_type: z.string().min(1),
  party: z.enum(["borrower", "guarantor"]).default("borrower"),
  reference: z.string().optional().or(z.literal("")),
  is_received: z.boolean().default(false),
  remarks: z.string().optional().or(z.literal("")),
});

export const loanApplicationSchema = z.object({
  member_id: z.string().uuid({ message: "Select a member" }),
  product_id: z.string().uuid({ message: "Select a loan product" }),
  requested_amount: z.coerce.number().min(1),
  tenure_months: z.coerce.number().int().min(0).max(360).default(0),
  tenure_days: z.coerce.number().int().min(0).max(3650).default(0),
  interest_method: z.enum(["flat", "reducing"]).optional(),
  interest_rate: z.coerce.number().min(0).max(60).optional(),
  repayment_frequency: z.enum(["daily", "weekly", "monthly"]).optional(),
  interest_period: z.enum(["annual", "monthly", "daily"]).optional(),
  purpose: z.string().optional().or(z.literal("")),
  applied_date: z.string().optional().or(z.literal("")),
  first_due_date: z.string().optional().or(z.literal("")),
  guarantors: z.array(guarantorSchema).default([]),
  documents: z.array(loanDocumentSchema).default([]),
});

export type LoanProductValues = z.input<typeof loanProductSchema>;
export type LoanApplicationValues = z.input<typeof loanApplicationSchema>;

export const listLoanProducts = createServerFn({ method: "GET" })
  .middleware([requireApiAuth])
  .handler(async ({ context }) => context.api.post("/loans/products/list", {}));

export const saveLoanProduct = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) =>
    z.object({ id: z.string().uuid().optional(), values: loanProductSchema }).parse(input),
  )
  .handler(async ({ data, context }) => context.api.post("/loans/products/save", data));

export const listLoanApplications = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) =>
    z.object({ status: z.string().optional(), search: z.string().optional() }).parse(input ?? {}),
  )
  .handler(async ({ data, context }) => context.api.post("/loans/applications/list", data));

export const getLoanApplication = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => context.api.post("/loans/applications/get", data));

export const createLoanApplication = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) => loanApplicationSchema.parse(input))
  .handler(async ({ data, context }) =>
    context.api.post<{ id: string; application_number: string }>("/loans/applications/create", data),
  );

export const decideLoanApplication = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) =>
    z
      .object({
        application_id: z.string().uuid(),
        decision: z.enum(["approve", "reject", "review"]),
        approved_amount: z.coerce.number().min(1).optional(),
        repayment_frequency: z.enum(["daily", "weekly", "monthly"]).optional(),
        interest_period: z.enum(["annual", "monthly", "daily"]).optional(),
        first_due_date: z.string().optional().or(z.literal("")),
        remarks: z.string().optional().or(z.literal("")),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => context.api.post<{ status: string }>("/loans/applications/decide", data));

export const disburseLoan = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) =>
    z
      .object({
        application_id: z.string().uuid(),
        amount: z.coerce.number().positive("Disbursement amount must be greater than zero").optional(),
        net_amount: z.coerce.number().positive("Net disbursement amount must be greater than zero").optional(),
        payment_mode: z.enum(["cash", "bank"]).default("cash"),
        txn_date: z.string().optional().or(z.literal("")),
        remarks: z.string().optional().or(z.literal("")),
        status: z.enum(["completed", "pending", "failed"]).default("completed"),
        reference_no: z.string().optional().or(z.literal("")),
        failure_reason: z.string().optional().or(z.literal("")),
        idempotency_key: z.string().max(120).optional().or(z.literal("")),
        upfront_interest_enabled: z.boolean().optional().default(false),
        upfront_interest_days: z.coerce.number().int().min(1).max(3650).optional(),
        interest_destination_code: z.enum(["2410", "4000"]).optional().default("2410"),
        interest_collection_policy: z.enum(["periodic", "upfront_only", "upfront_and_periodic"]).optional().default("periodic"),
        day_count_convention: z.enum(["actual_365", "actual_360"]).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    return context.api.post("/loans/applications/disburse", data);
  });

export const resolveLoanDisbursement = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) =>
    z
      .object({
        disbursement_id: z.string().uuid(),
        status: z.enum(["completed", "failed", "cancelled"]),
        txn_date: z.string().optional().or(z.literal("")),
        reference_no: z.string().optional().or(z.literal("")),
        failure_reason: z.string().optional().or(z.literal("")),
        remarks: z.string().optional().or(z.literal("")),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => context.api.post("/loans/disbursements/resolve", data));

export const recordLoanRepayment = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) =>
    z
      .object({
        application_id: z.string().uuid(),
        amount: z.coerce.number().min(0.01),
        penalty_component: z.coerce.number().min(0).optional(),
        payment_mode: z.enum(["cash", "bank", "transfer", "adjustment"]).default("cash"),
        txn_date: z.string().optional().or(z.literal("")),
        narration: z.string().optional().or(z.literal("")),
        reference_no: z.string().optional().or(z.literal("")),
        idempotency_key: z.string().max(120).optional().or(z.literal("")),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) =>
    context.api.post<{
      id: string;
      txn_number: string;
      receipt_number: string;
      principal_component: number;
      interest_component: number;
      penalty_component?: number;
      amount?: number;
      payment_mode?: string;
      txn_date?: string;
      outstanding_after?: number;
      idempotent?: boolean;
    }>("/loans/repayments/record", data),
  );

export const getMemberActiveLoans = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) => z.object({ member_id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => context.api.post("/loans/member-active-loans", data));

export const previewLoanRepayment = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) =>
    z
      .object({
        application_id: z.string().uuid(),
        amount: z.coerce.number().positive(),
        penalty_component: z.coerce.number().min(0).default(0),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) =>
    context.api.post<{
      principal_allocation: number;
      interest_allocation: number;
      round_off_allocation?: number;
      penalty_allocation: number;
      total_collection: number;
      installments_covered: number;
      total_outstanding_before: number;
      remaining_principal: number;
      remaining_interest: number;
      remaining_outstanding: number;
    }>("/loans/repayments/preview", data),
  );

export const listLoanRepayments = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) =>
    z
      .object({
        application_id: z.string().uuid().optional(),
        member_id: z.string().uuid().optional(),
        collector_id: z.string().uuid().optional(),
        status: z.enum(["all", "completed", "reversed"]).optional(),
        from: z.string().optional(),
        to: z.string().optional(),
        payment_mode: z.string().optional(),
        search: z.string().optional(),
      })
      .parse(input ?? {}),
  )
  .handler(async ({ data, context }) => context.api.post("/loans/repayments/list", data));

export const listLoanCollectors = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .handler(async ({ context }) => context.api.post<Array<{ id: string; name: string }>>("/loans/repayments/collectors", {}));

export const getLoanRepaymentReceipt = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) => z.object({ repayment_id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => context.api.post("/loans/repayments/receipt", data));

export const toggleLoanDocument = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) =>
    z.object({ id: z.string().uuid(), is_received: z.boolean() }).parse(input),
  )
  .handler(async ({ data, context }) => context.api.post("/loans/documents/toggle", data));

export type EmiCalculatorScheduleRow = {
  installment_no: number;
  due_date: string;
  actual_days: number;
  opening_principal: number;
  principal: number;
  interest: number;
  total_due: number;
  outstanding: number;
};

export type EmiCalculatorResult = {
  rows: EmiCalculatorScheduleRow[];
  installmentCount: number;
  effectiveAnnualRate: number;
  maturityDate: string | null;
  firstEmiDate: string | null;
  warnings: string[];
  totalPrincipal: number;
  totalInterest: number;
  totalRepayment: number;
  proposedDisbursementDate: string;
  totalTenureDays: number;
  upfrontInterestDays: number;
  interestCollectionPolicy: "periodic" | "upfront_only" | "upfront_and_periodic";
  interestMethod: "flat" | "reducing";
  dayCountConvention: "actual_365" | "actual_360";
  repaymentFrequency: "daily" | "weekly" | "monthly";
  loanAmount: number;
  annualRate: number;
  tenureMonths: number;
  tenureDays: number;
  upfrontInterestDeduction: number;
  applicableCharges: number;
  netDisbursementAmount: number;
  totalPeriodicInterest: number;
  originalTotalRepayableAmount?: number;
  totalRoundOffAmount?: number;
  totalRepayableAmount: number;
  originalRegularInstalmentAmount?: number;
  regularInstalmentAmount: number;
  roundOffPerInstalment?: number;
  originalFinalInstalmentAmount?: number;
  finalInstalmentAmount: number;
  hasDifferentFinalInstalment: boolean;
  roundingEnabled?: boolean;
  roundingTreatment?: "adjust_final_installment" | "recognize_gain";
  product?: {
    id: string;
    code: string;
    name: string;
    processing_fee_rate: number;
    late_penalty_rate: number;
  } | null;
  application?: {
    id: string;
    application_number: string;
    approved_amount: number;
    disbursed_amount: number;
    remaining_amount: number;
    member_number: string;
    member_full_name: string;
    product_code: string;
    product_name: string;
  };
};

export const calculateStaffEmi = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) =>
    z
      .object({
        product_id: z.string().uuid().optional().or(z.literal("")),
        principal_amount: z.coerce.number().positive("Loan amount must be greater than zero"),
        interest_rate: z.coerce.number().min(0).max(100),
        interest_method: z.enum(["flat", "reducing"]).default("reducing"),
        interest_period: z.enum(["annual", "monthly"]).default("annual"),
        day_count_convention: z.enum(["actual_365", "actual_360"]).default("actual_365"),
        tenure_months: z.coerce.number().int().min(0).max(360).default(0),
        tenure_days: z.coerce.number().int().min(0).max(3650).default(0),
        repayment_frequency: z.enum(["daily", "weekly", "monthly"]).default("monthly"),
        proposed_disbursement_date: z.string().optional().or(z.literal("")),
        interest_collection_policy: z.enum(["periodic", "upfront_only", "upfront_and_periodic"]).default("periodic"),
        upfront_days: z.coerce.number().int().min(0).max(3650).optional(),
        applicable_charges: z.coerce.number().min(0).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) =>
    context.api.post<EmiCalculatorResult>("/loans/emi-calculator/calculate", data),
  );
export const previewPreDisbursementSchedule = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) =>
    z
      .object({
        application_id: z.string().uuid(),
        amount: z.coerce.number().positive().optional(),
        net_amount: z.coerce.number().positive().optional(),
        txn_date: z.string().optional().or(z.literal("")),
        upfront_interest_enabled: z.boolean().optional().default(false),
        upfront_interest_days: z.coerce.number().int().min(0).max(3650).optional(),
        interest_collection_policy: z.enum(["periodic", "upfront_only", "upfront_and_periodic"]).optional().default("periodic"),
        day_count_convention: z.enum(["actual_365", "actual_360"]).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) =>
    context.api.post<EmiCalculatorResult>("/loans/applications/pre-disbursement-preview", data),
  );
