import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  Lock,
  Printer,
  RotateCcw,
  ShieldAlert,
  Sliders,
  Unlock,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { adminTransferApi, type FundTransferSettings } from "@/lib/fund-transfers.functions";
import { PageHeader, PermissionGate } from "@/components/app-shell";
import { useSession } from "@/hooks/use-session";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatCurrency, formatDate, formatDateTime, formatNumber } from "@/lib/format";
import { exportToCsv, exportToPdf, type ExportColumn } from "@/lib/export";

export const Route = createFileRoute("/_authenticated/fund-transfers")({
  head: () => ({
    meta: [
      { title: "Fund Transfer Management | Co-operative Society Management System" },
      { name: "description", content: "Monitor member-to-member transfers, limits, MPIN security, disputes, reversals, and reports." },
    ],
  }),
  component: () => (
    <PermissionGate module="fund_transfer" action="view">
      <AdminFundTransfersPage />
    </PermissionGate>
  ),
});

const statusTone: Record<string, string> = {
  SUCCESS: "bg-success/10 text-success border-success/30",
  FAILED: "bg-destructive/10 text-destructive border-destructive/30",
  REVERSED: "bg-muted text-muted-foreground border-border",
  UNDER_REVIEW: "bg-warning/10 text-warning border-warning/30",
  INITIATED: "bg-accent/10 text-accent border-accent/30",
  PROCESSING: "bg-accent/10 text-accent border-accent/30",
};

function AdminFundTransfersPage() {
  const { session, can } = useSession();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState("dashboard");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [minAmount, setMinAmount] = useState("");
  const [maxAmount, setMaxAmount] = useState("");
  const [page, setPage] = useState(1);

  const [secSearch, setSecSearch] = useState("");
  const [detailId, setDetailId] = useState<string | null>(null);
  const [reverseTarget, setReverseTarget] = useState<{ id: string; ref: string; disputeId?: string } | null>(null);
  const [reverseReason, setReverseReason] = useState("");
  const [suspendTarget, setSuspendTarget] = useState<{ memberId: string; name: string } | null>(null);
  const [suspendReason, setSuspendReason] = useState("");
  const [busy, setBusy] = useState(false);

  const dashQuery = useQuery({ queryKey: ["ft-admin-dash"], queryFn: adminTransferApi.dashboard });
  const listQuery = useQuery({
    queryKey: ["ft-admin-list", search, status, from, to, minAmount, maxAmount, page],
    queryFn: () =>
      adminTransferApi.list({
        search,
        status,
        from,
        to,
        minAmount,
        maxAmount,
        page,
        pageSize: 20,
      }),
  });
  const settingsQuery = useQuery({ queryKey: ["ft-admin-settings"], queryFn: adminTransferApi.getSettings });
  const securityQuery = useQuery({
    queryKey: ["ft-admin-security", secSearch],
    queryFn: () => adminTransferApi.security(secSearch),
    enabled: can("fund_transfer", "security"),
  });
  const disputesQuery = useQuery({ queryKey: ["ft-admin-disputes"], queryFn: adminTransferApi.disputes });
  const reportsQuery = useQuery({
    queryKey: ["ft-admin-reports", from, to],
    queryFn: () => adminTransferApi.reports(from || undefined, to || undefined),
  });
  const detailQuery = useQuery({
    queryKey: ["ft-admin-detail", detailId],
    queryFn: () => adminTransferApi.detail(detailId!),
    enabled: !!detailId,
  });

  const [settingsDraft, setSettingsDraft] = useState<FundTransferSettings | null>(null);
  const activeSettings = settingsDraft ?? settingsQuery.data ?? null;

  async function refreshAll() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["ft-admin-dash"] }),
      queryClient.invalidateQueries({ queryKey: ["ft-admin-list"] }),
      queryClient.invalidateQueries({ queryKey: ["ft-admin-settings"] }),
      queryClient.invalidateQueries({ queryKey: ["ft-admin-security"] }),
      queryClient.invalidateQueries({ queryKey: ["ft-admin-disputes"] }),
      queryClient.invalidateQueries({ queryKey: ["ft-admin-reports"] }),
    ]);
  }

  async function handleSaveSettings() {
    if (!activeSettings || busy) return;
    setBusy(true);
    try {
      await adminTransferApi.saveSettings(activeSettings);
      setSettingsDraft(null);
      await refreshAll();
      toast.success("Fund transfer settings saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save settings");
    } finally {
      setBusy(false);
    }
  }

  async function handleReverse() {
    if (!reverseTarget || reverseReason.trim().length < 3 || busy) {
      toast.error("Enter a reversal reason (min 3 characters)");
      return;
    }
    setBusy(true);
    try {
      const res: any = await adminTransferApi.reverse(reverseTarget.id, reverseReason.trim(), reverseTarget.disputeId);
      setReverseTarget(null);
      setReverseReason("");
      await refreshAll();
      toast.success(res.message || "Transfer reversed with compensating accounting entry");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Reversal failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleSuspendMember() {
    if (!suspendTarget || suspendReason.trim().length < 3 || busy) {
      toast.error("Enter a suspension reason");
      return;
    }
    setBusy(true);
    try {
      await adminTransferApi.suspendMember(suspendTarget.memberId, suspendReason.trim());
      setSuspendTarget(null);
      setSuspendReason("");
      await refreshAll();
      toast.success("Member transfer access suspended");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to suspend member");
    } finally {
      setBusy(false);
    }
  }

  async function handleUnlockMember(memberId: string) {
    setBusy(true);
    try {
      await adminTransferApi.unlockMember(memberId);
      await refreshAll();
      toast.success("Member MPIN & transfer access unlocked");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to unlock member");
    } finally {
      setBusy(false);
    }
  }

  const stats = dashQuery.data?.stats ?? {
    totalTransactions: 0,
    totalTransferredAmount: 0,
    successfulTransactions: 0,
    failedTransactions: 0,
    pendingTransactions: 0,
    underReviewTransactions: 0,
    reversedTransactions: 0,
  };
  const alerts = dashQuery.data?.suspiciousAlerts ?? [];
  const txns = listQuery.data?.rows ?? [];
  const totalTxns = listQuery.data?.total ?? 0;

  const exportColumns: ExportColumn<any>[] = [
    { header: "Ref #", value: (r) => r.reference_number },
    { header: "Date", value: (r) => formatDateTime(r.created_at) },
    { header: "Sender", value: (r) => `${r.sender_name} (${r.sender_masked_account})` },
    { header: "Receiver", value: (r) => `${r.receiver_name} (${r.receiver_masked_account})` },
    { header: "Amount", value: (r) => r.amount },
    { header: "Fee", value: (r) => r.fee_amount },
    { header: "Total Debit", value: (r) => r.total_debit },
    { header: "Status", value: (r) => r.status },
  ];

  return (
    <>
      <PageHeader
        title="Fund Transfer Management"
        description="Monitor internal member-to-member transfers, limits, MPIN security, disputes, and ledger reports."
        actions={
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => exportToCsv("fund-transfers", exportColumns, txns)}>
              <Download className="mr-1.5 size-4" /> Excel/CSV
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                exportToPdf(
                  {
                    societyName: session?.society?.name ?? "Unity Credit Society",
                    reportTitle: "Fund Transfer Register",
                    range: from && to ? `${formatDate(from)} – ${formatDate(to)}` : "All Dates",
                    generatedBy: session?.profile?.full_name ?? undefined,
                  },
                  exportColumns,
                  txns,
                )
              }
            >
              <Printer className="mr-1.5 size-4" /> Print / PDF
            </Button>
          </div>
        }
      />

      <Tabs value={tab} onValueChange={setTab} className="space-y-4">
        <TabsList className="flex h-auto flex-wrap justify-start gap-1">
          <TabsTrigger value="dashboard">Dashboard</TabsTrigger>
          <TabsTrigger value="transactions">Transactions</TabsTrigger>
          {can("fund_transfer", "settings") && <TabsTrigger value="settings">Transfer Settings</TabsTrigger>}
          {can("fund_transfer", "security") && <TabsTrigger value="security">Member Security</TabsTrigger>}
          <TabsTrigger value="disputes">Disputes &amp; Reversals</TabsTrigger>
          <TabsTrigger value="reports">Reports</TabsTrigger>
        </TabsList>

        <TabsContent value="dashboard" className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardContent className="flex items-center gap-3 p-4">
                <div className="grid size-10 place-items-center rounded-lg bg-primary/10 text-primary">
                  <ArrowLeftRight className="size-5" />
                </div>
                <div>
                  <p className="text-xs uppercase text-muted-foreground">Total Transfers</p>
                  <p className="tabular text-xl font-semibold">{formatNumber(stats.totalTransactions)}</p>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center gap-3 p-4">
                <div className="grid size-10 place-items-center rounded-lg bg-success/10 text-success">
                  <CheckCircle2 className="size-5" />
                </div>
                <div>
                  <p className="text-xs uppercase text-muted-foreground">Total Transferred</p>
                  <p className="tabular text-xl font-semibold">{formatCurrency(stats.totalTransferredAmount)}</p>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center gap-3 p-4">
                <div className="grid size-10 place-items-center rounded-lg bg-success/10 text-success">
                  <CheckCircle2 className="size-5" />
                </div>
                <div>
                  <p className="text-xs uppercase text-muted-foreground">Successful / Failed</p>
                  <p className="tabular text-xl font-semibold">
                    {stats.successfulTransactions} / <span className="text-destructive">{stats.failedTransactions}</span>
                  </p>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center gap-3 p-4">
                <div className="grid size-10 place-items-center rounded-lg bg-warning/10 text-warning">
                  <Clock className="size-5" />
                </div>
                <div>
                  <p className="text-xs uppercase text-muted-foreground">Pending / Under Review</p>
                  <p className="tabular text-xl font-semibold">
                    {stats.pendingTransactions} / {stats.underReviewTransactions}
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldAlert className="size-4 text-warning" /> Suspicious &amp; Security Alerts
              </CardTitle>
            </CardHeader>
            <CardContent>
              {alerts.length === 0 ? (
                <p className="text-sm text-muted-foreground">No suspicious alerts recorded.</p>
              ) : (
                <div className="space-y-2">
                  {alerts.map((a: any) => (
                    <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3 text-sm">
                      <div>
                        <p className="font-medium">
                          {a.member_name ? `${a.member_name} (${a.member_number})` : "System"} — {a.event_type}
                        </p>
                        <p className="text-xs text-muted-foreground">{a.description}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant={a.severity === "critical" ? "destructive" : "outline"}>{a.severity}</Badge>
                        <span className="text-xs text-muted-foreground">{formatDateTime(a.created_at)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="transactions" className="space-y-4">
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-end gap-3 pb-3">
              <div className="min-w-52 flex-1 space-y-1">
                <Label className="text-xs">Search</Label>
                <Input
                  placeholder="Ref #, Sender, Receiver, Account #, Mobile..."
                  value={search}
                  onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                />
              </div>
              <div className="w-36 space-y-1">
                <Label className="text-xs">Status</Label>
                <Select value={status} onValueChange={(v) => { setStatus(v); setPage(1); }}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Statuses</SelectItem>
                    <SelectItem value="SUCCESS">SUCCESS</SelectItem>
                    <SelectItem value="UNDER_REVIEW">UNDER_REVIEW</SelectItem>
                    <SelectItem value="REVERSED">REVERSED</SelectItem>
                    <SelectItem value="FAILED">FAILED</SelectItem>
                    <SelectItem value="PROCESSING">PROCESSING</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="w-36 space-y-1">
                <Label className="text-xs">From Date</Label>
                <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
              </div>
              <div className="w-36 space-y-1">
                <Label className="text-xs">To Date</Label>
                <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
              </div>
              <div className="w-28 space-y-1">
                <Label className="text-xs">Min ₹</Label>
                <Input type="number" placeholder="0" value={minAmount} onChange={(e) => setMinAmount(e.target.value)} />
              </div>
              <div className="w-28 space-y-1">
                <Label className="text-xs">Max ₹</Label>
                <Input type="number" placeholder="Any" value={maxAmount} onChange={(e) => setMaxAmount(e.target.value)} />
              </div>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                      <th className="py-2 pr-3">Reference #</th>
                      <th className="py-2 pr-3">Date &amp; Time</th>
                      <th className="py-2 pr-3">Sender</th>
                      <th className="py-2 pr-3">Recipient</th>
                      <th className="py-2 pr-3 text-right">Amount</th>
                      <th className="py-2 pr-3 text-right">Fee</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {txns.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-8 text-center text-muted-foreground">No transfers found.</td>
                      </tr>
                    ) : (
                      txns.map((t: any) => (
                        <tr key={t.id} className="border-b last:border-0 hover:bg-muted/30">
                          <td className="py-2.5 pr-3 font-mono text-xs font-semibold">{t.reference_number}</td>
                          <td className="py-2.5 pr-3 text-xs">{formatDateTime(t.created_at)}</td>
                          <td className="py-2.5 pr-3">
                            <p className="font-medium">{t.sender_name}</p>
                            <p className="text-xs text-muted-foreground">{t.sender_masked_account}</p>
                          </td>
                          <td className="py-2.5 pr-3">
                            <p className="font-medium">{t.receiver_name}</p>
                            <p className="text-xs text-muted-foreground">{t.receiver_masked_account}</p>
                          </td>
                          <td className="py-2.5 pr-3 text-right tabular font-semibold">{formatCurrency(t.amount)}</td>
                          <td className="py-2.5 pr-3 text-right tabular text-xs">{formatCurrency(t.fee_amount)}</td>
                          <td className="py-2.5 pr-3">
                            <Badge variant="outline" className={statusTone[t.status] || ""}>{t.status}</Badge>
                          </td>
                          <td className="py-2.5 text-right">
                            <div className="flex justify-end gap-1">
                              <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => setDetailId(t.id)}>
                                <Eye className="size-3.5" />
                              </Button>
                              {(t.status === "SUCCESS" || t.status === "UNDER_REVIEW") && can("fund_transfer", "reverse") && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-7 px-2 text-xs text-destructive"
                                  onClick={() => setReverseTarget({ id: t.id, ref: t.reference_number })}
                                >
                                  <RotateCcw className="size-3.5" />
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
                <span>Total: {totalTxns}</span>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Prev</Button>
                  <Button size="sm" variant="outline" disabled={page * 20 >= totalTxns} onClick={() => setPage((p) => p + 1)}>Next</Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {can("fund_transfer", "settings") && (
          <TabsContent value="settings">
            {activeSettings && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Sliders className="size-4" /> Policy &amp; Transfer Limits
                  </CardTitle>
                  <CardDescription>Configure limits, fees, MPIN rules, and high-risk reversal thresholds.</CardDescription>
                </CardHeader>
                <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <div className="flex items-center justify-between rounded-md border p-3 sm:col-span-2 lg:col-span-3">
                    <div>
                      <p className="font-medium text-sm">Enable Member-to-Member Transfers</p>
                      <p className="text-xs text-muted-foreground">Master switch for internal transfers across the member portal</p>
                    </div>
                    <Switch
                      checked={activeSettings.is_enabled}
                      onCheckedChange={(v) => setSettingsDraft({ ...activeSettings, is_enabled: v })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Min Transfer Amount (₹)</Label>
                    <Input
                      type="number"
                      value={activeSettings.min_amount}
                      onChange={(e) => setSettingsDraft({ ...activeSettings, min_amount: Number(e.target.value) })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Max Single Transfer (₹)</Label>
                    <Input
                      type="number"
                      value={activeSettings.max_amount}
                      onChange={(e) => setSettingsDraft({ ...activeSettings, max_amount: Number(e.target.value) })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Daily Limit (₹)</Label>
                    <Input
                      type="number"
                      value={activeSettings.daily_limit}
                      onChange={(e) => setSettingsDraft({ ...activeSettings, daily_limit: Number(e.target.value) })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Monthly Limit (₹)</Label>
                    <Input
                      type="number"
                      value={activeSettings.monthly_limit}
                      onChange={(e) => setSettingsDraft({ ...activeSettings, monthly_limit: Number(e.target.value) })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Daily Transaction Count Limit</Label>
                    <Input
                      type="number"
                      value={activeSettings.daily_txn_limit}
                      onChange={(e) => setSettingsDraft({ ...activeSettings, daily_txn_limit: Number(e.target.value) })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Monthly Transaction Count Limit</Label>
                    <Input
                      type="number"
                      value={activeSettings.monthly_txn_limit}
                      onChange={(e) => setSettingsDraft({ ...activeSettings, monthly_txn_limit: Number(e.target.value) })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Charge Type</Label>
                    <Select
                      value={activeSettings.charge_type}
                      onValueChange={(v) => setSettingsDraft({ ...activeSettings, charge_type: v as "flat" | "percent" })}
                    >
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="flat">Flat (₹)</SelectItem>
                        <SelectItem value="percent">Percentage (%)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Charge Value</Label>
                    <Input
                      type="number"
                      value={activeSettings.charge_value}
                      onChange={(e) => setSettingsDraft({ ...activeSettings, charge_value: Number(e.target.value) })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Beneficiary Cooling Period (minutes)</Label>
                    <Input
                      type="number"
                      value={activeSettings.beneficiary_cooling_minutes}
                      onChange={(e) =>
                        setSettingsDraft({ ...activeSettings, beneficiary_cooling_minutes: Number(e.target.value) })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">High-Risk Dual-Approval Threshold (₹)</Label>
                    <Input
                      type="number"
                      value={activeSettings.high_risk_threshold}
                      onChange={(e) => setSettingsDraft({ ...activeSettings, high_risk_threshold: Number(e.target.value) })}
                    />
                  </div>
                  <div className="flex items-center justify-between rounded-md border p-3 sm:col-span-2">
                    <div>
                      <p className="font-medium text-sm">Require 6-Digit MPIN</p>
                      <p className="text-xs text-muted-foreground">Enforce Argon2id MPIN authorization on every transfer</p>
                    </div>
                    <Switch
                      checked={activeSettings.require_mpin}
                      onCheckedChange={(v) => setSettingsDraft({ ...activeSettings, require_mpin: v })}
                    />
                  </div>
                  <div className="sm:col-span-2 lg:col-span-3 flex justify-end">
                    <Button onClick={handleSaveSettings} disabled={busy}>
                      {busy ? "Saving..." : "Save Transfer Settings"}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}
          </TabsContent>
        )}

        {can("fund_transfer", "security") && (
          <TabsContent value="security" className="space-y-4">
            <Card>
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base">Member MPIN &amp; Transfer Security</CardTitle>
                  <CardDescription>MPIN values and hashes are never exposed to administrators.</CardDescription>
                </div>
                <Input
                  placeholder="Search member..."
                  className="max-w-xs"
                  value={secSearch}
                  onChange={(e) => setSecSearch(e.target.value)}
                />
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                        <th className="py-2 pr-3">Member</th>
                        <th className="py-2 pr-3">MPIN Status</th>
                        <th className="py-2 pr-3">Failed Attempts</th>
                        <th className="py-2 pr-3">Transfer Access</th>
                        <th className="py-2 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(securityQuery.data?.members ?? []).map((m: any) => (
                        <tr key={m.member_id} className="border-b last:border-0">
                          <td className="py-2 pr-3">
                            <p className="font-medium">{m.full_name}</p>
                            <p className="text-xs text-muted-foreground">{m.member_number} · {m.mobile}</p>
                          </td>
                          <td className="py-2 pr-3">
                            {m.mpin_configured ? (
                              <Badge variant="outline" className="bg-success/10 text-success border-success/30">Configured</Badge>
                            ) : (
                              <Badge variant="secondary">Not Set</Badge>
                            )}
                          </td>
                          <td className="py-2 pr-3">
                            {m.is_locked ? (
                              <Badge variant="destructive">Locked ({m.failed_attempts})</Badge>
                            ) : (
                              <span>{m.failed_attempts}</span>
                            )}
                          </td>
                          <td className="py-2 pr-3">
                            {m.is_transfer_suspended ? (
                              <Badge variant="destructive">Suspended</Badge>
                            ) : (
                              <Badge variant="outline">Active</Badge>
                            )}
                          </td>
                          <td className="py-2 text-right">
                            <div className="flex justify-end gap-1">
                              {(m.is_locked || m.is_transfer_suspended || m.failed_attempts > 0) && (
                                <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => handleUnlockMember(m.member_id)}>
                                  <Unlock className="mr-1 size-3" /> Unlock
                                </Button>
                              )}
                              {!m.is_transfer_suspended && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-7 text-xs text-destructive"
                                  onClick={() => setSuspendTarget({ memberId: m.member_id, name: m.full_name })}
                                >
                                  <Lock className="mr-1 size-3" /> Suspend
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        )}

        <TabsContent value="disputes" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Transfer Disputes &amp; Reversals</CardTitle>
              <CardDescription>High-risk reversals require dual authorization from two distinct administrators.</CardDescription>
            </CardHeader>
            <CardContent>
              {(disputesQuery.data ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground">No member disputes raised.</p>
              ) : (
                <div className="space-y-3">
                  {(disputesQuery.data ?? []).map((d: any) => (
                    <div key={d.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3 text-sm">
                      <div>
                        <p className="font-medium">
                          {d.reference_number} · {formatCurrency(Number(d.amount))} ({d.sender_name} → {d.receiver_name})
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Raised by {d.raised_by_name} ({d.raised_by_member_number}): {d.reason}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">{d.status}</Badge>
                        {d.transfer_status !== "REVERSED" && can("fund_transfer", "reverse") && (
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => setReverseTarget({ id: d.transfer_id, ref: d.reference_number, disputeId: d.id })}
                          >
                            <RotateCcw className="mr-1 size-3.5" /> Reverse
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="reports" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader><CardTitle className="text-base">Daily Transfer Summary</CardTitle></CardHeader>
              <CardContent>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                      <th className="py-2">Date</th>
                      <th className="py-2 text-right">Success</th>
                      <th className="py-2 text-right">Volume</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(reportsQuery.data?.daily ?? []).map((d: any) => (
                      <tr key={d.report_date} className="border-b last:border-0">
                        <td className="py-1.5">{formatDate(d.report_date)}</td>
                        <td className="py-1.5 text-right tabular">{d.success_count}</td>
                        <td className="py-1.5 text-right tabular font-semibold">{formatCurrency(Number(d.total_amount))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle className="text-base">Monthly Transfer Summary</CardTitle></CardHeader>
              <CardContent>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                      <th className="py-2">Month</th>
                      <th className="py-2 text-right">Success</th>
                      <th className="py-2 text-right">Volume</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(reportsQuery.data?.monthly ?? []).map((m: any) => (
                      <tr key={m.ym} className="border-b last:border-0">
                        <td className="py-1.5 font-mono">{m.ym}</td>
                        <td className="py-1.5 text-right tabular">{m.success_count}</td>
                        <td className="py-1.5 text-right tabular font-semibold">{formatCurrency(Number(m.total_amount))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
            <Card className="md:col-span-2">
              <CardHeader><CardTitle className="text-base">Member-wise Debit &amp; Credit Report</CardTitle></CardHeader>
              <CardContent>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                      <th className="py-2">Member</th>
                      <th className="py-2 text-right">Transfers</th>
                      <th className="py-2 text-right">Total Debited</th>
                      <th className="py-2 text-right">Total Credited</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(reportsQuery.data?.memberWise ?? []).map((mw: any) => (
                      <tr key={mw.member_id} className="border-b last:border-0">
                        <td className="py-1.5 font-medium">{mw.full_name} ({mw.member_number})</td>
                        <td className="py-1.5 text-right tabular">{mw.txn_count}</td>
                        <td className="py-1.5 text-right tabular text-destructive">{formatCurrency(Number(mw.total_debited))}</td>
                        <td className="py-1.5 text-right tabular text-success">{formatCurrency(Number(mw.total_credited))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>

      {/* Transaction Detail Modal */}
      <Dialog open={!!detailId} onOpenChange={(o) => !o && setDetailId(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader><DialogTitle>Transfer &amp; Ledger Details</DialogTitle></DialogHeader>
          {detailQuery.data?.transfer && (
            <div className="space-y-4 text-sm">
              <div className="grid gap-2 rounded-md border bg-muted/30 p-3 sm:grid-cols-2">
                <div><span className="text-muted-foreground">Ref #:</span> <strong>{detailQuery.data.transfer.reference_number}</strong></div>
                <div><span className="text-muted-foreground">Voucher:</span> <strong>{detailQuery.data.transfer.voucher_number || "—"}</strong></div>
                <div><span className="text-muted-foreground">Sender:</span> {detailQuery.data.transfer.sender_name}</div>
                <div><span className="text-muted-foreground">Recipient:</span> {detailQuery.data.transfer.receiver_name}</div>
                <div><span className="text-muted-foreground">Amount:</span> <strong>{formatCurrency(detailQuery.data.transfer.amount)}</strong></div>
                <div><span className="text-muted-foreground">Status:</span> <Badge variant="outline">{detailQuery.data.transfer.status}</Badge></div>
              </div>
              {detailQuery.data.journalLines?.length > 0 && (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                      <th className="py-1.5">Account Head</th>
                      <th className="py-1.5 text-right">Debit</th>
                      <th className="py-1.5 text-right">Credit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detailQuery.data.journalLines.map((l: any) => (
                      <tr key={l.id} className="border-b last:border-0">
                        <td className="py-1.5">{l.code} — {l.name}</td>
                        <td className="py-1.5 text-right tabular">{formatCurrency(Number(l.debit))}</td>
                        <td className="py-1.5 text-right tabular">{formatCurrency(Number(l.credit))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Reversal Modal */}
      <Dialog open={!!reverseTarget} onOpenChange={(o) => !o && setReverseTarget(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Reverse Transfer {reverseTarget?.ref}</DialogTitle></DialogHeader>
          <div className="space-y-3 text-sm">
            <p className="text-muted-foreground">
              Creates a balanced contra journal entry and compensating debit/credit entries without deleting history.
            </p>
            <div className="space-y-1">
              <Label>Reversal Reason *</Label>
              <Input value={reverseReason} onChange={(e) => setReverseReason(e.target.value)} placeholder="Enter reason..." />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReverseTarget(null)}>Cancel</Button>
            <Button variant="destructive" onClick={handleReverse} disabled={busy}>Confirm Reversal</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Suspend Modal */}
      <Dialog open={!!suspendTarget} onOpenChange={(o) => !o && setSuspendTarget(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Suspend Transfer Access — {suspendTarget?.name}</DialogTitle></DialogHeader>
          <div className="space-y-2 text-sm">
            <Label>Reason *</Label>
            <Input value={suspendReason} onChange={(e) => setSuspendReason(e.target.value)} placeholder="Enter suspension reason..." />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSuspendTarget(null)}>Cancel</Button>
            <Button variant="destructive" onClick={handleSuspendMember} disabled={busy}>Suspend Access</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
