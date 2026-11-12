import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Download, Undo2 } from "lucide-react";
import { listCorrections } from "@/lib/reversals.functions";
import { useSession } from "@/hooks/use-session";
import { PageHeader, PermissionGate } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatCurrency, formatDate } from "@/lib/format";
import { exportToCsv, type ExportColumn } from "@/lib/export";
import { recentFinancialYears } from "@/lib/fy";

export const Route = createFileRoute("/_authenticated/accounting/corrections")({
  head: () => ({
    meta: [
      { title: "Corrections Register | Co-operative Society Management System" },
      {
        name: "description",
        content:
          "Audited register of every reversal and backdated correction posted against savings and share capital transactions.",
      },
      { property: "og:title", content: "Corrections & Reversals Register" },
      { property: "og:description", content: "Every authorized reversal with reason, receipt number and contra voucher." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <PermissionGate module="accounting" action="view">
      <CorrectionsPage />
    </PermissionGate>
  ),
});

type Row = {
  id: string;
  module: string;
  txn_number: string;
  receipt_number: string | null;
  txn_type: string;
  amount: number;
  txn_date: string;
  reason: string | null;
  member: { member_number: string; full_name: string } | null;
};

function CorrectionsPage() {
  const { session } = useSession();
  const years = recentFinancialYears(5, session?.society?.financial_year_start ?? null);
  const [fyIndex, setFyIndex] = useState("0");
  const fy = years[Number(fyIndex)] ?? years[0]!;

  const fetchCorrections = useServerFn(listCorrections);
  const { data } = useQuery({
    queryKey: ["corrections", fy.start],
    queryFn: () => fetchCorrections({ data: { from: fy.start, to: fy.end } }),
  });

  const rows = (data ?? []) as Row[];
  const total = rows.reduce((s, r) => s + r.amount, 0);

  const columns: ExportColumn<Row>[] = [
    { header: "Date", value: (r) => formatDate(r.txn_date) },
    { header: "Module", value: (r) => r.module },
    { header: "Reversal no.", value: (r) => r.txn_number },
    { header: "Receipt", value: (r) => r.receipt_number },
    { header: "Member", value: (r) => r.member?.full_name },
    { header: "Member no.", value: (r) => r.member?.member_number },
    { header: "Amount", value: (r) => r.amount },
    { header: "Reason", value: (r) => r.reason },
  ];

  return (
    <>
      <PageHeader
        title="Corrections Register"
        description="Every authorized reversal and backdated correction — original entries are retained, contra entries carry their own receipt numbers."
        actions={
          <div className="flex items-center gap-2">
            <Select value={fyIndex} onValueChange={setFyIndex}>
              <SelectTrigger className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {years.map((y, i) => (
                  <SelectItem key={y.start} value={String(i)}>
                    {y.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="outline" onClick={() => exportToCsv(`corrections-${fy.label}`, columns, rows)}>
              <Download className="mr-2 size-4" /> Export
            </Button>
          </div>
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Corrections</p>
            <p className="mt-1 text-xl font-semibold tabular-nums">{rows.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Value reversed</p>
            <p className="mt-1 text-xl font-semibold tabular-nums">{formatCurrency(total)}</p>
          </CardContent>
        </Card>
        <Card className="border-primary/30 bg-primary/5">
          <CardContent className="p-4">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Financial year</p>
            <p className="mt-1 text-xl font-semibold">{fy.label}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Undo2 className="size-4 text-primary" /> Reversal entries — {fy.label}
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="p-3 text-left">Date</th>
                  <th className="p-3 text-left">Module</th>
                  <th className="p-3 text-left">Reversal no.</th>
                  <th className="p-3 text-left">Receipt</th>
                  <th className="p-3 text-left">Member</th>
                  <th className="p-3 text-right">Amount</th>
                  <th className="p-3 text-left">Reason</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-t hover:bg-muted/40">
                    <td className="p-3">{formatDate(r.txn_date)}</td>
                    <td className="p-3">
                      <Badge variant="outline">{r.module}</Badge>
                    </td>
                    <td className="p-3 font-medium">{r.txn_number}</td>
                    <td className="p-3">{r.receipt_number ?? "—"}</td>
                    <td className="p-3">
                      {r.member?.full_name}
                      <div className="text-xs text-muted-foreground">{r.member?.member_number}</div>
                    </td>
                    <td className="p-3 text-right tabular-nums">{formatCurrency(r.amount)}</td>
                    <td className="max-w-sm p-3 text-muted-foreground">{r.reason}</td>
                  </tr>
                ))}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={7} className="p-10 text-center text-muted-foreground">
                      No corrections posted in {fy.label}.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </>
  );
}
