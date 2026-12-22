import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireApiAuth } from "./api-middleware";

export type StaffEmiConfig = {
  enabled: boolean;
  login_popup_enabled: boolean;
  bell_enabled: boolean;
  upcoming_days_before: number;
  default_snooze_minutes: number;
  auto_refresh_seconds: number;
  popup_frequency: "once_per_day" | "every_login" | "disabled";
  staff_visibility: "all_staff" | "assigned_only";
};

export type StaffEmiSummary = {
  ist_today: string;
  todays_total_scheduled_count: number;
  todays_total_scheduled_amount: number;
  todays_collected_count: number;
  todays_collected_amount: number;
  todays_remaining_count: number;
  todays_remaining_amount: number;
  overdue_count: number;
  overdue_amount: number;
  overdue_members_count: number;
  upcoming_count: number;
  upcoming_amount: number;
  tomorrows_upcoming_count: number;
  tomorrows_upcoming_amount: number;
  partial_count: number;
  partial_pending_amount: number;
};

export type StaffEmiRow = {
  id: string;
  schedule_id: string | null;
  installment_no?: number;
  loan_id: string;
  member_id: string;
  member_number: string;
  member_name: string;
  mobile: string;
  loan_account_number: string;
  loan_product_name: string;
  repayment_frequency: string;
  emi_date: string;
  scheduled_emi_amount: number;
  paid_amount: number;
  pending_amount: number;
  overdue_days: number;
  payment_status: "paid" | "partial" | "overdue" | "due_today" | "upcoming";
  severity: "none" | "minor" | "moderate" | "serious" | "critical";
  severity_label: string;
  assigned_staff_id: string | null;
  assigned_staff_name: string;
  receipt_number?: string;
  payment_mode?: string;
};

export type StaffEmiNotification = {
  id: string;
  event_type: string;
  severity: string;
  title: string;
  description: string;
  member_id: string | null;
  loan_id: string | null;
  schedule_id: string | null;
  due_date: string | null;
  amount: number;
  overdue_days: number;
  action_url: string | null;
  created_at: string;
  is_read: boolean;
  read_at: string | null;
};

export type StaffEmiPopupPayload = {
  should_show: boolean;
  reason: string;
  default_snooze_minutes: number;
  summary: StaffEmiSummary;
};

export type LoanFollowup = {
  id: string;
  member_id: string;
  loan_id: string;
  schedule_id: string | null;
  status: string;
  remarks: string | null;
  promised_payment_date: string | null;
  next_followup_date: string | null;
  followup_by: string;
  followup_by_name: string | null;
  created_at: string;
};

export type StaffEmiSettings = {
  id: string;
  society_id: string;
  enabled: number | boolean;
  login_popup_enabled: number | boolean;
  bell_enabled: number | boolean;
  upcoming_enabled: number | boolean;
  upcoming_days_before: number;
  morning_reminder_time: string;
  evening_pending_time: string;
  overdue_frequency_days: string;
  minor_overdue_max_days: number;
  moderate_overdue_max_days: number;
  serious_overdue_max_days: number;
  critical_overdue_min_days: number;
  partial_payment_alerts: number | boolean;
  payment_confirmation_alerts: number | boolean;
  reversal_alerts: number | boolean;
  followup_reminders_enabled: number | boolean;
  default_snooze_minutes: number;
  auto_refresh_seconds: number;
  popup_frequency: "once_per_day" | "every_login" | "disabled";
  retention_days: number;
  staff_visibility: "all_staff" | "assigned_only";
};

export const getStaffEmiConfig = createServerFn({ method: "GET" })
  .middleware([requireApiAuth])
  .handler(async ({ context }) => context.api.get<StaffEmiConfig>("/staff-emi/config"));

export const getStaffEmiSummary = createServerFn({ method: "GET" })
  .middleware([requireApiAuth])
  .handler(async ({ context }) => context.api.get<StaffEmiSummary>("/staff-emi/summary"));

export const listStaffEmiReminders = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) =>
    z
      .object({
        tab: z.enum(["today", "upcoming", "overdue", "partial", "completed"]).default("today"),
        page: z.number().int().min(1).default(1),
        limit: z.number().int().min(10).max(100).default(25),
        search: z.string().optional(),
        product_id: z.string().optional(),
        frequency: z.string().optional(),
        status: z.string().optional(),
        overdue_bucket: z.string().optional(),
        assigned_staff_id: z.string().optional(),
        date_from: z.string().optional(),
        date_to: z.string().optional(),
      })
      .parse(input ?? {}),
  )
  .handler(async ({ data, context }) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(data)) {
      if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
    }
    return context.api.get<{
      tab: string;
      ist_today: string;
      total: number;
      page: number;
      limit: number;
      rows: StaffEmiRow[];
    }>(`/staff-emi/list?${qs.toString()}`);
  });

export const getStaffEmiFiltersMeta = createServerFn({ method: "GET" })
  .middleware([requireApiAuth])
  .handler(async ({ context }) =>
    context.api.get<{
      products: Array<{ id: string; code: string; name: string; repayment_frequency: string }>;
      staff: Array<{ id: string; full_name: string; email: string }>;
    }>("/staff-emi/filters-meta"),
  );

export const listStaffNotifications = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) =>
    z.object({ limit: z.number().int().default(25), unread_only: z.boolean().optional() }).parse(input ?? {}),
  )
  .handler(async ({ data, context }) => {
    const qs = new URLSearchParams({ limit: String(data.limit) });
    if (data.unread_only) qs.set("unread_only", "true");
    return context.api.get<{
      bell_enabled: boolean;
      unread_count: number;
      notifications: StaffEmiNotification[];
    }>(`/staff-emi/notifications?${qs.toString()}`);
  });

export const markStaffNotificationRead = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) =>
    context.api.post<{ ok: boolean }>(`/staff-emi/notifications/${data.id}/read`, {}),
  );

export const markAllStaffNotificationsRead = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .handler(async ({ context }) =>
    context.api.post<{ marked: number }>("/staff-emi/notifications/read-all", {}),
  );

export const getStaffEmiPopup = createServerFn({ method: "GET" })
  .middleware([requireApiAuth])
  .handler(async ({ context }) => context.api.get<StaffEmiPopupPayload>("/staff-emi/popup"));

export const postStaffEmiPopupAction = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) =>
    z
      .object({
        action: z.enum(["shown", "snooze", "dismiss"]),
        snooze_minutes: z.number().int().min(1).max(480).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => context.api.post<{ ok: boolean }>("/staff-emi/popup/action", data));

export const listLoanFollowups = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) => z.object({ loan_id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) =>
    context.api.get<LoanFollowup[]>(`/staff-emi/followups?loan_id=${encodeURIComponent(data.loan_id)}`),
  );

export const createLoanFollowup = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) =>
    z
      .object({
        loan_id: z.string().uuid(),
        schedule_id: z.string().uuid().optional().nullable(),
        status: z.enum([
          "member_contacted",
          "promised_to_pay",
          "not_reachable",
          "followup_scheduled",
          "payment_collected",
          "escalated_to_admin",
        ]),
        remarks: z.string().max(1000).optional().nullable(),
        promised_payment_date: z.string().optional().nullable(),
        next_followup_date: z.string().optional().nullable(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => context.api.post<LoanFollowup>("/staff-emi/followups", data));

export const getStaffEmiSettingsAdmin = createServerFn({ method: "GET" })
  .middleware([requireApiAuth])
  .handler(async ({ context }) => context.api.get<StaffEmiSettings>("/staff-emi/settings"));

export const updateStaffEmiSettingsAdmin = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) => z.record(z.string(), z.unknown()).parse(input))
  .handler(async ({ data, context }) => context.api.patch<StaffEmiSettings>("/staff-emi/settings", data));

export const getStaffEmiSettingsAudit = createServerFn({ method: "GET" })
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
    >("/staff-emi/settings/audit"),
  );

export const triggerStaffEmiCycleAdmin = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .handler(async ({ context }) => context.api.post<{ created: number; skipped: boolean }>("/staff-emi/run-cycle", {}));
