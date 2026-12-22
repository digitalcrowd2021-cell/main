import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Download, Printer } from "lucide-react";
import { listJournalEntries } from "@/lib/accounting.functions";
import { useSession } from "@/hooks/use-session";
import { api } from "@/lib/api";
import { PageHeader, PermissionGate } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatCurrency, formatDate } from "@/lib/format";
import { exportToCsv, exportToPdf, type ExportColumn } from "@/lib/export";
import { recentFinancialYears } from "@/lib/fy";

export const Route = createFileRoute("/_authenticated/accounting/journal")({
  head: () => ({
    meta: [
      { title: "Journal & Day Book | Co-operative Society Management System" },
      { name: "description", content: "Every voucher with its debit and credit lines, filterable by module and period." },
      { property: "og:title", content: "Journal & Day Book" },
      { property: "og:description", content: "Double-entry vouchers posted by shares, savings and loan modules." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <PermissionGate module="accounting" action="view">
      <JournalPage />
    </PermissionGate>
  ),
});

type Line = { id: string; debit: number; credit: number; narration: string | null; account_heads: { code: string; name: string } };
type Entry = {
  id: string;
  voucher_number: string;
  entry_date: string;
  module: string;
  narration: string | null;
  amount: number;
  journal_lines: Line[];
  is_reversal?: boolean;
  reversal_of?: string | null;
};

function JournalPage() {
  const { session } = useSession();
  const years = recentFinancialYears(5, session?.society?.financial_year_start ?? null);
  const [fyIndex, setFyIndex] = useState("0");
  const fy = years[Number(fyIndex)] ?? years[0]!;
  const [module, setModule] = useState("all");
  const [search, setSearch] = useState("");

  const fetchEntries = useServerFn(listJournalEntries);
  const { data } = useQuery({
    queryKey: ["journal", fy.start, module, search],
    queryFn: () =>
      typeof window !== "undefined"
        ? api.post("/accounting/journal-entries/list", { from: fy.start, to: fy.end, module, search })
        : fetchEntries({ data: { from: fy.start, to: fy.end, module, search } }),
  });

  const [page, setPage] = useState(0);
  const entries = (data ?? []) as unknown as Entry[];
  const lastPage = Math.max(0, Math.ceil(entries.length / 100) - 1);
  const current = Math.min(page, lastPage);
  const flat = entries.flatMap((e) =>
    e.journal_lines.map((l) => ({
      voucher: e.voucher_number,
      date: e.entry_date,
      module: e.module,
      head: `${l.account_heads.code} — ${l.account_heads.name}`,
      narration: l.narration ?? e.narration,
      debit: l.debit,
      credit: l.credit,
    })),
  );

  const columns: ExportColumn<(typeof flat)[number]>[] = [
    { header: "Date", value: (r) => formatDate(r.date) },
    { header: "Voucher", value: (r) => r.voucher },
    { header: "Module", value: (r) => r.module },
    { header: "Account head", value: (r) => r.head },
    { header: "Narration", value: (r) => r.narration },
    { header: "Debit", value: (r) => r.debit },
    { header: "Credit", value: (r) => r.credit },
  ];

  return (
    <>
      <PageHeader
        title="Journal & Day Book"
        description={`${entries.length} vouchers · ${flat.length} ledger lines in ${fy.label}`}
        actions={
          <>
            <Button variant="outline" asChild>
              <Link to="/accounting">
                <ArrowLeft className="mr-1.5 size-4" /> Accounting
              </Link>
            </Button>
            <Button variant="outline" onClick={() => exportToCsv("day-book", columns, flat)}>
              <Download className="mr-1.5 size-4" /> Excel/CSV
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                exportToPdf(
                  {
                    societyName: session?.society?.name ?? "Co-operative Society",
                    reportTitle: "Day Book / Journal",
                    range: `${formatDate(fy.start)} – ${formatDate(fy.end)}`,
                    generatedBy: session?.profile?.full_name ?? undefined,
                  },
                  columns,
                  flat,
                )
              }
            >
              <Printer className="mr-1.5 size-4" /> Print / PDF
            </Button>
          </>
        }
      />

      <Card>
        <CardHeader className="flex flex-row flex-wrap gap-3 pb-3">
          <Input
            placeholder="Search voucher or narration"
            className="max-w-xs"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(0); }}
          />
          <Select value={module} onValueChange={value => { setModule(value); setPage(0); }}>
            <SelectTrigger className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All modules</SelectItem>
              <SelectItem value="fund_transfer">Fund transfer</SelectItem>
              <SelectItem value="membership_fee">Membership fee</SelectItem>
              <SelectItem value="share_capital">Share capital</SelectItem>
              <SelectItem value="savings">Savings</SelectItem>
              <SelectItem value="loans">Loans</SelectItem>
              <SelectItem value="manual">Manual</SelectItem>
            </SelectContent>
          </Select>
          <Select value={fyIndex} onValueChange={value => { setFyIndex(value); setPage(0); }}>
            <SelectTrigger className="w-40">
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
        </CardHeader>
        <CardContent className="space-y-3">
          {lastPage > 0 && (
            <div className="flex flex-wrap items-center justify-end gap-2 text-sm">
              <Button size="sm" variant="outline" disabled={!current} onClick={() => setPage(current - 1)}>Previous</Button>
              Page {current + 1} of {lastPage + 1}
              <Button size="sm" variant="outline" disabled={current === lastPage} onClick={() => setPage(current + 1)}>Next</Button>
            </div>
          )}
          {entries.slice(current * 100, (current + 1) * 100).map((e) => (
            <div key={e.id} className="rounded-lg border">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/40 px-4 py-2">
                <div className="flex min-w-0 flex-wrap items-center gap-3 [overflow-wrap:anywhere]">
                  <span className="font-medium">{e.voucher_number}</span>
                  <span className="text-sm text-muted-foreground">{formatDate(e.entry_date)}</span>
                  <Badge variant="outline" className="capitalize">
                    {e.module.replace("_", " ")}
                  </Badge>
                  {e.is_reversal && (
                    <Badge variant="destructive" className="text-[10px]">
                      contra / reversal
                    </Badge>
                  )}
                </div>
                <span className="text-sm font-semibold tabular-nums">{formatCurrency(e.amount)}</span>
              </div>
              {e.narration && <p className="px-4 pt-2 text-sm text-muted-foreground">{e.narration}</p>}
              <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <tbody>
                  {e.journal_lines.map((l) => (
                    <tr key={l.id} className="border-t">
                      <td className="px-4 py-2">
                        <span className="text-xs text-muted-foreground">{l.account_heads.code}</span>{" "}
                        {l.account_heads.name}
                      </td>
                      <td className="w-32 px-4 py-2 text-right tabular-nums">
                        {Number(l.debit) ? formatCurrency(l.debit) : ""}
                      </td>
                      <td className="w-32 px-4 py-2 text-right tabular-nums">
                        {Number(l.credit) ? formatCurrency(l.credit) : ""}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </div>
          ))}
          {entries.length === 0 && (
            <p className="p-10 text-center text-muted-foreground">No vouchers posted in {fy.label}.</p>
          )}
        </CardContent>
      </Card>
    </>
  );
}
