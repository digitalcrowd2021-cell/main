import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { BookOpenCheck, Download, Plus, Printer, Scale } from "lucide-react";
import { toast } from "sonner";
import {
  getCashBankBook,
  getTrialBalance,
  listAccountHeads,
  saveAccountHead,
  type AccountHeadValues,
} from "@/lib/accounting.functions";
import { useSession } from "@/hooks/use-session";
import { api } from "@/lib/api";
import { PageHeader, PermissionGate } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatCurrency, formatDate } from "@/lib/format";
import { downloadTablePdf, exportToCsv, exportToPdf, type ExportColumn } from "@/lib/export";
import { recentFinancialYears } from "@/lib/fy";

export const Route = createFileRoute("/_authenticated/accounting/")({
  head: () => ({
    meta: [
      { title: "Accounting | Co-operative Society Management System" },
      { name: "description", content: "Chart of accounts, trial balance, cash book and bank book for the society." },
      { property: "og:title", content: "Accounting & Chart of Accounts" },
      { property: "og:description", content: "Double-entry ledger heads, trial balance and cash/bank books." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <PermissionGate module="accounting" action="view">
      <AccountingPage />
    </PermissionGate>
  ),
});

type Head = {
  id: string;
  code: string;
  name: string;
  account_type: string;
  is_cash: boolean;
  is_bank: boolean;
  is_system: boolean;
  is_active: boolean;
};

const typeTone: Record<string, string> = {
  asset: "bg-accent/10 text-accent border-accent/30",
  liability: "bg-warning/10 text-warning border-warning/30",
  equity: "bg-primary/10 text-primary border-primary/30",
  income: "bg-success/10 text-success border-success/30",
  expense: "bg-destructive/10 text-destructive border-destructive/30",
};

function AccountingPage() {
  const { session } = useSession();
  const years = recentFinancialYears(5, session?.society?.financial_year_start ?? null);
  const [fyIndex, setFyIndex] = useState("0");
  const fy = years[Number(fyIndex)] ?? years[0]!;

  const fetchHeads = useServerFn(listAccountHeads);
  const fetchTrial = useServerFn(getTrialBalance);

  const headsQuery = useQuery({
    queryKey: ["account-heads"],
    queryFn: () => (typeof window !== "undefined" ? api.get("/accounting/account-heads") : fetchHeads({})),
  });
  const trialQuery = useQuery({
    queryKey: ["trial-balance", fy.start],
    queryFn: () =>
      typeof window !== "undefined"
        ? api.post("/accounting/trial-balance", { from: fy.start, to: fy.end })
        : fetchTrial({ data: { from: fy.start, to: fy.end } }),
  });

  const heads = (headsQuery.data ?? []) as unknown as Head[];
  const trialRows = trialQuery.data?.rows ?? [];

  const headColumns: ExportColumn<Head>[] = [
    { header: "Code", value: (r) => r.code },
    { header: "Account head", value: (r) => r.name },
    { header: "Type", value: (r) => r.account_type },
    { header: "Cash", value: (r) => (r.is_cash ? "Yes" : "") },
    { header: "Bank", value: (r) => (r.is_bank ? "Yes" : "") },
    { header: "Active", value: (r) => (r.is_active ? "Yes" : "No") },
  ];

  const trialColumns: ExportColumn<(typeof trialRows)[number]>[] = [
    { header: "Code", value: (r) => r.code },
    { header: "Account head", value: (r) => r.name },
    { header: "Type", value: (r) => r.account_type },
    { header: "Opening Dr", value: (r) => r.opening_debit },
    { header: "Opening Cr", value: (r) => r.opening_credit },
    { header: "Debit", value: (r) => r.debit },
    { header: "Credit", value: (r) => r.credit },
    { header: "Closing Dr", value: (r) => r.closing_debit },
    { header: "Closing Cr", value: (r) => r.closing_credit },
  ];

  return (
    <>
      <PageHeader
        title="Accounting"
        description="Every share, savings and loan posting lands here as a balanced double-entry voucher."
        actions={
          <>
            <Select value={fyIndex} onValueChange={setFyIndex}>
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
            <Button variant="outline" asChild>
              <Link to="/accounting/journal">
                <BookOpenCheck className="mr-1.5 size-4" /> Day book / Journal
              </Link>
            </Button>
            <AccountHeadDialog />
          </>
        }
      />

      <Tabs defaultValue="coa">
        <TabsList className="h-auto max-w-full flex-wrap justify-start gap-1">
          <TabsTrigger value="coa">Chart of accounts</TabsTrigger>
          <TabsTrigger value="trial">Trial balance</TabsTrigger>
          <TabsTrigger value="cash">Cash book</TabsTrigger>
          <TabsTrigger value="bank">Bank book</TabsTrigger>
        </TabsList>

        <TabsContent value="coa" className="mt-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <CardTitle className="text-base">{heads.length} ledger heads</CardTitle>
              <Button variant="outline" size="sm" onClick={() => exportToCsv("chart-of-accounts", headColumns, heads)}>
                <Download className="mr-1.5 size-4" /> Excel/CSV
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th className="p-3 text-left">Code</th>
                      <th className="p-3 text-left">Account head</th>
                      <th className="p-3 text-left">Type</th>
                      <th className="p-3 text-left">Flags</th>
                      <th className="p-3 text-left">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {heads.map((h) => (
                      <tr key={h.id} className="border-t hover:bg-muted/40">
                        <td className="p-3 font-medium tabular-nums">{h.code}</td>
                        <td className="p-3">{h.name}</td>
                        <td className="p-3">
                          <Badge variant="outline" className={`capitalize ${typeTone[h.account_type] ?? ""}`}>
                            {h.account_type}
                          </Badge>
                        </td>
                        <td className="p-3 text-xs text-muted-foreground">
                          {[h.is_cash && "Cash", h.is_bank && "Bank", h.is_system && "System"]
                            .filter(Boolean)
                            .join(" · ") || "—"}
                        </td>
                        <td className="p-3">
                          <Badge variant="outline">{h.is_active ? "Active" : "Inactive"}</Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="trial" className="mt-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Scale className="size-4 text-primary" /> Trial balance — {fy.label}
              </CardTitle>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => exportToCsv(`Unity_Trial_Balance_${fy.label}`, trialColumns, trialRows)}>
                  <Download className="mr-1.5 size-4" /> Excel/CSV
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={async () => {
                    await downloadTablePdf(
                      `Unity_Trial_Balance_${fy.label}`,
                      {
                        societyName: session?.society?.name ?? "Unity Co-operative Society",
                        reportTitle: "Trial Balance",
                        range: `${formatDate(fy.start)} – ${formatDate(fy.end)}`,
                        generatedBy: session?.profile?.full_name ?? undefined,
                      },
                      trialColumns,
                      trialRows,
                    );
                    toast.success("PDF downloaded");
                  }}
                >
                  <Download className="mr-1.5 size-4" /> PDF
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    exportToPdf(
                      {
                        societyName: session?.society?.name ?? "Co-operative Society",
                        reportTitle: "Trial Balance",
                        range: `${formatDate(fy.start)} – ${formatDate(fy.end)}`,
                        generatedBy: session?.profile?.full_name ?? undefined,
                      },
                      trialColumns,
                      trialRows,
                    )
                  }
                >
                  <Printer className="mr-1.5 size-4" /> Print
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th className="p-3 text-left">Code</th>
                      <th className="p-3 text-left">Account head</th>
                      <th className="p-3 text-right">Opening Dr</th>
                      <th className="p-3 text-right">Opening Cr</th>
                      <th className="p-3 text-right">Debit</th>
                      <th className="p-3 text-right">Credit</th>
                      <th className="p-3 text-right">Closing Dr</th>
                      <th className="p-3 text-right">Closing Cr</th>
                    </tr>
                  </thead>
                  <tbody>
                    {trialRows.map((r: any) => (
                      <tr key={r.id} className="border-t hover:bg-muted/40">
                        <td className="p-3 tabular-nums">{r.code}</td>
                        <td className="p-3">{r.name}</td>
                        <td className="p-3 text-right tabular-nums">{formatCurrency(r.opening_debit)}</td>
                        <td className="p-3 text-right tabular-nums">{formatCurrency(r.opening_credit)}</td>
                        <td className="p-3 text-right tabular-nums">{formatCurrency(r.debit)}</td>
                        <td className="p-3 text-right tabular-nums">{formatCurrency(r.credit)}</td>
                        <td className="p-3 text-right tabular-nums">{r.closing_debit ? formatCurrency(r.closing_debit) : "—"}</td>
                        <td className="p-3 text-right tabular-nums">{r.closing_credit ? formatCurrency(r.closing_credit) : "—"}</td>
                      </tr>
                    ))}
                    {trialRows.length === 0 && (
                      <tr>
                        <td colSpan={8} className="p-10 text-center text-muted-foreground">
                          No postings in {fy.label} yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                  <tfoot className="border-t bg-muted/60 font-semibold">
                    <tr>
                      <td className="p-3" colSpan={2}>
                        Totals
                      </td>
                      <td className="p-3 text-right tabular-nums">{formatCurrency(trialQuery.data?.totals.opening_debit ?? 0)}</td>
                      <td className="p-3 text-right tabular-nums">{formatCurrency(trialQuery.data?.totals.opening_credit ?? 0)}</td>
                      <td className="p-3 text-right tabular-nums">{formatCurrency(trialQuery.data?.totals.debit ?? 0)}</td>
                      <td className="p-3 text-right tabular-nums">{formatCurrency(trialQuery.data?.totals.credit ?? 0)}</td>
                      <td className="p-3 text-right tabular-nums">{formatCurrency(trialQuery.data?.totals.closing_debit ?? 0)}</td>
                      <td className="p-3 text-right tabular-nums">{formatCurrency(trialQuery.data?.totals.closing_credit ?? 0)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="cash" className="mt-4">
          <Book book="cash" from={fy.start} to={fy.end} label={fy.label} />
        </TabsContent>
        <TabsContent value="bank" className="mt-4">
          <Book book="bank" from={fy.start} to={fy.end} label={fy.label} />
        </TabsContent>
      </Tabs>
    </>
  );
}

type BookRow = {
  account: { code: string; name: string };
  debit: number;
  credit: number;
  narration: string | null;
  journal_entries: { voucher_number: string; entry_date: string; narration: string | null; module: string };
};

function Book({ book, from, to, label }: { book: "cash" | "bank"; from: string; to: string; label: string }) {
  const [accountId, setAccountId] = useState("");
  const fetchBook = useServerFn(getCashBankBook);
  const { data } = useQuery({
    queryKey: ["cash-bank-book", book, from, to, accountId],
    queryFn: () => fetchBook({ data: { book, from, to, accountId: accountId || undefined } }),
  });
  const rows = (data?.rows ?? []) as unknown as BookRow[];

  const columns: ExportColumn<BookRow>[] = [
    { header: "Date", value: (r) => formatDate(r.journal_entries.entry_date) },
    { header: "Voucher", value: (r) => r.journal_entries.voucher_number },
    { header: "Module", value: (r) => r.journal_entries.module },
    { header: "Account", value: (r) => `${r.account.code} ${r.account.name}` },
    { header: "Narration", value: (r) => r.narration ?? r.journal_entries.narration },
    { header: "Receipt (Dr)", value: (r) => r.debit },
    { header: "Payment (Cr)", value: (r) => r.credit },
  ];

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
        <CardTitle className="text-base capitalize">
          {book} book — {label} {data?.head ? `(${data.head.name})` : ""}
        </CardTitle>
        <select aria-label="Book account" className="max-w-full rounded-md border bg-background p-2 text-sm"
          value={accountId} onChange={e => setAccountId(e.target.value)}>
          <option value="">All accounts</option>
          {(data?.heads ?? []).map((head: { id: string; name: string; code: string }) => (
            <option key={head.id} value={head.id}>{head.code} {head.name}</option>
          ))}
        </select>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => exportToCsv(`Unity_${book}_Book_${label}`, columns, rows)}>
            <Download className="mr-1.5 size-4" /> Excel/CSV
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={async () => {
              await downloadTablePdf(
                `Unity_${book}_Book_${label}`,
                {
                  societyName: "Unity Co-operative Society",
                  reportTitle: `${book === "cash" ? "Cash" : "Bank"} Book — ${label}`,
                  range: `${formatDate(from)} – ${formatDate(to)}`,
                },
                columns,
                rows,
              );
              toast.success("PDF downloaded");
            }}
          >
            <Download className="mr-1.5 size-4" /> PDF
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              exportToPdf(
                {
                  societyName: "Unity Co-operative Society",
                  reportTitle: `${book === "cash" ? "Cash" : "Bank"} Book — ${label}`,
                  range: `${formatDate(from)} – ${formatDate(to)}`,
                },
                columns,
                rows,
              )
            }
          >
            <Printer className="mr-1.5 size-4" /> Print
          </Button>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <div className="px-4 pb-3 text-sm">
          Opening {formatCurrency(data?.openingBalance ?? 0)} · Closing {formatCurrency(data?.closingBalance ?? 0)}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="p-3 text-left">Date</th>
                <th className="p-3 text-left">Voucher</th>
                <th className="p-3 text-left">Account</th>
                <th className="p-3 text-left">Particulars</th>
                <th className="p-3 text-right">Receipts</th>
                <th className="p-3 text-right">Payments</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={`${r.journal_entries.voucher_number}-${i}`} className="border-t hover:bg-muted/40">
                  <td className="p-3">{formatDate(r.journal_entries.entry_date)}</td>
                  <td className="p-3 font-medium">{r.journal_entries.voucher_number}</td>
                  <td className="p-3">{r.account.code} {r.account.name}</td>
                  <td className="p-3">{r.narration ?? r.journal_entries.narration}</td>
                  <td className="p-3 text-right tabular-nums text-success">{r.debit ? formatCurrency(r.debit) : ""}</td>
                  <td className="p-3 text-right tabular-nums text-destructive">{r.credit ? formatCurrency(r.credit) : ""}</td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-10 text-center text-muted-foreground">
                    No {book} entries in {label}.
                  </td>
                </tr>
              )}
            </tbody>
            <tfoot className="border-t bg-muted/60 font-semibold">
              <tr>
                <td className="p-3" colSpan={4}>
                  Totals
                </td>
                <td className="p-3 text-right tabular-nums">{formatCurrency(data?.totals.debit ?? 0)}</td>
                <td className="p-3 text-right tabular-nums">{formatCurrency(data?.totals.credit ?? 0)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

function AccountHeadDialog() {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<AccountHeadValues>({
    code: "",
    name: "",
    account_type: "expense",
    is_cash: false,
    is_bank: false,
    is_active: true,
  });

  const save = useServerFn(saveAccountHead);
  const mutation = useMutation({
    mutationFn: () => save({ data: { values } }),
    onSuccess: () => {
      toast.success("Ledger head created");
      queryClient.invalidateQueries({ queryKey: ["account-heads"] });
      setOpen(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="mr-1.5 size-4" /> Ledger head
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New account head</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="mb-1.5 block">Code</Label>
              <Input value={values.code} onChange={(e) => setValues({ ...values, code: e.target.value })} />
            </div>
            <div>
              <Label className="mb-1.5 block">Type</Label>
              <Select
                value={values.account_type}
                onValueChange={(v) => setValues({ ...values, account_type: v as "expense" })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="asset">Asset</SelectItem>
                  <SelectItem value="liability">Liability</SelectItem>
                  <SelectItem value="equity">Equity</SelectItem>
                  <SelectItem value="income">Income</SelectItem>
                  <SelectItem value="expense">Expense</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div>
            <Label className="mb-1.5 block">Name</Label>
            <Input value={values.name} onChange={(e) => setValues({ ...values, name: e.target.value })} />
          </div>
          <div className="flex items-center gap-6 pt-1">
            <label className="flex items-center gap-2 text-sm">
              <Switch
                checked={values.is_cash ?? false}
                onCheckedChange={(v) => setValues({ ...values, is_cash: v, is_bank: v ? false : values.is_bank })}
              />
              Cash account
            </label>
            <label className="flex items-center gap-2 text-sm">
              <Switch
                checked={values.is_bank ?? false}
                onCheckedChange={(v) => setValues({ ...values, is_bank: v, is_cash: v ? false : values.is_cash })}
              />
              Bank account
            </label>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button
            disabled={!values.code || !values.name || mutation.isPending}
            onClick={() => mutation.mutate()}
          >
            {mutation.isPending ? "Saving…" : "Create head"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
