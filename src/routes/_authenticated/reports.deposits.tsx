import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { api } from "@/lib/api";
import { ArrowLeft, Banknote, Landmark, WalletMinimal, Receipt } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { getDepositReport } from "@/lib/reports.functions";
import { PageHeader, PermissionGate } from "@/components/app-shell";
import { ReportFilters, periodLabel, usePeriod } from "@/components/report-filters";
import { ExportActions } from "@/components/export-actions";
import { FadeIn, Stagger, StatCard } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCurrency, formatDate, formatNumber } from "@/lib/format";
import type { ExportColumn } from "@/lib/export";

export const Route = createFileRoute("/_authenticated/reports/deposits")({
  head: () => ({ meta: [
    { title: "Deposit Reports | Co-operative Society Management System" },
    { name: "description", content: "Deposit portfolio, collections, maturity pipeline and DD FD RD balances." },
    { property: "og:title", content: "Deposit Reports" },
    { property: "og:description", content: "DD FD RD portfolio and maturity reports." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: () => <PermissionGate module="reports" action="view"><DepositReports /></PermissionGate>,
});

type Account = { account_number: string; deposit_type: string; balance: number; maturity_amount: number | null; maturity_date: string | null; status: string; members: { member_number: string; full_name: string } | null; deposit_products: { name: string } | null };
type TypeRow = { type: string; accounts: number; active: number; balance: number; maturity: number };

function DepositReports() {
  const [period, setPeriod, { fyStart }] = usePeriod();
  const fetchReport = useServerFn(getDepositReport);
  const { data } = useQuery({
    queryKey: ["deposit-report", period.from, period.to],
    queryFn: () =>
      typeof window !== "undefined"
        ? api.post("/reports/deposits", { from: period.from, to: period.to })
        : fetchReport({ data: { from: period.from, to: period.to } }),
  });
  const accounts = (data?.accounts ?? []) as unknown as Account[];
  const byType = (data?.byType ?? []) as TypeRow[];
  const pipeline = (data?.maturityPipeline ?? []) as unknown as Account[];
  const collections = data?.collections ?? { total: 0, cash: 0, bank: 0, count: 0 };

  const columns: ExportColumn<Account>[] = [
    { header: "Account", value: (r) => r.account_number },
    { header: "Type", value: (r) => r.deposit_type },
    { header: "Product", value: (r) => r.deposit_products?.name },
    { header: "Member", value: (r) => r.members?.full_name },
    { header: "Member No.", value: (r) => r.members?.member_number },
    { header: "Balance", value: (r) => r.balance },
    { header: "Maturity", value: (r) => r.maturity_amount },
    { header: "Maturity date", value: (r) => formatDate(r.maturity_date) },
    { header: "Status", value: (r) => r.status },
  ];
  const maturityColumns: ExportColumn<Account>[] = [
    { header: "Maturity date", value: (r) => formatDate(r.maturity_date) },
    { header: "Account", value: (r) => r.account_number },
    { header: "Type", value: (r) => r.deposit_type },
    { header: "Member", value: (r) => r.members?.full_name },
    { header: "Maturity amount", value: (r) => r.maturity_amount },
  ];

  return <>
    <PageHeader
      title="Deposit Reports"
      description="Portfolio balances, collections and maturity pipeline for daily, fixed and recurring deposits."
      actions={<>
        <Button variant="outline" asChild><Link to="/dashboard"><ArrowLeft className="mr-1.5 size-4" /> Dashboard</Link></Button>
        <ExportActions reportTitle="Deposit Portfolio Report" fileName="deposit-report" range={periodLabel(period)} columns={columns} rows={accounts} />
      </>}
    />

    <ReportFilters period={period} onChange={setPeriod} fyStart={fyStart} />

    <Stagger className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard label="Collection total" value={collections.total} format={formatCurrency} tone="primary" icon={WalletMinimal} hint={periodLabel(period)} />
      <StatCard label="Transactions" value={collections.count} format={formatNumber} icon={Receipt} />
      <StatCard label="Cash" value={collections.cash} format={formatCurrency} icon={Banknote} />
      <StatCard label="Bank" value={collections.bank} format={formatCurrency} icon={Landmark} />
    </Stagger>

    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <FadeIn>
        <Card>
          <CardHeader><CardTitle>DD / FD / RD balances</CardTitle></CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byType}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                <XAxis dataKey="type" tickLine={false} axisLine={false} fontSize={12} />
                <YAxis tickLine={false} axisLine={false} fontSize={12} width={70} />
                <Tooltip formatter={(v) => formatCurrency(Number(v))} contentStyle={{ fontSize: 12, borderRadius: 8 }} />
                <Bar dataKey="balance" name="Balance" fill="var(--color-accent)" radius={[4, 4, 0, 0]} animationDuration={700} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </FadeIn>

      <FadeIn delay={0.08}>
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
            <CardTitle>Upcoming maturities</CardTitle>
            <ExportActions reportTitle="Deposit Maturity Pipeline" fileName="deposit-maturity-pipeline" range={periodLabel(period)} columns={maturityColumns} rows={pipeline} />
          </CardHeader>
          <CardContent className="space-y-2">
            {pipeline.slice(0, 8).map((a) => (
              <div key={a.account_number} className="flex flex-wrap justify-between gap-3 border-b pb-2 text-sm [overflow-wrap:anywhere] last:border-0">
                <div>
                  <p className="font-medium">{a.account_number} · {a.members?.full_name}</p>
                  <p className="text-xs text-muted-foreground">{formatDate(a.maturity_date)}</p>
                </div>
                <span className="font-medium tabular-nums">{formatCurrency(a.maturity_amount)}</span>
              </div>
            ))}
            {pipeline.length === 0 && <p className="text-sm text-muted-foreground">No active maturities found.</p>}
          </CardContent>
        </Card>
      </FadeIn>
    </div>
  </>;
}
