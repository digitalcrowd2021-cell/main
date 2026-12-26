import { api, apiRequest } from "@/lib/api";
import { getMemberToken } from "@/lib/member-session";

export type AdPlacement = "top_banner" | "featured_offers";
export type AdEmiFrequency = "daily" | "weekly" | "monthly";
export type AdStatus = "draft" | "scheduled" | "active" | "inactive" | "expired" | "archived";
export type AdNotificationStatus =
  | "not_sent"
  | "pending"
  | "processing"
  | "sent_to_push_service"
  | "partially_failed"
  | "failed";

export type AdvertisementRow = {
  id: string;
  society_id: string;
  title: string;
  description: string | null;
  redirect_url: string | null;
  offer_label: string | null;
  price_amount: number | null;
  emi_amount: number | null;
  emi_frequency: AdEmiFrequency | null;
  placement: AdPlacement;
  display_priority: number;
  start_at: string;
  expiry_at: string | null;
  status: AdStatus;
  published_at: string | null;
  published_by: string | null;
  published_by_name: string | null;
  notification_status: AdNotificationStatus;
  notification_dispatched_at: string | null;
  notification_job_id: string | null;
  notification_total_members: number;
  notification_push_queued: number;
  notification_push_sent: number;
  notification_push_failed: number;
  notification_last_error: string | null;
  created_by: string | null;
  created_by_name: string | null;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
  thumb_url: string;
  image_url: string;
  public_image_url: string;
};

export type AdvertisementCounts = {
  total: number;
  active: number;
  scheduled: number;
  inactive: number;
  expired: number;
  draft: number;
  archived: number;
};

export type MemberAdItem = {
  id: string;
  title: string;
  description: string | null;
  redirect_url: string | null;
  offer_label: string | null;
  price_amount: number | null;
  emi_amount: number | null;
  emi_frequency: AdEmiFrequency | null;
  placement: AdPlacement;
  display_priority: number;
  image_url: string;
};

export type MemberAdDetailResponse =
  | {
      active: true;
      id: string;
      title: string;
      description: string | null;
      redirect_url: string | null;
      offer_label: string | null;
      price_amount: number | null;
      emi_amount: number | null;
      emi_frequency: AdEmiFrequency | null;
      placement: AdPlacement;
      image_url: string;
    }
  | {
      active: false;
      id?: string;
      title?: string;
      status: string;
      message: string;
    };

const APPROVED_INTERNAL_ROUTES = new Set([
  "/member/dashboard",
  "/member/savings",
  "/member/deposits",
  "/member/loans",
  "/member/scan-pay",
  "/member/transfers",
  "/member/id-card",
  "/member/notifications",
  "/member/profile",
  "/member/settings",
  "/savings-account",
  "/fixed-deposit",
  "/recurring-deposit",
  "/daily-deposit",
  "/loan-services",
  "/membership",
  "/about-us",
  "/contact-us",
]);

export function validateAdRedirectUrl(
  rawUrl: string | null | undefined,
): { valid: true; normalized: string | null; isInternal: boolean } | { valid: false; error: string } {
  const trimmed = String(rawUrl ?? "").trim();
  if (!trimmed) {
    return { valid: true, normalized: null, isInternal: false };
  }
  if (trimmed.length > 500) {
    return { valid: false, error: "Redirect URL must be 500 characters or fewer." };
  }
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) {
    return { valid: false, error: "Redirect URL contains invalid characters." };
  }

  if (trimmed.startsWith("/")) {
    if (trimmed.startsWith("//") || trimmed.includes("..") || trimmed.includes("\\")) {
      return { valid: false, error: "Invalid internal Unity route." };
    }
    const basePath = trimmed.split(/[?#]/)[0] || "";
    if (!APPROVED_INTERNAL_ROUTES.has(basePath)) {
      return { valid: false, error: "Internal route is not in the approved Unity routes list." };
    }
    return { valid: true, normalized: trimmed, isInternal: true };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: "Enter a valid https:// URL or approved internal Unity route (e.g. /member/loans)." };
  }
  if (parsed.protocol !== "https:") {
    return { valid: false, error: "Only secure https:// links or approved internal Unity routes are allowed." };
  }
  if (parsed.username || parsed.password || !parsed.hostname || !parsed.hostname.includes(".")) {
    return { valid: false, error: "Redirect URL must have a valid public domain." };
  }
  return { valid: true, normalized: parsed.toString(), isInternal: false };
}

export function formatAdCurrency(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount) || amount <= 0) return "";
  const hasFraction = Math.abs(amount % 1) > 0.001;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: hasFraction ? 2 : 0,
  }).format(amount);
}

const EMI_FREQ_UNIT: Record<AdEmiFrequency, string> = {
  daily: "day",
  weekly: "week",
  monthly: "month",
};

export function formatAdEmiText(
  emiAmount: number | null | undefined,
  emiFrequency: AdEmiFrequency | null | undefined,
): string {
  const formatted = formatAdCurrency(emiAmount);
  if (!formatted) return "";
  if (emiFrequency && EMI_FREQ_UNIT[emiFrequency]) {
    return `${formatted}/${EMI_FREQ_UNIT[emiFrequency]}`;
  }
  return formatted;
}

export const advertisementsAdminApi = {
  list: (params: { status?: string; placement?: string; search?: string } = {}) => {
    const qs = new URLSearchParams();
    if (params.status) qs.set("status", params.status);
    if (params.placement) qs.set("placement", params.placement);
    if (params.search) qs.set("search", params.search);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return api.get<{ items: AdvertisementRow[]; counts: AdvertisementCounts }>(`/admin/advertisements${suffix}`);
  },
  create: (
    body:
      | FormData
      | {
          title: string;
          description?: string;
          redirect_url?: string | null;
          offer_label?: string | null;
          price_amount?: number | null;
          emi_amount?: number | null;
          emi_frequency?: AdEmiFrequency | null;
          image_data_url: string;
          placement: AdPlacement;
          display_priority: number;
          start_at?: string;
          expiry_at?: string | null;
          status: "draft" | "active" | "scheduled" | "inactive";
        },
  ) => api.post<AdvertisementRow>("/admin/advertisements", body),
  update: (
    id: string,
    body:
      | FormData
      | {
          title?: string;
          description?: string | null;
          redirect_url?: string | null;
          offer_label?: string | null;
          price_amount?: number | null;
          emi_amount?: number | null;
          emi_frequency?: AdEmiFrequency | null;
          image_data_url?: string;
          placement?: AdPlacement;
          display_priority?: number;
          start_at?: string;
          expiry_at?: string | null;
          status?: "draft" | "active" | "scheduled" | "inactive";
        },
  ) => api.patch<AdvertisementRow>(`/admin/advertisements/${id}`, body),
  changeStatus: (id: string, action: "publish" | "activate" | "deactivate" | "archive") =>
    api.post<AdvertisementRow>(`/admin/advertisements/${id}/status`, { action }),
  audit: (id: string) =>
    api.get<{ logs: Array<{ id: string; action: string; description: string; created_at: string; actor_name: string }> }>(
      `/admin/advertisements/${id}/audit`,
    ),
};

export const memberAdvertisementsApi = {
  list: () =>
    apiRequest<{ top_banner: MemberAdItem[]; featured_offers: MemberAdItem[] }>("/member/advertisements", {
      token: getMemberToken(),
    }),
  get: (id: string) =>
    apiRequest<MemberAdDetailResponse>(`/member/advertisements/${id}`, {
      token: getMemberToken(),
    }),
};
