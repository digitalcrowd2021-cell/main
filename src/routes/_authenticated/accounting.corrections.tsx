import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Eye, FilterX, Search, ShieldAlert, ShieldCheck, Undo2 } from "lucide-react";
import { api } from "@/lib/api";
import { useSession } from "@/hooks/use-session";
import { PageHeader } from "@/components/app-shell";
import { ExportActions } from "@/components/export-actions";
import { QueryErrorBanner } from "@/components/ui/loading";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatCurrency, formatDateTime } from "@/lib/format";
import { type ExportColumn } from "@/lib/export";

export const Route = createFileRoute("/_authenticated/accounting/corrections")({
  head: () => ({
    meta: [
      { title: "Corrections Register | Super Admin" },
      {
        name: "description",
        content: "Immutable Super Admin Corrections Register across all financial and master modules.",
      },
    ],
  }),
  component: CorrectionsPage,
});

const FINANCIAL_TYPES = new Set([
  "membership_fee_adjust",
  "share_allocation_adjust",
  "savings_balance_adjust",
  "deposit_principal_adjust",
  "deposit_txn_adjust",
  "txn_edit",
  "date_edit",
  "fund_transfer_reverse",
  "journal_adjustment",
  "journal_reverse",
]);

function extractAmounts(row: any): { prev: number | null; next: number | null; fields: string } {
  const orig = row.original_values ?? {};
  const corr = row.corrected_values ?? {};
  const amtKeys = ["amount", "balance", "principal_amount", "total_amount", "fee_amount"];
  for (const k of amtKeys) {
    if (orig[k] !== undefined || corr[k] !== undefined) {
      return {
        prev: orig[k] !== undefined ? Number(orig[k]) : null,
        next: corr[k] !== undefined ? Number(corr[k]) : null,
        fields: Object.keys(corr).join(", "),
      };
    }
  }
  const changedKeys = Object.keys(corr).filter((k) => corr[k] !== orig[k]);
  return { prev: null, next: null, fields: changedKeys.join(", ") || Object.keys(corr).join(", ") || "—" };
}

function CorrectionsPage() {
  const { session } = useSession();
  const isSuperAdmin = Boolean(session?.roles?.includes("super_admin"));

  const [search, setSearch] = useState("");
  const [moduleFilter, setModuleFilter] = useState("all");
  const [actionFilter, setActionFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = 25;
  const [selected, setSelected] = useState<any | null>(null);

  const historyQ = useQuery({
    queryKey: ["corrections-register", moduleFilter, actionFilter, statusFilter, from, to, search],
    enabled: isSuperAdmin,
    queryFn: () =>
      api.post<{ items: any[] }>("/correction-centre/history", {
        module: moduleFilter,
        action_type: actionFilter,
        status: statusFilter,
        from: from || undefined,
        to: to || undefined,
        search: search.trim() || undefined,
      }),
  });

  const rows: any[] = historyQ.data?.items ?? [];

  const summary = useMemo(() => {
    const todayStr = new Date().toISOString().slice(0, 10);
    let todays = 0;
    let financial = 0;
    let nonFinancial = 0;
    let increase = 0;
    let decrease = 0;
    for (const r of rows) {
      if (String(r.created_at ?? "").slice(0, 10) === todayStr) todays += 1;
      const diff = Number(r.difference_amount ?? 0);
      if (FINANCIAL_TYPES.has(r.action_type) || diff !== 0) {
        financial += 1;
      } else {
        nonFinancial += 1;
      }
      if (diff > 0) increase += diff;
      if (diff < 0) decrease += Math.abs(diff);
    }
    return { total: rows.length, todays, financial, nonFinancial, increase, decrease };
  }, [rows]);

  const clearFilters = () => {
    setSearch("");
    setModuleFilter("all");
    setActionFilter("all");
    setStatusFilter("all");
    setFrom("");
    setTo("");
    setPage(1);
  };

  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedRows = rows.slice((safePage - 1) * pageSize, safePage * pageSize);

  if (!isSuperAdmin) {
    return (
      <div className="p-6">
        <Card className="border-destructive/40">
          <CardContent className="flex items-center gap-3 py-8 text-destructive">
            <ShieldAlert className="size-6" />
            <div>
              <p className="font-semibold">Access Restricted</p>
              <p className="text-sm text-muted-foreground">
                Only Super Admin accounts are authorized to view the Corrections Register.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const columns: ExportColumn<any>[] = [
    { header: "Correction Ref", value: (r) => r.correction_number },
    { header: "Date & Time", value: (r) => formatDateTime(r.created_at) },
    { header: "Module", value: (r) => r.module },
    { header: "Member Name", value: (r) => r.member_name ?? "—" },
    { header: "Member ID", value: (r) => r.member_number ?? "—" },
    { header: "Account No.", value: (r) => r.account_number ?? "—" },
    { header: "Original Receipt", value: (r) => r.original_values?.receipt_number ?? r.record_ref ?? "—" },
    { header: "Correction Type", value: (r) => r.action_type },
    { header: "Previous", value: (r) => extractAmounts(r).prev ?? extractAmounts(r).fields },
    { header: "Corrected", value: (r) => extractAmounts(r).next ?? extractAmounts(r).fields },
    { header: "Difference", value: (r) => Number(r.difference_amount ?? 0) },
    { header: "Reason", value: (r) => r.reason },
    { header: "Corrected By", value: (r) => r.super_admin_name ?? "Super Admin" },
    { header: "Status", value: (r) => r.status },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Corrections Register"
        description="Read-only, immutable Super Admin register of all financial and master-data corrections across every module."
        actions={
          <ExportActions<any>
            fileName="unity-corrections-register"
            reportTitle="Super Admin Corrections Register"
            columns={columns}
            rows={rows}
          />
        }
      />

      {historyQ.isError && <QueryErrorBanner message={(historyQ.error as Error)?.message} onRetry={() => historyQ.refetch()} />}

      {/* Summary Cards */}
      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Card><CardContent className="p-4"><p className="text-xs uppercase text-muted-foreground">Total Corrections</p><p className="mt-1 text-xl font-semibold tabular-nums">{summary.total}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs uppercase text-muted-foreground">Today&apos;s</p><p className="mt-1 text-xl font-semibold tabular-nums">{summary.todays}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs uppercase text-muted-foreground">Financial</p><p className="mt-1 text-xl font-semibold tabular-nums">{summary.financial}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs uppercase text-muted-foreground">Non-Financial</p><p className="mt-1 text-xl font-semibold tabular-nums">{summary.nonFinancial}</p></CardContent></Card>
        <Card className="border-emerald-500/30 bg-emerald-500/5"><CardContent className="p-4"><p className="text-xs uppercase text-muted-foreground">Total Increase</p><p className="mt-1 text-xl font-semibold tabular-nums text-emerald-700">{formatCurrency(summary.increase)}</p></CardContent></Card>
        <Card className="border-destructive/30 bg-destructive/5"><CardContent className="p-4"><p className="text-xs uppercase text-muted-foreground">Total Decrease</p><p className="mt-1 text-xl font-semibold tabular-nums text-destructive">{formatCurrency(summary.decrease)}</p></CardContent></Card>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="grid gap-3 pt-5 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="Search member, MEM ID, account, receipt, COR-…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select value={moduleFilter} onValueChange={setModuleFilter}>
            <SelectTrigger><SelectValue placeholder="Module" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Modules</SelectItem>
              <SelectItem value="members">Members</SelectItem>
              <SelectItem value="membership_fee">Membership Fees</SelectItem>
              <SelectItem value="share_capital">Share Capital</SelectItem>
              <SelectItem value="savings">Savings</SelectItem>
              <SelectItem value="savings_txn">Savings Transactions</SelectItem>
              <SelectItem value="fixed_deposit">Fixed Deposits</SelectItem>
              <SelectItem value="recurring_deposit">Recurring Deposits</SelectItem>
              <SelectItem value="daily_deposit">Daily Deposits</SelectItem>
              <SelectItem value="deposit_txn">Deposit Transactions</SelectItem>
              <SelectItem value="loans">Loans</SelectItem>
              <SelectItem value="fund_transfer">Fund Transfers</SelectItem>
              <SelectItem value="accounting">Accounting</SelectItem>
              <SelectItem value="products">Products</SelectItem>
            </SelectContent>
          </Select>
          <Select value={actionFilter} onValueChange={setActionFilter}>
            <SelectTrigger><SelectValue placeholder="Correction Type" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              <SelectItem value="deposit_principal_adjust">Deposit Principal Adjust</SelectItem>
              <SelectItem value="deposit_terms_adjust">Deposit Terms Adjust</SelectItem>
              <SelectItem value="date_edit">Date Edit</SelectItem>
              <SelectItem value="txn_edit">Original Transaction Edit</SelectItem>
              <SelectItem value="savings_balance_adjust">Savings Adjustment</SelectItem>
              <SelectItem value="share_allocation_adjust">Share Capital Adjust</SelectItem>
              <SelectItem value="member_master_edit">Member Master Edit</SelectItem>
              <SelectItem value="loan_terms_adjust">Loan Terms Adjust</SelectItem>
              <SelectItem value="fund_transfer_reverse">Fund Transfer Reversal</SelectItem>
              <SelectItem value="journal_adjustment">Journal Adjustment</SelectItem>
              <SelectItem value="journal_reverse">Journal Reversal</SelectItem>
            </SelectContent>
          </Select>
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} title="From date" />
          <div className="flex gap-2">
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} title="To date" />
            <Button variant="outline" size="icon" onClick={clearFilters} title="Clear Filters">
              <FilterX className="size-4" />
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Register Table */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Undo2 className="size-4 text-primary" /> Correction Records ({rows.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-muted/60 uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="p-3 text-left">Correction Ref</th>
                  <th className="p-3 text-left">Date & Time</th>
                  <th className="p-3 text-left">Module</th>
                  <th className="p-3 text-left">Member</th>
                  <th className="p-3 text-left">Account / Receipt</th>
                  <th className="p-3 text-left">Correction Type</th>
                  <th className="p-3 text-right">Previous</th>
                  <th className="p-3 text-right">Corrected</th>
                  <th className="p-3 text-right">Difference</th>
                  <th className="p-3 text-left">Reason</th>
                  <th className="p-3 text-left">Corrected By</th>
                  <th className="p-3 text-left">Status</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pagedRows.map((r) => {
                  const ext = extractAmounts(r);
                  const diff = Number(r.difference_amount ?? 0);
                  const origReceipt = r.original_values?.receipt_number ?? r.record_ref ?? "—";
                  return (
                    <tr key={r.id} className="border-t hover:bg-muted/40">
                      <td className="p-3 font-mono font-medium">{r.correction_number}</td>
                      <td className="p-3 whitespace-nowrap">{formatDateTime(r.created_at)}</td>
                      <td className="p-3"><Badge variant="outline" className="capitalize">{r.module.replace(/_/g, " ")}</Badge></td>
                      <td className="p-3">
                        <div>{r.member_name ?? "—"}</div>
                        <div className="text-[11px] text-muted-foreground">{r.member_number ?? ""}</div>
                      </td>
                      <td className="p-3">
                        <div className="font-medium">{r.account_number ?? "—"}</div>
                        <div className="text-[11px] text-muted-foreground">Rcpt: {origReceipt}</div>
                      </td>
                      <td className="p-3 capitalize">{String(r.action_type).replace(/_/g, " ")}</td>
                      <td className="p-3 text-right tabular-nums">
                        {ext.prev !== null ? formatCurrency(ext.prev) : <span className="text-muted-foreground">{ext.fields}</span>}
                      </td>
                      <td className="p-3 text-right tabular-nums">
                        {ext.next !== null ? formatCurrency(ext.next) : <span className="text-muted-foreground">Modified</span>}
                      </td>
                      <td className={`p-3 text-right font-mono tabular-nums ${diff > 0 ? "text-emerald-700" : diff < 0 ? "text-destructive" : "text-muted-foreground"}`}>
                        {diff !== 0 ? `${diff > 0 ? "+" : ""}${formatCurrency(diff)}` : "—"}
                      </td>
                      <td className="max-w-[200px] truncate p-3" title={r.reason}>{r.reason}</td>
                      <td className="p-3">{r.super_admin_name ?? "Super Admin"}</td>
                      <td className="p-3"><Badge variant="secondary">{r.status}</Badge></td>
                      <td className="p-3 text-right">
                        <Button size="sm" variant="outline" onClick={() => setSelected(r)}>
                          <Eye className="mr-1 size-3.5" /> View Details
                        </Button>
                      </td>
                    </tr>
                  );
                })}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={13} className="p-10 text-center text-muted-foreground">
                      {historyQ.isLoading ? "Loading corrections…" : "No correction records match the selected filters."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t px-4 py-3 text-xs text-muted-foreground">
              <span>
                Showing {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, rows.length)} of {rows.length}
              </span>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="outline" disabled={safePage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                  Previous
                </Button>
                <span>Page {safePage} of {totalPages}</span>
                <Button size="sm" variant="outline" disabled={safePage >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>
                  Next
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* View Details Dialog */}
      <Dialog open={Boolean(selected)} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldCheck className="size-5 text-primary" />
              Correction Details — {selected?.correction_number}
            </DialogTitle>
            <DialogDescription>
              Immutable audit record • Read-only
            </DialogDescription>
          </DialogHeader>
          {selected && (
            <div className="space-y-4 text-sm">
              <div className="grid gap-2 rounded-md border bg-muted/20 p-3 sm:grid-cols-2 text-xs">
                <div><strong>Module:</strong> {selected.module}</div>
                <div><strong>Type:</strong> {selected.action_type}</div>
                <div><strong>Member:</strong> {selected.member_name ?? "—"} ({selected.member_number ?? "—"})</div>
                <div><strong>Account / Ref:</strong> {selected.account_number ?? selected.record_ref ?? "—"}</div>
                <div><strong>Original Receipt:</strong> {selected.original_values?.receipt_number ?? selected.record_ref ?? "—"}</div>
                <div><strong>Adjustment Journal:</strong> {selected.adjustment_voucher ?? selected.adjustment_journal_id ?? "—"}</div>
                <div><strong>Corrected By:</strong> {selected.super_admin_name ?? selected.super_admin_id}</div>
                <div><strong>Timestamp:</strong> {formatDateTime(selected.created_at)}</div>
                <div className="sm:col-span-2"><strong>Reason:</strong> {selected.reason}</div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-md border p-3">
                  <p className="mb-2 text-xs font-semibold uppercase text-muted-foreground">Original Values</p>
                  <pre className="whitespace-pre-wrap break-words text-xs font-mono">
                    {JSON.stringify(selected.original_values ?? {}, null, 2)}
                  </pre>
                </div>
                <div className="rounded-md border p-3">
                  <p className="mb-2 text-xs font-semibold uppercase text-muted-foreground">Corrected Values</p>
                  <pre className="whitespace-pre-wrap break-words text-xs font-mono">
                    {JSON.stringify(selected.corrected_values ?? {}, null, 2)}
                  </pre>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
