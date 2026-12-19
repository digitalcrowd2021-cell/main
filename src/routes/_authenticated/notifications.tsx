import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Megaphone, RefreshCw, Send, Smartphone, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { api, apiRequest } from "@/lib/api";
import { useSession } from "@/hooks/use-session";
import { PageHeader } from "@/components/app-shell";
import { MemberPicker } from "@/components/member-picker";
import { formatDateTime } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const Route = createFileRoute("/_authenticated/notifications")({
  head: () => ({
    meta: [{ title: "Notification Management | Super Admin" }],
  }),
  component: AdminNotificationManagementPage,
});

function AdminNotificationManagementPage() {
  const { roles } = useSession();
  const isSuperAdmin = Array.isArray(roles) && roles.includes("super_admin");
  const queryClient = useQueryClient();

  const [logStatus, setLogStatus] = useState("all");
  const [logChannel, setLogChannel] = useState("push");

  const [pushEnabled, setPushEnabled] = useState(true);
  const [emiEnabled, setEmiEnabled] = useState(true);
  const [fdEnabled, setFdEnabled] = useState(true);
  const [dailyEnabled, setDailyEnabled] = useState(false);
  const [rdEnabled, setRdEnabled] = useState(true);
  const [reminderTime, setReminderTime] = useState("09:00");
  const [emiBefore, setEmiBefore] = useState("3,1,0");
  const [emiOverdue, setEmiOverdue] = useState("1");
  const [fdBefore, setFdBefore] = useState("7,1,0");
  const [rdBefore, setRdBefore] = useState("3,1,0");

  const [testMemberId, setTestMemberId] = useState("");
  const [annAll, setAnnAll] = useState(true);
  const [annMemberId, setAnnMemberId] = useState("");
  const [annTitle, setAnnTitle] = useState("");
  const [annMessage, setAnnMessage] = useState("");

  const overviewQuery = useQuery({
    queryKey: ["admin-notif-overview"],
    enabled: isSuperAdmin,
    queryFn: () => api.get<any>("/admin/notifications/overview"),
  });

  const logsQuery = useQuery({
    queryKey: ["admin-notif-logs", logStatus, logChannel],
    enabled: isSuperAdmin,
    queryFn: () =>
      api.get<any>(`/admin/notifications/logs?status=${encodeURIComponent(logStatus)}&channel=${encodeURIComponent(logChannel)}`),
  });

  useEffect(() => {
    const s = overviewQuery.data?.settings;
    if (s) {
      setPushEnabled(!!s.push_enabled);
      setEmiEnabled(!!s.emi_reminders_enabled);
      setFdEnabled(!!s.fd_reminders_enabled);
      setDailyEnabled(!!s.daily_reminders_enabled);
      setRdEnabled(!!s.rd_reminders_enabled);
      setReminderTime(s.reminder_time_ist || "09:00");
      setEmiBefore(s.emi_days_before || "3,1,0");
      setEmiOverdue(s.emi_overdue_days || "1");
      setFdBefore(s.fd_days_before || "7,1,0");
      setRdBefore(s.rd_days_before || "3,1,0");
    }
  }, [overviewQuery.data?.settings]);

  const saveSettingsMut = useMutation({
    mutationFn: () =>
      apiRequest("/admin/notifications/settings", {
        method: "PUT",
        body: {
          push_enabled: pushEnabled,
          emi_reminders_enabled: emiEnabled,
          fd_reminders_enabled: fdEnabled,
          rd_reminders_enabled: rdEnabled,
          daily_reminders_enabled: dailyEnabled,
          reminder_time_ist: reminderTime,
          emi_days_before: emiBefore,
          emi_overdue_days: emiOverdue,
          fd_days_before: fdBefore,
          rd_days_before: rdBefore,
        },
      }),
    onSuccess: () => {
      toast.success("Notification & reminder settings saved");
      void queryClient.invalidateQueries({ queryKey: ["admin-notif-overview"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const toggleTplMut = useMutation({
    mutationFn: ({ eventKey, isEnabled }: { eventKey: string; isEnabled: boolean }) =>
      apiRequest(`/admin/notifications/templates/${eventKey}`, {
        method: "PUT",
        body: { is_enabled: isEnabled },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin-notif-overview"] });
    },
  });

  const retryMut = useMutation({
    mutationFn: () => api.post<any>("/admin/notifications/retry-failed", {}),
    onSuccess: (res) => {
      toast.success(`Retried failed notifications (sent: ${res.sent ?? 0}, failed: ${res.failed ?? 0})`);
      void queryClient.invalidateQueries({ queryKey: ["admin-notif-logs"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-notif-overview"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const runRemindersMut = useMutation({
    mutationFn: () => api.post<any>("/admin/notifications/run-reminders", {}),
    onSuccess: (res) => {
      toast.success(`Reminders checked — EMI: ${res.emiSent ?? 0}, FD: ${res.fdSent ?? 0}, RD: ${res.rdSent ?? 0}, Daily: ${res.dailySent ?? 0}`);
      void queryClient.invalidateQueries({ queryKey: ["admin-notif-logs"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const testMut = useMutation({
    mutationFn: () => api.post<{ reason?: string; delivery?: { sent: number } }>("/admin/notifications/send-test", { member_id: testMemberId }),
    onSuccess: (result) => {
      if (result.delivery?.sent) toast.success(`FCM accepted ${result.delivery.sent} test push request(s). Check the device for receipt.`);
      else toast.error(result.reason === "no_registered_device" ? "No active Android device for this member." : result.reason || "FCM did not accept a push. Check delivery logs.");
      void queryClient.invalidateQueries({ queryKey: ["admin-notif-logs"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const announceMut = useMutation({
    mutationFn: () =>
      api.post<any>("/admin/notifications/announce", {
        send_to_all: annAll,
        member_ids: !annAll && annMemberId ? [annMemberId] : undefined,
        title: annTitle,
        message: annMessage,
      }),
    onSuccess: (res) => {
      toast.success(`Announcement queued for ${res.count ?? 0} member(s)`);
      setAnnTitle("");
      setAnnMessage("");
      void queryClient.invalidateQueries({ queryKey: ["admin-notif-logs"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (!isSuperAdmin) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-2 text-center">
        <ShieldAlert className="size-10 text-destructive" />
        <h1 className="text-lg font-semibold">Super Admin Access Required</h1>
      </div>
    );
  }

  const ov = overviewQuery.data;
  const templates: any[] = ov?.templates ?? [];
  const logs: any[] = logsQuery.data?.items ?? [];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Push Notification Management"
        description="Configure Firebase FCM push alerts, loan and deposit reminder schedules (Asia/Kolkata), templates, and announcements."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              loading={runRemindersMut.isPending}
              onClick={() => runRemindersMut.mutate()}
            >
              <Bell className="mr-1.5 size-4" /> Run Reminders Now
            </Button>
            <Button
              variant="outline"
              size="sm"
              loading={retryMut.isPending}
              onClick={() => retryMut.mutate()}
            >
              <RefreshCw className="mr-1.5 size-4" /> Retry Failed
            </Button>
          </div>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Firebase FCM Status</p>
            <p className="mt-1 text-lg font-semibold">
              {ov?.providers?.push?.configured ? "Configured" : "Pending Credentials"}
            </p>
            <p className="text-[11px] text-muted-foreground">{ov?.providers?.push?.project_id || "Set FIREBASE_SERVICE_ACCOUNT_JSON"}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Registered Android Devices</p>
            <p className="mt-1 flex items-center gap-1.5 text-lg font-semibold">
              <Smartphone className="size-4 text-primary" /> {ov?.devices?.active_devices ?? 0}
            </p>
            <p className="text-[11px] text-muted-foreground">{ov?.devices?.active_members ?? 0} member(s)</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Push Delivered / Sent</p>
            <p className="mt-1 text-lg font-semibold text-success">
              {(ov?.push_stats?.delivered ?? 0) + (ov?.push_stats?.sent ?? 0)}
            </p>
            <p className="text-[11px] text-muted-foreground">{ov?.push_stats?.pending ?? 0} pending</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Failed Push Deliveries</p>
            <p className="mt-1 text-lg font-semibold text-destructive">{ov?.push_stats?.failed ?? 0}</p>
            <p className="text-[11px] text-muted-foreground">Auto-retries with backoff</p>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="settings">
        <TabsList className="h-auto max-w-full flex-wrap justify-start gap-1">
          <TabsTrigger value="settings">Schedule &amp; Controls</TabsTrigger>
          <TabsTrigger value="events">Events &amp; Templates</TabsTrigger>
          <TabsTrigger value="logs">Delivery Logs</TabsTrigger>
          <TabsTrigger value="announce">Send &amp; Test</TabsTrigger>
        </TabsList>

        <TabsContent value="settings" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Push &amp; Reminder Schedule Settings</CardTitle>
              <CardDescription>Default delivery time is 09:00 AM IST (Asia/Kolkata).</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="flex items-center justify-between rounded-md border p-3">
                  <Label>Global Push Enabled</Label>
                  <Switch checked={pushEnabled} onCheckedChange={setPushEnabled} />
                </div>
                <div className="flex items-center justify-between rounded-md border p-3">
                  <Label>EMI Reminders</Label>
                  <Switch checked={emiEnabled} onCheckedChange={setEmiEnabled} />
                </div>
                <div className="flex items-center justify-between rounded-md border p-3">
                  <Label>FD Maturity Reminders</Label>
                  <Switch checked={fdEnabled} onCheckedChange={setFdEnabled} />
                </div>
                <div className="flex items-center justify-between rounded-md border p-3">
                  <Label htmlFor="daily-reminders">Daily deposit reminders</Label>
                  <Switch id="daily-reminders" checked={dailyEnabled} onCheckedChange={setDailyEnabled} />
                </div>
                <div className="flex items-center justify-between rounded-md border p-3">
                  <Label>RD Reminders</Label>
                  <Switch checked={rdEnabled} onCheckedChange={setRdEnabled} />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <div className="space-y-1">
                  <Label className="text-xs">Reminder Time (IST)</Label>
                  <Input type="time" value={reminderTime} onChange={(e) => setReminderTime(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">EMI Days Before (CSV)</Label>
                  <Input value={emiBefore} onChange={(e) => setEmiBefore(e.target.value)} placeholder="3,1,0" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">EMI Overdue Days (CSV)</Label>
                  <Input value={emiOverdue} onChange={(e) => setEmiOverdue(e.target.value)} placeholder="1" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">FD Days Before (CSV)</Label>
                  <Input value={fdBefore} onChange={(e) => setFdBefore(e.target.value)} placeholder="7,1,0" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">RD Days Before (CSV)</Label>
                  <Input value={rdBefore} onChange={(e) => setRdBefore(e.target.value)} placeholder="3,1,0" />
                </div>
              </div>

              <Button loading={saveSettingsMut.isPending} onClick={() => saveSettingsMut.mutate()}>
                Save Notification Settings
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="events" className="mt-4">
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Event</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Android Channel</TableHead>
                    <TableHead>Title &amp; Template</TableHead>
                    <TableHead className="text-right">Enabled</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {templates.map((t) => (
                    <TableRow key={t.event_key}>
                      <TableCell className="font-mono text-xs">{t.event_key}</TableCell>
                      <TableCell><Badge variant="outline" className="capitalize">{t.category}</Badge></TableCell>
                      <TableCell className="text-xs text-muted-foreground">{t.channel_id}</TableCell>
                      <TableCell className="text-xs">
                        <div className="font-medium">{t.title_tpl}</div>
                        <div className="text-muted-foreground">{t.body_tpl}</div>
                      </TableCell>
                      <TableCell className="text-right">
                        <Switch
                          checked={t.is_enabled}
                          onCheckedChange={(v) => toggleTplMut.mutate({ eventKey: t.event_key, isEnabled: v })}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="logs" className="mt-4 space-y-3">
          <div className="flex flex-wrap gap-2">
            <Select value={logChannel} onValueChange={setLogChannel}>
              <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All channels</SelectItem>
                <SelectItem value="push">FCM Push</SelectItem>
                <SelectItem value="in_app">In-App</SelectItem>
                <SelectItem value="email">Email</SelectItem>
                <SelectItem value="sms">SMS</SelectItem>
              </SelectContent>
            </Select>
            <Select value={logStatus} onValueChange={setLogStatus}>
              <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="sent">Sent</SelectItem>
                <SelectItem value="delivered">Delivered</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="failed">Failed</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Member</TableHead>
                    <TableHead>Channel / Event</TableHead>
                    <TableHead>Title</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Time</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logs.map((l) => (
                    <TableRow key={l.id}>
                      <TableCell className="text-xs">
                        <div>{l.member_name || "—"}</div>
                        <div className="text-muted-foreground">{l.member_number || ""}</div>
                      </TableCell>
                      <TableCell className="text-xs">
                        <Badge variant="outline">{l.channel}</Badge>
                        <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">{l.event_type}</div>
                      </TableCell>
                      <TableCell className="max-w-xs text-xs">
                        <div className="font-medium">{l.title}</div>
                        {l.error_message && <div className="text-destructive">{l.error_message}</div>}
                      </TableCell>
                      <TableCell>
                        <Badge variant={l.status === "failed" ? "destructive" : "secondary"}>{l.status}</Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">{formatDateTime(l.created_at)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="announce" className="mt-4 grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Send className="size-4" /> Send Test Notification
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <MemberPicker value={testMemberId} onChange={setTestMemberId} />
              <Button disabled={!testMemberId} loading={testMut.isPending} onClick={() => testMut.mutate()}>
                Send Test Alert
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Megaphone className="size-4" /> Broadcast Announcement
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center justify-between rounded-md border p-2.5 text-sm">
                <Label>Send to all active members</Label>
                <Switch checked={annAll} onCheckedChange={setAnnAll} />
              </div>
              {!annAll && <MemberPicker value={annMemberId} onChange={setAnnMemberId} />}
              <Input placeholder="Announcement title" value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} />
              <Textarea rows={3} placeholder="Announcement message…" value={annMessage} onChange={(e) => setAnnMessage(e.target.value)} />
              <Button
                disabled={!annTitle.trim() || !annMessage.trim() || (!annAll && !annMemberId)}
                loading={announceMut.isPending}
                onClick={() => announceMut.mutate()}
              >
                Send Announcement
              </Button>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
