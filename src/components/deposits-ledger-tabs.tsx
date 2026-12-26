import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  CheckCircle2,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Printer,
  RefreshCw,
  RotateCcw,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import {
  depositsReportsApi,
  type MonthlySavingsReport,
  type SavingsLedgerFilters,
  type SavingsLedgerRow,
  type SavingsPeriodMode,
} from "@/lib/deposits-reports.functions";
import { useSession } from "@/hooks/use-session";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ThermalReceiptDialog } from "@/components/thermal-receipt-dialog";
import { formatCurrency, formatDate, formatDateTime, formatNumber } from "@/lib/format";
import { downloadTablePdf, exportToCsv, exportToPdf, type ExportColumn } from "@/lib/export";
import { downloadReceiptPdf, type ThermalReceiptData } from "@/lib/thermal-print";

const CREDIT_TYPES = new Set([
  "deposit",
  "interest",
  "transfer_in",
  "reversal_credit",
  "adjustment_credit",
  "principal_correction_credit",
]);

function istTodayIso(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function rowToThermalReceipt(r: SavingsLedgerRow): ThermalReceiptData {
  const amt = Number(r.amount ?? 0);
  const balAfter = Number(r.balance_after ?? 0);
  const isCredit = CREDIT_TYPES.has(r.txn_type);
  return {
    receiptNumber: r.receipt_number || r.txn_number,
    txnNumber: r.txn_number,
    txnDate: r.created_at || r.txn_date,
    txnType: r.txn_type,
    paymentMode: r.payment_mode,
    amount: amt,
    previousBalance: isCredit ? Math.max(0, balAfter - amt) : balAfter + amt,
    newBalance: balAfter,
    accountNumber: r.account_number,
    memberNumber: r.member_number,
    memberName: r.member_name,
    narration: r.narration ?? null,
    collectorName: r.collector_name ?? null,
    voucherNumber: r.voucher_number ?? null,
  };
}

export function SavingsOverviewSummaryStrip() {
  const istToday = istTodayIso();
  const { data, isLoading } = useQuery({
    queryKey: ["deposits-savings-overview-today", istToday],
    queryFn: () =>
      depositsReportsApi.ledger({
        periodMode: "today",
        tabScope: "overview",
        page: 1,
        pageSize: 10,
      }),
  });

  const s = data?.summary;
  if (isLoading) {
    return (
      <div className="mb-6 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Skeleton key={i} className="h-20 w-full rounded-xl" />
        ))}
      </div>
    );
  }

  return (
    <div className="mb-6 space-y-2">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Today&apos;s Savings Deposit &amp; Withdrawal Summary ({istToday})
        </h2>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <SummaryCard label="Total Deposits" value={formatCurrency(s?.totalDeposits ?? 0)} tone="emerald" />
        <SummaryCard label="Total Withdrawals" value={formatCurrency(s?.totalWithdrawals ?? 0)} tone="rose" />
        <SummaryCard
          label="Net Deposits"
          value={formatCurrency(s?.netDeposits ?? 0)}
          hint="Deposits − Withdrawals (Liability)"
          tone="blue"
        />
        <SummaryCard label="No. of Deposits" value={formatNumber(s?.depositCount ?? 0)} />
        <SummaryCard label="No. of Withdrawals" value={formatNumber(s?.withdrawalCount ?? 0)} />
        <SummaryCard label="Total Transactions" value={formatNumber(s?.totalTransactions ?? 0)} />
      </div>
    </div>
  );
}

export function SavingsLedgerTab({ tabScope }: { tabScope: "deposits" | "withdrawals" }) {
  const { session, can, roles } = useSession();
  const istToday = istTodayIso();
  const [curY, curM] = istToday.split("-").map(Number);

  const [periodMode, setPeriodMode] = useState<SavingsPeriodMode>("today");
  const [date, setDate] = useState(istToday);
  const [month, setMonth] = useState(curM || 1);
  const [year, setYear] = useState(curY || 2026);
  const [from, setFrom] = useState(istToday);
  const [to, setTo] = useState(istToday);
  const [memberName, setMemberName] = useState("");
  const [memberNumber, setMemberNumber] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [collectorId, setCollectorId] = useState("all");
  const [paymentMode, setPaymentMode] = useState("all");
  const [txnType, setTxnType] = useState(tabScope === "deposits" ? "deposit" : "withdrawal");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const [receiptDialogData, setReceiptDialogData] = useState<ThermalReceiptData | null>(null);
  const [memberReportOpen, setMemberReportOpen] = useState(false);
  const [selectedMemberId, setSelectedMemberId] = useState("");
  const [busyExport, setBusyExport] = useState(false);

  const filters: SavingsLedgerFilters = useMemo(
    () => ({
      periodMode,
      date,
      month,
      year,
      from,
      to,
      memberName,
      memberNumber,
      accountNumber,
      collectorId,
      paymentMode,
      txnType,
      tabScope,
      page,
      pageSize,
    }),
    [
      periodMode,
      date,
      month,
      year,
      from,
      to,
      memberName,
      memberNumber,
      accountNumber,
      collectorId,
      paymentMode,
      txnType,
      tabScope,
      page,
      pageSize,
    ],
  );

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["savings-ledger-history", filters],
    queryFn: () => depositsReportsApi.ledger(filters),
  });

  const rows = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(Math.ceil(total / pageSize), 1);
  const summary = data?.summary ?? {
    totalDeposits: 0,
    totalWithdrawals: 0,
    netDeposits: 0,
    depositCount: 0,
    withdrawalCount: 0,
    totalTransactions: 0,
  };
  const collectors = data?.collectors ?? [];
  const memberSummary = data?.breakdowns?.memberSummary ?? [];

  const canConsolidatedReport =
    roles.includes("super_admin") ||
    roles.includes("society_admin") ||
    can("reports", "view") ||
    can("deposits", "approve");

  const societyName = session?.society?.name ?? "Unity Mutually Aided Thrift & Credit Co-operative Society Ltd.";
  const generatedBy = session?.profile?.full_name ?? session?.profile?.email ?? "Staff";

  const reportCols: ExportColumn<SavingsLedgerRow>[] = [
    { header: "Date & Time", value: (r) => formatDateTime(r.created_at || r.txn_date) },
    { header: "Receipt No.", value: (r) => r.receipt_number || r.txn_number },
    { header: "Member No.", value: (r) => r.member_number },
    { header: "Member Name", value: (r) => r.member_name },
    { header: "Account No.", value: (r) => r.account_number },
    { header: "Deposit", value: (r) => (r.txn_type === "deposit" ? formatCurrency(r.amount) : "—"), align: "right" },
    {
      header: "Withdrawal",
      value: (r) => (r.txn_type === "withdrawal" ? formatCurrency(r.amount) : "—"),
      align: "right",
    },
    { header: "Mode", value: (r) => (r.payment_mode || "cash").toUpperCase() },
    { header: "Processed By", value: (r) => r.collector_name || "System" },
    { header: "Status", value: (r) => (r.is_reversed ? "Reversed" : "Completed") },
  ];

  const periodPrintLabel =
    periodMode === "today"
      ? "Print Today Report"
      : periodMode === "daily"
        ? "Print Daily Report"
        : periodMode === "monthly"
          ? "Print Monthly Report"
          : periodMode === "yearly"
            ? "Print Yearly Report"
            : "Print Custom Report";

  const fetchAllRowsForExport = async (overrideMemberNumber?: string) => {
    const res = await depositsReportsApi.ledger({
      ...filters,
      ...(overrideMemberNumber ? { memberNumber: overrideMemberNumber } : {}),
      page: 1,
      pageSize: 500,
    });
    return res;
  };

  const handlePrintReport = async () => {
    setBusyExport(true);
    try {
      const full = await fetchAllRowsForExport();
      exportToPdf(
        {
          societyName,
          reportTitle: tabScope === "deposits" ? "Savings Deposit History Report" : "Savings Withdrawal History Report",
          range: full.periodLabel,
          generatedBy,
          includeSignatures: true,
        },
        reportCols,
        full.items,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to prepare print report");
    } finally {
      setBusyExport(false);
    }
  };

  const handleDownloadPdf = async () => {
    setBusyExport(true);
    try {
      const full = await fetchAllRowsForExport();
      await downloadTablePdf(
        `${tabScope}-history-${full.periodStart}-to-${full.periodEnd}`,
        {
          societyName,
          reportTitle: tabScope === "deposits" ? "Savings Deposit History Report" : "Savings Withdrawal History Report",
          range: full.periodLabel,
          generatedBy,
          includeSignatures: true,
        },
        reportCols,
        full.items,
      );
      toast.success("A4 PDF downloaded");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to download PDF");
    } finally {
      setBusyExport(false);
    }
  };

  const handleExportExcel = async () => {
    setBusyExport(true);
    try {
      const full = await fetchAllRowsForExport();
      exportToCsv(`${tabScope}-history-${full.periodStart}-to-${full.periodEnd}`, reportCols, full.items);
      toast.success("Excel/CSV exported");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to export Excel/CSV");
    } finally {
      setBusyExport(false);
    }
  };

  const handleConsolidatedReport = async (kind: "print" | "pdf" | "csv") => {
    setBusyExport(true);
    try {
      const full = await fetchAllRowsForExport();
      const cols: ExportColumn<(typeof memberSummary)[number]>[] = [
        { header: "Member No.", value: (r) => r.member_number },
        { header: "Member Name", value: (r) => r.member_name },
        { header: "Savings A/c", value: (r) => r.account_number },
        { header: "Deposits (#)", value: (r) => r.deposit_count, align: "right" },
        { header: "Total Deposits", value: (r) => formatCurrency(r.deposits), align: "right" },
        { header: "Withdrawals (#)", value: (r) => r.withdrawal_count, align: "right" },
        { header: "Total Withdrawals", value: (r) => formatCurrency(r.withdrawals), align: "right" },
        { header: "Net Deposits", value: (r) => formatCurrency(r.net_deposits), align: "right" },
      ];
      const rowsData = full.breakdowns.memberSummary;
      const meta = {
        societyName,
        reportTitle: "Consolidated All-Member Savings Deposit & Withdrawal Report",
        range: full.periodLabel,
        generatedBy,
        includeSignatures: true,
      };
      if (kind === "csv") exportToCsv(`consolidated-savings-${full.periodStart}`, cols, rowsData);
      else if (kind === "pdf") await downloadTablePdf(`consolidated-savings-${full.periodStart}`, meta, cols, rowsData);
      else exportToPdf(meta, cols, rowsData);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to generate consolidated report");
    } finally {
      setBusyExport(false);
    }
  };

  const handleIndividualMemberReport = async (kind: "print" | "pdf") => {
    const target = memberSummary.find((m) => m.member_id === selectedMemberId);
    if (!target) {
      toast.error("Select a member first");
      return;
    }
    setBusyExport(true);
    try {
      const res = await fetchAllRowsForExport(target.member_number);
      const meta = {
        societyName,
        reportTitle: `Member Savings Report — ${target.member_name} (${target.member_number})`,
        range: res.periodLabel,
        generatedBy,
        includeSignatures: true,
      };
      if (kind === "pdf") {
        await downloadTablePdf(`member-savings-${target.member_number}-${res.periodStart}`, meta, reportCols, res.items);
      } else {
        exportToPdf(meta, reportCols, res.items);
      }
      setMemberReportOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to generate member report");
    } finally {
      setBusyExport(false);
    }
  };

  const resetFilters = () => {
    setPeriodMode("today");
    setDate(istToday);
    setMonth(curM || 1);
    setYear(curY || 2026);
    setFrom(istToday);
    setTo(istToday);
    setMemberName("");
    setMemberNumber("");
    setAccountNumber("");
    setCollectorId("all");
    setPaymentMode("all");
    setTxnType(tabScope === "deposits" ? "deposit" : "withdrawal");
    setPage(1);
  };

  return (
    <div className="space-y-5">
      {/* 11-Filter Bar */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">
                {tabScope === "deposits" ? "Deposit History Filters" : "Withdrawal History Filters"}
              </CardTitle>
              <CardDescription className="text-xs">
                Period: <strong>{data?.periodLabel ?? `Today (${istToday})`}</strong> (Asia/Kolkata)
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => void refetch()} disabled={isFetching}>
                <RefreshCw className={`mr-1.5 size-3.5 ${isFetching ? "animate-spin" : ""}`} /> Refresh
              </Button>
              <Button size="sm" variant="ghost" onClick={resetFilters}>
                <RotateCcw className="mr-1.5 size-3.5" /> Reset
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "today", label: "Today" },
                { id: "daily", label: "Daily" },
                { id: "monthly", label: "Monthly" },
                { id: "yearly", label: "Yearly" },
                { id: "custom", label: "Custom Range" },
              ] as const
            ).map((p) => (
              <Button
                key={p.id}
                type="button"
                size="sm"
                variant={periodMode === p.id ? "default" : "outline"}
                onClick={() => {
                  setPeriodMode(p.id);
                  setPage(1);
                }}
              >
                {p.label}
              </Button>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {periodMode === "daily" && (
              <div className="space-y-1">
                <Label className="text-xs">Select Date</Label>
                <Input
                  type="date"
                  value={date}
                  onChange={(e) => {
                    setDate(e.target.value);
                    setPage(1);
                  }}
                />
              </div>
            )}
            {periodMode === "monthly" && (
              <>
                <div className="space-y-1">
                  <Label className="text-xs">Month</Label>
                  <Select
                    value={String(month)}
                    onValueChange={(v) => {
                      setMonth(Number(v));
                      setPage(1);
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {MONTH_NAMES.map((name, idx) => (
                        <SelectItem key={name} value={String(idx + 1)}>
                          {name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Year</Label>
                  <Input
                    type="number"
                    min={2020}
                    max={2100}
                    value={year}
                    onChange={(e) => {
                      setYear(Number(e.target.value));
                      setPage(1);
                    }}
                  />
                </div>
              </>
            )}
            {periodMode === "yearly" && (
              <div className="space-y-1">
                <Label className="text-xs">Year</Label>
                <Input
                  type="number"
                  min={2020}
                  max={2100}
                  value={year}
                  onChange={(e) => {
                    setYear(Number(e.target.value));
                    setPage(1);
                  }}
                />
              </div>
            )}
            {periodMode === "custom" && (
              <>
                <div className="space-y-1">
                  <Label className="text-xs">From Date</Label>
                  <Input
                    type="date"
                    value={from}
                    onChange={(e) => {
                      setFrom(e.target.value);
                      setPage(1);
                    }}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">To Date</Label>
                  <Input
                    type="date"
                    value={to}
                    onChange={(e) => {
                      setTo(e.target.value);
                      setPage(1);
                    }}
                  />
                </div>
              </>
            )}

            <div className="space-y-1">
              <Label className="text-xs">Member Name</Label>
              <Input
                placeholder="Search member name…"
                value={memberName}
                onChange={(e) => {
                  setMemberName(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Membership Number</Label>
              <Input
                placeholder="e.g. MEM-000001"
                value={memberNumber}
                onChange={(e) => {
                  setMemberNumber(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Savings Account Number</Label>
              <Input
                placeholder="e.g. SB-000001"
                value={accountNumber}
                onChange={(e) => {
                  setAccountNumber(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Collection Staff</Label>
              <Select
                value={collectorId}
                onValueChange={(v) => {
                  setCollectorId(v);
                  setPage(1);
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="All Staff" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Staff</SelectItem>
                  {collectors.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Payment Method</Label>
              <Select
                value={paymentMode}
                onValueChange={(v) => {
                  setPaymentMode(v);
                  setPage(1);
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Methods</SelectItem>
                  <SelectItem value="cash">Cash</SelectItem>
                  <SelectItem value="bank">Bank</SelectItem>
                  <SelectItem value="transfer">Transfer</SelectItem>
                  <SelectItem value="adjustment">Adjustment</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Transaction Type</Label>
              <Select
                value={txnType}
                onValueChange={(v) => {
                  setTxnType(v);
                  setPage(1);
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Types</SelectItem>
                  <SelectItem value="deposit">Deposit</SelectItem>
                  <SelectItem value="withdrawal">Withdrawal</SelectItem>
                  <SelectItem value="interest">Interest Credit</SelectItem>
                  <SelectItem value="transfer_in">Transfer In</SelectItem>
                  <SelectItem value="transfer_out">Transfer Out</SelectItem>
                  <SelectItem value="charge">Charge</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 6 Dynamic Summary Cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <SummaryCard label="Total Deposit Amount" value={formatCurrency(summary.totalDeposits)} tone="emerald" />
        <SummaryCard label="Total Withdrawal Amount" value={formatCurrency(summary.totalWithdrawals)} tone="rose" />
        <SummaryCard
          label="Net Deposit Amount"
          value={formatCurrency(summary.netDeposits)}
          hint="Deposits − Withdrawals (Not profit)"
          tone="blue"
        />
        <SummaryCard label="Number of Deposits" value={formatNumber(summary.depositCount)} />
        <SummaryCard label="Number of Withdrawals" value={formatNumber(summary.withdrawalCount)} />
        <SummaryCard label="Total Transactions" value={formatNumber(summary.totalTransactions)} />
      </div>

      {/* Report Printing & Export Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card p-3">
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" disabled={busyExport} onClick={() => void handlePrintReport()}>
            <Printer className="mr-1.5 size-4" /> {periodPrintLabel}
          </Button>
          <Button size="sm" variant="outline" disabled={busyExport} onClick={() => void handleDownloadPdf()}>
            <Download className="mr-1.5 size-4" /> Download PDF
          </Button>
          <Button size="sm" variant="outline" disabled={busyExport} onClick={() => void handleExportExcel()}>
            <FileSpreadsheet className="mr-1.5 size-4" /> Export Excel
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={busyExport || memberSummary.length === 0}
            onClick={() => {
              setSelectedMemberId(memberSummary[0]?.member_id ?? "");
              setMemberReportOpen(true);
            }}
          >
            <FileText className="mr-1.5 size-4" /> Individual Member Report
          </Button>
          {canConsolidatedReport && (
            <Button
              size="sm"
              variant="secondary"
              disabled={busyExport || memberSummary.length === 0}
              onClick={() => void handleConsolidatedReport("print")}
            >
              <Users className="mr-1.5 size-4" /> Consolidated All-Member Report
            </Button>
          )}
        </div>
        <span className="text-xs text-muted-foreground">{formatNumber(total)} matching records</span>
      </div>

      {/* 12-Column Transaction History Table */}
      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="space-y-2 p-4">
              {[0, 1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : rows.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              No transactions match the selected filters.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[68rem] text-xs sm:text-sm">
                <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="p-2.5 text-left">#</th>
                    <th className="p-2.5 text-left">Date &amp; Time</th>
                    <th className="p-2.5 text-left">Receipt No.</th>
                    <th className="p-2.5 text-left">Member No.</th>
                    <th className="p-2.5 text-left">Member Name</th>
                    <th className="p-2.5 text-left">Savings A/c</th>
                    <th className="p-2.5 text-right">Deposit</th>
                    <th className="p-2.5 text-right">Withdrawal</th>
                    <th className="p-2.5 text-left">Mode</th>
                    <th className="p-2.5 text-left">Processed By</th>
                    <th className="p-2.5 text-left">Status</th>
                    <th className="p-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, idx) => {
                    const serial = (page - 1) * pageSize + idx + 1;
                    const reversed = Boolean(r.is_reversed);
                    const isDeposit = r.txn_type === "deposit";
                    const isWithdrawal = r.txn_type === "withdrawal";
                    const statusLabel = reversed
                      ? "Reversed"
                      : r.receipt_number?.startsWith("COR-")
                        ? "Corrected"
                        : "Completed";

                    return (
                      <tr key={r.id} className="border-t hover:bg-muted/40">
                        <td className="p-2.5 tabular-nums text-muted-foreground">{serial}</td>
                        <td className="p-2.5 whitespace-nowrap">{formatDateTime(r.created_at || r.txn_date)}</td>
                        <td className="p-2.5 font-mono text-xs font-medium">{r.receipt_number || r.txn_number}</td>
                        <td className="p-2.5 font-mono text-xs">{r.member_number}</td>
                        <td className="p-2.5 font-medium">{r.member_name}</td>
                        <td className="p-2.5 font-mono text-xs">{r.account_number}</td>
                        <td className="p-2.5 text-right font-semibold text-emerald-700 tabular-nums">
                          {isDeposit ? formatCurrency(r.amount) : "—"}
                        </td>
                        <td className="p-2.5 text-right font-semibold text-rose-700 tabular-nums">
                          {isWithdrawal ? formatCurrency(r.amount) : "—"}
                        </td>
                        <td className="p-2.5 uppercase text-xs">{r.payment_mode || "cash"}</td>
                        <td className="p-2.5 text-xs">{r.collector_name || "System"}</td>
                        <td className="p-2.5">
                          <Badge
                            variant={reversed ? "destructive" : "secondary"}
                            className={!reversed ? "bg-emerald-50 text-emerald-700" : ""}
                          >
                            {statusLabel}
                          </Badge>
                        </td>
                        <td className="p-2.5 text-right">
                          {can("savings", "view") && !reversed ? (
                            <div className="inline-flex items-center gap-1">
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="size-7"
                                title="View / Print Receipt"
                                onClick={() => setReceiptDialogData(rowToThermalReceipt(r))}
                              >
                                <Printer className="size-3.5" />
                              </Button>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="size-7"
                                title="Download Receipt PDF"
                                onClick={async () => {
                                  try {
                                    const name = await downloadReceiptPdf(
                                      session?.society,
                                      rowToThermalReceipt(r),
                                      "A4",
                                    );
                                    toast.success(`Saved ${name}`);
                                  } catch (err) {
                                    toast.error(err instanceof Error ? err.message : "Failed to download receipt");
                                  }
                                }}
                              >
                                <Download className="size-3.5" />
                              </Button>
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Server-side Pagination */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span>
            Page {page} of {totalPages} · {formatNumber(total)} records
          </span>
          <Select
            value={String(pageSize)}
            onValueChange={(v) => {
              setPageSize(Number(v));
              setPage(1);
            }}
          >
            <SelectTrigger className="h-8 w-24 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="25">25 / page</SelectItem>
              <SelectItem value="50">50 / page</SelectItem>
              <SelectItem value="100">100 / page</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            Previous
          </Button>
          <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
            Next
          </Button>
        </div>
      </div>

      {/* Individual Member Report Dialog */}
      <Dialog open={memberReportOpen} onOpenChange={setMemberReportOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Generate Individual Member Report</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>Select Member ({data?.periodLabel})</Label>
              <Select value={selectedMemberId} onValueChange={setSelectedMemberId}>
                <SelectTrigger>
                  <SelectValue placeholder="Choose member" />
                </SelectTrigger>
                <SelectContent>
                  {memberSummary.map((m) => (
                    <SelectItem key={m.member_id} value={m.member_id}>
                      {m.member_number} · {m.member_name} ({m.account_number})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" disabled={busyExport} onClick={() => void handleIndividualMemberReport("pdf")}>
                <Download className="mr-1.5 size-4" /> Download PDF
              </Button>
              <Button disabled={busyExport} onClick={() => void handleIndividualMemberReport("print")}>
                <Printer className="mr-1.5 size-4" /> Print A4 Report
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <ThermalReceiptDialog
        open={receiptDialogData !== null}
        onOpenChange={(o) => {
          if (!o) setReceiptDialogData(null);
        }}
        society={session?.society}
        receipt={receiptDialogData}
      />
    </div>
  );
}

export function MonthlySavingsReportsTab() {
  const { session, can, roles } = useSession();
  const queryClient = useQueryClient();
  const [selectedReport, setSelectedReport] = useState<MonthlySavingsReport | null>(null);
  const [busyExport, setBusyExport] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["savings-monthly-reports"],
    queryFn: () => depositsReportsApi.listMonthly(),
  });

  const recoverMutation = useMutation({
    mutationFn: () => depositsReportsApi.recoverMonthly(),
    onSuccess: (res) => {
      toast.success(
        res.createdCount > 0
          ? `Recovered ${res.createdCount} missing monthly report(s).`
          : "All historical monthly reports are already up to date.",
      );
      void queryClient.invalidateQueries({ queryKey: ["savings-monthly-reports"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const canRecover =
    roles.includes("super_admin") ||
    roles.includes("society_admin") ||
    can("reports", "create") ||
    can("deposits", "approve");

  const societyName = session?.society?.name ?? "Unity Mutually Aided Thrift & Credit Co-operative Society Ltd.";
  const generatedBy = session?.profile?.full_name ?? session?.profile?.email ?? "Staff";

  const exportMonthlyMemberSummary = async (rep: MonthlySavingsReport, kind: "print" | "pdf" | "csv") => {
    setBusyExport(true);
    try {
      const monthTitle = `${MONTH_NAMES[rep.report_month - 1]} ${rep.report_year}`;
      const cols: ExportColumn<(typeof rep.payload.memberSummary)[number]>[] = [
        { header: "Member No.", value: (r) => r.member_number },
        { header: "Member Name", value: (r) => r.member_name },
        { header: "Savings A/c", value: (r) => r.account_number },
        { header: "Deposits (#)", value: (r) => r.deposit_count, align: "right" },
        { header: "Deposits", value: (r) => formatCurrency(r.deposits), align: "right" },
        { header: "Withdrawals (#)", value: (r) => r.withdrawal_count, align: "right" },
        { header: "Withdrawals", value: (r) => formatCurrency(r.withdrawals), align: "right" },
        { header: "Net Deposits", value: (r) => formatCurrency(r.net_deposits), align: "right" },
      ];
      const meta = {
        societyName,
        reportTitle: `Monthly Consolidated Savings Report — ${monthTitle} (${rep.status === "ongoing" ? "Ongoing" : "Finalized"})`,
        range: `${rep.period_start} to ${rep.period_end}`,
        generatedBy,
        includeSignatures: true,
      };
      if (kind === "csv") {
        exportToCsv(`monthly-savings-${rep.report_year}-${rep.report_month}`, cols, rep.payload.memberSummary);
      } else if (kind === "pdf") {
        await downloadTablePdf(
          `monthly-savings-${rep.report_year}-${rep.report_month}`,
          meta,
          cols,
          rep.payload.memberSummary,
        );
      } else {
        exportToPdf(meta, cols, rep.payload.memberSummary);
      }
    } finally {
      setBusyExport(false);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-36 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  const ongoing = data?.ongoing;
  const history = data?.history ?? [];
  const allReports = ongoing ? [ongoing, ...history] : history;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold">Automated Monthly Savings Reports</h2>
          <p className="text-xs text-muted-foreground">
            Previous month&apos;s consolidated report is finalized automatically on the 1st of every month (Asia/Kolkata).
          </p>
        </div>
        {canRecover && (
          <Button
            size="sm"
            variant="outline"
            disabled={recoverMutation.isPending}
            onClick={() => recoverMutation.mutate()}
          >
            <RefreshCw className={`mr-1.5 size-3.5 ${recoverMutation.isPending ? "animate-spin" : ""}`} />
            {recoverMutation.isPending ? "Syncing…" : "Sync / Recover Missed Reports"}
          </Button>
        )}
      </div>

      {/* Ongoing Current Month Highlight */}
      {ongoing && (
        <Card className="border-primary/30 bg-primary/[0.02]">
          <CardHeader className="pb-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarDays className="size-4 text-primary" />
                <CardTitle className="text-base">
                  {MONTH_NAMES[ongoing.report_month - 1]} {ongoing.report_year} (Current Month)
                </CardTitle>
                <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100">Ongoing</Badge>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <Button size="sm" variant="outline" onClick={() => setSelectedReport(ongoing)}>
                  <Eye className="mr-1.5 size-3.5" /> View Breakdown
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busyExport}
                  onClick={() => void exportMonthlyMemberSummary(ongoing, "print")}
                >
                  <Printer className="mr-1.5 size-3.5" /> Print
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busyExport}
                  onClick={() => void exportMonthlyMemberSummary(ongoing, "pdf")}
                >
                  <Download className="mr-1.5 size-3.5" /> PDF
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busyExport}
                  onClick={() => void exportMonthlyMemberSummary(ongoing, "csv")}
                >
                  <FileSpreadsheet className="mr-1.5 size-3.5" /> Excel
                </Button>
              </div>
            </div>
            <CardDescription className="text-xs">
              Period: {ongoing.period_start} to {ongoing.period_end}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <SummaryCard label="Opening Liability" value={formatCurrency(ongoing.opening_balance)} />
            <SummaryCard label="Total Deposits" value={formatCurrency(ongoing.total_deposits)} tone="emerald" />
            <SummaryCard label="Total Withdrawals" value={formatCurrency(ongoing.total_withdrawals)} tone="rose" />
            <SummaryCard label="Net Deposits" value={formatCurrency(ongoing.net_deposits)} tone="blue" />
            <SummaryCard label="Other Adjustments" value={formatCurrency(ongoing.other_adjustments)} />
            <SummaryCard label="Closing Liability" value={formatCurrency(ongoing.closing_balance)} />
          </CardContent>
        </Card>
      )}

      {/* All Monthly Reports Table */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Monthly Report Register</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[60rem] text-xs sm:text-sm">
              <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="p-2.5 text-left">Month</th>
                  <th className="p-2.5 text-right">Opening Bal</th>
                  <th className="p-2.5 text-right">Deposits</th>
                  <th className="p-2.5 text-right">Withdrawals</th>
                  <th className="p-2.5 text-right">Net Deposits</th>
                  <th className="p-2.5 text-right">Adjustments</th>
                  <th className="p-2.5 text-right">Closing Bal</th>
                  <th className="p-2.5 text-left">Status</th>
                  <th className="p-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {allReports.map((rep) => (
                  <tr key={rep.id} className="border-t hover:bg-muted/40">
                    <td className="p-2.5 font-medium">
                      {MONTH_NAMES[rep.report_month - 1]} {rep.report_year}
                      <div className="text-[11px] text-muted-foreground">
                        {rep.deposit_count} dep · {rep.withdrawal_count} wdr
                      </div>
                    </td>
                    <td className="p-2.5 text-right tabular-nums">{formatCurrency(rep.opening_balance)}</td>
                    <td className="p-2.5 text-right font-semibold text-emerald-700 tabular-nums">
                      {formatCurrency(rep.total_deposits)}
                    </td>
                    <td className="p-2.5 text-right font-semibold text-rose-700 tabular-nums">
                      {formatCurrency(rep.total_withdrawals)}
                    </td>
                    <td className="p-2.5 text-right font-semibold tabular-nums">{formatCurrency(rep.net_deposits)}</td>
                    <td className="p-2.5 text-right tabular-nums">{formatCurrency(rep.other_adjustments)}</td>
                    <td className="p-2.5 text-right font-bold tabular-nums">{formatCurrency(rep.closing_balance)}</td>
                    <td className="p-2.5">
                      {rep.status === "ongoing" ? (
                        <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100">Ongoing</Badge>
                      ) : (
                        <Badge className="bg-emerald-50 text-emerald-700 hover:bg-emerald-50">
                          <CheckCircle2 className="mr-1 size-3" /> Finalized
                        </Badge>
                      )}
                    </td>
                    <td className="p-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button size="sm" variant="ghost" onClick={() => setSelectedReport(rep)}>
                          <Eye className="mr-1 size-3.5" /> View
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-7"
                          title="Print Monthly Report"
                          onClick={() => void exportMonthlyMemberSummary(rep, "print")}
                        >
                          <Printer className="size-3.5" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-7"
                          title="Download Monthly PDF"
                          onClick={() => void exportMonthlyMemberSummary(rep, "pdf")}
                        >
                          <Download className="size-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Detailed Monthly Report Breakdown Modal */}
      <Dialog open={selectedReport !== null} onOpenChange={(o) => !o && setSelectedReport(null)}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          {selectedReport && (
            <>
              <DialogHeader>
                <DialogTitle className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    {MONTH_NAMES[selectedReport.report_month - 1]} {selectedReport.report_year} — Consolidated Savings
                    Report
                  </span>
                  <Badge variant="outline" className="capitalize">
                    {selectedReport.status}
                  </Badge>
                </DialogTitle>
              </DialogHeader>

              <div className="grid gap-3 sm:grid-cols-3">
                <SummaryCard label="Opening Liability" value={formatCurrency(selectedReport.opening_balance)} />
                <SummaryCard
                  label="Total Deposits"
                  value={`${formatCurrency(selectedReport.total_deposits)} (${selectedReport.deposit_count})`}
                  tone="emerald"
                />
                <SummaryCard
                  label="Total Withdrawals"
                  value={`${formatCurrency(selectedReport.total_withdrawals)} (${selectedReport.withdrawal_count})`}
                  tone="rose"
                />
                <SummaryCard
                  label="Net Deposits"
                  value={formatCurrency(selectedReport.net_deposits)}
                  hint="Deposits − Withdrawals (Liability flow)"
                  tone="blue"
                />
                <SummaryCard label="Other Adjustments" value={formatCurrency(selectedReport.other_adjustments)} />
                <SummaryCard label="Closing Liability" value={formatCurrency(selectedReport.closing_balance)} />
              </div>

              <div className="rounded-lg border bg-muted/30 p-3 text-xs flex flex-wrap justify-between gap-2">
                <span>
                  GL Account 2000 Balance: <strong>{formatCurrency(selectedReport.payload.glSavingsLiability)}</strong>
                </span>
                <span>
                  Reconciliation Variance:{" "}
                  <strong>{formatCurrency(selectedReport.payload.reconciliationVariance)}</strong>
                </span>
                <span>Generated: {formatDate(selectedReport.generated_at)}</span>
              </div>

              <Tabs defaultValue="members">
                <TabsList className="grid w-full grid-cols-4">
                  <TabsTrigger value="members">Member-wise</TabsTrigger>
                  <TabsTrigger value="staff">Staff-wise</TabsTrigger>
                  <TabsTrigger value="modes">Payment Mode</TabsTrigger>
                  <TabsTrigger value="dates">Date-wise</TabsTrigger>
                </TabsList>

                <TabsContent value="members" className="max-h-72 overflow-y-auto border rounded-md">
                  <table className="w-full text-xs">
                    <thead className="bg-muted/60 sticky top-0">
                      <tr>
                        <th className="p-2 text-left">Member</th>
                        <th className="p-2 text-left">Account</th>
                        <th className="p-2 text-right">Deposits</th>
                        <th className="p-2 text-right">Withdrawals</th>
                        <th className="p-2 text-right">Net</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedReport.payload.memberSummary.map((m) => (
                        <tr key={m.member_id} className="border-t">
                          <td className="p-2">
                            {m.member_name} <span className="text-muted-foreground">({m.member_number})</span>
                          </td>
                          <td className="p-2 font-mono">{m.account_number}</td>
                          <td className="p-2 text-right tabular-nums text-emerald-700">{formatCurrency(m.deposits)}</td>
                          <td className="p-2 text-right tabular-nums text-rose-700">
                            {formatCurrency(m.withdrawals)}
                          </td>
                          <td className="p-2 text-right tabular-nums font-semibold">
                            {formatCurrency(m.net_deposits)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TabsContent>

                <TabsContent value="staff" className="max-h-72 overflow-y-auto border rounded-md">
                  <table className="w-full text-xs">
                    <thead className="bg-muted/60 sticky top-0">
                      <tr>
                        <th className="p-2 text-left">Staff Member</th>
                        <th className="p-2 text-right">Txns</th>
                        <th className="p-2 text-right">Deposits</th>
                        <th className="p-2 text-right">Withdrawals</th>
                        <th className="p-2 text-right">Net</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedReport.payload.staffSummary.map((s) => (
                        <tr key={s.staff_id} className="border-t">
                          <td className="p-2 font-medium">{s.staff_name}</td>
                          <td className="p-2 text-right tabular-nums">{s.txn_count}</td>
                          <td className="p-2 text-right tabular-nums text-emerald-700">{formatCurrency(s.deposits)}</td>
                          <td className="p-2 text-right tabular-nums text-rose-700">
                            {formatCurrency(s.withdrawals)}
                          </td>
                          <td className="p-2 text-right tabular-nums font-semibold">
                            {formatCurrency(s.net_deposits)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TabsContent>

                <TabsContent value="modes" className="max-h-72 overflow-y-auto border rounded-md">
                  <table className="w-full text-xs">
                    <thead className="bg-muted/60 sticky top-0">
                      <tr>
                        <th className="p-2 text-left">Payment Mode</th>
                        <th className="p-2 text-right">Txns</th>
                        <th className="p-2 text-right">Deposits</th>
                        <th className="p-2 text-right">Withdrawals</th>
                        <th className="p-2 text-right">Net</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedReport.payload.paymentMethodSummary.map((pm) => (
                        <tr key={pm.payment_mode} className="border-t">
                          <td className="p-2 uppercase font-medium">{pm.payment_mode}</td>
                          <td className="p-2 text-right tabular-nums">{pm.txn_count}</td>
                          <td className="p-2 text-right tabular-nums text-emerald-700">
                            {formatCurrency(pm.deposits)}
                          </td>
                          <td className="p-2 text-right tabular-nums text-rose-700">
                            {formatCurrency(pm.withdrawals)}
                          </td>
                          <td className="p-2 text-right tabular-nums font-semibold">
                            {formatCurrency(pm.net_deposits)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TabsContent>

                <TabsContent value="dates" className="max-h-72 overflow-y-auto border rounded-md">
                  <table className="w-full text-xs">
                    <thead className="bg-muted/60 sticky top-0">
                      <tr>
                        <th className="p-2 text-left">Date</th>
                        <th className="p-2 text-right">Txns</th>
                        <th className="p-2 text-right">Deposits</th>
                        <th className="p-2 text-right">Withdrawals</th>
                        <th className="p-2 text-right">Net</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedReport.payload.dateSummary.map((d) => (
                        <tr key={d.date} className="border-t">
                          <td className="p-2">{formatDate(d.date)}</td>
                          <td className="p-2 text-right tabular-nums">{d.txn_count}</td>
                          <td className="p-2 text-right tabular-nums text-emerald-700">{formatCurrency(d.deposits)}</td>
                          <td className="p-2 text-right tabular-nums text-rose-700">
                            {formatCurrency(d.withdrawals)}
                          </td>
                          <td className="p-2 text-right tabular-nums font-semibold">
                            {formatCurrency(d.net_deposits)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TabsContent>
              </Tabs>

              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busyExport}
                  onClick={() => void exportMonthlyMemberSummary(selectedReport, "csv")}
                >
                  <FileSpreadsheet className="mr-1.5 size-4" /> Export Excel
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busyExport}
                  onClick={() => void exportMonthlyMemberSummary(selectedReport, "pdf")}
                >
                  <Download className="mr-1.5 size-4" /> Download PDF
                </Button>
                <Button
                  size="sm"
                  disabled={busyExport}
                  onClick={() => void exportMonthlyMemberSummary(selectedReport, "print")}
                >
                  <Printer className="mr-1.5 size-4" /> Print Monthly Report
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function SummaryCard({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: "emerald" | "rose" | "blue";
}) {
  const toneClass =
    tone === "emerald"
      ? "text-emerald-700"
      : tone === "rose"
        ? "text-rose-700"
        : tone === "blue"
          ? "text-primary"
          : "text-foreground";
  return (
    <Card>
      <CardContent className="p-3.5">
        <p className="text-[11px] font-medium text-muted-foreground">{label}</p>
        <p className={`mt-1 text-lg font-bold tabular-nums ${toneClass}`}>{value}</p>
        {hint && <p className="mt-0.5 text-[10px] text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  );
}
