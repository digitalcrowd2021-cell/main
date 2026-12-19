import { api, apiRequest } from "./api";
import { getMemberToken } from "./member-api";

/* ----------------------------------------------------------- Member Portal */

export type MpinStatus = {
  is_set: boolean;
  is_locked: boolean;
  locked_until: string | null;
  failed_attempts: number;
  is_transfer_suspended: boolean;
  suspension_reason: string | null;
  account_balance?: number;
  min_balance_lock_enabled?: boolean;
  min_balance_lock_amount?: number;
  available_transferable_balance?: number;
  charge_type?: "flat" | "percent";
  charge_value?: number;
};

type TransferDestination = {
  receiver_member_id: string;
  receiver_account_id: string;
  amount: number;
  transfer_source?: "mobile" | "account" | "qr";
  qr_token_id?: string;
  qr_payload?: string;
  from_gallery?: boolean;
};

export type RecipientLookup = {
  member_id: string;
  member_name: string;
  account_id: string;
  masked_account_number: string;
};

export type SavedBeneficiary = {
  id: string;
  member_id: string;
  account_id: string;
  member_name: string;
  nickname: string | null;
  masked_account_number: string;
  is_eligible: boolean;
  cooling_until: string | null;
};

export type TransferPreview = {
  sender_account_id: string;
  sender_masked_account: string;
  available_balance: number;
  min_balance_lock_enabled: boolean;
  min_balance_lock_amount: number;
  available_transferable_balance: number;
  remaining_balance: number;
  receiver_member_id: string;
  receiver_name: string;
  receiver_account_id: string;
  receiver_masked_account: string;
  amount: number;
  fee_amount: number;
  total_debit: number;
  require_mpin: boolean;
};

export type MemberTransferItem = {
  id: string;
  reference_number: string;
  direction: "debit" | "credit";
  amount: number;
  fee_amount: number;
  total_debit: number;
  status: string;
  description: string | null;
  sender_name: string;
  sender_masked_account: string;
  receiver_name: string;
  receiver_masked_account: string;
  created_at: string;
};

export type TransferReceiptPayload = {
  id: string;
  reference_number: string;
  voucher_number: string | null;
  transaction_at: string;
  sender_name: string;
  sender_masked_account: string;
  receiver_name: string;
  receiver_masked_account: string;
  amount: number;
  fee_amount: number;
  total_debit: number;
  status: string;
  description: string | null;
  society: {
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

export const memberTransferApi = {
  mpinStatus: () => apiRequest<MpinStatus>("/member/mpin/status", { token: getMemberToken() }),
  setupMpin: (mpin: string, portalPassword: string) =>
    apiRequest<{ ok: boolean; message: string }>("/member/mpin/setup", {
      method: "POST",
      body: { mpin, portal_password: portalPassword },
      token: getMemberToken(),
    }),
  verifyMpin: (payload: {
    mpin: string;
    receiver_member_id?: string;
    receiver_account_id?: string;
    amount?: number;
  }) =>
    apiRequest<{ ok: boolean; verified: boolean; authorization_token?: string }>("/member/mpin/verify", {
      method: "POST",
      body: payload,
      token: getMemberToken(),
    }),
  changeMpin: (currentMpin: string, newMpin: string) =>
    apiRequest<{ ok: boolean; message: string }>("/member/mpin/change", {
      method: "POST",
      body: { current_mpin: currentMpin, new_mpin: newMpin },
      token: getMemberToken(),
    }),
  resetMpin: (portalPassword: string, memberNumber: string, newMpin: string) =>
    apiRequest<{ ok: boolean; message: string }>("/member/mpin/reset", {
      method: "POST",
      body: { portal_password: portalPassword, member_number: memberNumber, new_mpin: newMpin },
      token: getMemberToken(),
    }),
  findRecipient: (type: "mobile" | "account", value: string) =>
    apiRequest<RecipientLookup>(
      `/member/transfer/recipient?type=${encodeURIComponent(type)}&value=${encodeURIComponent(value)}`,
      { token: getMemberToken() },
    ),
  previewTransfer: (payload: TransferDestination) =>
    apiRequest<TransferPreview>("/member/transfer/preview", {
      method: "POST",
      body: payload,
      token: getMemberToken(),
    }),
  executeTransfer: (
    payload: TransferDestination & {
      mpin?: string | undefined;
      authorization_token?: string | undefined;
      idempotency_key: string;
      description?: string | undefined;
    },
  ) =>
    apiRequest<{ ok: boolean; transfer: MemberTransferItem; idempotent: boolean }>("/member/transfer/execute", {
      method: "POST",
      body: payload,
      token: getMemberToken(),
    }),
  history: (page = 1, pageSize = 20) =>
    apiRequest<{ total: number; page: number; pageSize: number; rows: MemberTransferItem[] }>(
      `/member/transfer/history?page=${page}&pageSize=${pageSize}`,
      { token: getMemberToken() },
    ),
  receipt: (transferId: string) =>
    apiRequest<TransferReceiptPayload>(`/member/transfer/${encodeURIComponent(transferId)}/receipt`, {
      token: getMemberToken(),
    }),
  raiseDispute: (transferId: string, reason: string) =>
    apiRequest<{ ok: boolean; id: string; message: string }>(
      `/member/transfer/${encodeURIComponent(transferId)}/dispute`,
      { method: "POST", body: { reason }, token: getMemberToken() },
    ),
  listBeneficiaries: () =>
    apiRequest<SavedBeneficiary[]>("/member/beneficiaries", { token: getMemberToken() }),
  addBeneficiary: (payload: { beneficiary_member_id: string; beneficiary_account_id: string; nickname?: string }) =>
    apiRequest<{ ok: boolean; id: string }>("/member/beneficiaries", {
      method: "POST",
      body: payload,
      token: getMemberToken(),
    }),
  deleteBeneficiary: (id: string) =>
    apiRequest<{ ok: boolean }>(`/member/beneficiaries/${encodeURIComponent(id)}`, {
      method: "DELETE",
      token: getMemberToken(),
    }),
  notifications: async () => {
    const res = await apiRequest<
      | Array<{
          id: string;
          transfer_id: string | null;
          title: string;
          message: string;
          is_read: number | boolean;
          created_at: string;
        }>
      | {
          unread_count?: number;
          items: Array<{
            id: string;
            transfer_id: string | null;
            title: string;
            message: string;
            is_read: number | boolean;
            created_at: string;
          }>;
        }
    >("/member/notifications", { token: getMemberToken() });
    const items = Array.isArray(res) ? res : (res?.items ?? []);
    const total = Array.isArray(res) ? undefined : res?.unread_count;
    return { items, unreadCount: total ?? items.filter((item) => !item.is_read).length };
  },
  markNotificationRead: (id: string) =>
    apiRequest<{ ok: boolean }>(`/member/notifications/${encodeURIComponent(id)}/read`, {
      method: "POST",
      body: {},
      token: getMemberToken(),
    }),
  getConsent: () =>
    apiRequest<{
      accepted: boolean;
      version: string;
      accepted_at: string | null;
    }>("/member/transfer/consent", { token: getMemberToken() }),
  acceptConsent: () =>
    apiRequest<{ ok: boolean; accepted: boolean; version: string }>("/member/transfer/consent", {
      method: "POST",
      body: { accepted: true },
      token: getMemberToken(),
    }),
};

/* ------------------------------------------------------------- Admin Panel */

export type FundTransferSettings = {
  is_enabled: boolean;
  min_amount: number;
  max_amount: number;
  daily_limit: number;
  monthly_limit: number;
  daily_txn_limit: number;
  monthly_txn_limit: number;
  charge_type: "flat" | "percent";
  charge_value: number;
  require_mpin: boolean;
  beneficiary_cooling_minutes: number;
  high_risk_threshold: number;
  min_balance_lock_enabled: boolean;
  min_balance_lock_amount: number;
  currency?: string;
};

export const adminTransferApi = {
  dashboard: () => api.get("/admin/transfers/dashboard"),
  list: (params: Record<string, string | number | undefined>) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== "") qs.set(k, String(v));
    }
    return api.get(`/admin/transfers?${qs.toString()}`);
  },
  detail: (id: string) => api.get(`/admin/transfers/${encodeURIComponent(id)}`),
  getSettings: () => api.get<FundTransferSettings>("/admin/transfer-settings"),
  saveSettings: (data: FundTransferSettings) => apiRequest("/admin/transfer-settings", { method: "PUT", body: data }),
  security: (search = "") => api.get(`/admin/transfers/security?search=${encodeURIComponent(search)}`),
  suspendMember: (memberId: string, reason: string) =>
    api.post(`/admin/transfers/security/${encodeURIComponent(memberId)}/suspend`, { reason }),
  unlockMember: (memberId: string) =>
    api.post(`/admin/transfers/security/${encodeURIComponent(memberId)}/unlock`, {}),
  disputes: () => api.get("/admin/transfers/disputes"),
  review: (id: string, decision: "approve" | "flag", notes: string) =>
    api.post(`/admin/transfers/${encodeURIComponent(id)}/review`, { decision, notes }),
  reverse: (id: string, reason: string, dispute_id?: string) =>
    api.post(`/admin/transfers/${encodeURIComponent(id)}/reverse`, { reason, dispute_id }),
  reports: (from?: string, to?: string) => {
    const qs = new URLSearchParams();
    if (from) qs.set("from", from);
    if (to) qs.set("to", to);
    return api.get(`/admin/transfers/reports?${qs.toString()}`);
  },
};

export const adminNotificationsApi = {
  providers: () => api.get<any>("/admin/notifications/providers"),
  list: (params: { channel?: string; status?: string; pageSize?: number } = {}) => {
    const qs = new URLSearchParams();
    if (params.channel && params.channel !== "all") qs.set("channel", params.channel);
    if (params.status && params.status !== "all") qs.set("status", params.status);
    if (params.pageSize) qs.set("pageSize", String(params.pageSize));
    return api.get<{ total: number; rows: any[]; stats: any }>(`/admin/notifications?${qs.toString()}`);
  },
  processQueue: () => api.post<{ processed: number; sent: number; retried: number; failed: number }>("/admin/notifications/process", {}),
  retry: (id: string) => api.post<{ ok: boolean }>(`/admin/notifications/${encodeURIComponent(id)}/retry`, {}),
};

export const adminComplianceApi = {
  list: () => api.get<{ documents: any[]; counts: any; is_legally_cleared: boolean }>("/admin/compliance"),
  submit: (docKey: string, payload: { version?: string; summary?: string; document_path?: string }) =>
    api.post<{ ok: boolean }>(`/admin/compliance/${encodeURIComponent(docKey)}/submit`, payload),
  review: (
    docKey: string,
    payload: {
      status: "pending_review" | "documents_submitted" | "under_legal_review" | "approved" | "rejected" | "expired_approval";
      reviewer_name?: string;
      approval_ref?: string;
      expires_at?: string;
      review_notes?: string;
    },
  ) => api.post<{ ok: boolean }>(`/admin/compliance/${encodeURIComponent(docKey)}/review`, payload),
  consents: () => api.get<{ rows?: any[]; consents?: any[] }>("/admin/compliance/consents"),
};
