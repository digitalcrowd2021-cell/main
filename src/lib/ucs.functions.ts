import { api } from "./api";

export interface UcsSettings {
  id: string;
  society_id: string;
  enabled: number | boolean;
  initial_score: number;
  max_score: number;
  min_score: number;
  first_assessment_days: number;
  cycle_days: number;
  daily_deposit_leaves: number;
  missed_deposit_penalty: number;
  missed_emi_penalty: number;
  loan_default_penalty: number;
  emi_grace_days: number;
  historical_enrolment_policy: "fresh_observation" | "manual_review";
  auto_notify_eligibility: number | boolean;
}

export interface UcsProfile {
  id: string;
  society_id: string;
  member_id: string;
  member_number: string;
  full_name: string;
  joined_date: string;
  mobile: string;
  enrolment_date: string;
  observation_start_date: string;
  initial_score: number;
  current_score: number;
  previous_score: number | null;
  first_assessment_date: string;
  last_assessment_date: string | null;
  next_assessment_date: string;
  total_deducted_points: number;
  assessment_status: "observation" | "assessed" | "frozen";
  eligibility_status: "not_eligible" | "pending_review" | "approved" | "hold" | "rejected" | "revoked";
  matched_tier_id: string | null;
  tier_name: string | null;
  approved_limit: number | null;
  eligibility_remarks: string | null;
  notification_authorized: number;
  notification_sent_at: string | null;
}

export interface UcsOverviewResponse {
  settings: UcsSettings;
  stats: {
    total_enrolled: number;
    in_observation: number;
    assessed: number;
    eligible_approved: number;
    pending_review: number;
    avg_score: number | null;
  };
  recentRuns: Array<{
    id: string;
    job_type: string;
    run_key: string;
    status: string;
    members_processed: number;
    assessments_created: number;
    started_at: string;
    completed_at: string | null;
  }>;
}

export const ucsApi = {
  getOverview: () => api.get<UcsOverviewResponse>("/ucs/overview"),
  getSettings: () => api.get<{ settings: UcsSettings }>("/ucs/settings"),
  updateSettings: (body: Partial<UcsSettings>) => api.patch<{ settings: UcsSettings }>("/ucs/settings", body),
  listMembers: (params: { search?: string | undefined; status?: string | undefined; eligibility?: string | undefined } = {}) => {
    const qs = new URLSearchParams();
    if (params.search) qs.set("search", params.search);
    if (params.status) qs.set("status", params.status);
    if (params.eligibility) qs.set("eligibility", params.eligibility);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return api.get<{ members: UcsProfile[] }>(`/ucs/members${suffix}`);
  },
  getMemberDetail: (memberId: string) => api.get<any>(`/ucs/members/${memberId}`),
  enrolMembers: (body: { memberIds?: string[]; observationStartDate?: string } = {}) =>
    api.post<{ enrolledCount: number; totalChecked: number }>("/ucs/enrol", body),
  runAssessments: (asOfDate?: string) =>
    api.post<{ runDate: string; processed: number; assessed: number; skippedDisabled: number }>("/ucs/assessments/run", {
      asOfDate: asOfDate || undefined,
    }),
  manualPreview: (memberId: string, asOfDate?: string) =>
    api.post<{ preview: any }>(`/ucs/members/${memberId}/manual-preview`, { asOfDate: asOfDate || undefined }),
  manualConfirm: (memberId: string, body: { reason: string; asOfDate?: string }) =>
    api.post<any>(`/ucs/members/${memberId}/manual-confirm`, body),
  listAssessments: () => api.get<{ assessments: any[] }>("/ucs/assessments"),
  listEvents: () => api.get<{ events: any[] }>("/ucs/events"),
  confirmDefault: (body: { member_id: string; loan_application_id: string; event_date?: string; reason: string }) =>
    api.post<any>("/ucs/defaults/confirm", body),
  applyAdjustment: (body: {
    member_id: string;
    event_type: "manual_adjustment" | "waiver";
    points_delta?: number;
    target_event_id?: string;
    reason: string;
  }) => api.post<any>("/ucs/adjustments", body),
  listTiers: () => api.get<{ tiers: any[]; loanProducts: any[] }>("/ucs/tiers"),
  saveTier: (body: any) => api.post<{ tier: any }>("/ucs/tiers", body),
  decideEligibility: (
    memberId: string,
    body: {
      decision: "pending_review" | "approved" | "hold" | "rejected" | "revoked";
      tier_id?: string | null;
      approved_limit?: number | null;
      remarks: string;
      authorize_notification?: boolean;
      is_exception?: boolean;
    },
  ) => api.post<{ decision: string; notificationDispatched: boolean }>(`/ucs/members/${memberId}/eligibility`, body),
  listAuditLogs: () => api.get<{ logs: any[] }>("/ucs/audit"),
};
