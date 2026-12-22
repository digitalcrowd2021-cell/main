import { createServerFn } from "@tanstack/react-start";
import { requireApiAuth } from "./api-middleware";
import { z } from "zod";

export const expenseSchema = z.object({
  expense_date: z.string().min(1, "Date is required"),
  account_id: z.string().uuid("Please select an expense account"),
  expense_category: z.string().max(120).optional().or(z.literal("")),
  amount: z.coerce.number().positive("Amount must be greater than zero"),
  payment_mode: z.enum(["cash", "bank"]),
  payment_instrument: z.string().max(30).optional().or(z.literal("")),
  paid_to: z.string().optional().or(z.literal("")),
  reference_no: z.string().optional().or(z.literal("")),
  remarks: z.string().optional().or(z.literal("")),
  supporting_doc_name: z.string().max(255).optional().or(z.literal("")),
  supporting_doc_data: z.string().max(3_000_000).optional().or(z.literal("")),
  idempotency_key: z.string().max(120).optional().or(z.literal("")),
});

export type ExpenseValues = z.infer<typeof expenseSchema>;

export type ExpenseItem = {
  id: string;
  society_id: string;
  expense_number: string;
  voucher_number: string;
  expense_date: string;
  account_id: string;
  account_code: string;
  account_name: string;
  expense_category: string;
  amount: number;
  payment_mode: "cash" | "bank";
  payment_instrument: string;
  paid_to: string | null;
  reference_no: string | null;
  remarks: string | null;
  supporting_doc_name: string | null;
  supporting_doc_data: string | null;
  journal_entry_id: string | null;
  journal_voucher_number: string | null;
  reversal_journal_id: string | null;
  is_reversed: boolean;
  is_revised: boolean;
  revision_count: number;
  status: "posted" | "revised" | "cancelled";
  reversal_reason: string | null;
  reversed_at: string | null;
  created_by_name: string | null;
  updated_by_name: string | null;
  reversed_by_name: string | null;
  created_at: string;
  updated_at: string;
};

export type ExpenseTotals = {
  totalAmount: number;
  reversedAmount: number;
  cashTotal: number;
  bankTotal: number;
  count: number;
  activeCount: number;
  cancelledCount: number;
  page: number;
  limit: number;
  availableCash: number;
  availableBank: number;
};

export type ExpenseListResponse = {
  items: ExpenseItem[];
  totals: ExpenseTotals;
};

export type ExpenseAccount = {
  id: string;
  code: string;
  name: string;
  account_type: string;
  is_active: boolean;
};

export type ExpenseRevision = {
  id: string;
  revision_no: number;
  voucher_number: string;
  edit_type: "create" | "non_financial_edit" | "financial_edit" | "cancel";
  is_superseded: boolean;
  previous_values: Record<string, string | number | boolean | null> | null;
  new_values: Record<string, string | number | boolean | null> | null;
  edit_reason: string | null;
  original_journal_ref: string | null;
  reversal_journal_ref: string | null;
  replacement_journal_ref: string | null;
  edited_by_name: string | null;
  created_at: string;
};

export type ExpenseDetailsResponse = {
  expense: ExpenseItem & { reversal_journal_voucher_number?: string | null };
  revisions: ExpenseRevision[];
  journal_lines: Array<{
    debit: number;
    credit: number;
    narration: string | null;
    account_code: string;
    account_name: string;
  }>;
};

/** List all recorded expenses with history filters, sorting, and pagination */
export const listExpenses = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) =>
    z
      .object({
        from: z.string().optional(),
        to: z.string().optional(),
        search: z.string().optional(),
        account_id: z.string().optional(),
        category: z.string().optional(),
        payment_mode: z.string().optional(),
        payment_instrument: z.string().optional(),
        status: z.string().optional(),
        staff_id: z.string().optional(),
        sort_by: z.enum(["expense_date", "amount", "voucher_number", "created_at"]).optional(),
        sort_dir: z.enum(["asc", "desc"]).optional(),
        page: z.number().int().min(1).optional(),
        limit: z.number().int().min(10).max(500).optional(),
      })
      .parse(input ?? {}),
  )
  .handler(async ({ data, context }) => {
    return context.api.post<ExpenseListResponse>("/expenses/list", data);
  });

/** List active expense account heads for dropdown selection */
export const listExpenseAccounts = createServerFn({ method: "GET" })
  .middleware([requireApiAuth])
  .handler(async ({ context }) => {
    return context.api.get<ExpenseAccount[]>("/expenses/accounts");
  });

/** List staff users for filter dropdown */
export const listExpenseStaff = createServerFn({ method: "GET" })
  .middleware([requireApiAuth])
  .handler(async ({ context }) => {
    return context.api.get<Array<{ id: string; full_name: string; email: string }>>("/expenses/staff");
  });

/** Get live Cash in Hand and Bank balances */
export const getExpenseCashBalance = createServerFn({ method: "GET" })
  .middleware([requireApiAuth])
  .handler(async ({ context }) => {
    return context.api.get<{ cash: number; bank: number }>("/expenses/cash-balance");
  });

/** Get complete expense details, revision history, and journal lines */
export const getExpenseDetails = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) => z.object({ expense_id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    return context.api.get<ExpenseDetailsResponse>(`/expenses/${data.expense_id}/details`);
  });

/** Record a new expense: generates CPV/BPV voucher number, checks balance, posts journal, logs audit */
export const createExpense = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) => expenseSchema.parse(input))
  .handler(async ({ data, context }) => {
    return context.api.post<{
      id: string;
      expense_number: string;
      voucher_number: string;
      reference_no?: string;
      amount: number;
      expense_date: string;
      account_name: string;
      payment_mode: "cash" | "bank";
    }>("/expenses/create", data);
  });

/** Edit an existing expense: non-financial metadata or audited financial reversal + replacement */
export const editExpense = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) =>
    expenseSchema
      .extend({
        expense_id: z.string().uuid(),
        edit_reason: z.string().min(5, "An edit reason of at least 5 characters is required"),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    return context.api.post<{
      id: string;
      expense_number: string;
      voucher_number: string;
      edit_type: string;
      revision_no: number;
      amount: number;
      payment_mode: "cash" | "bank";
    }>("/expenses/edit", data);
  });

/** Reverse / Cancel an expense entry (authorized staff with reason) */
export const reverseExpense = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) =>
    z
      .object({
        expense_id: z.string().uuid(),
        reason: z.string().min(5, "A reason of at least 5 characters is required"),
        txn_date: z.string().optional().or(z.literal("")),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    return context.api.post<{ id: string; voucher_number: string; is_reversed: boolean }>("/expenses/reverse", data);
  });
