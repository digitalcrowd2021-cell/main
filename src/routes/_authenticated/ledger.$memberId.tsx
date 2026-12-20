import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { api } from "@/lib/api";
import { ArrowLeft, Download, Printer } from "lucide-react";
import { getMemberLedger } from "@/lib/ledger.functions";
import { PageHeader, PermissionGate } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency, formatDate } from "@/lib/format";
import { recentFinancialYears } from "@/lib/fy";
import { printMemberLedger } from "@/lib/print";
import { exportToCsv, type ExportColumn } from "@/lib/export";

export const Route = createFileRoute("/_authenticated/ledger/$memberId")({
  head: () => ({
    meta: [
      { title: "Member Ledger | Co-operative Society Management System" },
      { name: "description", content: "Consolidated share capital, savings and loan ledger for a member by financial year." },
      { property: "og:title", content: "Consolidated Member Ledger" },
      { property: "og:description", content: "Financial-year ledger with printable statement." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <PermissionGate module="reports" action="view">
      <LedgerPage />
    </PermissionGate>
  ),
});

type Row = {
  date: string;
  section: string;
  particulars: string;
  reference: string;
  debit: number;
  credit: number;
  balance: number;
};

function LedgerPage() {
  const { memberId } = Route.useParams();
  const years = useMemo(() => recentFinancialYears(5), []);
  const [fyLabel, setFyLabel] = useState(years[0]!.label);
  const fy = years.find((y) => y.label === fyLabel) ?? years[0]!;

  const fetchLedger = useServerFn(getMemberLedger);
  const { data, isLoading } = useQuery({
    queryKey: ["member-ledger", memberId, fy.start, fy.end],
    queryFn: () =>
      typeof window !== "undefined"
        ? api.post("/ledger/member", { memberId, from: fy.start, to: fy.end })
        : fetchLedger({ data: { memberId, from: fy.start, to: fy.end } }),
  });

  if (isLoading || !data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-12 w-72" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const member = data.member as unknown as {
    id: string;
    member_number: string;
    full_name: string;
    guardian_name: string | null;
    mobile: string;
    address: string | null;
    city: string | null;
    status: string;
    joined_date: string;
  };
  const rows = data.rows as unknown as Row[];
  const totals = data.totals;
  const loans = data.loans as unknown as Array<{
    id: string;
    application_number: string;
    status: string;
    requested_amount: number;
    approved_amount: number | null;
    disbursed_amount: number;
    remaining_disbursement_amount: number | null;
    interest_rate: number;
    tenure_months: number;
    demand: number;
    paid: number;
    outstanding: number;
    loan_products: { code: string; name: string } | null;
  }>;
  const savingsAccounts = data.savingsAccounts as unknown as Array<{
    id: string;
    account_number: string;
    balance: number;
    interest_rate: number;
    status: string;
  }>;

  const columns: ExportColumn<Row>[] = [
    { header: "Date", value: (r) => formatDate(r.date) },
    { header: "Section", value: (r) => r.section },
    { header: "Particulars", value: (r) => r.particulars },
    { header: "Reference", value: (r) => r.reference },
    { header: "Debit", value: (r) => r.debit || "" },
    { header: "Credit", value: (r) => r.credit || "" },
    { header: "Balance", value: (r) => r.balance },
  ];

  return (
    <>
      <PageHeader
        title={`Ledger — ${member.full_name}`}
        description={`${member.member_number} · member since ${formatDate(member.joined_date)}`}
        actions={
          <>
            <Button variant="outline" asChild>
              <Link to="/members/$id" params={{ id: member.id }}>
                <ArrowLeft className="mr-1.5 size-4" /> Member profile
              </Link>
            </Button>
            <Select value={fyLabel} onValueChange={setFyLabel}>
              <SelectTrigger className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {years.map((y) => (
                  <SelectItem key={y.label} value={y.label}>
                    {y.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="outline" onClick={() => exportToCsv(`ledger-${member.member_number}`, columns, rows)}>
              <Download className="mr-1.5 size-4" /> Excel/CSV
            </Button>
            <Button
              onClick={() =>
                printMemberLedger(
                  data.society as never,
                  member,
                  { label: fy.label, from: fy.start, to: fy.end },
                  rows,
                  totals,
                )
              }
            >
              <Printer className="mr-1.5 size-4" /> Print ledger
            </Button>
          </>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Stat label="Share capital" value={formatCurrency(totals.shareValue)} />
        <Stat label="Savings balance" value={formatCurrency(totals.savingsBalance)} />
        <Stat label="Loan outstanding" value={formatCurrency(totals.loanOutstanding)} accent />
      </div>

      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Savings accounts</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {savingsAccounts.length === 0 && <p className="text-muted-foreground">No savings account opened.</p>}
            {savingsAccounts.map((a) => (
              <Link
                key={a.id}
                to="/savings/$id"
                params={{ id: a.id }}
                className="flex items-center justify-between rounded-md border p-3 transition hover:bg-muted/50"
              >
                <span>
                  <span className="font-medium">{a.account_number}</span>
                  <span className="ml-2 text-xs text-muted-foreground">{a.interest_rate}% p.a.</span>
                </span>
                <span className="font-medium tabular-nums">{formatCurrency(a.balance)}</span>
              </Link>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Loans</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {loans.length === 0 && <p className="text-muted-foreground">No loan applications.</p>}
            {loans.map((l) => (
              <Link
                key={l.id}
                to="/loans/$id"
                params={{ id: l.id }}
                className="flex items-center justify-between gap-3 rounded-md border p-3 transition hover:bg-muted/50"
              >
                <span>
                  <span className="font-medium">{l.application_number}</span>
                  <span className="ml-2 text-xs text-muted-foreground">{l.loan_products?.name}</span>
                  <div className="text-xs text-muted-foreground">
                    Requested {formatCurrency(l.requested_amount)}
                    {l.approved_amount != null ? ` · Approved ${formatCurrency(l.approved_amount)}` : ""}
                    {" · "}Disbursed {formatCurrency(l.disbursed_amount ?? 0)}
                    {l.remaining_disbursement_amount != null && l.remaining_disbursement_amount > 0
                      ? ` · Remaining ${formatCurrency(l.remaining_disbursement_amount)}`
                      : ""}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {l.interest_rate}% · {l.tenure_months} mo
                  </div>
                </span>
                <span className="text-right">
                  <Badge variant="outline" className="capitalize">
                    {l.status.replace(/_/g, " ")}
                  </Badge>
                  <div className="mt-1 text-xs tabular-nums text-muted-foreground">
                    Outstanding {formatCurrency(l.outstanding)}
                  </div>
                </span>
              </Link>
            ))}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Ledger entries — {fy.label}</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="p-3 text-left">Date</th>
                  <th className="p-3 text-left">Section</th>
                  <th className="p-3 text-left">Particulars</th>
                  <th className="p-3 text-left">Reference</th>
                  <th className="p-3 text-right">Debit</th>
                  <th className="p-3 text-right">Credit</th>
                  <th className="p-3 text-right">Balance</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i} className="border-t">
                    <td className="p-3">{formatDate(r.date)}</td>
                    <td className="p-3 capitalize text-muted-foreground">{r.section}</td>
                    <td className="p-3">{r.particulars}</td>
                    <td className="p-3 text-xs text-muted-foreground">{r.reference}</td>
                    <td className="p-3 text-right tabular-nums">{r.debit ? formatCurrency(r.debit) : ""}</td>
                    <td className="p-3 text-right tabular-nums">{r.credit ? formatCurrency(r.credit) : ""}</td>
                    <td className="p-3 text-right tabular-nums">{formatCurrency(r.balance)}</td>
                  </tr>
                ))}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={7} className="p-10 text-center text-muted-foreground">
                      No transactions in {fy.label}.
                    </td>
                  </tr>
                )}
              </tbody>
              <tfoot className="border-t bg-muted/40 font-medium">
                <tr>
                  <td className="p-3" colSpan={4}>
                    Totals
                  </td>
                  <td className="p-3 text-right tabular-nums">{formatCurrency(totals.debit)}</td>
                  <td className="p-3 text-right tabular-nums">{formatCurrency(totals.credit)}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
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
