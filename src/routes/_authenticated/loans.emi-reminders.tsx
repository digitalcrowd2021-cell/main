import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertTriangle,
  Banknote,
  CalendarClock,
  CheckCircle2,
  Clock,
  Eye,
  History,
  MessageSquarePlus,
  Phone,
  RefreshCw,
  Search,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader, PermissionGate } from "@/components/app-shell";
import { useSession } from "@/hooks/use-session";
import { useInvalidateStaffEmiQueries, useStaffEmiPollingConfig, useStaffEmiSummary } from "@/hooks/use-staff-emi-notifications";
import {
  createLoanFollowup,
  getStaffEmiFiltersMeta,
  listLoanFollowups,
  listStaffEmiReminders,
  type StaffEmiRow,
} from "@/lib/staff-emi-notifications.functions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency, formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

type TabKey = "today" | "upcoming" | "overdue" | "partial" | "completed";

export const Route = createFileRoute("/_authenticated/loans/emi-reminders")({
  head: () => ({
    meta: [
      { title: "EMI Reminders & Overdues | Unity Co-operative Society" },
      { name: "description", content: "Track today's, upcoming, overdue, partially paid, and completed loan EMI collections." },
    ],
  }),
  component: () => (
    <PermissionGate module="loans" action="view">
      <EmiRemindersPage />
    </PermissionGate>
  ),
});

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: "today", label: "Today's EMIs" },
  { key: "upcoming", label: "Upcoming EMIs" },
  { key: "overdue", label: "Overdue EMIs" },
  { key: "partial", label: "Partially Paid EMIs" },
  { key: "completed", label: "Completed Collections" },
];

const FOLLOWUP_STATUSES = [
  { value: "member_contacted", label: "Member contacted" },
  { value: "promised_to_pay", label: "Promised to pay" },
  { value: "not_reachable", label: "Not reachable" },
  { value: "followup_scheduled", label: "Follow-up scheduled" },
  { value: "payment_collected", label: "Payment collected" },
  { value: "escalated_to_admin", label: "Escalated to Admin" },
] as const;

function statusBadge(row: StaffEmiRow) {
  if (row.payment_status === "paid") {
    return <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">Paid</Badge>;
  }
  if (row.payment_status === "partial") {
    return <Badge className="bg-amber-500 text-white hover:bg-amber-500">Partial</Badge>;
  }
  if (row.payment_status === "overdue") {
    const cls =
      row.severity === "critical"
        ? "bg-red-700 text-white"
        : row.severity === "serious"
          ? "bg-red-600 text-white"
          : row.severity === "moderate"
            ? "bg-orange-600 text-white"
            : "bg-amber-600 text-white";
    return <Badge className={cls}>{row.severity_label}</Badge>;
  }
  if (row.payment_status === "due_today") {
    return <Badge className="bg-blue-600 text-white hover:bg-blue-600">Due Today</Badge>;
  }
  return <Badge variant="secondary">Upcoming</Badge>;
}

function EmiRemindersPage() {
  const { can } = useSession();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const invalidateStaffEmi = useInvalidateStaffEmiQueries();
  const configQuery = useStaffEmiPollingConfig();
  const summaryQuery = useStaffEmiSummary();

  const [tab, setTab] = useState<TabKey>("today");
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [productId, setProductId] = useState("");
  const [frequency, setFrequency] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [overdueBucket, setOverdueBucket] = useState("");
  const [assignedStaffId, setAssignedStaffId] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  // Sync initial URL query params (?tab=overdue&search=...)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    const t = sp.get("tab") as TabKey | null;
    const q = sp.get("search");
    if (t && TABS.some((x) => x.key === t)) setTab(t);
    if (q) setSearch(q);
  }, []);

  const fetchList = useServerFn(listStaffEmiReminders);
  const fetchMeta = useServerFn(getStaffEmiFiltersMeta);
  const fetchFollowups = useServerFn(listLoanFollowups);
  const addFollowup = useServerFn(createLoanFollowup);

  const metaQuery = useQuery({
    queryKey: ["staff-emi-filters-meta"],
    queryFn: () => fetchMeta({}),
    staleTime: 120_000,
  });

  const intervalMs = Math.max(15, configQuery.data?.auto_refresh_seconds ?? 60) * 1000;
  const listQuery = useQuery({
    queryKey: [
      "staff-emi-list",
      tab,
      page,
      search,
      productId,
      frequency,
      statusFilter,
      overdueBucket,
      assignedStaffId,
      dateFrom,
      dateTo,
    ],
    queryFn: () =>
      fetchList({
        data: {
          tab,
          page,
          limit: 25,
          search: search.trim() || undefined,
          product_id: productId || undefined,
          frequency: frequency || undefined,
          status: statusFilter || undefined,
          overdue_bucket: overdueBucket || undefined,
          assigned_staff_id: assignedStaffId || undefined,
          date_from: dateFrom || undefined,
          date_to: dateTo || undefined,
        },
      }),
    refetchInterval: intervalMs,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });

  // Follow-up Modals State
  const [followupTarget, setFollowupTarget] = useState<StaffEmiRow | null>(null);
  const [followupStatus, setFollowupStatus] = useState<(typeof FOLLOWUP_STATUSES)[number]["value"]>("member_contacted");
  const [followupRemarks, setFollowupRemarks] = useState("");
  const [promisedDate, setPromisedDate] = useState("");
  const [nextFollowupDate, setNextFollowupDate] = useState("");

  const [historyTarget, setHistoryTarget] = useState<StaffEmiRow | null>(null);
  const historyQuery = useQuery({
    queryKey: ["loan-followups", historyTarget?.loan_id],
    queryFn: () => fetchFollowups({ data: { loan_id: historyTarget!.loan_id } }),
    enabled: Boolean(historyTarget?.loan_id),
  });

  const saveFollowupMutation = useMutation({
    mutationFn: () =>
      addFollowup({
        data: {
          loan_id: followupTarget!.loan_id,
          schedule_id: followupTarget!.schedule_id,
          status: followupStatus,
          remarks: followupRemarks.trim() || null,
          promised_payment_date: promisedDate || null,
          next_followup_date: nextFollowupDate || null,
        },
      }),
    onSuccess: async () => {
      toast.success("Follow-up logged successfully");
      setFollowupTarget(null);
      setFollowupRemarks("");
      setPromisedDate("");
      setNextFollowupDate("");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["loan-followups"] }),
        invalidateStaffEmi(),
      ]);
    },
    onError: (err: Error) => toast.error(err.message || "Failed to save follow-up"),
  });

  const s = summaryQuery.data;
  const rows = listQuery.data?.rows ?? [];
  const total = listQuery.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / 25));

  const clearFilters = () => {
    setSearch("");
    setProductId("");
    setFrequency("");
    setStatusFilter("");
    setOverdueBucket("");
    setAssignedStaffId("");
    setDateFrom("");
    setDateTo("");
    setPage(1);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="EMI Reminders & Overdues"
        description="Track scheduled, upcoming, overdue, partially paid, and completed loan EMI collections in real time."
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => void invalidateStaffEmi()}>
              <RefreshCw className={cn("mr-1.5 size-4", listQuery.isFetching && "animate-spin")} />
              Refresh
            </Button>
            {can("loans", "create") && (
              <Button size="sm" asChild>
                <Link to="/loans/collect">
                  <Banknote className="mr-1.5 size-4" /> Collect Loan
                </Link>
              </Button>
            )}
          </div>
        }
      />

      {/* Quick Summary Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <button
          type="button"
          onClick={() => { setTab("today"); setPage(1); }}
          className={cn(
            "rounded-lg border p-3 text-left transition-all",
            tab === "today" ? "border-blue-500 bg-blue-50/70 dark:bg-blue-950/30" : "bg-card hover:border-blue-300",
          )}
        >
          <p className="flex items-center gap-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300">
            <Clock className="size-3.5" /> Today&apos;s EMIs
          </p>
          <p className="mt-1 text-lg font-bold tabular-nums">{s?.todays_total_scheduled_count ?? 0}</p>
          <p className="text-xs text-muted-foreground tabular-nums">{formatCurrency(s?.todays_total_scheduled_amount ?? 0)}</p>
        </button>

        <button
          type="button"
          onClick={() => { setTab("upcoming"); setPage(1); }}
          className={cn(
            "rounded-lg border p-3 text-left transition-all",
            tab === "upcoming" ? "border-orange-500 bg-orange-50/70 dark:bg-orange-950/30" : "bg-card hover:border-orange-300",
          )}
        >
          <p className="flex items-center gap-1.5 text-xs font-semibold text-orange-700 dark:text-orange-300">
            <CalendarClock className="size-3.5" /> Upcoming EMIs
          </p>
          <p className="mt-1 text-lg font-bold tabular-nums">{s?.upcoming_count ?? 0}</p>
          <p className="text-xs text-muted-foreground tabular-nums">{formatCurrency(s?.upcoming_amount ?? 0)}</p>
        </button>

        <button
          type="button"
          onClick={() => { setTab("overdue"); setPage(1); }}
          className={cn(
            "rounded-lg border p-3 text-left transition-all",
            tab === "overdue" ? "border-red-500 bg-red-50/70 dark:bg-red-950/30" : "bg-card hover:border-red-300",
          )}
        >
          <p className="flex items-center gap-1.5 text-xs font-semibold text-red-700 dark:text-red-300">
            <AlertTriangle className="size-3.5" /> Overdue EMIs
          </p>
          <p className="mt-1 text-lg font-bold text-red-700 dark:text-red-300 tabular-nums">{s?.overdue_count ?? 0}</p>
          <p className="text-xs text-muted-foreground tabular-nums">{formatCurrency(s?.overdue_amount ?? 0)}</p>
        </button>

        <button
          type="button"
          onClick={() => { setTab("partial"); setPage(1); }}
          className={cn(
            "rounded-lg border p-3 text-left transition-all",
            tab === "partial" ? "border-amber-500 bg-amber-50/70 dark:bg-amber-950/30" : "bg-card hover:border-amber-300",
          )}
        >
          <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
            <Wallet className="size-3.5" /> Partially Paid
          </p>
          <p className="mt-1 text-lg font-bold tabular-nums">{s?.partial_count ?? 0}</p>
          <p className="text-xs text-muted-foreground tabular-nums">{formatCurrency(s?.partial_pending_amount ?? 0)} pending</p>
        </button>

        <button
          type="button"
          onClick={() => { setTab("completed"); setPage(1); }}
          className={cn(
            "rounded-lg border p-3 text-left transition-all",
            tab === "completed" ? "border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30" : "bg-card hover:border-emerald-300",
          )}
        >
          <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="size-3.5" /> Collected Today
          </p>
          <p className="mt-1 text-lg font-bold tabular-nums">{s?.todays_collected_count ?? 0}</p>
          <p className="text-xs text-muted-foreground tabular-nums">{formatCurrency(s?.todays_collected_amount ?? 0)}</p>
        </button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b pb-3">
        {TABS.map((t) => (
          <Button
            key={t.key}
            type="button"
            variant={tab === t.key ? "default" : "outline"}
            size="sm"
            onClick={() => {
              setTab(t.key);
              setPage(1);
            }}
          >
            {t.label}
          </Button>
        ))}
      </div>

      {/* Search & Filters */}
      <Card>
        <CardContent className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder="Search member name, membership ID, mobile, or loan account…"
              className="pl-9"
            />
          </div>

          <select
            className="h-9 rounded-md border bg-background px-3 text-sm"
            value={productId}
            onChange={(e) => { setProductId(e.target.value); setPage(1); }}
          >
            <option value="">All Loan Products</option>
            {(metaQuery.data?.products ?? []).map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>

          <select
            className="h-9 rounded-md border bg-background px-3 text-sm"
            value={frequency}
            onChange={(e) => { setFrequency(e.target.value); setPage(1); }}
          >
            <option value="">All Frequencies</option>
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
          </select>

          <select
            className="h-9 rounded-md border bg-background px-3 text-sm"
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
          >
            <option value="">All Payment Statuses</option>
            <option value="due_today">Due Today</option>
            <option value="upcoming">Upcoming</option>
            <option value="overdue">Overdue</option>
            <option value="partial">Partially Paid</option>
            <option value="paid">Paid</option>
          </select>

          <select
            className="h-9 rounded-md border bg-background px-3 text-sm"
            value={overdueBucket}
            onChange={(e) => { setOverdueBucket(e.target.value); setPage(1); }}
          >
            <option value="">All Overdue Durations</option>
            <option value="minor">Minor Overdue (1–3 days)</option>
            <option value="moderate">Moderate Overdue (4–7 days)</option>
            <option value="serious">Serious Overdue (8–29 days)</option>
            <option value="critical">Critical Overdue (30+ days)</option>
          </select>

          <select
            className="h-9 rounded-md border bg-background px-3 text-sm"
            value={assignedStaffId}
            onChange={(e) => { setAssignedStaffId(e.target.value); setPage(1); }}
          >
            <option value="">All Assigned Staff</option>
            {(metaQuery.data?.staff ?? []).map((u) => (
              <option key={u.id} value={u.id}>{u.full_name}</option>
            ))}
          </select>

          <div className="flex items-center gap-2">
            <Input
              type="date"
              value={dateFrom}
              onChange={(e) => { setDateFrom(e.target.value); setPage(1); }}
              title="From date"
            />
            <Input
              type="date"
              value={dateTo}
              onChange={(e) => { setDateTo(e.target.value); setPage(1); }}
              title="To date"
            />
          </div>

          <div className="flex items-center justify-end lg:col-span-4">
            <Button type="button" variant="ghost" size="sm" onClick={clearFilters}>
              Clear Filters
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* 14-Column Table */}
      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b bg-muted/50 text-[11px] uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-3 py-3">Membership ID</th>
                  <th className="px-3 py-3">Member Name</th>
                  <th className="px-3 py-3">Mobile</th>
                  <th className="px-3 py-3">Loan Account</th>
                  <th className="px-3 py-3">Loan Product</th>
                  <th className="px-3 py-3">Frequency</th>
                  <th className="px-3 py-3">EMI Date</th>
                  <th className="px-3 py-3 text-right">Scheduled</th>
                  <th className="px-3 py-3 text-right">Paid</th>
                  <th className="px-3 py-3 text-right">Pending</th>
                  <th className="px-3 py-3 text-right">Overdue Days</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3">Assigned Staff</th>
                  <th className="px-3 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {listQuery.isLoading ? (
                  Array.from({ length: 6 }).map((_, idx) => (
                    <tr key={idx}>
                      <td colSpan={14} className="px-3 py-3">
                        <Skeleton className="h-5 w-full" />
                      </td>
                    </tr>
                  ))
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan={14} className="px-4 py-10 text-center text-sm text-muted-foreground">
                      No installments match the selected tab and filters.
                    </td>
                  </tr>
                ) : (
                  rows.map((r) => (
                    <tr key={r.id} className="hover:bg-muted/30">
                      <td className="px-3 py-2.5 font-mono font-medium">{r.member_number}</td>
                      <td className="px-3 py-2.5 font-medium">{r.member_name}</td>
                      <td className="px-3 py-2.5 tabular-nums">{r.mobile}</td>
                      <td className="px-3 py-2.5 font-mono">
                        <Link to={`/loans/${r.loan_id}` as never} className="text-primary hover:underline">
                          {r.loan_account_number}
                        </Link>
                      </td>
                      <td className="px-3 py-2.5">{r.loan_product_name}</td>
                      <td className="px-3 py-2.5 capitalize">{r.repayment_frequency}</td>
                      <td className="px-3 py-2.5 tabular-nums">{formatDate(r.emi_date)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{formatCurrency(r.scheduled_emi_amount)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-emerald-700">{formatCurrency(r.paid_amount)}</td>
                      <td className="px-3 py-2.5 text-right font-semibold tabular-nums">
                        {formatCurrency(r.pending_amount)}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        {r.overdue_days > 0 ? (
                          <span className="font-semibold text-red-600">{r.overdue_days}d</span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-3 py-2.5">{statusBadge(r)}</td>
                      <td className="px-3 py-2.5">{r.assigned_staff_name}</td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center justify-end gap-1">
                          {can("loans", "create") && r.pending_amount > 0.01 && tab !== "completed" && (
                            <Button
                              type="button"
                              size="sm"
                              className="h-7 px-2 text-[11px]"
                              onClick={() =>
                                navigate({
                                  to: "/loans/collect" as never,
                                  search: { member_id: r.member_id, loan_id: r.loan_id } as never,
                                })
                              }
                            >
                              Collect EMI
                            </Button>
                          )}
                          <Button type="button" variant="outline" size="icon" className="size-7" title="View Loan" asChild>
                            <Link to={`/loans/${r.loan_id}` as never}>
                              <Eye className="size-3.5" />
                            </Link>
                          </Button>
                          {r.mobile && (
                            <Button type="button" variant="outline" size="icon" className="size-7" title={`Call ${r.mobile}`} asChild>
                              <a href={`tel:${r.mobile}`}>
                                <Phone className="size-3.5" />
                              </a>
                            </Button>
                          )}
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className="size-7"
                            title="Add Follow-up"
                            onClick={() => setFollowupTarget(r)}
                          >
                            <MessageSquarePlus className="size-3.5" />
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className="size-7"
                            title="View Follow-up History"
                            onClick={() => setHistoryTarget(r)}
                          >
                            <History className="size-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-between border-t px-4 py-3 text-xs text-muted-foreground">
            <span>
              Page {page} of {totalPages} ({total} record{total === 1 ? "" : "s"})
            </span>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Add Follow-up Modal */}
      <Dialog open={Boolean(followupTarget)} onOpenChange={(o) => { if (!o) setFollowupTarget(null); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Log Collection Follow-up</DialogTitle>
            <DialogDescription>
              {followupTarget
                ? `${followupTarget.member_name} (${followupTarget.member_number}) — Loan ${followupTarget.loan_account_number}`
                : ""}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 text-sm">
            <div>
              <Label>Follow-up Status</Label>
              <select
                className="mt-1 h-9 w-full rounded-md border bg-background px-3 text-sm"
                value={followupStatus}
                onChange={(e) => setFollowupStatus(e.target.value as (typeof FOLLOWUP_STATUSES)[number]["value"])}
              >
                {FOLLOWUP_STATUSES.map((st) => (
                  <option key={st.value} value={st.value}>{st.label}</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <Label>Promised Payment Date</Label>
                <Input
                  type="date"
                  className="mt-1"
                  value={promisedDate}
                  onChange={(e) => setPromisedDate(e.target.value)}
                />
              </div>
              <div>
                <Label>Next Follow-up Date</Label>
                <Input
                  type="date"
                  className="mt-1"
                  value={nextFollowupDate}
                  onChange={(e) => setNextFollowupDate(e.target.value)}
                />
              </div>
            </div>

            <div>
              <Label>Remarks / Member Response</Label>
              <textarea
                className="mt-1 min-h-20 w-full rounded-md border bg-background p-2 text-sm"
                value={followupRemarks}
                onChange={(e) => setFollowupRemarks(e.target.value)}
                placeholder="Record call outcome, member promise, or escalation notes…"
              />
            </div>

            <p className="text-[11px] text-muted-foreground">
              Note: Logging a follow-up records collection activity only and never marks an EMI installment as paid.
            </p>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setFollowupTarget(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={saveFollowupMutation.isPending}
              onClick={() => saveFollowupMutation.mutate()}
            >
              {saveFollowupMutation.isPending ? "Saving…" : "Save Follow-up"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Follow-up History Modal */}
      <Dialog open={Boolean(historyTarget)} onOpenChange={(o) => { if (!o) setHistoryTarget(null); }}>
        <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Follow-up History</DialogTitle>
            <DialogDescription>
              {historyTarget
                ? `${historyTarget.member_name} — Loan ${historyTarget.loan_account_number}`
                : ""}
            </DialogDescription>
          </DialogHeader>

          <div className="max-h-80 space-y-2 overflow-y-auto">
            {historyQuery.isLoading ? (
              <p className="py-6 text-center text-xs text-muted-foreground">Loading follow-ups…</p>
            ) : (historyQuery.data ?? []).length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">No follow-ups recorded yet for this loan.</p>
            ) : (
              (historyQuery.data ?? []).map((f) => (
                <div key={f.id} className="rounded-md border p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="outline" className="capitalize">
                      {f.status.replace(/_/g, " ")}
                    </Badge>
                    <span className="text-muted-foreground">
                      {formatDate(f.created_at)} • {f.followup_by_name || "Staff"}
                    </span>
                  </div>
                  {f.remarks && <p className="mt-1.5 text-foreground">{f.remarks}</p>}
                  <div className="mt-1.5 flex flex-wrap gap-3 text-[11px] text-muted-foreground">
                    {f.promised_payment_date && <span>Promised: {formatDate(f.promised_payment_date)}</span>}
                    {f.next_followup_date && <span>Next follow-up: {formatDate(f.next_followup_date)}</span>}
                  </div>
                </div>
              ))
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setHistoryTarget(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
