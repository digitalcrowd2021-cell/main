import { api } from "./api";

export type MembershipFeeStatus = "pending" | "paid" | "cancelled" | "reversed";

export type MembershipFeeRecord = {
  id: string;
  society_id: string;
  member_id: string;
  member_number?: string;
  member_name?: string;
  member_mobile?: string;
  fee_amount: number;
  payment_mode: string;
  payment_status: MembershipFeeStatus;
  receipt_number: string | null;
  payment_reference: string | null;
  collected_by: string | null;
  collected_by_name?: string | null;
  collected_at: string | null;
  collection_date: string | null;
  journal_entry_id: string | null;
  voucher_number?: string | null;
  reversal_journal_id: string | null;
  reversed_at: string | null;
  reversal_reason: string | null;
  cancelled_at: string | null;
  cancellation_reason: string | null;
  remarks: string | null;
  created_at: string;
};

export type MembershipFeeListResponse = {
  rows: MembershipFeeRecord[];
  total: number;
  page: number;
  pageSize: number;
  summary: {
    totalCollected: number;
    totalPaidMemberships: number;
    pendingMembershipFees: number;
    todayCollection: number;
    monthCollection: number;
    yearCollection: number;
  };
  staffOptions: Array<{ id: string; full_name: string }>;
};

export type MembershipFeeReceiptPayload = {
  id: string;
  receipt_number: string;
  payment_reference: string | null;
  collection_date: string;
  collected_at: string;
  member_id: string;
  member_name: string;
  member_number: string;
  member_mobile: string | null;
  description: string;
  amount: number;
  amount_words: string;
  payment_mode: string;
  collected_by: string | null;
  collected_by_name: string;
  voucher_number: string | null;
  journal_entry_id: string | null;
  society: {
    id: string;
    name: string;
    registration_number: string | null;
    address: string | null;
    city: string | null;
    district: string | null;
    state: string | null;
    pincode: string | null;
    contact_number: string | null;
    logo_url: string | null;
  } | null;
};

export async function getMemberFeeStatus(memberId: string) {
  return api.get<{ current: MembershipFeeRecord | null; history: MembershipFeeRecord[] }>(
    `/membership-fees/member/${encodeURIComponent(memberId)}`,
  );
}

export async function collectMembershipFee(payload: {
  member_id: string;
  amount?: number;
  payment_mode?: "cash" | "upi" | "bank";
  payment_reference?: string | undefined;
  collection_date?: string | undefined;
  idempotency_key?: string;
  remarks?: string | undefined;
}) {
  return api.post<{ ok: boolean; fee: MembershipFeeRecord }>("/membership-fees/collect", {
    ...payload,
    amount: 100,
    payment_mode: payload.payment_mode || "cash",
  });
}

export async function listMembershipFees(params: {
  search?: string;
  status?: string;
  dateRange?: string;
  from?: string | undefined;
  to?: string | undefined;
  collectedBy?: string;
  page?: number;
  pageSize?: number;
}) {
  const qs = new URLSearchParams();
  if (params.search) qs.set("search", params.search);
  if (params.status) qs.set("status", params.status);
  if (params.dateRange) qs.set("dateRange", params.dateRange);
  if (params.from) qs.set("from", params.from);
  if (params.to) qs.set("to", params.to);
  if (params.collectedBy) qs.set("collectedBy", params.collectedBy);
  if (params.page) qs.set("page", String(params.page));
  if (params.pageSize) qs.set("pageSize", String(params.pageSize));
  return api.get<MembershipFeeListResponse>(`/membership-fees?${qs.toString()}`);
}

export async function getMembershipFeeReports(params: { from?: string | undefined; to?: string | undefined }) {
  const qs = new URLSearchParams();
  if (params.from) qs.set("from", params.from);
  if (params.to) qs.set("to", params.to);
  return api.get<{
    totals: Record<string, number>;
    staffWise: Array<{ staff_id: string; staff_name: string; paid_count: number; total_amount: number }>;
    daily: Array<{ collection_date: string; paid_count: number; total_amount: number }>;
    yearly: Array<{ year: number; paid_count: number; total_amount: number }>;
    byMode: Array<{ payment_mode: string; paid_count: number; total_amount: number }>;
  }>(`/membership-fees/reports?${qs.toString()}`);
}

export async function getMembershipFeeReceipt(feeId: string) {
  return api.get<MembershipFeeReceiptPayload>(`/membership-fees/${encodeURIComponent(feeId)}/receipt`);
}

export async function getMembershipFeeAccounting(feeId: string) {
  return api.get<{
    entry: {
      id: string;
      voucher_number: string;
      entry_date: string;
      narration: string;
      module: string;
      reference_id: string;
      amount: number;
      lines: Array<{
        id: string;
        code: string;
        name: string;
        account_type: string;
        debit: number;
        credit: number;
        narration: string;
      }>;
    } | null;
    reversalEntry: {
      id: string;
      voucher_number: string;
      entry_date: string;
      narration: string;
      amount: number;
      lines: Array<{
        id: string;
        code: string;
        name: string;
        account_type: string;
        debit: number;
        credit: number;
        narration: string;
      }>;
    } | null;
  }>(`/membership-fees/${encodeURIComponent(feeId)}/accounting`);
}

export async function cancelMembershipFee(feeId: string, reason: string) {
  return api.post<{ ok: boolean; fee: MembershipFeeRecord }>(
    `/membership-fees/${encodeURIComponent(feeId)}/cancel`,
    { reason },
  );
}

export async function reverseMembershipFee(feeId: string, reason: string, txn_date?: string) {
  return api.post<{ ok: boolean; fee: MembershipFeeRecord }>(
    `/membership-fees/${encodeURIComponent(feeId)}/reverse`,
    { reason, txn_date },
  );
}
