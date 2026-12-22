import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Banknote, RotateCcw, Search, TrendingUp } from "lucide-react";
import { PageHeader, PermissionGate } from "@/components/app-shell";
import { ExportActions } from "@/components/export-actions";
import { usePeriod, ReportFilters } from "@/components/report-filters";
import { getRoundOffReport, type RoundOffReportRow } from "@/lib/emi-rounding.functions";
import { getStaffEmiFiltersMeta } from "@/lib/staff-emi-notifications.functions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatCurrency, formatDate } from "@/lib/format";
import type { ExportColumn } from "@/lib/export";

export const Route = createFileRoute("/_authenticated/reports/round-off")({
  head: () => ({
    meta: [
      { title: "Round-Off Report | Unity Co-operative Society" },
      { name: "description", content: "Realized EMI round-off gains, reversals, and journal references." },
    ],
  }),
  component: () => (
    <PermissionGate module="reports" action="view">
      <RoundOffReportPage />
    </PermissionGate>
  ),
});

function RoundOffReportPage() {
  const [period, setPeriod] = usePeriod();
  const [productId, setProductId] = useState("");
  const [frequency, setFrequency] = useState("");
  const [staffId, setStaffId] = useState("");
  const [search, setSearch] = useState("");

  const fetchReport = useServerFn(getRoundOffReport);
  const fetchMeta = useServerFn(getStaffEmiFiltersMeta);

  const metaQuery = useQuery({
    queryKey: ["staff-emi-filters-meta"],
    queryFn: () => fetchMeta({}),
    staleTime: 120_000,
  });

  const reportQuery = useQuery({
    queryKey: ["round-off-report", period.from, period.to, productId, frequency, staffId, search],
    queryFn: () =>
      fetchReport({
        data: {
          from: period.from,
          to: period.to,
          product_id: productId || undefined,
          frequency: frequency || undefined,
          staff_id: staffId || undefined,
          search: search.trim() || undefined,
        },
      }),
  });

  const rows = reportQuery.data?.rows ?? [];
  const summary = reportQuery.data?.summary ?? {
    count: 0,
    total_realized_gain: 0,
    total_reversed_amount: 0,
    net_round_off_gain: 0,
  };

  const exportColumns: ExportColumn<RoundOffReportRow>[] = [
    { header: "Transaction Date", value: (r) => r.txn_date },
    { header: "Member Name", value: (r) => r.member_name },
    { header: "Membership ID", value: (r) => r.member_number },
    { header: "Loan Account", value: (r) => r.loan_account_number },
    { header: "Installment Ref", value: (r) => r.installment_reference },
    { header: "Original EMI", value: (r) => r.original_emi_amount },
    { header: "Rounded EMI", value: (r) => r.rounded_emi_amount },
    { header: "Realized Round-Off Gain", value: (r) => r.realized_round_off_gain },
    { header: "Reversed Round-Off", value: (r) => r.reversed_round_off_amount },
    { header: "Net Round-Off Gain", value: (r) => r.net_round_off_gain },
    { header: "Journal Ref", value: (r) => r.journal_reference },
    { header: "Collected By", value: (r) => r.collected_by },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="EMI Round-Off Report"
        description="Audit realized Round-Off Gain income, reversals, and net impact across loan collections."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link to="/reports/loans">
                <ArrowLeft className="mr-1.5 size-4" /> Loan Reports
              </Link>
            </Button>
            <ExportActions<RoundOffReportRow>
              rows={rows}
              columns={exportColumns}
              fileName={`round-off-report-${period.from}-to-${period.to}`}
              reportTitle="EMI Round-Off Gain Report"
              range={`${period.from} to ${period.to}`}
              module="reports"
            />
          </div>
        }
      />

      <ReportFilters period={period} onChange={setPeriod} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <div className="grid size-10 place-items-center rounded-lg bg-emerald-100 text-emerald-700">
              <TrendingUp className="size-5" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Realized Round-Off Gain</p>
              <p className="text-lg font-bold tabular-nums text-emerald-700">
                {formatCurrency(summary.total_realized_gain)}
              </p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <div className="grid size-10 place-items-center rounded-lg bg-red-100 text-red-700">
              <RotateCcw className="size-5" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Reversed Round-Off</p>
              <p className="text-lg font-bold tabular-nums text-red-700">
                {formatCurrency(summary.total_reversed_amount)}
              </p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <div className="grid size-10 place-items-center rounded-lg bg-primary/10 text-primary">
              <Banknote className="size-5" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Net Round-Off Gain ({summary.count} txns)</p>
              <p className="text-lg font-bold tabular-nums">
                {formatCurrency(summary.net_round_off_gain)}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Member, Loan ID, Receipt…"
              className="pl-9"
            />
          </div>
          <select
            className="h-9 rounded-md border bg-background px-3 text-sm"
            value={productId}
            onChange={(e) => setProductId(e.target.value)}
          >
            <option value="">All Loan Products</option>
            {(metaQuery.data?.products ?? []).map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
          <select
            className="h-9 rounded-md border bg-background px-3 text-sm"
            value={frequency}
            onChange={(e) => setFrequency(e.target.value)}
          >
            <option value="">All Frequencies</option>
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
          </select>
          <select
            className="h-9 rounded-md border bg-background px-3 text-sm"
            value={staffId}
            onChange={(e) => setStaffId(e.target.value)}
          >
            <option value="">All Staff</option>
            {(metaQuery.data?.staff ?? []).map((u) => (
              <option key={u.id} value={u.id}>{u.full_name}</option>
            ))}
          </select>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b bg-muted/50 text-[11px] uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-3 py-3">Date</th>
                  <th className="px-3 py-3">Member</th>
                  <th className="px-3 py-3">Membership ID</th>
                  <th className="px-3 py-3">Loan Account</th>
                  <th className="px-3 py-3">Installment Ref</th>
                  <th className="px-3 py-3 text-right">Original EMI</th>
                  <th className="px-3 py-3 text-right">Rounded EMI</th>
                  <th className="px-3 py-3 text-right">Realized Gain</th>
                  <th className="px-3 py-3 text-right">Reversed</th>
                  <th className="px-3 py-3 text-right">Net Gain</th>
                  <th className="px-3 py-3">Journal Ref</th>
                  <th className="px-3 py-3">Collected By</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={12} className="px-4 py-10 text-center text-sm text-muted-foreground">
                      No round-off transactions found for the selected period and filters.
                    </td>
                  </tr>
                ) : (
                  rows.map((r) => (
                    <tr key={r.id} className="hover:bg-muted/30">
                      <td className="px-3 py-2.5 tabular-nums">{formatDate(r.txn_date)}</td>
                      <td className="px-3 py-2.5 font-medium">{r.member_name}</td>
                      <td className="px-3 py-2.5 font-mono">{r.member_number}</td>
                      <td className="px-3 py-2.5 font-mono">{r.loan_account_number}</td>
                      <td className="px-3 py-2.5 font-mono">
                        {r.installment_reference}
                        {r.is_reversal_entry && <Badge variant="destructive" className="ml-1.5 text-[10px]">Reversal</Badge>}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{formatCurrency(r.original_emi_amount)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{formatCurrency(r.rounded_emi_amount)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-emerald-700">{formatCurrency(r.realized_round_off_gain)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-red-600">{formatCurrency(r.reversed_round_off_amount)}</td>
                      <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{formatCurrency(r.net_round_off_gain)}</td>
                      <td className="px-3 py-2.5 font-mono">{r.journal_reference}</td>
                      <td className="px-3 py-2.5">{r.collected_by}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
