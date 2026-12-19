import { api } from "@/lib/api";

export const caAuditApi = {
  profitLoss: (from: string, to: string) => api.post<any>("/ca-audit/profit-loss", { from, to }),
  balanceSheet: (asOf: string) => api.post<any>("/ca-audit/balance-sheet", { asOf }),
  trialBalance: (from: string, to: string) => api.post<any>("/ca-audit/trial-balance", { from, to }),
  generalLedger: (accountCode: string, from: string, to: string) =>
    api.post<any>("/ca-audit/general-ledger", { accountCode, from, to }),
  voucherDetail: (entryId: string) => api.post<any>("/ca-audit/voucher-detail", { entryId }),
  cashBankBook: (book: "cash" | "bank", from: string, to: string, accountId?: string) =>
    api.post<any>("/ca-audit/cash-bank-book", { book, from, to, accountId }),
  auditReports: (from: string, to: string) => api.post<any>("/ca-audit/audit-reports", { from, to }),
  postAuditFee: (payload: {
    treatment: "expense" | "income";
    amount: number;
    payment_mode: "cash" | "bank";
    entry_date?: string;
    reference_no?: string;
    narration: string;
  }) => api.post<any>("/ca-audit/audit-fee/post", payload),
  periodLocks: () => api.get<any[]>("/ca-audit/period-locks"),
  savePeriodLock: (payload: { lock_until_date: string; reason?: string; is_active: boolean }) =>
    api.post<any>("/ca-audit/period-locks/save", payload),
  logActivity: (reportName: string, action: "view" | "export", format?: string) =>
    api.post<any>("/ca-audit/activity-log", { reportName, action, format }),
};

export const savingsReportsApi = {
  summary: (from: string, to: string, memberId?: string) =>
    api.post<any>("/savings-reports/summary", { from, to, memberId: memberId || "" }),
};

export const loanProfitApi = {
  profitReport: (from: string, to: string) => api.post<any>("/loans/reports/profit", { from, to }),
  confirmTerms: (application_id: string) => api.post<any>("/loans/applications/confirm-terms", { application_id }),
  recalculatePreview: (application_id: string) => api.post<any>("/loans/applications/recalculate-preview", { application_id }),
  applyRecalculation: (application_id: string, reason: string) =>
    api.post<any>("/loans/applications/apply-recalculation", { application_id, reason }),
};

export const fdRatesApi = {
  list: () => api.get<any[]>("/deposits/fd-rates/list"),
  save: (payload: any) => api.post<any>("/deposits/fd-rates/save", payload),
  reports: () => api.post<any>("/deposits/fd-reports", {}),
};
