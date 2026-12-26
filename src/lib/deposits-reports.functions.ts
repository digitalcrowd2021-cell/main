import { api } from "@/lib/api";

export type SavingsPeriodMode = "today" | "daily" | "monthly" | "yearly" | "custom" | "all";

export type SavingsLedgerFilters = {
  periodMode: SavingsPeriodMode;
  date?: string;
  month?: number;
  year?: number;
  from?: string;
  to?: string;
  memberName?: string;
  memberNumber?: string;
  accountNumber?: string;
  collectorId?: string;
  paymentMode?: string;
  txnType?: string;
  tabScope?: "overview" | "deposits" | "withdrawals";
  page?: number;
  pageSize?: number;
};

export type SavingsLedgerRow = {
  id: string;
  savings_account_id: string;
  member_id: string;
  txn_number: string;
  receipt_number: string;
  txn_type: string;
  amount: number | string;
  balance_after: number | string;
  payment_mode: string;
  txn_date: string;
  created_at?: string;
  narration?: string | null;
  is_reversed?: number | boolean;
  member_number: string;
  member_name: string;
  account_number: string;
  voucher_number?: string | null;
  collector_name?: string | null;
};

export type SavingsMemberSummaryRow = {
  member_id: string;
  member_number: string;
  member_name: string;
  account_number: string;
  deposits: number;
  withdrawals: number;
  other_adjustments?: number;
  net_deposits: number;
  deposit_count: number;
  withdrawal_count: number;
};

export type SavingsStaffSummaryRow = {
  staff_id: string;
  staff_name: string;
  deposits: number;
  withdrawals: number;
  net_deposits: number;
  txn_count: number;
};

export type SavingsModeSummaryRow = {
  payment_mode: string;
  deposits: number;
  withdrawals: number;
  net_deposits: number;
  txn_count: number;
};

export type SavingsDateSummaryRow = {
  date: string;
  deposits: number;
  withdrawals: number;
  other_adjustments?: number;
  net_deposits: number;
  txn_count: number;
};

export type SavingsLedgerResponse = {
  periodStart: string;
  periodEnd: string;
  periodLabel: string;
  page: number;
  pageSize: number;
  total: number;
  items: SavingsLedgerRow[];
  collectors: Array<{ id: string; name: string }>;
  summary: {
    totalDeposits: number;
    totalWithdrawals: number;
    netDeposits: number;
    depositCount: number;
    withdrawalCount: number;
    totalTransactions: number;
  };
  breakdowns: {
    memberSummary: SavingsMemberSummaryRow[];
    staffSummary: SavingsStaffSummaryRow[];
    paymentMethodSummary: SavingsModeSummaryRow[];
    dateSummary: SavingsDateSummaryRow[];
  };
};

export type MonthlySavingsReport = {
  id: string;
  society_id: string;
  report_year: number;
  report_month: number;
  period_start: string;
  period_end: string;
  opening_balance: number;
  total_deposits: number;
  total_withdrawals: number;
  net_deposits: number;
  other_adjustments: number;
  closing_balance: number;
  deposit_count: number;
  withdrawal_count: number;
  status: "ongoing" | "finalized";
  generated_by_name?: string | null;
  generated_at: string;
  payload: {
    glSavingsLiability: number;
    currentSubledgerBalance: number;
    reconciliationVariance: number;
    memberSummary: SavingsMemberSummaryRow[];
    staffSummary: SavingsStaffSummaryRow[];
    paymentMethodSummary: SavingsModeSummaryRow[];
    dateSummary: SavingsDateSummaryRow[];
  };
};

export const depositsReportsApi = {
  ledger: (filters: SavingsLedgerFilters) => api.post<SavingsLedgerResponse>("/savings-reports/ledger", filters),
  listMonthly: () =>
    api.post<{ ongoing: MonthlySavingsReport; history: MonthlySavingsReport[] }>("/savings-reports/monthly/list", {}),
  recoverMonthly: () => api.post<{ ok: boolean; createdCount: number }>("/savings-reports/monthly/recover", {}),
};
