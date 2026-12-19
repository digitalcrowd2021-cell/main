import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDownToLine, Eye, History, Save, ShieldAlert, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useSession } from "@/hooks/use-session";
import { formatDateTime } from "@/lib/format";
import { PageHeader } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated/settings/app-version")({
  head: () => ({
    meta: [{ title: "App Version Management | Super Admin" }],
  }),
  component: AppVersionManagementPage,
});

function AppVersionManagementPage() {
  const { session } = useSession();
  const qc = useQueryClient();
  const isSuperAdmin = Boolean(session?.roles?.includes("super_admin"));

  const q = useQuery({
    queryKey: ["admin-app-version"],
    enabled: isSuperAdmin,
    queryFn: () => api.get<{ config: any; history: any[] }>("/app-version/admin"),
  });

  const [form, setForm] = useState({
    latest_version_name: "1.5",
    latest_version_code: "6",
    min_supported_version_code: "6",
    update_mode: "optional" as "optional" | "mandatory",
    update_title: "New Update Available",
    update_message:
      "A new version of Unity Credit is available. Kindly update your application to enjoy the latest features, improvements and enhanced security.",
    release_notes: "",
    play_store_url: "https://play.google.com/store/apps/details?id=com.unitycredit.member",
    reminder_interval_hours: "24",
    activation_date: new Date().toISOString().slice(0, 10),
    is_enabled: true,
    reason: "",
  });

  const [previewMode, setPreviewMode] = useState<"optional" | "mandatory" | null>(null);

  useEffect(() => {
    const c = q.data?.config;
    if (!c) return;
    setForm((prev) => ({
      ...prev,
      latest_version_name: c.latest_version_name ?? "1.5",
      latest_version_code: String(c.latest_version_code ?? 6),
      min_supported_version_code: String(c.min_supported_version_code ?? 6),
      update_mode: c.update_mode === "mandatory" ? "mandatory" : "optional",
      update_title: c.update_title ?? "New Update Available",
      update_message: c.update_message ?? prev.update_message,
      release_notes: c.release_notes ?? "",
      play_store_url: c.play_store_url ?? prev.play_store_url,
      reminder_interval_hours: String(c.reminder_interval_hours ?? 24),
      activation_date: c.activation_date ? String(c.activation_date).slice(0, 10) : prev.activation_date,
      is_enabled: Boolean(c.is_enabled),
    }));
  }, [q.data]);

  const saveMut = useMutation({
    mutationFn: () =>
      api.post("/app-version/admin/save", {
        ...form,
        latest_version_code: Number(form.latest_version_code),
        min_supported_version_code: Number(form.min_supported_version_code),
        reminder_interval_hours: Number(form.reminder_interval_hours),
        reason: form.reason.trim() || "Updated app version policy",
      }),
    onSuccess: () => {
      toast.success("App version policy saved");
      setForm((f) => ({ ...f, reason: "" }));
      void qc.invalidateQueries({ queryKey: ["admin-app-version"] });
    },
    onError: (err: any) => toast.error(err?.message || "Failed to save configuration"),
  });

  if (!isSuperAdmin) {
    return (
      <div className="p-6">
        <Card className="border-destructive/40">
          <CardContent className="flex items-center gap-3 py-8 text-destructive">
            <ShieldAlert className="size-6" />
            <div>
              <p className="font-semibold">Access Restricted</p>
              <p className="text-sm text-muted-foreground">
                Only Super Admin accounts are authorized to manage App Version configuration.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const history = q.data?.history ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="App Version Management"
        description="Manage Google Play Store update prompts, minimum supported versionCode, and release notes for the Android member app."
        actions={
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => setPreviewMode("optional")}>
              <Eye className="mr-1.5 size-4" /> Preview Optional
            </Button>
            <Button variant="outline" size="sm" onClick={() => setPreviewMode("mandatory")}>
              <Eye className="mr-1.5 size-4" /> Preview Mandatory
            </Button>
          </div>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Smartphone className="size-4 text-primary" /> Android Release Policy (`com.unitycredit.member`)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between rounded-md border p-3">
            <div>
              <p className="text-sm font-medium">Enable Update Notifications</p>
              <p className="text-xs text-muted-foreground">
                Only triggers on Android devices when Google Play Store confirms an update is available.
              </p>
            </div>
            <Switch checked={form.is_enabled} onCheckedChange={(v) => setForm({ ...form, is_enabled: v })} />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <Label>Latest Version Name</Label>
              <Input value={form.latest_version_name} onChange={(e) => setForm({ ...form, latest_version_name: e.target.value })} />
            </div>
            <div>
              <Label>Latest versionCode</Label>
              <Input type="number" value={form.latest_version_code} onChange={(e) => setForm({ ...form, latest_version_code: e.target.value })} />
            </div>
            <div>
              <Label>Minimum Supported versionCode</Label>
              <Input type="number" value={form.min_supported_version_code} onChange={(e) => setForm({ ...form, min_supported_version_code: e.target.value })} />
            </div>
            <div>
              <Label>Default Update Mode</Label>
              <Select value={form.update_mode} onValueChange={(v: "optional" | "mandatory") => setForm({ ...form, update_mode: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="optional">Optional Update</SelectItem>
                  <SelectItem value="mandatory">Mandatory Update</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Reminder Interval (Hours)</Label>
              <Input type="number" value={form.reminder_interval_hours} onChange={(e) => setForm({ ...form, reminder_interval_hours: e.target.value })} />
            </div>
            <div>
              <Label>Activation Date</Label>
              <Input type="date" value={form.activation_date} onChange={(e) => setForm({ ...form, activation_date: e.target.value })} />
            </div>
            <div className="sm:col-span-3">
              <Label>Google Play Store URL</Label>
              <Input value={form.play_store_url} onChange={(e) => setForm({ ...form, play_store_url: e.target.value })} />
            </div>
            <div className="sm:col-span-3">
              <Label>Optional Update Title</Label>
              <Input value={form.update_title} onChange={(e) => setForm({ ...form, update_title: e.target.value })} />
            </div>
            <div className="sm:col-span-3">
              <Label>Optional Update Message</Label>
              <Input value={form.update_message} onChange={(e) => setForm({ ...form, update_message: e.target.value })} />
            </div>
            <div className="sm:col-span-3">
              <Label>Release Notes</Label>
              <Input value={form.release_notes} onChange={(e) => setForm({ ...form, release_notes: e.target.value })} />
            </div>
            <div className="sm:col-span-3">
              <Label>Change Reason (for Audit Log)</Label>
              <Input placeholder="e.g. Release v1.6 mandatory security patch" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
            </div>
          </div>

          <Button onClick={() => saveMut.mutate()} disabled={saveMut.isPending}>
            <Save className="mr-1.5 size-4" />
            {saveMut.isPending ? "Saving…" : "Save Configuration"}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <History className="size-4 text-primary" /> Configuration History ({history.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-muted/60 uppercase text-muted-foreground">
                <tr>
                  <th className="p-3 text-left">Timestamp</th>
                  <th className="p-3 text-left">Latest</th>
                  <th className="p-3 text-left">Min Supported</th>
                  <th className="p-3 text-left">Mode</th>
                  <th className="p-3 text-left">Reason</th>
                  <th className="p-3 text-left">Changed By</th>
                </tr>
              </thead>
              <tbody>
                {history.map((h) => (
                  <tr key={h.id} className="border-t">
                    <td className="p-3">{formatDateTime(h.created_at)}</td>
                    <td className="p-3">v{h.new_config?.latest_version_name} ({h.new_config?.latest_version_code})</td>
                    <td className="p-3">{h.new_config?.min_supported_version_code}</td>
                    <td className="p-3"><Badge variant="outline">{h.new_config?.update_mode}</Badge></td>
                    <td className="p-3">{h.reason}</td>
                    <td className="p-3">{h.changed_by_name}</td>
                  </tr>
                ))}
                {history.length === 0 && (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-muted-foreground">
                      No configuration changes recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Preview Dialog */}
      <Dialog open={Boolean(previewMode)} onOpenChange={(o) => !o && setPreviewMode(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {previewMode === "mandatory" ? (
                <ShieldAlert className="size-5 text-destructive" />
              ) : (
                <ArrowDownToLine className="size-5 text-primary" />
              )}
              {previewMode === "mandatory" ? "Update Required" : form.update_title || "New Update Available"}
            </DialogTitle>
            <DialogDescription className="pt-1 text-sm text-foreground/90">
              {previewMode === "mandatory"
                ? "This version of Unity Credit is no longer supported. Kindly update your application to continue using our services."
                : form.update_message}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            {previewMode === "optional" && (
              <Button variant="outline" onClick={() => setPreviewMode(null)}>Later</Button>
            )}
            <Button onClick={() => setPreviewMode(null)}>Update Now</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
