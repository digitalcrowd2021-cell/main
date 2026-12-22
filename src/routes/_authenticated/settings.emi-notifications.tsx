import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Play, Save, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app-shell";
import { useSession } from "@/hooks/use-session";
import { useInvalidateStaffEmiQueries } from "@/hooks/use-staff-emi-notifications";
import {
  getStaffEmiSettingsAdmin,
  getStaffEmiSettingsAudit,
  triggerStaffEmiCycleAdmin,
  updateStaffEmiSettingsAdmin,
} from "@/lib/staff-emi-notifications.functions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateTime } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/settings/emi-notifications")({
  head: () => ({
    meta: [
      { title: "EMI Notification Settings | Unity Co-operative Society" },
      { name: "description", content: "Super Admin configuration for Staff Portal EMI reminders and overdue alerts." },
    ],
  }),
  component: StaffEmiSettingsPage,
});

function StaffEmiSettingsPage() {
  const { roles } = useSession();
  const isSuperAdmin = roles.includes("super_admin");
  const queryClient = useQueryClient();
  const invalidateStaffEmi = useInvalidateStaffEmiQueries();

  const fetchSettings = useServerFn(getStaffEmiSettingsAdmin);
  const saveSettings = useServerFn(updateStaffEmiSettingsAdmin);
  const fetchAudit = useServerFn(getStaffEmiSettingsAudit);
  const runCycle = useServerFn(triggerStaffEmiCycleAdmin);

  const settingsQuery = useQuery({
    queryKey: ["staff-emi-settings-admin"],
    queryFn: () => fetchSettings({}),
    enabled: isSuperAdmin,
  });

  const auditQuery = useQuery({
    queryKey: ["staff-emi-settings-audit"],
    queryFn: () => fetchAudit({}),
    enabled: isSuperAdmin,
  });

  const [form, setForm] = useState({
    enabled: true,
    login_popup_enabled: true,
    bell_enabled: true,
    upcoming_enabled: true,
    upcoming_days_before: 1,
    morning_reminder_time: "08:00",
    evening_pending_time: "17:00",
    overdue_frequency_days: "1,3,7,30",
    minor_overdue_max_days: 3,
    moderate_overdue_max_days: 7,
    serious_overdue_max_days: 29,
    critical_overdue_min_days: 30,
    partial_payment_alerts: true,
    payment_confirmation_alerts: true,
    reversal_alerts: true,
    followup_reminders_enabled: true,
    default_snooze_minutes: 30,
    auto_refresh_seconds: 60,
    popup_frequency: "once_per_day" as "once_per_day" | "every_login" | "disabled",
    retention_days: 90,
    staff_visibility: "all_staff" as "all_staff" | "assigned_only",
  });

  useEffect(() => {
    const d = settingsQuery.data;
    if (!d) return;
    setForm({
      enabled: Boolean(d.enabled),
      login_popup_enabled: Boolean(d.login_popup_enabled),
      bell_enabled: Boolean(d.bell_enabled),
      upcoming_enabled: Boolean(d.upcoming_enabled),
      upcoming_days_before: Number(d.upcoming_days_before ?? 1),
      morning_reminder_time: d.morning_reminder_time || "08:00",
      evening_pending_time: d.evening_pending_time || "17:00",
      overdue_frequency_days: d.overdue_frequency_days || "1,3,7,30",
      minor_overdue_max_days: Number(d.minor_overdue_max_days ?? 3),
      moderate_overdue_max_days: Number(d.moderate_overdue_max_days ?? 7),
      serious_overdue_max_days: Number(d.serious_overdue_max_days ?? 29),
      critical_overdue_min_days: Number(d.critical_overdue_min_days ?? 30),
      partial_payment_alerts: Boolean(d.partial_payment_alerts),
      payment_confirmation_alerts: Boolean(d.payment_confirmation_alerts),
      reversal_alerts: Boolean(d.reversal_alerts),
      followup_reminders_enabled: Boolean(d.followup_reminders_enabled),
      default_snooze_minutes: Number(d.default_snooze_minutes ?? 30),
      auto_refresh_seconds: Number(d.auto_refresh_seconds ?? 60),
      popup_frequency: d.popup_frequency || "once_per_day",
      retention_days: Number(d.retention_days ?? 90),
      staff_visibility: d.staff_visibility || "all_staff",
    });
  }, [settingsQuery.data]);

  const saveMutation = useMutation({
    mutationFn: () => saveSettings({ data: form }),
    onSuccess: async () => {
      toast.success("EMI Notification Settings saved");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["staff-emi-settings-admin"] }),
        queryClient.invalidateQueries({ queryKey: ["staff-emi-settings-audit"] }),
        queryClient.invalidateQueries({ queryKey: ["staff-emi-config"] }),
        invalidateStaffEmi(),
      ]);
    },
    onError: (err: Error) => toast.error(err.message || "Failed to save settings"),
  });

  const cycleMutation = useMutation({
    mutationFn: () => runCycle({}),
    onSuccess: async (res) => {
      toast.success(`Reminder check complete — ${res.created} new alert(s) created`);
      await invalidateStaffEmi();
    },
    onError: (err: Error) => toast.error(err.message || "Failed to run reminder check"),
  });

  if (!isSuperAdmin) {
    return (
      <Card className="mx-auto mt-10 max-w-md">
        <CardContent className="flex flex-col items-center gap-2 p-8 text-center">
          <ShieldAlert className="size-8 text-destructive" />
          <p className="text-base font-semibold">Super Admin Access Required</p>
          <p className="text-sm text-muted-foreground">
            Only Super Admin can view or modify Staff Portal EMI Notification Settings.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="EMI Notification Settings"
        description="Configure website-based Staff Portal EMI reminders, overdue classification thresholds, login popup, and auto-refresh behavior."
        actions={
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={cycleMutation.isPending}
              onClick={() => cycleMutation.mutate()}
            >
              <Play className="mr-1.5 size-4" />
              {cycleMutation.isPending ? "Checking…" : "Run Reminder Check"}
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={saveMutation.isPending || settingsQuery.isLoading}
              onClick={() => saveMutation.mutate()}
            >
              <Save className="mr-1.5 size-4" />
              {saveMutation.isPending ? "Saving…" : "Save Settings"}
            </Button>
          </div>
        }
      />

      {settingsQuery.isLoading ? (
        <Skeleton className="h-96 w-full" />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">General & Delivery Controls</CardTitle>
              <CardDescription>In-app Staff Portal notifications only (no Firebase, SMS, or WhatsApp).</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {(
                [
                  ["enabled", "Enable Staff EMI Notifications"],
                  ["login_popup_enabled", "Enable Staff Login Reminder Popup"],
                  ["bell_enabled", "Enable Header Notification Bell"],
                  ["upcoming_enabled", "Enable Upcoming EMI Reminders"],
                  ["partial_payment_alerts", "Enable Partial Payment Alerts"],
                  ["payment_confirmation_alerts", "Enable Payment Confirmation Alerts"],
                  ["reversal_alerts", "Enable Reversal / Bounce Alerts"],
                  ["followup_reminders_enabled", "Enable Follow-up Due Reminders"],
                ] as Array<[keyof typeof form, string]>
              ).map(([key, label]) => (
                <label key={String(key)} className="flex items-center justify-between rounded-md border px-3 py-2">
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(form[key])}
                    onChange={(e) => setForm((f) => ({ ...f, [key as string]: e.target.checked }))}
                    className="size-4 accent-primary"
                  />
                </label>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Schedules, Overdue Thresholds & Visibility</CardTitle>
              <CardDescription>All reminder schedules evaluate in Asia/Kolkata (IST).</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
              <div>
                <Label>Upcoming Days Before</Label>
                <Input
                  type="number"
                  min={1}
                  max={30}
                  value={form.upcoming_days_before}
                  onChange={(e) => setForm((f) => ({ ...f, upcoming_days_before: Number(e.target.value) }))}
                />
              </div>

              <div>
                <Label>Overdue Reminder Days (CSV)</Label>
                <Input
                  value={form.overdue_frequency_days}
                  onChange={(e) => setForm((f) => ({ ...f, overdue_frequency_days: e.target.value }))}
                  placeholder="1,3,7,30"
                />
              </div>

              <div>
                <Label>Morning Due Reminder (IST)</Label>
                <Input
                  type="time"
                  value={form.morning_reminder_time}
                  onChange={(e) => setForm((f) => ({ ...f, morning_reminder_time: e.target.value }))}
                />
              </div>

              <div>
                <Label>Evening Pending Alert (IST)</Label>
                <Input
                  type="time"
                  value={form.evening_pending_time}
                  onChange={(e) => setForm((f) => ({ ...f, evening_pending_time: e.target.value }))}
                />
              </div>

              <div>
                <Label>Minor Overdue Max Days</Label>
                <Input
                  type="number"
                  min={1}
                  value={form.minor_overdue_max_days}
                  onChange={(e) => setForm((f) => ({ ...f, minor_overdue_max_days: Number(e.target.value) }))}
                />
              </div>

              <div>
                <Label>Moderate Overdue Max Days</Label>
                <Input
                  type="number"
                  min={2}
                  value={form.moderate_overdue_max_days}
                  onChange={(e) => setForm((f) => ({ ...f, moderate_overdue_max_days: Number(e.target.value) }))}
                />
              </div>

              <div>
                <Label>Serious Overdue Max Days</Label>
                <Input
                  type="number"
                  min={3}
                  value={form.serious_overdue_max_days}
                  onChange={(e) => setForm((f) => ({ ...f, serious_overdue_max_days: Number(e.target.value) }))}
                />
              </div>

              <div>
                <Label>Critical Overdue Min Days</Label>
                <Input
                  type="number"
                  min={4}
                  value={form.critical_overdue_min_days}
                  onChange={(e) => setForm((f) => ({ ...f, critical_overdue_min_days: Number(e.target.value) }))}
                />
              </div>

              <div>
                <Label>Default Snooze (minutes)</Label>
                <Input
                  type="number"
                  min={5}
                  max={240}
                  value={form.default_snooze_minutes}
                  onChange={(e) => setForm((f) => ({ ...f, default_snooze_minutes: Number(e.target.value) }))}
                />
              </div>

              <div>
                <Label>Auto-Refresh Interval (seconds)</Label>
                <Input
                  type="number"
                  min={15}
                  max={600}
                  value={form.auto_refresh_seconds}
                  onChange={(e) => setForm((f) => ({ ...f, auto_refresh_seconds: Number(e.target.value) }))}
                />
              </div>

              <div>
                <Label>Popup Frequency</Label>
                <select
                  className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                  value={form.popup_frequency}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, popup_frequency: e.target.value as typeof form.popup_frequency }))
                  }
                >
                  <option value="once_per_day">Once per day</option>
                  <option value="every_login">Every login</option>
                  <option value="disabled">Disabled</option>
                </select>
              </div>

              <div>
                <Label>Staff Visibility</Label>
                <select
                  className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                  value={form.staff_visibility}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, staff_visibility: e.target.value as typeof form.staff_visibility }))
                  }
                >
                  <option value="all_staff">All authorized staff</option>
                  <option value="assigned_only">Assigned staff only</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <Label>Notification Retention Period (days)</Label>
                <Input
                  type="number"
                  min={7}
                  max={730}
                  value={form.retention_days}
                  onChange={(e) => setForm((f) => ({ ...f, retention_days: Number(e.target.value) }))}
                />
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Audit History */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Settings Audit History</CardTitle>
        </CardHeader>
        <CardContent>
          {(auditQuery.data ?? []).length === 0 ? (
            <p className="text-xs text-muted-foreground">No changes recorded yet.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {(auditQuery.data ?? []).map((a) => (
                <div key={a.id} className="flex items-center justify-between rounded border px-3 py-2">
                  <span>{a.description}</span>
                  <span className="text-muted-foreground">
                    {a.actor_name || "Super Admin"} • {formatDateTime(a.created_at)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
