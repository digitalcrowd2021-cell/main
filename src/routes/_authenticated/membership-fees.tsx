import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Banknote,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  Printer,
  RotateCcw,
  Users,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { EditDateButton } from "@/components/edit-date-dialog";
import {
  cancelMembershipFee,
  collectMembershipFee,
  getMembershipFeeAccounting,
  getMembershipFeeReceipt,
  getMembershipFeeReports,
  listMembershipFees,
  reverseMembershipFee,
  type MembershipFeeReceiptPayload,
  type MembershipFeeRecord,
} from "@/lib/membership-fees.functions";
import { PageHeader, PermissionGate } from "@/components/app-shell";
import { MembershipFeeReceiptDialog, printMembershipFeeReceipt } from "@/components/membership-fee-receipt-dialog";
import { useSession } from "@/hooks/use-session";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatCurrency, formatDate, formatNumber } from "@/lib/format";
import { exportToCsv, exportToPdf, type ExportColumn } from "@/lib/export";

export const Route = createFileRoute("/_authenticated/membership-fees")({
  head: () => ({
    meta: [
      { title: "Membership Fee Collections | Co-operative Society Management System" },
      { name: "description", content: "Track ₹100 cash membership fee collections, receipts, and accounting entries." },
    ],
  }),
  component: () => (
    <PermissionGate module="membership_fee" action="view">
      <MembershipFeesPage />
    </PermissionGate>
  ),
});

const statusTone: Record<string, string> = {
  paid: "bg-success/10 text-success border-success/30",
  pending: "bg-warning/10 text-warning border-warning/30",
  cancelled: "bg-muted text-muted-foreground border-border",
  reversed: "bg-destructive/10 text-destructive border-destructive/30",
};

function MembershipFeesPage() {
  const { session, can } = useSession();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [dateRange, setDateRange] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [collectedBy, setCollectedBy] = useState("all");
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const [receipt, setReceipt] = useState<MembershipFeeReceiptPayload | null>(null);
  const [receiptOpen, setReceiptOpen] = useState(false);

  const [accountingOpen, setAccountingOpen] = useState(false);
  const [accountingData, setAccountingData] = useState<Awaited<ReturnType<typeof getMembershipFeeAccounting>> | null>(null);

  const [actionTarget, setActionTarget] = useState<{ type: "cancel" | "reverse"; row: MembershipFeeRecord } | null>(null);
  const [reason, setReason] = useState("");
  const [collectTarget, setCollectTarget] = useState<MembershipFeeRecord | null>(null);
  const [collectMode, setCollectMode] = useState<"cash" | "upi" | "bank">("cash");
  const [collectDate, setCollectDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [collectRef, setCollectRef] = useState("");
  const [collectRemarks, setCollectRemarks] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ["membership-fees", search, status, dateRange, from, to, collectedBy, page],
    queryFn: () =>
      listMembershipFees({
        search,
        status,
        dateRange,
        from: dateRange === "custom" ? from : undefined,
        to: dateRange === "custom" ? to : undefined,
        collectedBy,
        page,
        pageSize,
      }),
  });

  const reportsQuery = useQuery({
    queryKey: ["membership-fees-reports", from, to],
    queryFn: () => getMembershipFeeReports({ from: from || undefined, to: to || undefined }),
  });

  const rows = query.data?.rows ?? [];
  const total = query.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const summary = query.data?.summary ?? {
    totalCollected: 0,
    totalPaidMemberships: 0,
    pendingMembershipFees: 0,
    todayCollection: 0,
    monthCollection: 0,
    yearCollection: 0,
  };
  const staffOptions = query.data?.staffOptions ?? [];
  const staffWise = reportsQuery.data?.staffWise ?? [];
  const yearly = reportsQuery.data?.yearly ?? [];
  const byMode = reportsQuery.data?.byMode ?? [];

  async function refreshAll() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["membership-fees"] }),
      queryClient.invalidateQueries({ queryKey: ["membership-fees-reports"] }),
      queryClient.invalidateQueries({ queryKey: ["journal"] }),
      queryClient.invalidateQueries({ queryKey: ["trial-balance"] }),
      queryClient.invalidateQueries({ queryKey: ["wallet"] }),
    ]);
  }

  async function handleViewReceipt(feeId: string) {
    try {
      const r = await getMembershipFeeReceipt(feeId);
      setReceipt(r);
      setReceiptOpen(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load receipt");
    }
  }

  async function handlePrintDirect(feeId: string) {
    try {
      const r = await getMembershipFeeReceipt(feeId);
      printMembershipFeeReceipt(r);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to print receipt");
    }
  }

  async function handleViewAccounting(feeId: string) {
    try {
      const res = await getMembershipFeeAccounting(feeId);
      setAccountingData(res);
      setAccountingOpen(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load accounting entry");
    }
  }

  function openCollectDialog(row: MembershipFeeRecord) {
    setCollectTarget(row);
    setCollectMode((row.payment_mode as "cash" | "upi" | "bank") || "cash");
    setCollectDate(row.collection_date || new Date().toISOString().slice(0, 10));
    setCollectRef(row.payment_reference || "");
    setCollectRemarks(row.remarks || "");
  }

  async function handleConfirmCollect() {
    if (!collectTarget || busyId) return;
    if ((collectMode === "upi" || collectMode === "bank") && !collectRef.trim()) {
      toast.error("Please enter a transaction reference for UPI / Bank Transfer");
      return;
    }
    setBusyId(collectTarget.id);
    try {
      const res = await collectMembershipFee({
        member_id: collectTarget.member_id,
        amount: 100,
        payment_mode: collectMode,
        payment_reference: collectRef.trim() || undefined,
        collection_date: collectDate || undefined,
        remarks: collectRemarks.trim() || undefined,
        idempotency_key: `mf_admin_${collectTarget.id}_${Date.now()}`,
      });
      setCollectTarget(null);
      await refreshAll();
      toast.success(`₹100 fee received! Receipt ${res.fee.receipt_number}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to collect fee");
    } finally {
      setBusyId(null);
    }
  }

  async function handleSubmitAction() {
    if (!actionTarget || reason.trim().length < 3) {
      toast.error("Please enter a reason (minimum 3 characters)");
      return;
    }
    setBusyId(actionTarget.row.id);
    try {
      if (actionTarget.type === "cancel") {
        await cancelMembershipFee(actionTarget.row.id, reason.trim());
        toast.success("Pending membership fee cancelled");
      } else {
        await reverseMembershipFee(actionTarget.row.id, reason.trim());
        toast.success("Membership fee reversed with contra journal entry");
      }
      setActionTarget(null);
      setReason("");
      await refreshAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusyId(null);
    }
  }

  const exportColumns: ExportColumn<MembershipFeeRecord>[] = [
    { header: "Receipt No", value: (r) => r.receipt_number || "—" },
    { header: "Member Name", value: (r) => r.member_name || "—" },
    { header: "Member No", value: (r) => r.member_number || "—" },
    { header: "Amount", value: (r) => Number(r.fee_amount) },
    { header: "Mode", value: (r) => (r.payment_mode === "bank" ? "BANK TRANSFER" : (r.payment_mode || "—").toUpperCase()) },
    { header: "Reference", value: (r) => r.payment_reference || "—" },
    { header: "Collection Date", value: (r) => (r.collection_date ? formatDate(r.collection_date) : "—") },
    { header: "Collected By", value: (r) => r.collected_by_name || "—" },
    { header: "Status", value: (r) => r.payment_status.toUpperCase() },
  ];

  return (
    <>
      <PageHeader
        title="Membership Fee Collections"
        description="Mandatory ₹100 membership fee register (Cash, UPI & Bank Transfer), receipts & accounting integration."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => exportToCsv("membership-fees", exportColumns, rows)}>
              <Download className="mr-1.5 size-4" /> Excel/CSV
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                exportToPdf(
                  {
                    societyName: session?.society?.name ?? "Co-operative Society",
                    reportTitle: "Membership Fee Collection Register",
                    range: dateRange === "custom" && from && to ? `${formatDate(from)} – ${formatDate(to)}` : dateRange.toUpperCase(),
                    generatedBy: session?.profile?.full_name ?? undefined,
                  },
                  exportColumns,
                  rows,
                )
              }
            >
              <Printer className="mr-1.5 size-4" /> Print / PDF
            </Button>
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <div className="grid size-10 place-items-center rounded-lg bg-success/10 text-success">
              <Banknote className="size-5" />
            </div>
            <div>
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Total Collected</p>
              <p className="tabular text-xl font-semibold">{formatCurrency(summary.totalCollected)}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <div className="grid size-10 place-items-center rounded-lg bg-primary/10 text-primary">
              <CheckCircle2 className="size-5" />
            </div>
            <div>
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Paid Memberships</p>
              <p className="tabular text-xl font-semibold">{formatNumber(summary.totalPaidMemberships)}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <div className="grid size-10 place-items-center rounded-lg bg-warning/10 text-warning">
              <Clock className="size-5" />
            </div>
            <div>
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Pending Fees</p>
              <p className="tabular text-xl font-semibold">{formatNumber(summary.pendingMembershipFees)}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <div className="grid size-10 place-items-center rounded-lg bg-accent/10 text-accent">
              <Calendar className="size-5" />
            </div>
            <div>
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Today</p>
              <p className="tabular text-xl font-semibold">{formatCurrency(summary.todayCollection)}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <div className="grid size-10 place-items-center rounded-lg bg-accent/10 text-accent">
              <Users className="size-5" />
            </div>
            <div>
              <p className="text-xs uppercase tracking-wide text-muted-foreground">This Month</p>
              <p className="tabular text-xl font-semibold">{formatCurrency(summary.monthCollection)}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <div className="grid size-10 place-items-center rounded-lg bg-accent/10 text-accent">
              <Calendar className="size-5" />
            </div>
            <div>
              <p className="text-xs uppercase tracking-wide text-muted-foreground">This Year</p>
              <p className="tabular text-xl font-semibold">{formatCurrency(summary.yearCollection)}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-end gap-3 pb-3">
          <div className="min-w-52 flex-1 space-y-1">
            <Label className="text-xs">Search</Label>
            <Input
              placeholder="Receipt #, Member name, Member #, Mobile..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="w-40 space-y-1">
            <Label className="text-xs">Date Range</Label>
            <Select
              value={dateRange}
              onValueChange={(v) => {
                setDateRange(v);
                setPage(1);
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Dates</SelectItem>
                <SelectItem value="today">Today</SelectItem>
                <SelectItem value="yesterday">Yesterday</SelectItem>
                <SelectItem value="week">This Week</SelectItem>
                <SelectItem value="month">This Month</SelectItem>
                <SelectItem value="year">This Year</SelectItem>
                <SelectItem value="custom">Custom Range</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {dateRange === "custom" && (
            <>
              <div className="w-36 space-y-1">
                <Label className="text-xs">From</Label>
                <Input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} />
              </div>
              <div className="w-36 space-y-1">
                <Label className="text-xs">To</Label>
                <Input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} />
              </div>
            </>
          )}
          <div className="w-36 space-y-1">
            <Label className="text-xs">Status</Label>
            <Select
              value={status}
              onValueChange={(v) => {
                setStatus(v);
                setPage(1);
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="paid">Paid</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="cancelled">Cancelled</SelectItem>
                <SelectItem value="reversed">Reversed</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="w-44 space-y-1">
            <Label className="text-xs">Collected By (Staff)</Label>
            <Select
              value={collectedBy}
              onValueChange={(v) => {
                setCollectedBy(v);
                setPage(1);
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Staff</SelectItem>
                {staffOptions.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.full_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                  <th className="py-2.5 pr-3">Receipt #</th>
                  <th className="py-2.5 pr-3">Member Name</th>
                  <th className="py-2.5 pr-3">Member #</th>
                  <th className="py-2.5 pr-3 text-right">Amount</th>
                  <th className="py-2.5 pr-3">Mode</th>
                  <th className="py-2.5 pr-3">Reference</th>
                  <th className="py-2.5 pr-3">Collection Date</th>
                  <th className="py-2.5 pr-3">Collected By</th>
                  <th className="py-2.5 pr-3">Status</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-muted-foreground">
                      No membership fee records match the selected filters.
                    </td>
                  </tr>
                ) : (
                  rows.map((r) => (
                    <tr key={r.id} className="border-b last:border-0 hover:bg-muted/30">
                      <td className="py-2.5 pr-3 font-mono text-xs font-medium">
                        {r.receipt_number || "—"}
                      </td>
                      <td className="py-2.5 pr-3 font-medium">{r.member_name}</td>
                      <td className="py-2.5 pr-3 font-mono text-xs">{r.member_number}</td>
                      <td className="py-2.5 pr-3 text-right tabular font-semibold">
                        {formatCurrency(Number(r.fee_amount))}
                      </td>
                      <td className="py-2.5 pr-3 uppercase text-xs font-medium">
                        {r.payment_mode === "bank" ? "BANK TRANSFER" : r.payment_mode}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-xs">{r.payment_reference || "—"}</td>
                      <td className="py-2.5 pr-3 text-xs">
                        {r.collection_date ? formatDate(r.collection_date) : "—"}
                      </td>
                      <td className="py-2.5 pr-3 text-xs">{r.collected_by_name || "—"}</td>
                      <td className="py-2.5 pr-3">
                        <Badge variant="outline" className={`capitalize ${statusTone[r.payment_status] || ""}`}>
                          {r.payment_status}
                        </Badge>
                      </td>
                      <td className="py-2.5 text-right">
                        <div className="flex flex-wrap justify-end gap-1">
                          {r.collection_date && r.payment_status === "paid" && (
                            <EditDateButton
                              size="icon"
                              target={{
                                recordType: "membership_fee",
                                recordId: r.id,
                                recordLabel: "Membership Fee Collection",
                                reference: r.receipt_number || r.member_number || r.id,
                                memberName: r.member_name || "—",
                                accountNumber: r.member_number || "—",
                                currentDate: r.collection_date,
                                invalidateKeys: [["membership-fees"]],
                              }}
                            />
                          )}
                          {r.payment_status === "pending" && can("membership_fee", "collect") && (
                            <Button
                              size="sm"
                              variant="default"
                              className="h-7 px-2 text-xs"
                              disabled={busyId === r.id}
                              onClick={() => openCollectDialog(r)}
                            >
                              <Banknote className="mr-1 size-3" /> Collect ₹100
                            </Button>
                          )}
                          {r.payment_status === "paid" && (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 px-2 text-xs"
                                onClick={() => handleViewReceipt(r.id)}
                                title="View Receipt"
                              >
                                <Eye className="size-3.5" />
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 px-2 text-xs"
                                onClick={() => handlePrintDirect(r.id)}
                                title="Print Receipt"
                              >
                                <Printer className="size-3.5" />
                              </Button>
                            </>
                          )}
                          <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" asChild title="View Member">
                            <Link to="/members/$id" params={{ id: r.member_id }}>
                              Member
                            </Link>
                          </Button>
                          {r.journal_entry_id && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-xs"
                              onClick={() => handleViewAccounting(r.id)}
                              title="View Accounting Entry"
                            >
                              <BookOpen className="size-3.5" />
                            </Button>
                          )}
                          {r.payment_status === "pending" && can("membership_fee", "manage") && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-xs text-destructive"
                              onClick={() => setActionTarget({ type: "cancel", row: r })}
                              title="Cancel Pending Fee"
                            >
                              <XCircle className="size-3.5" />
                            </Button>
                          )}
                          {r.payment_status === "paid" && (can("membership_fee", "reverse") || can("accounting", "approve")) && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-xs text-destructive"
                              onClick={() => setActionTarget({ type: "reverse", row: r })}
                              title="Reverse Paid Fee"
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

          <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
            <span>
              Showing {rows.length} of {total} records (Page {page} of {totalPages})
            </span>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Previous
              </Button>
              <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                Next
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {(yearly.length > 0 || byMode.length > 0) && (
        <div className="grid gap-4 md:grid-cols-2">
          {yearly.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Yearly Collection Summary</CardTitle>
              </CardHeader>
              <CardContent>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                      <th className="py-2 pr-4">Year</th>
                      <th className="py-2 pr-4 text-right">Paid Memberships</th>
                      <th className="py-2 text-right">Total Collected</th>
                    </tr>
                  </thead>
                  <tbody>
                    {yearly.map((y) => (
                      <tr key={y.year} className="border-b last:border-0">
                        <td className="py-2 pr-4 font-medium">{y.year}</td>
                        <td className="py-2 pr-4 text-right tabular">{y.paid_count}</td>
                        <td className="py-2 text-right tabular font-semibold">
                          {formatCurrency(Number(y.total_amount))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          )}
          {byMode.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Collection by Payment Mode</CardTitle>
              </CardHeader>
              <CardContent>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                      <th className="py-2 pr-4">Payment Mode</th>
                      <th className="py-2 pr-4 text-right">Paid Count</th>
                      <th className="py-2 text-right">Total Collected</th>
                    </tr>
                  </thead>
                  <tbody>
                    {byMode.map((m) => (
                      <tr key={m.payment_mode} className="border-b last:border-0">
                        <td className="py-2 pr-4 font-medium uppercase">
                          {m.payment_mode === "bank" ? "Bank Transfer" : m.payment_mode}
                        </td>
                        <td className="py-2 pr-4 text-right tabular">{m.paid_count}</td>
                        <td className="py-2 text-right tabular font-semibold">
                          {formatCurrency(Number(m.total_amount))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {staffWise.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Staff-wise Collection Summary</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                    <th className="py-2 pr-4">Staff Member</th>
                    <th className="py-2 pr-4 text-right">Paid Memberships</th>
                    <th className="py-2 text-right">Total Collected</th>
                  </tr>
                </thead>
                <tbody>
                  {staffWise.map((s) => (
                    <tr key={s.staff_id || s.staff_name} className="border-b last:border-0">
                      <td className="py-2 pr-4 font-medium">{s.staff_name}</td>
                      <td className="py-2 pr-4 text-right tabular">{s.paid_count}</td>
                      <td className="py-2 text-right tabular font-semibold">
                        {formatCurrency(Number(s.total_amount))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      <MembershipFeeReceiptDialog open={receiptOpen} onOpenChange={setReceiptOpen} receipt={receipt} />

      <Dialog open={accountingOpen} onOpenChange={setAccountingOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Accounting Journal Entry</DialogTitle>
          </DialogHeader>
          {accountingData?.entry ? (
            <div className="space-y-4 text-sm">
              <div className="rounded-md border bg-muted/30 p-3">
                <p className="font-mono font-semibold">{accountingData.entry.voucher_number}</p>
                <p className="text-xs text-muted-foreground">
                  {formatDate(accountingData.entry.entry_date)} · {accountingData.entry.narration}
                </p>
              </div>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                    <th className="py-2">Account Head</th>
                    <th className="py-2 text-right">Debit</th>
                    <th className="py-2 text-right">Credit</th>
                  </tr>
                </thead>
                <tbody>
                  {accountingData.entry.lines.map((l) => (
                    <tr key={l.id} className="border-b last:border-0">
                      <td className="py-2">
                        {l.code} — {l.name}
                      </td>
                      <td className="py-2 text-right tabular">{formatCurrency(Number(l.debit))}</td>
                      <td className="py-2 text-right tabular">{formatCurrency(Number(l.credit))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {accountingData.reversalEntry && (
                <div className="space-y-2 border-t pt-3">
                  <p className="text-xs font-semibold uppercase text-destructive">
                    Contra Reversal Entry: {accountingData.reversalEntry.voucher_number}
                  </p>
                  <table className="w-full text-sm">
                    <tbody>
                      {accountingData.reversalEntry.lines.map((l) => (
                        <tr key={l.id} className="border-b last:border-0">
                          <td className="py-1.5">
                            {l.code} — {l.name}
                          </td>
                          <td className="py-1.5 text-right tabular">{formatCurrency(Number(l.debit))}</td>
                          <td className="py-1.5 text-right tabular">{formatCurrency(Number(l.credit))}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No accounting entry posted for this record.</p>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!collectTarget} onOpenChange={(o) => !o && setCollectTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Collect Membership Fee (₹100)</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3 text-sm">
            <p className="text-muted-foreground">
              Member: <strong>{collectTarget?.member_name}</strong> ({collectTarget?.member_number})
            </p>
            <div className="space-y-1">
              <Label>Payment Mode *</Label>
              <select
                className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                value={collectMode}
                onChange={(e) => setCollectMode(e.target.value as "cash" | "upi" | "bank")}
              >
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="bank">Bank Transfer</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label>Payment Date *</Label>
              <Input type="date" value={collectDate} onChange={(e) => setCollectDate(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>{collectMode === "cash" ? "Transaction Reference (optional)" : "Transaction Reference *"}</Label>
              <Input
                placeholder={collectMode === "cash" ? "Optional slip ref" : "UTR / UPI Transaction ID"}
                value={collectRef}
                onChange={(e) => setCollectRef(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label>Collection Notes</Label>
              <Input
                placeholder="Optional collection details"
                value={collectRemarks}
                onChange={(e) => setCollectRemarks(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCollectTarget(null)}>
              Cancel
            </Button>
            <Button onClick={handleConfirmCollect} disabled={!!busyId}>
              {busyId ? "Recording..." : "Confirm Payment (₹100)"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!actionTarget} onOpenChange={(o) => !o && setActionTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {actionTarget?.type === "cancel" ? "Cancel Pending Membership Fee" : "Reverse Paid Membership Fee"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              {actionTarget?.type === "reverse"
                ? "This will post a balanced contra journal entry reversing Debit Cash ₹100 / Credit Membership Fee ₹100."
                : "This will cancel the pending ₹100 membership fee without posting any accounting entry."}
            </p>
            <div className="space-y-1.5">
              <Label>Reason</Label>
              <Input
                placeholder="Enter reason (minimum 3 characters)"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setActionTarget(null)}>
              Close
            </Button>
            <Button variant="destructive" onClick={handleSubmitAction} disabled={!!busyId}>
              {actionTarget?.type === "cancel" ? "Confirm Cancel" : "Confirm Reversal"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
