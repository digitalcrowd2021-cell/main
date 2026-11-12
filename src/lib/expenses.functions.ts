import { createServerFn } from "@tanstack/react-start";
import { requireApiAuth } from "./api-middleware";
import { z } from "zod";

export const expenseSchema = z.object({
  expense_date: z.string().min(1, "Date is required"),
  account_id: z.string().uuid("Please select an expense account"),
  amount: z.coerce.number().positive("Amount must be greater than zero"),
  payment_mode: z.enum(["cash", "bank"]),
  paid_to: z.string().optional().or(z.literal("")),
  reference_no: z.string().optional().or(z.literal("")),
  remarks: z.string().optional().or(z.literal("")),
});

export type ExpenseValues = z.infer<typeof expenseSchema>;

export type ExpenseItem = {
  id: string;
  society_id: string;
  voucher_number: string;
  expense_date: string;
  account_id: string;
  account_code: string;
  account_name: string;
  amount: number;
  payment_mode: "cash" | "bank";
  paid_to: string | null;
  reference_no: string | null;
  remarks: string | null;
  journal_entry_id: string | null;
  is_reversed: boolean;
  reversal_reason: string | null;
  reversed_at: string | null;
  created_by_name: string | null;
  reversed_by_name: string | null;
  created_at: string;
};

export type ExpenseTotals = {
  totalAmount: number;
  reversedAmount: number;
  cashTotal: number;
  bankTotal: number;
  count: number;
  availableCash: number;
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

/** List all recorded expenses with date, account and search filters */
export const listExpenses = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        from: z.string().optional(),
        to: z.string().optional(),
        search: z.string().optional(),
        account_id: z.string().optional(),
        payment_mode: z.string().optional(),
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

/** Get live Cash in Hand and Bank balances */
export const getExpenseCashBalance = createServerFn({ method: "GET" })
  .middleware([requireApiAuth])
  .handler(async ({ context }) => {
    return context.api.get<{ cash: number; bank: number }>("/expenses/cash-balance");
  });

/** Record a new expense: generates voucher number, checks cash, posts journal, logs audit */
export const createExpense = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .inputValidator((input: unknown) => expenseSchema.parse(input))
  .handler(async ({ data, context }) => {
    return context.api.post<{
      id: string;
      voucher_number: string;
      reference_no?: string;
      amount: number;
      expense_date: string;
      account_name: string;
    }>("/expenses/create", data);
  });

/** Reverse an expense entry (authorized staff with reason) */
export const reverseExpense = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .inputValidator((input: unknown) =>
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
