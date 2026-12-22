import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Banknote, Plus, Settings2 } from "lucide-react";
import { listLoanApplications } from "@/lib/loans.functions";
import { api } from "@/lib/api";
import { PageHeader, PermissionGate } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency, formatDate, formatNumber } from "@/lib/format";
import { ExportActions } from "@/components/export-actions";
import type { ExportColumn } from "@/lib/export";

export const Route = createFileRoute("/_authenticated/loans/")({
  head: () => ({
    meta: [
      { title: "Loans | Co-operative Society Management System" },
      { name: "description", content: "Loan applications from request to sanction with schedules and documents." },
      { property: "og:title", content: "Loan Applications" },
      { property: "og:description", content: "Track loan requests, approvals and instalment schedules." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <PermissionGate module="loans" action="view">
      <LoansPage />
    </PermissionGate>
  ),
});

type Row = {
  id: string;
  application_number: string;
  applied_date: string;
  requested_amount: number;
  approved_amount: number | null;
  disbursed_amount: number;
  remaining_disbursement_amount: number | null;
  interest_rate: number;
  interest_method: string;
  tenure_months: number;
  status: string;
  members: { member_number: string; full_name: string; mobile: string } | null;
  loan_products: { code: string; name: string } | null;
};

const statusTone: Record<string, string> = {
  submitted: "bg-warning/10 text-warning border-warning/30",
  pending: "bg-warning/10 text-warning border-warning/30",
  under_review: "bg-accent/10 text-accent border-accent/30",
  approved: "bg-success/10 text-success border-success/30",
  partially_disbursed: "bg-sky-500/10 text-sky-700 border-sky-500/30 dark:text-sky-300",
  rejected: "bg-destructive/10 text-destructive border-destructive/30",
  disbursed: "bg-primary/10 text-primary border-primary/30",
  closed: "bg-muted text-muted-foreground",
};

function LoansPage() {
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");

  const fetchApplications = useServerFn(listLoanApplications);
  const { data, isLoading } = useQuery({
    queryKey: ["loan-applications", status, search],
    queryFn: () =>
      typeof window !== "undefined"
        ? api.post("/loans/applications/list", { status, search })
        : fetchApplications({ data: { status, search } }),
  });

  const rows = (data ?? []) as unknown as Row[];
  const columns: ExportColumn<Row>[] = [
    { header: "Application", value: (r) => r.application_number },
    { header: "Member No.", value: (r) => r.members?.member_number },
    { header: "Member", value: (r) => r.members?.full_name },
    { header: "Product", value: (r) => r.loan_products?.name },
    { header: "Requested", value: (r) => r.requested_amount },
    { header: "Approved", value: (r) => r.approved_amount },
    { header: "Disbursed", value: (r) => r.disbursed_amount ?? 0 },
    { header: "Remaining Disbursement", value: (r) => r.remaining_disbursement_amount ?? "" },
    { header: "Rate", value: (r) => r.interest_rate },
    { header: "Tenure", value: (r) => r.tenure_months },
    { header: "Status", value: (r) => r.status },
    { header: "Applied", value: (r) => formatDate(r.applied_date) },
  ];

  const pipeline = {
    pending: rows.filter((r) => r.status === "submitted" || r.status === "under_review").length,
    approvedCount: rows.filter((r) => ["approved", "partially_disbursed", "disbursed", "closed"].includes(r.status)).length,
    requested: rows.reduce((s, r) => s + Number(r.requested_amount ?? 0), 0),
    sanctioned: rows.reduce((s, r) => s + Number(r.approved_amount ?? 0), 0),
    disbursed: rows.reduce((s, r) => s + Number(r.disbursed_amount ?? 0), 0),
    remaining: rows.reduce((s, r) => s + Number(r.remaining_disbursement_amount ?? 0), 0),
  };

  return (
    <>
      <PageHeader
        title="Loans"
        description="From application to sanction and partial/full disbursement — schedules and audit trail tracked separately."
        actions={
          <>
            <Button variant="outline" asChild>
              <Link to="/loans/products">
                <Settings2 className="mr-1.5 size-4" /> Loan products
              </Link>
            </Button>
            <ExportActions
              module="loans"
              reportTitle="Loan Applications Register"
              fileName="Unity_Loan_Applications"
              columns={columns}
              rows={rows}
            />
            <Button asChild>
              <Link to="/loans/new">
                <Plus className="mr-1.5 size-4" /> New application
              </Link>
            </Button>
          </>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Applications" value={`${formatNumber(rows.length)} (${formatNumber(pipeline.pending)} pending)`} />
        <Stat label="Approved loan" value={formatCurrency(pipeline.sanctioned)} />
        <Stat label="Actual disbursed" value={formatCurrency(pipeline.disbursed)} accent />
        <Stat label="Remaining disbursement" value={formatCurrency(pipeline.remaining)} />
      </div>

      <Card>
        <CardHeader className="flex flex-row flex-wrap gap-3 pb-3">
          <Input
            placeholder="Search application or member"
            className="max-w-xs"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="submitted">Submitted</SelectItem>
              <SelectItem value="under_review">Under review</SelectItem>
              <SelectItem value="approved">Approved</SelectItem>
              <SelectItem value="partially_disbursed">Partially disbursed</SelectItem>
              <SelectItem value="rejected">Rejected</SelectItem>
              <SelectItem value="disbursed">Disbursed</SelectItem>
            </SelectContent>
          </Select>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="space-y-2 p-4">
              {[...Array(5)].map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="p-3 text-left">Application</th>
                    <th className="p-3 text-left">Member</th>
                    <th className="p-3 text-left">Product</th>
                    <th className="p-3 text-right">Requested</th>
                    <th className="p-3 text-right">Approved</th>
                    <th className="p-3 text-right">Disbursed</th>
                    <th className="p-3 text-right">Remaining</th>
                    <th className="p-3 text-left">Terms</th>
                    <th className="p-3 text-left">Status</th>
                    <th className="p-3" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className="border-t hover:bg-muted/40">
                      <td className="p-3 font-medium">{r.application_number}</td>
                      <td className="p-3">
                        {r.members?.full_name}
                        <div className="text-xs text-muted-foreground">{r.members?.member_number}</div>
                      </td>
                      <td className="p-3">{r.loan_products?.name}</td>
                      <td className="p-3 text-right tabular-nums">{formatCurrency(r.requested_amount)}</td>
                      <td className="p-3 text-right tabular-nums">
                        {r.approved_amount != null ? formatCurrency(r.approved_amount) : "—"}
                      </td>
                      <td className="p-3 text-right font-medium text-emerald-700 tabular-nums dark:text-emerald-400">
                        {formatCurrency(r.disbursed_amount ?? 0)}
                      </td>
                      <td className="p-3 text-right tabular-nums">
                        {r.remaining_disbursement_amount != null
                          ? formatCurrency(r.remaining_disbursement_amount)
                          : "—"}
                      </td>
                      <td className="p-3 text-xs text-muted-foreground">
                        {r.interest_rate}% {r.interest_method} · {r.tenure_months} mo
                      </td>
                      <td className="p-3">
                        <Badge variant="outline" className={`capitalize ${statusTone[r.status] ?? ""}`}>
                          {r.status.replace(/_/g, " ")}
                        </Badge>
                      </td>
                      <td className="p-3 text-right">
                        <Button size="sm" variant="ghost" asChild>
                          <Link to="/loans/$id" params={{ id: r.id }}>
                            Open
                          </Link>
                        </Button>
                      </td>
                    </tr>
                  ))}
                  {rows.length === 0 && (
                    <tr>
                      <td colSpan={10} className="p-10 text-center text-muted-foreground">
                        <Banknote className="mx-auto mb-2 size-7 text-muted-foreground" />
                        No loan applications yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <Card className={accent ? "border-primary/30 bg-primary/5" : undefined}>
      <CardContent className="p-4">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
        <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
      </CardContent>
    </Card>
  );
}
