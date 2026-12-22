import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { api } from "@/lib/api";
import { ArrowLeft, Banknote, FileStack, Percent, TriangleAlert, Users } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { getLoanReport } from "@/lib/reports.functions";
import { PageHeader, PermissionGate } from "@/components/app-shell";
import { ReportFilters, periodLabel, usePeriod } from "@/components/report-filters";
import { ExportActions } from "@/components/export-actions";
import { FadeIn, Stagger, StatCard } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCurrency, formatDate, formatNumber } from "@/lib/format";
import type { ExportColumn } from "@/lib/export";

export const Route = createFileRoute("/_authenticated/reports/loans")({
  head: () => ({ meta: [
    { title: "Loan Reports | Co-operative Society Management System" },
    { name: "description", content: "Loan portfolio, collections, overdue aging and defaulter reports." },
    { property: "og:title", content: "Loan Reports" },
    { property: "og:description", content: "Loan portfolio, overdue aging and defaulters." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: () => <PermissionGate module="reports" action="view"><LoanReports /></PermissionGate>,
});

type PortfolioApp = {
  id: string;
  application_number: string;
  status: string;
  requested_amount: number;
  approved_amount: number | null;
  disbursed_amount: number;
  remaining_disbursement_amount: number | null;
  applied_date: string;
  members: { member_number: string; full_name: string } | null;
  loan_products: { code: string; name: string } | null;
};
type OverdueRow = { id: string; installment_no: number; due_date: string; total_due: number; paid_amount: number; overdue_amount: number; days_overdue: number; loan_applications: { application_number: string; members: { member_number: string; full_name: string } | null } | null };
type AgingRow = { bucket: string; amount: number; count: number };
type AtRisk = { member: string; member_number: string; loan: string; amount: number; days: number; installments: number };

export function LoanReports({ exportModule = "reports" }: { exportModule?: string }) {
  const [period, setPeriod, { fyStart }] = usePeriod();
  const fetchReport = useServerFn(getLoanReport);
  const { data } = useQuery({
    queryKey: ["loan-report", period.from, period.to],
    queryFn: () =>
      typeof window !== "undefined"
        ? api.post("/reports/loans", { asOf: period.to, from: period.from, to: period.to })
        : fetchReport({ data: { asOf: period.to, from: period.from, to: period.to } }),
  });
  const applications = (data?.applications ?? []) as unknown as PortfolioApp[];
  const overdue = (data?.overdue ?? []) as unknown as OverdueRow[];
  const aging = (data?.aging ?? []) as AgingRow[];
  const atRisk = (data?.atRisk ?? []) as AtRisk[];
  const portfolio = data?.portfolio ?? {
    applications: 0,
    approved: 0,
    requested: 0,
    sanctioned: 0,
    disbursed: 0,
    remaining_disbursement: 0,
    collected: 0,
    overdue: 0,
    defaulters: 0,
  };
  const periodTotals = data?.period ?? { interest: 0, penalty: 0, principal: 0, collected: 0, count: 0 };

  const portfolioColumns: ExportColumn<PortfolioApp>[] = [
    { header: "Application", value: (r) => r.application_number },
    { header: "Member", value: (r) => r.members?.full_name },
    { header: "Member No.", value: (r) => r.members?.member_number },
    { header: "Product", value: (r) => r.loan_products?.name },
    { header: "Requested", value: (r) => r.requested_amount },
    { header: "Approved", value: (r) => r.approved_amount ?? 0 },
    { header: "Disbursed", value: (r) => r.disbursed_amount ?? 0 },
    { header: "Remaining Disbursement", value: (r) => r.remaining_disbursement_amount ?? 0 },
    { header: "Status", value: (r) => r.status },
  ];

  const columns: ExportColumn<OverdueRow>[] = [
    { header: "Loan", value: (r) => r.loan_applications?.application_number },
    { header: "Member", value: (r) => r.loan_applications?.members?.full_name },
    { header: "Member No.", value: (r) => r.loan_applications?.members?.member_number },
    { header: "Installment", value: (r) => r.installment_no },
    { header: "Due date", value: (r) => formatDate(r.due_date) },
    { header: "Due", value: (r) => r.total_due },
    { header: "Paid", value: (r) => r.paid_amount },
    { header: "Overdue", value: (r) => r.overdue_amount },
    { header: "Days", value: (r) => r.days_overdue },
  ];
  const riskColumns: ExportColumn<AtRisk>[] = [
    { header: "Member", value: (r) => r.member },
    { header: "Member No.", value: (r) => r.member_number },
    { header: "Loan", value: (r) => r.loan },
    { header: "Overdue installments", value: (r) => r.installments },
    { header: "Overdue amount", value: (r) => r.amount },
    { header: "Max days overdue", value: (r) => r.days },
  ];

  return <>
    <PageHeader
      title="Loan Reports"
      description="Portfolio exposure, collections, overdue aging and defaulter tracking for the selected period."
      actions={<>
        <Button variant="outline" asChild><Link to="/loans"><ArrowLeft className="mr-1.5 size-4" /> Loans</Link></Button>
        <ExportActions module={exportModule} reportTitle="Loan Overdue & Defaulters" fileName="loan-overdue" range={periodLabel(period, true)} columns={columns} rows={overdue} />
      </>}
    />

    <ReportFilters period={period} onChange={setPeriod} fyStart={fyStart} />

    <Stagger className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-6">
      <StatCard label="Applications" value={portfolio.applications} format={formatNumber} icon={FileStack} hint={`${formatNumber(portfolio.approved)} approved · Req ${formatCurrency(portfolio.requested ?? 0)}`} />
      <StatCard label="Approved loan" value={portfolio.sanctioned} format={formatCurrency} hint={`Remaining ${formatCurrency(portfolio.remaining_disbursement ?? 0)}`} />
      <StatCard label="Actual disbursed" value={portfolio.disbursed ?? 0} format={formatCurrency} tone="success" hint="Completed disbursements only" />
      <StatCard label="Collected in period" value={periodTotals.collected} format={formatCurrency} tone="success" icon={Banknote} hint={`${formatNumber(periodTotals.count)} receipts`} />
      <StatCard label="Interest + penalty" value={periodTotals.interest + periodTotals.penalty} format={formatCurrency} icon={Percent} hint={`Penalty ${formatCurrency(periodTotals.penalty)}`} />
      <StatCard label="Overdue" value={portfolio.overdue} format={formatCurrency} tone="danger" icon={TriangleAlert} hint={`${formatNumber(portfolio.defaulters)} defaulters`} />
    </Stagger>

    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <FadeIn>
        <Card>
          <CardHeader><CardTitle>Overdue aging</CardTitle></CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={aging}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                <XAxis dataKey="bucket" tickLine={false} axisLine={false} fontSize={12} />
                <YAxis tickLine={false} axisLine={false} fontSize={12} width={70} />
                <Tooltip formatter={(v) => formatCurrency(Number(v))} contentStyle={{ fontSize: 12, borderRadius: 8 }} />
                <Bar dataKey="amount" name="Overdue" fill="var(--color-destructive)" radius={[4, 4, 0, 0]} animationDuration={700} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </FadeIn>

      <FadeIn delay={0.08}>
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
            <CardTitle>At-risk members</CardTitle>
            <ExportActions module={exportModule} reportTitle="At-risk Members & Defaulters" fileName="at-risk-members" range={periodLabel(period, true)} columns={riskColumns} rows={atRisk} />
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="mb-3 flex items-center gap-2 text-sm text-muted-foreground">
              <Users className="size-4" /> {formatNumber(portfolio.defaulters)} members with overdue installments as of {formatDate(period.to)}
            </div>
            {atRisk.slice(0, 8).map((r) => (
              <div key={`${r.loan}-${r.member_number}`} className="flex items-center flex-wrap justify-between gap-3 border-b pb-2 text-sm [overflow-wrap:anywhere] last:border-0">
                <div>
                  <p className="font-medium">{r.member} <span className="text-xs text-muted-foreground">{r.member_number}</span></p>
                  <p className="text-xs text-muted-foreground">{r.loan} · {r.installments} installment(s) · {formatNumber(r.days)} days</p>
                </div>
                <span className="font-medium text-destructive tabular-nums">{formatCurrency(r.amount)}</span>
              </div>
            ))}
            {atRisk.length === 0 && <p className="text-sm text-muted-foreground">No at-risk members in this period.</p>}
          </CardContent>
        </Card>
      </FadeIn>
    </div>

    <FadeIn delay={0.1}>
      <Card className="mt-6">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
          <CardTitle>Loan sanction vs disbursement ledger</CardTitle>
          <ExportActions module={exportModule} reportTitle="Loan Disbursement Summary" fileName="loan-disbursement-summary" range={periodLabel(period, true)} columns={portfolioColumns} rows={applications} />
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="p-3 text-left">Loan</th>
                  <th className="p-3 text-left">Member</th>
                  <th className="p-3 text-left">Status</th>
                  <th className="p-3 text-right">Requested</th>
                  <th className="p-3 text-right">Approved</th>
                  <th className="p-3 text-right">Disbursed</th>
                  <th className="p-3 text-right">Remaining</th>
                </tr>
              </thead>
              <tbody>
                {applications.map((r) => (
                  <tr key={r.id} className="border-t hover:bg-muted/40">
                    <td className="p-3 font-medium">{r.application_number}</td>
                    <td className="p-3">
                      {r.members?.full_name}
                      <div className="text-xs text-muted-foreground">{r.members?.member_number}</div>
                    </td>
                    <td className="p-3 capitalize">{r.status.replace(/_/g, " ")}</td>
                    <td className="p-3 text-right tabular-nums">{formatCurrency(r.requested_amount)}</td>
                    <td className="p-3 text-right tabular-nums">
                      {r.approved_amount != null ? formatCurrency(r.approved_amount) : "—"}
                    </td>
                    <td className="p-3 text-right font-medium text-emerald-700 tabular-nums dark:text-emerald-400">
                      {formatCurrency(r.disbursed_amount ?? 0)}
                    </td>
                    <td className="p-3 text-right tabular-nums">
                      {formatCurrency(r.remaining_disbursement_amount ?? 0)}
                    </td>
                  </tr>
                ))}
                {applications.length === 0 && (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-muted-foreground">No loan applications found.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </FadeIn>

    <FadeIn delay={0.12}>
      <Card className="mt-6">
        <CardHeader><CardTitle>Overdue & defaulters</CardTitle></CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                <tr><th className="p-3 text-left">Loan</th><th className="p-3 text-left">Member</th><th className="p-3 text-left">Installment</th><th className="p-3 text-left">Due date</th><th className="p-3 text-right">Due</th><th className="p-3 text-right">Paid</th><th className="p-3 text-right">Overdue</th><th className="p-3 text-right">Days</th></tr>
              </thead>
              <tbody>
                {overdue.map((r, i) => (
                  <tr key={r.id} style={{ animationDelay: `${Math.min(i * 0.015, 0.3)}s` }} className="uc-fade-up border-t hover:bg-muted/40">
                    <td className="p-3 font-medium">{r.loan_applications?.application_number}</td>
                    <td className="p-3">{r.loan_applications?.members?.full_name}<div className="text-xs text-muted-foreground">{r.loan_applications?.members?.member_number}</div></td>
                    <td className="p-3">#{r.installment_no}</td>
                    <td className="p-3">{formatDate(r.due_date)}</td>
                    <td className="p-3 text-right tabular-nums">{formatCurrency(r.total_due)}</td>
                    <td className="p-3 text-right tabular-nums">{formatCurrency(r.paid_amount)}</td>
                    <td className="p-3 text-right font-medium text-destructive tabular-nums">{formatCurrency(r.overdue_amount)}</td>
                    <td className="p-3 text-right tabular-nums">{formatNumber(r.days_overdue)}</td>
                  </tr>
                ))}
                {overdue.length === 0 && <tr><td colSpan={8} className="p-10 text-center text-muted-foreground">No overdue installments as of {formatDate(period.to)}.</td></tr>}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </FadeIn>
  </>;
}
