import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BookOpenCheck,
  Download,
  FileSpreadsheet,
  Lock,
  Printer,
  Scale,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { caAuditApi, fdRatesApi, loanProfitApi, savingsReportsApi } from "@/lib/ca-audit.functions";
import { useSession } from "@/hooks/use-session";
import { todayIstIso } from "@/lib/format";
import { PageHeader, PermissionGate } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatCurrency, formatDate } from "@/lib/format";
import { downloadTablePdf, exportToCsv, exportToPdf, type ExportColumn, type ReportMeta } from "@/lib/export";
import { recentFinancialYears } from "@/lib/fy";

export const Route = createFileRoute("/_authenticated/ca-audit")({
  head: () => ({
    meta: [
      { title: "CA & Auditor Portal | Unity Credit" },
      { name: "description", content: "Chartered Accountant read-only financial statements, ledgers, savings, loan profit and FD audit reports." },
    ],
  }),
  component: () => (
    <PermissionGate module="ca_audit" action="view">
      <CaAuditPortalPage />
    </PermissionGate>
  ),
});

function CaAuditPortalPage() {
  const queryClient = useQueryClient();
  const { session, can } = useSession();
  const years = recentFinancialYears(5, session?.society?.financial_year_start ?? null);
  const [from, setFrom] = useState(years[0]?.start ?? "2026-04-01");
  const [to, setTo] = useState(years[0]?.end ?? "2027-03-31");
  const [asOf, setAsOf] = useState(() => todayIstIso());
  const [glCode, setGlCode] = useState("1000");
  const [cbAccount, setCbAccount] = useState("");
  const [cbBook, setCbBook] = useState<"cash" | "bank">("cash");
  const [tab, setTab] = useState("pnl");
  const [voucherEntryId, setVoucherEntryId] = useState<string | null>(null);

  // Audit fee form state (only for accounting:manage)
  const [auditTreatment, setAuditTreatment] = useState<"expense" | "income">("expense");
  const [auditAmount, setAuditAmount] = useState("");
  const [auditMode, setAuditMode] = useState<"cash" | "bank">("bank");
  const [auditNarration, setAuditNarration] = useState("");
  const [lockDate, setLockDate] = useState("");
  const [lockReason, setLockReason] = useState("");

  // FD Rate form state (only for deposits:create)
  const [fdMinTenure, setFdMinTenure] = useState("6");
  const [fdMaxTenure, setFdMaxTenure] = useState("12");
  const [fdCategory, setFdCategory] = useState("all");
  const [fdRate, setFdRate] = useState("7.5");
  const [fdEffFrom, setFdEffFrom] = useState(() => todayIstIso());

  const headsQuery = useQuery({
    queryKey: ["ca-account-heads"],
    queryFn: () => api.get<Array<{ id: string; code: string; name: string }>>("/accounting/account-heads"),
  });
  const pnlQuery = useQuery({ queryKey: ["ca-pnl", from, to], queryFn: () => caAuditApi.profitLoss(from, to) });
  const bsQuery = useQuery({ queryKey: ["ca-bs", asOf], queryFn: () => caAuditApi.balanceSheet(asOf) });
  const tbQuery = useQuery({ queryKey: ["ca-tb", from, to], queryFn: () => caAuditApi.trialBalance(from, to) });
  const glQuery = useQuery({
    queryKey: ["ca-gl", glCode, from, to],
    queryFn: () => caAuditApi.generalLedger(glCode, from, to),
    enabled: tab === "gl",
  });
  const cbQuery = useQuery({
    queryKey: ["ca-cb", cbBook, from, to, cbAccount],
    queryFn: () => caAuditApi.cashBankBook(cbBook, from, to, cbAccount || undefined),
    enabled: tab === "cashbook",
  });
  const auditQuery = useQuery({
    queryKey: ["ca-audit-reports", from, to],
    queryFn: () => caAuditApi.auditReports(from, to),
    enabled: tab === "audit" || tab === "auditfee",
  });
  const savingsQuery = useQuery({
    queryKey: ["ca-savings-reports", from, to],
    queryFn: () => savingsReportsApi.summary(from, to),
    enabled: tab === "savings",
  });
  const loanProfitQuery = useQuery({
    queryKey: ["ca-loan-profit", from, to],
    queryFn: () => loanProfitApi.profitReport(from, to),
    enabled: tab === "loans",
  });
  const fdRatesQuery = useQuery({
    queryKey: ["ca-fd-rates"],
    queryFn: () => fdRatesApi.list(),
    enabled: tab === "fd",
  });
  const fdReportsQuery = useQuery({
    queryKey: ["ca-fd-reports"],
    queryFn: () => fdRatesApi.reports(),
    enabled: tab === "fd",
  });
  const locksQuery = useQuery({
    queryKey: ["ca-period-locks"],
    queryFn: () => caAuditApi.periodLocks(),
    enabled: tab === "auditfee",
  });
  const voucherDetailQuery = useQuery({
    queryKey: ["ca-voucher-detail", voucherEntryId],
    queryFn: () => caAuditApi.voucherDetail(voucherEntryId!),
    enabled: !!voucherEntryId,
  });

  async function doExport<T>(name: string, kind: "csv" | "pdf" | "print", cols: ExportColumn<T>[], rows: T[]) {
    const isAsOf = name === "balance-sheet";
    const fileBase = isAsOf ? `Unity_CA_${name}_as_of_${asOf}` : `Unity_CA_${name}_${from}_to_${to}`;
    const meta: ReportMeta = {
      societyName: session?.society?.name ?? "Unity Mutually Aided Thrift & Credit Co-operative Society Ltd.",
      reportTitle: name.replace(/-/g, " ").toUpperCase(),
      range: isAsOf ? `As of ${formatDate(asOf)}` : `${formatDate(from)} – ${formatDate(to)}`,
      generatedBy: session?.profile?.full_name ?? undefined,
    };
    try {
      if (kind === "csv") {
        exportToCsv(fileBase, cols, rows);
        toast.success("Excel/CSV downloaded");
      } else if (kind === "pdf") {
        await downloadTablePdf(fileBase, meta, cols, rows);
        toast.success("PDF downloaded");
      } else {
        exportToPdf(meta, cols, rows);
      }
      void caAuditApi.logActivity(name, "export", kind.toUpperCase()).catch(() => {});
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Export failed");
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="CA & Statutory Audit Portal"
        description="Traceable financial statements, general ledgers, savings reconciliation, loan profitability, FD liability, and audit registers."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="gap-1">
              <ShieldCheck className="size-3.5 text-primary" /> Audit-Verified Ledger
            </Badge>
          </div>
        }
      />

      <Card>
        <CardContent className="grid gap-3 pt-5 sm:grid-cols-4">
          <div>
            <Label className="mb-1 block text-xs">Financial Year Preset</Label>
            <select
              className="h-9 w-full rounded-md border bg-background px-3 text-sm"
              onChange={(e) => {
                const fy = years[Number(e.target.value)];
                if (fy) {
                  setFrom(fy.start);
                  setTo(fy.end);
                }
              }}
            >
              {years.map((y, idx) => (
                <option key={y.label} value={idx}>
                  FY {y.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label className="mb-1 block text-xs">From Date</Label>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div>
            <Label className="mb-1 block text-xs">To Date</Label>
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <div>
            <Label className="mb-1 block text-xs">Balance Sheet As Of</Label>
            <Input type="date" value={asOf} onChange={(e) => setAsOf(e.target.value)} />
          </div>
        </CardContent>
      </Card>

      <Tabs value={tab} onValueChange={setTab} className="space-y-4">
        <TabsList className="flex h-auto flex-wrap justify-start gap-1">
          <TabsTrigger value="pnl">Profit & Loss</TabsTrigger>
          <TabsTrigger value="bs">Balance Sheet</TabsTrigger>
          <TabsTrigger value="tb">Trial Balance</TabsTrigger>
          <TabsTrigger value="gl">General Ledger</TabsTrigger>
          <TabsTrigger value="cashbook">Cash & Bank Book</TabsTrigger>
          <TabsTrigger value="savings">Savings Reports</TabsTrigger>
          <TabsTrigger value="loans">Loan Profit</TabsTrigger>
          <TabsTrigger value="fd">FD Rates & Reports</TabsTrigger>
          <TabsTrigger value="auditfee">Audit Fee & Period Lock</TabsTrigger>
          <TabsTrigger value="audit">Audit Registers</TabsTrigger>
        </TabsList>

        {/* 1. PROFIT & LOSS */}
        <TabsContent value="pnl">
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">Profit & Loss Statement</CardTitle>
                <CardDescription>
                  Period {formatDate(from)} – {formatDate(to)} vs Previous Year ({formatDate(pnlQuery.data?.prevFrom)} –{" "}
                  {formatDate(pnlQuery.data?.prevTo)})
                </CardDescription>
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const totals = pnlQuery.data?.totals;
                    const rows = [
                      ...(pnlQuery.data?.income ?? []).map((r: any) => ({ type: "Income", ...r })),
                      { type: "Summary", code: "", name: "Total Income", current: totals?.totalIncome ?? 0, previous: totals?.prevTotalIncome ?? 0, isTotal: true },
                      ...(pnlQuery.data?.expenses ?? []).map((r: any) => ({ type: "Expense", ...r })),
                      { type: "Summary", code: "", name: "Total Expenses", current: totals?.totalExpenses ?? 0, previous: totals?.prevTotalExpenses ?? 0, isTotal: true },
                      { type: "Summary", code: "", name: "Net Profit / (Loss)", current: totals?.netProfit ?? 0, previous: totals?.prevNetProfit ?? 0, isTotal: true },
                      { type: "Disclosure", code: "2410", name: "Unearned Loan Interest (Liability Balance)", current: pnlQuery.data?.unearnedInterest?.periodLedgerBalance ?? 0, previous: pnlQuery.data?.unearnedInterest?.prevPeriodLedgerBalance ?? 0 },
                    ];
                    void doExport("profit-loss-statement", "csv", [
                      { header: "Type", value: (r: any) => r.type },
                      { header: "Code", value: (r: any) => r.code },
                      { header: "Account", value: (r: any) => r.name },
                      { header: "Current FY", value: (r: any) => r.current },
                      { header: "Previous FY", value: (r: any) => r.previous },
                    ], rows);
                  }}
                >
                  <FileSpreadsheet className="mr-1.5 size-4" /> Excel / CSV
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const totals = pnlQuery.data?.totals;
                    const rows = [
                      ...(pnlQuery.data?.income ?? []).map((r: any) => ({ type: "Income", ...r })),
                      { type: "Summary", code: "", name: "Total Income", current: totals?.totalIncome ?? 0, previous: totals?.prevTotalIncome ?? 0, isTotal: true },
                      ...(pnlQuery.data?.expenses ?? []).map((r: any) => ({ type: "Expense", ...r })),
                      { type: "Summary", code: "", name: "Total Expenses", current: totals?.totalExpenses ?? 0, previous: totals?.prevTotalExpenses ?? 0, isTotal: true },
                      { type: "Summary", code: "", name: "Net Profit / (Loss)", current: totals?.netProfit ?? 0, previous: totals?.prevNetProfit ?? 0, isTotal: true },
                      { type: "Disclosure", code: "2410", name: "Unearned Loan Interest (Liability Balance)", current: pnlQuery.data?.unearnedInterest?.periodLedgerBalance ?? 0, previous: pnlQuery.data?.unearnedInterest?.prevPeriodLedgerBalance ?? 0 },
                    ];
                    void doExport("profit-loss-statement", "pdf", [
                      { header: "Type", value: (r: any) => r.type },
                      { header: "Code", value: (r: any) => r.code },
                      { header: "Account", value: (r: any) => r.name },
                      { header: "Current FY", value: (r: any) => formatCurrency(r.current), align: "right" },
                      { header: "Previous FY", value: (r: any) => formatCurrency(r.previous), align: "right" },
                    ], rows);
                  }}
                >
                  <Download className="mr-1.5 size-4" /> PDF
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const totals = pnlQuery.data?.totals;
                    const rows = [
                      ...(pnlQuery.data?.income ?? []).map((r: any) => ({ type: "Income", ...r })),
                      { type: "Summary", code: "", name: "Total Income", current: totals?.totalIncome ?? 0, previous: totals?.prevTotalIncome ?? 0, isTotal: true },
                      ...(pnlQuery.data?.expenses ?? []).map((r: any) => ({ type: "Expense", ...r })),
                      { type: "Summary", code: "", name: "Total Expenses", current: totals?.totalExpenses ?? 0, previous: totals?.prevTotalExpenses ?? 0, isTotal: true },
                      { type: "Summary", code: "", name: "Net Profit / (Loss)", current: totals?.netProfit ?? 0, previous: totals?.prevNetProfit ?? 0, isTotal: true },
                      { type: "Disclosure", code: "2410", name: "Unearned Loan Interest (Liability Balance)", current: pnlQuery.data?.unearnedInterest?.periodLedgerBalance ?? 0, previous: pnlQuery.data?.unearnedInterest?.prevPeriodLedgerBalance ?? 0 },
                    ];
                    void doExport("profit-loss-statement", "print", [
                      { header: "Type", value: (r: any) => r.type },
                      { header: "Code", value: (r: any) => r.code },
                      { header: "Account", value: (r: any) => r.name },
                      { header: "Current FY", value: (r: any) => formatCurrency(r.current), align: "right" },
                      { header: "Previous FY", value: (r: any) => formatCurrency(r.previous), align: "right" },
                    ], rows);
                  }}
                >
                  <Printer className="mr-1.5 size-4" /> Print
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <div className="rounded-md border p-3">
                  <p className="text-xs text-muted-foreground">Earned Loan Interest</p>
                  <p className="text-base font-semibold tabular-nums">{formatCurrency(pnlQuery.data?.totals?.earnedLoanInterest ?? 0)}</p>
                  <p className="text-xs text-muted-foreground">Account 4000</p>
                </div>
                <div className="rounded-md border p-3">
                  <p className="text-xs text-muted-foreground">Unearned Loan Interest (2410)</p>
                  <p className="text-base font-semibold tabular-nums text-primary">{formatCurrency(pnlQuery.data?.unearnedInterest?.periodLedgerBalance ?? 0)}</p>
                  <p className="text-xs text-muted-foreground">
                    Time-earned pending transfer: {formatCurrency(pnlQuery.data?.totals?.eligibleUnearnedInterest ?? 0)}
                  </p>
                </div>
                <div className="rounded-md border p-3">
                  <p className="text-xs text-muted-foreground">Total Income</p>
                  <p className="text-lg font-semibold text-success tabular-nums">{formatCurrency(pnlQuery.data?.totals?.totalIncome ?? 0)}</p>
                  <p className="text-xs text-muted-foreground">Prev: {formatCurrency(pnlQuery.data?.totals?.prevTotalIncome ?? 0)}</p>
                </div>
                <div className="rounded-md border p-3">
                  <p className="text-xs text-muted-foreground">Total Expenses</p>
                  <p className="text-lg font-semibold text-destructive tabular-nums">{formatCurrency(pnlQuery.data?.totals?.totalExpenses ?? 0)}</p>
                  <p className="text-xs text-muted-foreground">Prev: {formatCurrency(pnlQuery.data?.totals?.prevTotalExpenses ?? 0)}</p>
                </div>
                <div className="rounded-md border p-3">
                  <p className="text-xs text-muted-foreground">Net Profit / (Loss)</p>
                  <p className="text-lg font-semibold tabular-nums">{formatCurrency(pnlQuery.data?.totals?.netProfit ?? 0)}</p>
                  <p className="text-xs text-muted-foreground">Prev: {formatCurrency(pnlQuery.data?.totals?.prevNetProfit ?? 0)}</p>
                </div>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="overflow-x-auto rounded-md border">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/60 text-xs uppercase">
                      <tr>
                        <th className="p-2.5 text-left">Income Head</th>
                        <th className="p-2.5 text-right">Current</th>
                        <th className="p-2.5 text-right">Previous</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(pnlQuery.data?.income ?? []).map((r: any) => (
                        <tr key={r.code} className="border-t">
                          <td className="p-2.5">{r.code} · {r.name}</td>
                          <td className="p-2.5 text-right tabular-nums">{formatCurrency(r.current)}</td>
                          <td className="p-2.5 text-right tabular-nums text-muted-foreground">{formatCurrency(r.previous)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="overflow-x-auto rounded-md border">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/60 text-xs uppercase">
                      <tr>
                        <th className="p-2.5 text-left">Expense Head</th>
                        <th className="p-2.5 text-right">Current</th>
                        <th className="p-2.5 text-right">Previous</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(pnlQuery.data?.expenses ?? []).map((r: any) => (
                        <tr key={r.code} className="border-t">
                          <td className="p-2.5">{r.code} · {r.name}</td>
                          <td className="p-2.5 text-right tabular-nums">{formatCurrency(r.current)}</td>
                          <td className="p-2.5 text-right tabular-nums text-muted-foreground">{formatCurrency(r.previous)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 2. BALANCE SHEET */}
        <TabsContent value="bs">
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Scale className="size-4" /> Balance Sheet as of {formatDate(asOf)}
                </CardTitle>
                <CardDescription>
                  Assets: {formatCurrency(bsQuery.data?.totals?.totalAssets ?? 0)} · Liabilities + Equity:{" "}
                  {formatCurrency(bsQuery.data?.totals?.totalLiabilitiesAndEquity ?? 0)}{" "}
                  {bsQuery.data?.totals?.isBalanced ? "✓ Reconciled" : "⚠ Variance detected"}
                </CardDescription>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const rows = [
                      ...(bsQuery.data?.assets ?? []).map((r: any) => ({ section: "Asset", ...r })),
                      ...(bsQuery.data?.liabilities ?? []).map((r: any) => ({ section: "Liability", ...r })),
                      ...(bsQuery.data?.equity ?? []).map((r: any) => ({ section: "Equity", ...r })),
                    ];
                    void doExport("balance-sheet", "csv", [
                      { header: "Section", value: (r: any) => r.section },
                      { header: "Code", value: (r: any) => r.code },
                      { header: "Account", value: (r: any) => r.name },
                      { header: "Balance", value: (r: any) => r.balance },
                    ], rows);
                  }}
                >
                  <FileSpreadsheet className="mr-1.5 size-4" /> Excel / CSV
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const rows = [
                      ...(bsQuery.data?.assets ?? []).map((r: any) => ({ section: "Asset", ...r })),
                      { section: "Subtotal", code: "", name: "Total Assets", balance: bsQuery.data?.totals?.totalAssets ?? 0, isTotal: true },
                      ...(bsQuery.data?.liabilities ?? []).map((r: any) => ({ section: "Liability", ...r })),
                      ...(bsQuery.data?.equity ?? []).map((r: any) => ({ section: "Equity", ...r })),
                      { section: "Total", code: "", name: "Total Liabilities & Equity", balance: bsQuery.data?.totals?.totalLiabilitiesAndEquity ?? 0, isTotal: true },
                    ];
                    void doExport("balance-sheet", "pdf", [
                      { header: "Section", value: (r: any) => r.section },
                      { header: "Code", value: (r: any) => r.code },
                      { header: "Account", value: (r: any) => r.name },
                      { header: "Balance", value: (r: any) => formatCurrency(r.balance), align: "right" },
                    ], rows);
                  }}
                >
                  <Download className="mr-1.5 size-4" /> PDF
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const rows = [
                      ...(bsQuery.data?.assets ?? []).map((r: any) => ({ section: "Asset", ...r })),
                      { section: "Subtotal", code: "", name: "Total Assets", balance: bsQuery.data?.totals?.totalAssets ?? 0, isTotal: true },
                      ...(bsQuery.data?.liabilities ?? []).map((r: any) => ({ section: "Liability", ...r })),
                      ...(bsQuery.data?.equity ?? []).map((r: any) => ({ section: "Equity", ...r })),
                      { section: "Total", code: "", name: "Total Liabilities & Equity", balance: bsQuery.data?.totals?.totalLiabilitiesAndEquity ?? 0, isTotal: true },
                    ];
                    void doExport("balance-sheet", "print", [
                      { header: "Section", value: (r: any) => r.section },
                      { header: "Code", value: (r: any) => r.code },
                      { header: "Account", value: (r: any) => r.name },
                      { header: "Balance", value: (r: any) => formatCurrency(r.balance), align: "right" },
                    ], rows);
                  }}
                >
                  <Printer className="mr-1.5 size-4" /> Print
                </Button>
              </div>
            </CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-2">
              <div className="overflow-x-auto rounded-md border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/60 text-xs uppercase">
                    <tr>
                      <th className="p-2.5 text-left">Assets</th>
                      <th className="p-2.5 text-right">Balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(bsQuery.data?.assets ?? []).map((r: any) => (
                      <tr key={r.code} className="border-t">
                        <td className="p-2.5">{r.code} · {r.name}</td>
                        <td className="p-2.5 text-right tabular-nums">{formatCurrency(r.balance)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="border-t bg-muted/40 font-semibold">
                    <tr>
                      <td className="p-2.5">Total Assets</td>
                      <td className="p-2.5 text-right tabular-nums">{formatCurrency(bsQuery.data?.totals?.totalAssets ?? 0)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
              <div className="overflow-x-auto rounded-md border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/60 text-xs uppercase">
                    <tr>
                      <th className="p-2.5 text-left">Liabilities & Equity</th>
                      <th className="p-2.5 text-right">Balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(bsQuery.data?.liabilities ?? []).map((r: any) => (
                      <tr key={r.code} className="border-t">
                        <td className="p-2.5">{r.code} · {r.name}</td>
                        <td className="p-2.5 text-right tabular-nums">{formatCurrency(r.balance)}</td>
                      </tr>
                    ))}
                    {(bsQuery.data?.equity ?? []).map((r: any) => (
                      <tr key={r.code} className="border-t">
                        <td className="p-2.5">{r.code} · {r.name}</td>
                        <td className="p-2.5 text-right tabular-nums">{formatCurrency(r.balance)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="border-t bg-muted/40 font-semibold">
                    <tr>
                      <td className="p-2.5">Total Liabilities & Equity</td>
                      <td className="p-2.5 text-right tabular-nums">
                        {formatCurrency(bsQuery.data?.totals?.totalLiabilitiesAndEquity ?? 0)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 3. FULL TRIAL BALANCE */}
        <TabsContent value="tb">
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-base">Trial Balance (Opening, Period, Closing)</CardTitle>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    void doExport("trial-balance-full", "csv", [
                      { header: "Code", value: (r: any) => r.code },
                      { header: "Account", value: (r: any) => r.name },
                      { header: "Open Dr", value: (r: any) => r.opening_debit },
                      { header: "Open Cr", value: (r: any) => r.opening_credit },
                      { header: "Period Dr", value: (r: any) => r.period_debit },
                      { header: "Period Cr", value: (r: any) => r.period_credit },
                      { header: "Close Dr", value: (r: any) => r.closing_debit },
                      { header: "Close Cr", value: (r: any) => r.closing_credit },
                    ], tbQuery.data?.rows ?? [])
                  }
                >
                  <FileSpreadsheet className="mr-1.5 size-4" /> Excel / CSV
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    void doExport("trial-balance-full", "pdf", [
                      { header: "Code", value: (r: any) => r.code },
                      { header: "Account", value: (r: any) => r.name },
                      { header: "Open Dr", value: (r: any) => formatCurrency(r.opening_debit) },
                      { header: "Open Cr", value: (r: any) => formatCurrency(r.opening_credit) },
                      { header: "Period Dr", value: (r: any) => formatCurrency(r.period_debit) },
                      { header: "Period Cr", value: (r: any) => formatCurrency(r.period_credit) },
                      { header: "Close Dr", value: (r: any) => formatCurrency(r.closing_debit) },
                      { header: "Close Cr", value: (r: any) => formatCurrency(r.closing_credit) },
                    ], tbQuery.data?.rows ?? [])
                  }
                >
                  <Download className="mr-1.5 size-4" /> PDF
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    void doExport("trial-balance-full", "print", [
                      { header: "Code", value: (r: any) => r.code },
                      { header: "Account", value: (r: any) => r.name },
                      { header: "Open Dr", value: (r: any) => formatCurrency(r.opening_debit) },
                      { header: "Open Cr", value: (r: any) => formatCurrency(r.opening_credit) },
                      { header: "Period Dr", value: (r: any) => formatCurrency(r.period_debit) },
                      { header: "Period Cr", value: (r: any) => formatCurrency(r.period_credit) },
                      { header: "Close Dr", value: (r: any) => formatCurrency(r.closing_debit) },
                      { header: "Close Cr", value: (r: any) => formatCurrency(r.closing_credit) },
                    ], tbQuery.data?.rows ?? [])
                  }
                >
                  <Printer className="mr-1.5 size-4" /> Print
                </Button>
              </div>
            </CardHeader>
            <CardContent className="overflow-x-auto p-0">
              <table className="w-full text-xs sm:text-sm">
                <thead className="bg-muted/60 uppercase text-muted-foreground">
                  <tr>
                    <th className="p-2.5 text-left">Account</th>
                    <th className="p-2.5 text-right">Open Dr</th>
                    <th className="p-2.5 text-right">Open Cr</th>
                    <th className="p-2.5 text-right">Period Dr</th>
                    <th className="p-2.5 text-right">Period Cr</th>
                    <th className="p-2.5 text-right">Close Dr</th>
                    <th className="p-2.5 text-right">Close Cr</th>
                  </tr>
                </thead>
                <tbody>
                  {(tbQuery.data?.rows ?? []).map((r: any) => (
                    <tr key={r.code} className="border-t">
                      <td className="p-2.5 font-medium">{r.code} · {r.name}</td>
                      <td className="p-2.5 text-right tabular-nums">{formatCurrency(r.opening_debit)}</td>
                      <td className="p-2.5 text-right tabular-nums">{formatCurrency(r.opening_credit)}</td>
                      <td className="p-2.5 text-right tabular-nums">{formatCurrency(r.period_debit)}</td>
                      <td className="p-2.5 text-right tabular-nums">{formatCurrency(r.period_credit)}</td>
                      <td className="p-2.5 text-right tabular-nums font-medium">{formatCurrency(r.closing_debit)}</td>
                      <td className="p-2.5 text-right tabular-nums font-medium">{formatCurrency(r.closing_credit)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="border-t bg-muted/40 font-semibold">
                  <tr>
                    <td className="p-2.5">Totals</td>
                    <td className="p-2.5 text-right tabular-nums">{formatCurrency(tbQuery.data?.totals?.opening_debit ?? 0)}</td>
                    <td className="p-2.5 text-right tabular-nums">{formatCurrency(tbQuery.data?.totals?.opening_credit ?? 0)}</td>
                    <td className="p-2.5 text-right tabular-nums">{formatCurrency(tbQuery.data?.totals?.period_debit ?? 0)}</td>
                    <td className="p-2.5 text-right tabular-nums">{formatCurrency(tbQuery.data?.totals?.period_credit ?? 0)}</td>
                    <td className="p-2.5 text-right tabular-nums">{formatCurrency(tbQuery.data?.totals?.closing_debit ?? 0)}</td>
                    <td className="p-2.5 text-right tabular-nums">{formatCurrency(tbQuery.data?.totals?.closing_credit ?? 0)}</td>
                  </tr>
                </tfoot>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 4. GENERAL LEDGER */}
        <TabsContent value="gl">
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <BookOpenCheck className="size-4" /> General Ledger
                </CardTitle>
                <select
                  className="h-9 rounded-md border bg-background px-3 text-sm"
                  value={glCode}
                  onChange={(e) => setGlCode(e.target.value)}
                >
                  {(headsQuery.data ?? []).map((h) => (
                    <option key={h.id} value={h.code}>
                      {h.code} · {h.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <div className="text-xs text-muted-foreground">
                  Opening: <strong>{formatCurrency(glQuery.data?.openingBalance ?? 0)}</strong> · Closing:{" "}
                  <strong>{formatCurrency(glQuery.data?.closingBalance ?? 0)}</strong>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      void doExport(`general-ledger-${glCode}`, "csv", [
                        { header: "Date", value: (r: any) => r.date ?? r.entry_date },
                        { header: "Voucher", value: (r: any) => r.voucher_number },
                        { header: "Description", value: (r: any) => r.description || r.narration || r.entry_narration || "" },
                        { header: "Ref", value: (r: any) => r.reference_id || "" },
                        { header: "Debit", value: (r: any) => r.debit },
                        { header: "Credit", value: (r: any) => r.credit },
                        { header: "Running Bal", value: (r: any) => r.running_balance },
                      ], glQuery.data?.entries ?? [])
                    }
                  >
                    <FileSpreadsheet className="mr-1.5 size-4" /> CSV
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      void doExport(`general-ledger-${glCode}`, "pdf", [
                        { header: "Date", value: (r: any) => formatDate(r.date ?? r.entry_date) },
                        { header: "Voucher", value: (r: any) => r.voucher_number },
                        { header: "Description", value: (r: any) => r.description || r.narration || r.entry_narration || "" },
                        { header: "Debit", value: (r: any) => formatCurrency(r.debit) },
                        { header: "Credit", value: (r: any) => formatCurrency(r.credit) },
                        { header: "Running Bal", value: (r: any) => formatCurrency(r.running_balance) },
                      ], glQuery.data?.entries ?? [])
                    }
                  >
                    <Download className="mr-1.5 size-4" /> PDF
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      void doExport(`general-ledger-${glCode}`, "print", [
                        { header: "Date", value: (r: any) => formatDate(r.date ?? r.entry_date) },
                        { header: "Voucher", value: (r: any) => r.voucher_number },
                        { header: "Description", value: (r: any) => r.description || r.narration || r.entry_narration || "" },
                        { header: "Debit", value: (r: any) => formatCurrency(r.debit) },
                        { header: "Credit", value: (r: any) => formatCurrency(r.credit) },
                        { header: "Running Bal", value: (r: any) => formatCurrency(r.running_balance) },
                      ], glQuery.data?.entries ?? [])
                    }
                  >
                    <Printer className="mr-1.5 size-4" /> Print
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="overflow-x-auto p-0">
              <table className="w-full text-xs sm:text-sm">
                <thead className="bg-muted/60 uppercase text-muted-foreground">
                  <tr>
                    <th className="p-2.5 text-left">Date</th>
                    <th className="p-2.5 text-left">Voucher</th>
                    <th className="p-2.5 text-left">Description</th>
                    <th className="p-2.5 text-left">Ref</th>
                    <th className="p-2.5 text-right">Debit</th>
                    <th className="p-2.5 text-right">Credit</th>
                    <th className="p-2.5 text-right">Running Bal</th>
                  </tr>
                </thead>
                <tbody>
                  {(glQuery.data?.entries ?? []).map((e: any) => (
                    <tr key={e.id} className="border-t">
                      <td className="p-2.5">{formatDate(e.date)}</td>
                      <td className="p-2.5">
                        <button
                          className="font-mono text-xs text-primary underline"
                          onClick={() => setVoucherEntryId(e.entry_id)}
                        >
                          {e.voucher_number}
                        </button>
                      </td>
                      <td className="p-2.5">{e.description}</td>
                      <td className="p-2.5 text-xs text-muted-foreground">{e.reference_id || "—"}</td>
                      <td className="p-2.5 text-right tabular-nums">{e.debit ? formatCurrency(e.debit) : "—"}</td>
                      <td className="p-2.5 text-right tabular-nums">{e.credit ? formatCurrency(e.credit) : "—"}</td>
                      <td className="p-2.5 text-right font-medium tabular-nums">{formatCurrency(e.running_balance)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 5. CASH & BANK BOOK */}
        <TabsContent value="cashbook">
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CardTitle className="text-base">{cbBook === "cash" ? "Cash Book" : "Bank Book"}</CardTitle>
                <select
                  className="h-9 rounded-md border bg-background px-3 text-sm"
                  value={cbBook}
                  onChange={(e) => { setCbAccount(""); setCbBook(e.target.value as "cash" | "bank"); }}
                >
                  <option value="cash">Cash Book</option>
                  <option value="bank">Bank Book</option>
                </select>
                <select aria-label="Book account" className="h-9 max-w-full rounded-md border bg-background px-3 text-sm"
                  value={cbAccount} onChange={e => setCbAccount(e.target.value)}>
                  <option value="">All accounts</option>
                  {(cbQuery.data?.heads ?? []).map((head: any) => (
                    <option key={head.id} value={head.id}>{head.code} {head.name}</option>
                  ))}
                </select>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <div className="text-xs text-muted-foreground">
                  Open: <strong>{formatCurrency(cbQuery.data?.openingBalance ?? 0)}</strong> · Receipts:{" "}
                  <strong>{formatCurrency(cbQuery.data?.totalReceipts ?? 0)}</strong> · Payments:{" "}
                  <strong>{formatCurrency(cbQuery.data?.totalPayments ?? 0)}</strong> · Close:{" "}
                  <strong>{formatCurrency(cbQuery.data?.closingBalance ?? 0)}</strong>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      void doExport(`${cbBook}-book`, "csv", [
                        { header: "Date", value: (r: any) => r.date },
                        { header: "Voucher", value: (r: any) => r.voucher_number },
                        { header: "Account", value: (r: any) => `${r.account.code} ${r.account.name}` },
                        { header: "Particulars", value: (r: any) => r.narration || "" },
                        { header: "Receipt (Dr)", value: (r: any) => r.receipt },
                        { header: "Payment (Cr)", value: (r: any) => r.payment },
                        { header: "Balance", value: (r: any) => r.balance },
                      ], cbQuery.data?.rows ?? [])
                    }
                  >
                    <FileSpreadsheet className="mr-1.5 size-4" /> CSV
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      void doExport(`${cbBook}-book`, "pdf", [
                        { header: "Date", value: (r: any) => formatDate(r.date) },
                        { header: "Voucher", value: (r: any) => r.voucher_number },
                        { header: "Account", value: (r: any) => `${r.account.code} ${r.account.name}` },
                        { header: "Particulars", value: (r: any) => r.narration || "" },
                        { header: "Receipt (Dr)", value: (r: any) => formatCurrency(r.receipt) },
                        { header: "Payment (Cr)", value: (r: any) => formatCurrency(r.payment) },
                        { header: "Balance", value: (r: any) => formatCurrency(r.balance) },
                      ], cbQuery.data?.rows ?? [])
                    }
                  >
                    <Download className="mr-1.5 size-4" /> PDF
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      void doExport(`${cbBook}-book`, "print", [
                        { header: "Date", value: (r: any) => formatDate(r.date) },
                        { header: "Voucher", value: (r: any) => r.voucher_number },
                        { header: "Account", value: (r: any) => `${r.account.code} ${r.account.name}` },
                        { header: "Particulars", value: (r: any) => r.narration || "" },
                        { header: "Receipt (Dr)", value: (r: any) => formatCurrency(r.receipt) },
                        { header: "Payment (Cr)", value: (r: any) => formatCurrency(r.payment) },
                        { header: "Balance", value: (r: any) => formatCurrency(r.balance) },
                      ], cbQuery.data?.rows ?? [])
                    }
                  >
                    <Printer className="mr-1.5 size-4" /> Print
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="overflow-x-auto p-0">
              <table className="w-full text-xs sm:text-sm">
                <thead className="bg-muted/60 uppercase text-muted-foreground">
                  <tr>
                    <th className="p-2.5 text-left">Date</th>
                    <th className="p-2.5 text-left">Voucher</th>
                    <th className="p-2.5 text-left">Account</th>
                    <th className="p-2.5 text-left">Particulars</th>
                    <th className="p-2.5 text-right">Receipt (Dr)</th>
                    <th className="p-2.5 text-right">Payment (Cr)</th>
                    <th className="p-2.5 text-right">Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {(cbQuery.data?.rows ?? []).map((r: any) => (
                    <tr key={r.id} className="border-t">
                      <td className="p-2.5">{formatDate(r.date)}</td>
                      <td className="p-2.5 font-mono text-xs">{r.voucher_number}</td>
                      <td className="p-2.5">{r.account.code} {r.account.name}</td>
                      <td className="p-2.5">{r.narration}</td>
                      <td className="p-2.5 text-right tabular-nums text-success">{r.receipt ? formatCurrency(r.receipt) : "—"}</td>
                      <td className="p-2.5 text-right tabular-nums text-destructive">{r.payment ? formatCurrency(r.payment) : "—"}</td>
                      <td className="p-2.5 text-right font-medium tabular-nums">{formatCurrency(r.balance)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 6. SAVINGS REPORTS */}
        <TabsContent value="savings">
          {(() => {
            const statements = (savingsQuery.data?.memberStatements ?? []) as any[];
            const sum = savingsQuery.data?.summary ?? {};
            const cutoff = savingsQuery.data?.cutoffDate || to;
            const totalRow = {
              isTotal: true,
              member_number: "TOTAL",
              full_name: `(${statements.length} accounts)`,
              account_number: "—",
              opening_balance: Number(sum.totalOpeningBalance ?? 0),
              total_deposits: Number(sum.totalDeposits ?? 0),
              transfer_in: Number(sum.totalTransferIn ?? 0),
              transfer_out: Number(sum.totalTransferOut ?? 0),
              total_withdrawals: Number(sum.totalWithdrawals ?? 0),
              credit_adjustments: Number(sum.totalCreditAdjustments ?? 0),
              debit_adjustments: Number(sum.totalDebitAdjustments ?? 0),
              interest_credited: Number(sum.totalInterestCredited ?? 0),
              closing_balance: Number(sum.totalSubledgerBalance ?? 0),
              reconciliation_diff: statements.reduce((acc, r) => acc + Number(r.reconciliation_diff ?? 0), 0),
              reconciliation_status: Number(sum.memberMismatchCount ?? 0) > 0 ? "mismatch" : "matched",
            };
            const exportRows = statements.length > 0 ? [...statements, totalRow] : [];
            const formattedCols = [
              { header: "Member No", value: (r: any) => r.member_number },
              { header: "Name", value: (r: any) => r.full_name },
              { header: "Account", value: (r: any) => r.account_number },
              { header: "Opening", value: (r: any) => formatCurrency(r.opening_balance) },
              { header: "Deposits", value: (r: any) => formatCurrency(r.total_deposits) },
              { header: "Transfer In", value: (r: any) => formatCurrency(r.transfer_in ?? 0) },
              { header: "Transfer Out", value: (r: any) => formatCurrency(r.transfer_out ?? 0) },
              { header: "Withdrawals", value: (r: any) => formatCurrency(r.total_withdrawals) },
              { header: "Credit Adj.", value: (r: any) => formatCurrency(r.credit_adjustments ?? 0) },
              { header: "Debit Adj./Chg", value: (r: any) => formatCurrency(r.debit_adjustments ?? 0) },
              { header: "Interest", value: (r: any) => formatCurrency(r.interest_credited) },
              { header: "Closing", value: (r: any) => formatCurrency(r.closing_balance) },
            ];
            return (
              <Card>
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-base">Savings Account &amp; Liability Reconciliation</CardTitle>
                    <CardDescription>
                      Cutoff Date: <strong>{formatDate(cutoff)}</strong> · Subledger:{" "}
                      {formatCurrency(sum.totalSubledgerBalance ?? 0)} · GL (2000):{" "}
                      {formatCurrency(sum.glSavingsLiability ?? 0)} · Variance:{" "}
                      {formatCurrency(sum.reconciliationVariance ?? 0)}
                      {Number(sum.memberMismatchCount ?? 0) > 0 && (
                        <span className="ml-2 font-semibold text-destructive">
                          · {sum.memberMismatchCount} member reconciliation mismatch(es)
                        </span>
                      )}
                    </CardDescription>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        void doExport(
                          "savings-member-statements",
                          "csv",
                          [
                            { header: "Member No", value: (r: any) => r.member_number },
                            { header: "Name", value: (r: any) => r.full_name },
                            { header: "Account", value: (r: any) => r.account_number },
                            { header: "Opening", value: (r: any) => r.opening_balance },
                            { header: "Deposits", value: (r: any) => r.total_deposits },
                            { header: "Transfer In", value: (r: any) => r.transfer_in ?? 0 },
                            { header: "Transfer Out", value: (r: any) => r.transfer_out ?? 0 },
                            { header: "Withdrawals", value: (r: any) => r.total_withdrawals },
                            { header: "Credit Adj.", value: (r: any) => r.credit_adjustments ?? 0 },
                            { header: "Debit Adj./Chg", value: (r: any) => r.debit_adjustments ?? 0 },
                            { header: "Interest", value: (r: any) => r.interest_credited },
                            { header: "Closing", value: (r: any) => r.closing_balance },
                          ],
                          exportRows,
                        )
                      }
                    >
                      <FileSpreadsheet className="mr-1.5 size-4" /> Excel/CSV
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void doExport("savings-member-statements", "pdf", formattedCols, exportRows)}
                    >
                      <Download className="mr-1.5 size-4" /> PDF
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void doExport("savings-member-statements", "print", formattedCols, exportRows)}
                    >
                      <Printer className="mr-1.5 size-4" /> Print
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="overflow-x-auto p-0">
                  <table className="w-full table-auto text-xs sm:text-sm">
                    <thead className="bg-muted/60 text-[11px] uppercase tracking-tight text-muted-foreground">
                      <tr>
                        <th className="whitespace-nowrap px-2 py-2.5 text-left font-semibold">Member</th>
                        <th className="whitespace-nowrap px-2 py-2.5 text-left font-semibold">Account</th>
                        <th className="whitespace-nowrap px-2 py-2.5 text-right font-semibold">Opening</th>
                        <th className="whitespace-nowrap px-2 py-2.5 text-right font-semibold">Deposits</th>
                        <th className="whitespace-nowrap px-2 py-2.5 text-right font-semibold">Transfer In</th>
                        <th className="whitespace-nowrap px-2 py-2.5 text-right font-semibold">Transfer Out</th>
                        <th className="whitespace-nowrap px-2 py-2.5 text-right font-semibold">Withdrawals</th>
                        <th className="whitespace-nowrap px-2 py-2.5 text-right font-semibold">Credit Adj.</th>
                        <th className="whitespace-nowrap px-2 py-2.5 text-right font-semibold">Debit Adj./Chg</th>
                        <th className="whitespace-nowrap px-2 py-2.5 text-right font-semibold">Interest</th>
                        <th className="whitespace-nowrap px-2 py-2.5 text-right font-semibold">Closing Bal.</th>
                      </tr>
                    </thead>
                    <tbody>
                      {statements.map((m: any) => (
                        <tr key={m.id} className="border-t">
                          <td className="whitespace-nowrap px-2 py-2.5 text-left">{m.member_number} · {m.full_name}</td>
                          <td className="whitespace-nowrap px-2 py-2.5 text-left font-mono text-xs">{m.account_number}</td>
                          <td className="whitespace-nowrap px-2 py-2.5 text-right tabular-nums">{formatCurrency(m.opening_balance)}</td>
                          <td className="whitespace-nowrap px-2 py-2.5 text-right tabular-nums text-success">{formatCurrency(m.total_deposits)}</td>
                          <td className="whitespace-nowrap px-2 py-2.5 text-right tabular-nums text-success">{formatCurrency(m.transfer_in ?? 0)}</td>
                          <td className="whitespace-nowrap px-2 py-2.5 text-right tabular-nums text-destructive">{formatCurrency(m.transfer_out ?? 0)}</td>
                          <td className="whitespace-nowrap px-2 py-2.5 text-right tabular-nums text-destructive">{formatCurrency(m.total_withdrawals)}</td>
                          <td className="whitespace-nowrap px-2 py-2.5 text-right tabular-nums text-success">{formatCurrency(m.credit_adjustments ?? 0)}</td>
                          <td className="whitespace-nowrap px-2 py-2.5 text-right tabular-nums text-destructive">{formatCurrency(m.debit_adjustments ?? 0)}</td>
                          <td className="whitespace-nowrap px-2 py-2.5 text-right tabular-nums">{formatCurrency(m.interest_credited)}</td>
                          <td className="whitespace-nowrap px-2 py-2.5 text-right font-medium tabular-nums">{formatCurrency(m.closing_balance)}</td>
                        </tr>
                      ))}
                      {statements.length > 0 && (
                        <tr className="border-t-2 bg-muted/50 font-semibold">
                          <td className="whitespace-nowrap px-2 py-2.5 text-left">TOTAL ({statements.length})</td>
                          <td className="whitespace-nowrap px-2 py-2.5 text-left">—</td>
                          <td className="whitespace-nowrap px-2 py-2.5 text-right tabular-nums">{formatCurrency(totalRow.opening_balance)}</td>
                          <td className="whitespace-nowrap px-2 py-2.5 text-right tabular-nums text-success">{formatCurrency(totalRow.total_deposits)}</td>
                          <td className="whitespace-nowrap px-2 py-2.5 text-right tabular-nums text-success">{formatCurrency(totalRow.transfer_in)}</td>
                          <td className="whitespace-nowrap px-2 py-2.5 text-right tabular-nums text-destructive">{formatCurrency(totalRow.transfer_out)}</td>
                          <td className="whitespace-nowrap px-2 py-2.5 text-right tabular-nums text-destructive">{formatCurrency(totalRow.total_withdrawals)}</td>
                          <td className="whitespace-nowrap px-2 py-2.5 text-right tabular-nums text-success">{formatCurrency(totalRow.credit_adjustments)}</td>
                          <td className="whitespace-nowrap px-2 py-2.5 text-right tabular-nums text-destructive">{formatCurrency(totalRow.debit_adjustments)}</td>
                          <td className="whitespace-nowrap px-2 py-2.5 text-right tabular-nums">{formatCurrency(totalRow.interest_credited)}</td>
                          <td className="whitespace-nowrap px-2 py-2.5 text-right tabular-nums">{formatCurrency(totalRow.closing_balance)}</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </CardContent>
              </Card>
            );
          })()}
        </TabsContent>

        {/* 7. LOAN PROFIT */}
        <TabsContent value="loans">
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <TrendingUp className="size-4" /> Loan Profit & Recovery Report
              </CardTitle>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    void doExport("loan-profit-report", "csv", [
                      { header: "Loan", value: (r: any) => r.application_number },
                      { header: "Member", value: (r: any) => r.member_name },
                      { header: "Disbursed", value: (r: any) => r.disbursed },
                      { header: "Prin Rec", value: (r: any) => r.principal_recovered },
                      { header: "Int Coll", value: (r: any) => r.interest_collected },
                      { header: "Realized Income", value: (r: any) => r.realized_income },
                    ], loanProfitQuery.data?.loans ?? [])
                  }
                >
                  <FileSpreadsheet className="mr-1.5 size-4" /> CSV
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    void doExport("loan-profit-report", "pdf", [
                      { header: "Loan", value: (r: any) => r.application_number },
                      { header: "Member", value: (r: any) => r.member_name },
                      { header: "Disbursed", value: (r: any) => formatCurrency(r.disbursed) },
                      { header: "Prin Rec", value: (r: any) => formatCurrency(r.principal_recovered) },
                      { header: "Int Coll", value: (r: any) => formatCurrency(r.interest_collected) },
                      { header: "Realized Income", value: (r: any) => formatCurrency(r.realized_income) },
                    ], loanProfitQuery.data?.loans ?? [])
                  }
                >
                  <Download className="mr-1.5 size-4" /> PDF
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    void doExport("loan-profit-report", "print", [
                      { header: "Loan", value: (r: any) => r.application_number },
                      { header: "Member", value: (r: any) => r.member_name },
                      { header: "Disbursed", value: (r: any) => formatCurrency(r.disbursed) },
                      { header: "Prin Rec", value: (r: any) => formatCurrency(r.principal_recovered) },
                      { header: "Int Coll", value: (r: any) => formatCurrency(r.interest_collected) },
                      { header: "Realized Income", value: (r: any) => formatCurrency(r.realized_income) },
                    ], loanProfitQuery.data?.loans ?? [])
                  }
                >
                  <Printer className="mr-1.5 size-4" /> Print
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-4">
                <div className="rounded-md border p-3 text-xs">
                  <p className="text-muted-foreground">Principal Disbursed</p>
                  <p className="text-base font-semibold">{formatCurrency(loanProfitQuery.data?.summary?.totalPrincipalDisbursed ?? 0)}</p>
                </div>
                <div className="rounded-md border p-3 text-xs">
                  <p className="text-muted-foreground">Principal Recovered</p>
                  <p className="text-base font-semibold">{formatCurrency(loanProfitQuery.data?.summary?.totalPrincipalRecovered ?? 0)}</p>
                </div>
                <div className="rounded-md border p-3 text-xs">
                  <p className="text-muted-foreground">Interest Collected</p>
                  <p className="text-base font-semibold text-success">{formatCurrency(loanProfitQuery.data?.summary?.totalInterestCollected ?? 0)}</p>
                </div>
                <div className="rounded-md border p-3 text-xs">
                  <p className="text-muted-foreground">Net Realized Loan Income</p>
                  <p className="text-base font-semibold text-primary">{formatCurrency(loanProfitQuery.data?.summary?.netRealizedLoanIncome ?? 0)}</p>
                </div>
              </div>
              <div className="overflow-x-auto rounded-md border">
                <table className="w-full text-xs sm:text-sm">
                  <thead className="bg-muted/60 uppercase text-muted-foreground">
                    <tr>
                      <th className="p-2.5 text-left">Loan #</th>
                      <th className="p-2.5 text-left">Member</th>
                      <th className="p-2.5 text-right">Disbursed</th>
                      <th className="p-2.5 text-right">Prin. Recovered</th>
                      <th className="p-2.5 text-right">Outst. Principal</th>
                      <th className="p-2.5 text-right">Int. Collected</th>
                      <th className="p-2.5 text-right">Realized Income</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(loanProfitQuery.data?.loans ?? []).map((l: any) => (
                      <tr key={l.application_id} className="border-t">
                        <td className="p-2.5 font-medium">{l.application_number}</td>
                        <td className="p-2.5">{l.member_name}</td>
                        <td className="p-2.5 text-right tabular-nums">{formatCurrency(l.disbursed)}</td>
                        <td className="p-2.5 text-right tabular-nums">{formatCurrency(l.principal_recovered)}</td>
                        <td className="p-2.5 text-right tabular-nums">{formatCurrency(l.outstanding_principal)}</td>
                        <td className="p-2.5 text-right tabular-nums text-success">{formatCurrency(l.interest_collected)}</td>
                        <td className="p-2.5 text-right font-medium tabular-nums">{formatCurrency(l.realized_income)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 8. FD RATES & REPORTS */}
        <TabsContent value="fd" className="space-y-4">
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">FD Liability & Interest Summary</CardTitle>
                <CardDescription>
                  Active Principal: {formatCurrency(fdReportsQuery.data?.summary?.totalActivePrincipal ?? 0)} · Maturity Liability:{" "}
                  {formatCurrency(fdReportsQuery.data?.summary?.totalFdLiability ?? 0)} · Interest Payable:{" "}
                  {formatCurrency(fdReportsQuery.data?.summary?.totalInterestPayable ?? 0)}
                </CardDescription>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    void doExport("fd-rate-slabs", "csv", [
                      { header: "Min Months", value: (r: any) => r.min_tenure_months },
                      { header: "Max Months", value: (r: any) => r.max_tenure_months },
                      { header: "Category", value: (r: any) => r.member_category },
                      { header: "Rate %", value: (r: any) => r.interest_rate },
                      { header: "Effective From", value: (r: any) => r.effective_from },
                      { header: "Status", value: (r: any) => (r.is_active ? "Active" : "Inactive") },
                    ], fdRatesQuery.data ?? [])
                  }
                >
                  <FileSpreadsheet className="mr-1.5 size-4" /> CSV
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    void doExport("fd-rate-slabs", "pdf", [
                      { header: "Tenure", value: (r: any) => `${r.min_tenure_months}-${r.max_tenure_months}m` },
                      { header: "Category", value: (r: any) => r.member_category },
                      { header: "Rate %", value: (r: any) => `${r.interest_rate}%` },
                      { header: "Effective From", value: (r: any) => formatDate(r.effective_from) },
                      { header: "Status", value: (r: any) => (r.is_active ? "Active" : "Inactive") },
                    ], fdRatesQuery.data ?? [])
                  }
                >
                  <Download className="mr-1.5 size-4" /> PDF
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    void doExport("fd-rate-slabs", "print", [
                      { header: "Tenure", value: (r: any) => `${r.min_tenure_months}-${r.max_tenure_months}m` },
                      { header: "Category", value: (r: any) => r.member_category },
                      { header: "Rate %", value: (r: any) => `${r.interest_rate}%` },
                      { header: "Effective From", value: (r: any) => formatDate(r.effective_from) },
                      { header: "Status", value: (r: any) => (r.is_active ? "Active" : "Inactive") },
                    ], fdRatesQuery.data ?? [])
                  }
                >
                  <Printer className="mr-1.5 size-4" /> Print
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {can("deposits", "create") && (
                <div className="grid gap-3 rounded-md border bg-muted/30 p-3 sm:grid-cols-6 sm:items-end">
                  <div>
                    <Label className="text-xs">Min Months</Label>
                    <Input type="number" value={fdMinTenure} onChange={(e) => setFdMinTenure(e.target.value)} />
                  </div>
                  <div>
                    <Label className="text-xs">Max Months</Label>
                    <Input type="number" value={fdMaxTenure} onChange={(e) => setFdMaxTenure(e.target.value)} />
                  </div>
                  <div>
                    <Label className="text-xs">Category</Label>
                    <select className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={fdCategory} onChange={(e) => setFdCategory(e.target.value)}>
                      <option value="all">All</option>
                      <option value="general">General</option>
                      <option value="senior_citizen">Senior Citizen</option>
                      <option value="staff">Staff</option>
                    </select>
                  </div>
                  <div>
                    <Label className="text-xs">Rate % p.a.</Label>
                    <Input type="number" step="0.01" value={fdRate} onChange={(e) => setFdRate(e.target.value)} />
                  </div>
                  <div>
                    <Label className="text-xs">Effective From</Label>
                    <Input type="date" value={fdEffFrom} onChange={(e) => setFdEffFrom(e.target.value)} />
                  </div>
                  <Button
                    onClick={async () => {
                      await fdRatesApi.save({
                        min_tenure_months: Number(fdMinTenure),
                        max_tenure_months: Number(fdMaxTenure),
                        member_category: fdCategory,
                        interest_rate: Number(fdRate),
                        effective_from: fdEffFrom,
                        is_active: true,
                      });
                      toast.success("FD rate saved & audit logged (existing FDs keep contracted rate)");
                      await queryClient.invalidateQueries({ queryKey: ["ca-fd-rates"] });
                    }}
                  >
                    Add FD Rate
                  </Button>
                </div>
              )}
              <div className="overflow-x-auto rounded-md border">
                <table className="w-full text-xs sm:text-sm">
                  <thead className="bg-muted/60 uppercase text-muted-foreground">
                    <tr>
                      <th className="p-2.5 text-left">Tenure</th>
                      <th className="p-2.5 text-left">Category</th>
                      <th className="p-2.5 text-right">Rate</th>
                      <th className="p-2.5 text-left">Effective From</th>
                      <th className="p-2.5 text-left">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(fdRatesQuery.data ?? []).map((r: any) => (
                      <tr key={r.id} className="border-t">
                        <td className="p-2.5">{r.min_tenure_months}–{r.max_tenure_months} months</td>
                        <td className="p-2.5 capitalize">{r.member_category}</td>
                        <td className="p-2.5 text-right font-semibold">{r.interest_rate}%</td>
                        <td className="p-2.5">{formatDate(r.effective_from)}</td>
                        <td className="p-2.5"><Badge variant={r.is_active ? "default" : "secondary"}>{r.is_active ? "Active" : "Inactive"}</Badge></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 9. AUDIT FEE LEDGER & PERIOD LOCK */}
        <TabsContent value="auditfee" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Audit Fee Ledger (5700 / 4210)</CardTitle>
                <CardDescription>
                  Expense (5700): {formatCurrency(auditQuery.data?.auditFeeLedger?.totalExpense ?? 0)} · Income (4210):{" "}
                  {formatCurrency(auditQuery.data?.auditFeeLedger?.totalIncome ?? 0)}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {can("accounting", "manage") && (
                  <div className="grid gap-2 rounded-md border p-3 sm:grid-cols-2">
                    <select className="h-9 rounded-md border bg-background px-2 text-sm" value={auditTreatment} onChange={(e) => setAuditTreatment(e.target.value as "expense" | "income")}>
                      <option value="expense">Audit Expense (5700)</option>
                      <option value="income">Audit Fee Income (4210)</option>
                    </select>
                    <select className="h-9 rounded-md border bg-background px-2 text-sm" value={auditMode} onChange={(e) => setAuditMode(e.target.value as "cash" | "bank")}>
                      <option value="bank">Bank</option>
                      <option value="cash">Cash</option>
                    </select>
                    <Input type="number" placeholder="Amount (₹)" value={auditAmount} onChange={(e) => setAuditAmount(e.target.value)} />
                    <Input placeholder="Narration" value={auditNarration} onChange={(e) => setAuditNarration(e.target.value)} />
                    <Button
                      className="sm:col-span-2"
                      onClick={async () => {
                        await caAuditApi.postAuditFee({
                          treatment: auditTreatment,
                          amount: Number(auditAmount),
                          payment_mode: auditMode,
                          narration: auditNarration || "Statutory audit fee",
                        });
                        toast.success("Audit fee posted to GL");
                        setAuditAmount("");
                        setAuditNarration("");
                        await queryClient.invalidateQueries({ queryKey: ["ca-audit-reports"] });
                      }}
                    >
                      Post Audit Fee Entry
                    </Button>
                  </div>
                )}
                <div className="overflow-x-auto rounded-md border">
                  <table className="w-full text-xs">
                    <thead className="bg-muted/60 uppercase">
                      <tr>
                        <th className="p-2 text-left">Date</th>
                        <th className="p-2 text-left">Voucher</th>
                        <th className="p-2 text-left">Account</th>
                        <th className="p-2 text-right">Dr</th>
                        <th className="p-2 text-right">Cr</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(auditQuery.data?.auditFeeLedger?.entries ?? []).map((e: any) => (
                        <tr key={e.id} className="border-t">
                          <td className="p-2">{formatDate(e.entry_date)}</td>
                          <td className="p-2 font-mono">{e.voucher_number}</td>
                          <td className="p-2">{e.code} · {e.account_name}</td>
                          <td className="p-2 text-right">{formatCurrency(e.debit)}</td>
                          <td className="p-2 text-right">{formatCurrency(e.credit)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Lock className="size-4" /> Financial Period Lock
                </CardTitle>
                <CardDescription>Prevents backdated journal postings into audited periods.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {can("accounting", "lock") && (
                  <div className="space-y-2 rounded-md border p-3">
                    <Input type="date" value={lockDate} onChange={(e) => setLockDate(e.target.value)} />
                    <Input placeholder="Reason (e.g. FY 2025-26 Audit Closed)" value={lockReason} onChange={(e) => setLockReason(e.target.value)} />
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        onClick={async () => {
                          await caAuditApi.savePeriodLock({ lock_until_date: lockDate, reason: lockReason, is_active: true });
                          toast.success("Period locked");
                          await queryClient.invalidateQueries({ queryKey: ["ca-period-locks"] });
                        }}
                      >
                        Lock Period
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          await caAuditApi.savePeriodLock({ lock_until_date: lockDate || "2000-01-01", is_active: false });
                          toast.success("Period unlocked");
                          await queryClient.invalidateQueries({ queryKey: ["ca-period-locks"] });
                        }}
                      >
                        Unlock
                      </Button>
                    </div>
                  </div>
                )}
                {(locksQuery.data ?? []).map((l: any) => (
                  <div key={l.id} className="flex items-center justify-between rounded-md border p-2.5 text-xs">
                    <div>
                      <p className="font-medium">Locked through {formatDate(l.lock_until_date)}</p>
                      <p className="text-muted-foreground">{l.reason || "—"} · {l.locked_by_name || "Admin"}</p>
                    </div>
                    <Badge variant={l.is_active ? "default" : "secondary"}>{l.is_active ? "Active" : "Inactive"}</Badge>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* 10. AUDIT REGISTERS */}
        <TabsContent value="audit">
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">Voucher Register & Unbalanced Journal Check</CardTitle>
                <CardDescription>
                  Unbalanced Journals: <strong>{(auditQuery.data?.unbalancedJournals ?? []).length}</strong> · Overdue Installments:{" "}
                  <strong>{(auditQuery.data?.overdueSchedules ?? []).length}</strong>
                </CardDescription>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    void doExport("voucher-register", "csv", [
                      { header: "Date", value: (r: any) => r.entry_date },
                      { header: "Voucher", value: (r: any) => r.voucher_number },
                      { header: "Module", value: (r: any) => r.module },
                      { header: "Ref", value: (r: any) => r.reference_id || "" },
                      { header: "Amount", value: (r: any) => r.amount },
                      { header: "Narration", value: (r: any) => r.narration || "" },
                    ], auditQuery.data?.voucherRegister ?? [])
                  }
                >
                  <FileSpreadsheet className="mr-1.5 size-4" /> CSV
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    void doExport("voucher-register", "pdf", [
                      { header: "Date", value: (r: any) => formatDate(r.entry_date) },
                      { header: "Voucher", value: (r: any) => r.voucher_number },
                      { header: "Module", value: (r: any) => r.module },
                      { header: "Amount", value: (r: any) => formatCurrency(r.amount) },
                      { header: "Narration", value: (r: any) => r.narration || "" },
                    ], auditQuery.data?.voucherRegister ?? [])
                  }
                >
                  <Download className="mr-1.5 size-4" /> PDF
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    void doExport("voucher-register", "print", [
                      { header: "Date", value: (r: any) => formatDate(r.entry_date) },
                      { header: "Voucher", value: (r: any) => r.voucher_number },
                      { header: "Module", value: (r: any) => r.module },
                      { header: "Amount", value: (r: any) => formatCurrency(r.amount) },
                      { header: "Narration", value: (r: any) => r.narration || "" },
                    ], auditQuery.data?.voucherRegister ?? [])
                  }
                >
                  <Printer className="mr-1.5 size-4" /> Print
                </Button>
              </div>
            </CardHeader>
            <CardContent className="overflow-x-auto p-0">
              <table className="w-full text-xs sm:text-sm">
                <thead className="bg-muted/60 uppercase text-muted-foreground">
                  <tr>
                    <th className="p-2.5 text-left">Date</th>
                    <th className="p-2.5 text-left">Voucher</th>
                    <th className="p-2.5 text-left">Module</th>
                    <th className="p-2.5 text-left">Narration</th>
                    <th className="p-2.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {(auditQuery.data?.voucherRegister ?? []).map((v: any) => (
                    <tr key={v.id} className="border-t">
                      <td className="p-2.5">{formatDate(v.entry_date)}</td>
                      <td className="p-2.5">
                        <button className="font-mono text-xs text-primary underline" onClick={() => setVoucherEntryId(v.id)}>
                          {v.voucher_number}
                        </button>
                      </td>
                      <td className="p-2.5 capitalize">{v.module}</td>
                      <td className="p-2.5">{v.narration}</td>
                      <td className="p-2.5 text-right tabular-nums">{formatCurrency(v.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Voucher Source Drilldown Modal */}
      <Dialog open={!!voucherEntryId} onOpenChange={(o) => !o && setVoucherEntryId(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Voucher {voucherDetailQuery.data?.entry?.voucher_number}</DialogTitle>
          </DialogHeader>
          {voucherDetailQuery.data && (
            <div className="space-y-3 text-sm">
              <p className="text-xs text-muted-foreground">
                Date: {formatDate(voucherDetailQuery.data.entry.entry_date)} · Module: {voucherDetailQuery.data.entry.module} · Ref:{" "}
                {voucherDetailQuery.data.entry.reference_id || "—"}
              </p>
              <p>{voucherDetailQuery.data.entry.narration}</p>
              <table className="w-full border text-xs">
                <thead className="bg-muted/60">
                  <tr>
                    <th className="p-2 text-left">Account</th>
                    <th className="p-2 text-right">Debit</th>
                    <th className="p-2 text-right">Credit</th>
                  </tr>
                </thead>
                <tbody>
                  {voucherDetailQuery.data.lines.map((l: any) => (
                    <tr key={l.id} className="border-t">
                      <td className="p-2">{l.code} · {l.account_name}</td>
                      <td className="p-2 text-right">{formatCurrency(l.debit)}</td>
                      <td className="p-2 text-right">{formatCurrency(l.credit)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
