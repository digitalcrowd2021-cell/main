import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { api } from "@/lib/api";
import { Banknote, Landmark, PieChart, Scale, WalletCards, ArrowLeftRight, Sigma } from "lucide-react";
import { listCollections } from "@/lib/collections.functions";
import { PageHeader, PermissionGate } from "@/components/app-shell";
import { ReportFilters, periodLabel, usePeriod } from "@/components/report-filters";
import { ExportActions } from "@/components/export-actions";
import { FadeIn, Stagger, StatCard } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatCurrency, formatDate } from "@/lib/format";
import type { ExportColumn } from "@/lib/export";

export const Route = createFileRoute("/_authenticated/collections/")({
  head: () => ({ meta: [
    { title: "Collections | Co-operative Society Management System" },
    { name: "description", content: "Daily collections across savings, deposits and loan repayments with cash and bank splits." },
    { property: "og:title", content: "Collections Register" },
    { property: "og:description", content: "Cash, bank and transfer collection register." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: () => <PermissionGate module="collections" action="view"><CollectionsPage /></PermissionGate>,
});

type Row = {
  id: string;
  module: string;
  account: string;
  txn_number: string;
  receipt_number: string;
  txn_type: string;
  shares_count?: number | null;
  share_value?: number | null;
  amount: number;
  payment_mode: string;
  txn_date: string;
  collected_by?: string;
  member: { member_number: string; full_name: string } | null;
};

type BreakdownRow = { key: string; count: number; cash: number; bank: number; transfer: number; total: number };

function CollectionsPage() {
  const [period, setPeriod, { fyStart }] = usePeriod();
  const [module, setModule] = useState("all");
  const [mode, setMode] = useState("all");
  const [search, setSearch] = useState("");
  const fetchCollections = useServerFn(listCollections);
  const { data, isFetching } = useQuery({
    queryKey: ["collections", period.from, period.to, module, mode, search],
    queryFn: () => {
      const payload = { from: period.from, to: period.to, module: module as "all", payment_mode: mode, search };
      return typeof window !== "undefined" ? api.post("/collections/list", payload) : fetchCollections({ data: payload });
    },
  });
  const rows = (data?.rows ?? []) as Row[];
  const totals = data?.totals ?? { cash: 0, bank: 0, transfer: 0, adjustment: 0, sharesValue: 0, sharesCount: 0, total: 0 };
  const byStaff = (data?.byStaff ?? []) as BreakdownRow[];
  const byDate = (data?.byDate ?? []) as BreakdownRow[];
  const columns: ExportColumn<Row>[] = [
    { header: "Date", value: (r) => formatDate(r.txn_date) },
    { header: "Module", value: (r) => r.module },
    { header: "Receipt", value: (r) => r.receipt_number },
    { header: "Member", value: (r) => r.member?.full_name },
    { header: "Member No.", value: (r) => r.member?.member_number },
    { header: "Account / Shares", value: (r) => (r.shares_count ? `${r.shares_count} shares (${r.account})` : r.account) },
    { header: "Mode", value: (r) => r.payment_mode },
    { header: "Collected By", value: (r) => r.collected_by ?? "Staff" },
    { header: "Amount", value: (r) => r.amount },
  ];

  return <>
    <PageHeader
      title="Collections"
      description="One register for counter and field collections across savings, deposits, loans and shares value."
      actions={<>
        <Button variant="outline" asChild><Link to="/collections/reconciliation"><Scale className="mr-1.5 size-4" /> Reconcile day</Link></Button>
        <ExportActions module="collections" reportTitle="Collection Register" fileName="collections" range={periodLabel(period)} columns={columns} rows={rows} />
      </>}
    />

    <ReportFilters period={period} onChange={setPeriod} fyStart={fyStart} />

    <Stagger className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
      <StatCard label="Total" value={totals.total} format={formatCurrency} tone="primary" icon={Sigma} hint={`${rows.length} entries`} />
      <StatCard label="Cash" value={totals.cash} format={formatCurrency} icon={Banknote} />
      <StatCard label="Bank" value={totals.bank} format={formatCurrency} icon={Landmark} />
      <StatCard label="Shares Value" value={totals.sharesValue ?? 0} format={formatCurrency} icon={PieChart} hint={`${totals.sharesCount ?? 0} shares`} />
      <StatCard label="Transfer" value={totals.transfer} format={formatCurrency} icon={ArrowLeftRight} />
      <StatCard label="Adjustment" value={totals.adjustment} format={formatCurrency} tone="warning" />
    </Stagger>

    {(byStaff.length > 0 || byDate.length > 0) && (
      <div className="mb-6 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <h3 className="text-sm font-semibold">Staff-wise Collection</h3>
          </CardHeader>
          <CardContent className="p-0">
            <div className="max-h-48 overflow-y-auto">
              <table className="w-full text-xs">
                <thead className="bg-muted/60 text-muted-foreground">
                  <tr>
                    <th className="p-2.5 text-left">Staff</th>
                    <th className="p-2.5 text-right">Cash</th>
                    <th className="p-2.5 text-right">Bank</th>
                    <th className="p-2.5 text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {byStaff.map((s) => (
                    <tr key={s.key} className="border-t">
                      <td className="p-2.5 font-medium">{s.key} <span className="text-muted-foreground">({s.count})</span></td>
                      <td className="p-2.5 text-right tabular-nums">{formatCurrency(s.cash)}</td>
                      <td className="p-2.5 text-right tabular-nums">{formatCurrency(s.bank)}</td>
                      <td className="p-2.5 text-right font-semibold tabular-nums">{formatCurrency(s.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <h3 className="text-sm font-semibold">Date-wise Collection</h3>
          </CardHeader>
          <CardContent className="p-0">
            <div className="max-h-48 overflow-y-auto">
              <table className="w-full text-xs">
                <thead className="bg-muted/60 text-muted-foreground">
                  <tr>
                    <th className="p-2.5 text-left">Date</th>
                    <th className="p-2.5 text-right">Cash</th>
                    <th className="p-2.5 text-right">Bank</th>
                    <th className="p-2.5 text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {byDate.map((d) => (
                    <tr key={d.key} className="border-t">
                      <td className="p-2.5 font-medium">{formatDate(d.key)} <span className="text-muted-foreground">({d.count})</span></td>
                      <td className="p-2.5 text-right tabular-nums">{formatCurrency(d.cash)}</td>
                      <td className="p-2.5 text-right tabular-nums">{formatCurrency(d.bank)}</td>
                      <td className="p-2.5 text-right font-semibold tabular-nums">{formatCurrency(d.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>
    )}

    <FadeIn>
      <Card className={isFetching ? "opacity-70 transition-opacity" : "transition-opacity"}>
        <CardHeader className="flex flex-row flex-wrap gap-3 pb-3">
          <Input className="max-w-xs" placeholder="Search receipt, member, staff or account" value={search} onChange={(e) => setSearch(e.target.value)} />
          <Select value={module} onValueChange={setModule}>
            <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">All modules</SelectItem><SelectItem value="savings">Savings</SelectItem><SelectItem value="deposits">Deposits</SelectItem><SelectItem value="loans">Loans</SelectItem><SelectItem value="shares">Shares Value</SelectItem></SelectContent>
          </Select>
          <Select value={mode} onValueChange={setMode}>
            <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">All modes</SelectItem><SelectItem value="cash">Cash</SelectItem><SelectItem value="bank">Bank</SelectItem><SelectItem value="transfer">Transfer</SelectItem><SelectItem value="adjustment">Adjustment</SelectItem></SelectContent>
          </Select>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                <tr><th className="p-3 text-left">Date</th><th className="p-3 text-left">Receipt</th><th className="p-3 text-left">Module</th><th className="p-3 text-left">Member</th><th className="p-3 text-left">Account / Shares</th><th className="p-3 text-left">Collected By</th><th className="p-3 text-left">Mode</th><th className="p-3 text-right">Amount</th></tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.id} style={{ animationDelay: `${Math.min(i * 0.015, 0.3)}s` }} className="uc-fade-up border-t hover:bg-muted/40">
                    <td className="p-3 whitespace-nowrap">{formatDate(r.txn_date)}</td>
                    <td className="p-3 font-medium">{r.receipt_number}</td>
                    <td className="p-3"><Badge variant="outline">{r.module}</Badge></td>
                    <td className="p-3">{r.member?.full_name}<div className="text-xs text-muted-foreground">{r.member?.member_number}</div></td>
                    <td className="p-3 text-muted-foreground">
                      {r.shares_count ? (
                        <>
                          <span className="font-medium text-foreground">{r.shares_count} shares</span>
                          <div className="text-xs">{r.account}</div>
                        </>
                      ) : (
                        r.account
                      )}
                    </td>
                    <td className="p-3 text-muted-foreground">{r.collected_by ?? "Staff"}</td>
                    <td className="p-3 capitalize">{r.payment_mode}</td>
                    <td className="p-3 text-right font-medium tabular-nums">{formatCurrency(r.amount)}</td>
                  </tr>
                ))}
                {rows.length === 0 && <tr><td colSpan={8} className="p-10 text-center text-muted-foreground"><WalletCards className="mx-auto mb-2 size-7" /> No collections in this range.</td></tr>}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </FadeIn>
  </>;
}
