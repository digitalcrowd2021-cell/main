import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { api } from "@/lib/api";
import {
  AlertCircle,
  BookOpen,
  Building,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  FileText,
  History,
  MoreHorizontal,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Undo2,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import {
  createExpense,
  editExpense,
  getExpenseCashBalance,
  getExpenseDetails,
  listExpenseAccounts,
  listExpenses,
  listExpenseStaff,
  reverseExpense,
  type ExpenseItem,
} from "@/lib/expenses.functions";
import { useSession } from "@/hooks/use-session";
import { PageHeader, PermissionGate } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/format";
import { AmountInWords } from "@/components/ui/amount-in-words";
import { exportToCsv, exportToPdf, type ExportColumn } from "@/lib/export";
import { recentFinancialYears } from "@/lib/fy";
import { downloadExpenseVoucherPdf, printExpenseVoucher } from "@/lib/print";

export const Route = createFileRoute("/_authenticated/expenses")({
  head: () => ({
    meta: [
      { title: "Expense Management | Co-operative Society Management System" },
      {
        name: "description",
        content: "Complete expense history, editing, CPV/BPV payment vouchers, and accounting reconciliation.",
      },
    ],
  }),
  component: () => (
    <PermissionGate
      module="expenses"
      action="view"
      fallback={
        <PermissionGate module="accounting" action="view">
          <ExpensesPage />
        </PermissionGate>
      }
    >
      <ExpensesPage />
    </PermissionGate>
  ),
});

function newIdemKey() {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `exp-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

const INSTRUMENTS = [
  { value: "cash", label: "Cash" },
  { value: "bank_transfer", label: "Bank Transfer" },
  { value: "neft", label: "NEFT" },
  { value: "rtgs", label: "RTGS" },
  { value: "imps", label: "IMPS" },
  { value: "upi", label: "UPI" },
  { value: "cheque", label: "Cheque" },
];

function ExpensesPage() {
  const { session, can, roles } = useSession();
  const queryClient = useQueryClient();
  const isSuperAdmin = roles.includes("super_admin");
  const canCreate = can("expenses", "create") || can("expenses", "manage") || can("accounting", "create");
  const canEdit = isSuperAdmin || can("expenses", "edit") || can("expenses", "manage") || can("accounting", "edit");
  const canCancel = isSuperAdmin || can("expenses", "reverse") || can("expenses", "manage") || can("accounting", "approve");

  const years = recentFinancialYears(5, session?.society?.financial_year_start ?? null);
  const todayIso = new Date().toISOString().slice(0, 10);

  // Date & Filter State
  const [datePreset, setDatePreset] = useState<"all" | "today" | "week" | "month" | "fy" | "custom">("fy");
  const [fyIndex, setFyIndex] = useState("0");
  const [customFrom, setCustomFrom] = useState(() => `${todayIso.slice(0, 7)}-01`);
  const [customTo, setCustomTo] = useState(todayIso);
  const [search, setSearch] = useState("");
  const [selectedAccount, setSelectedAccount] = useState("all");
  const [selectedMode, setSelectedMode] = useState("all");
  const [selectedInstrument, setSelectedInstrument] = useState("all");
  const [selectedStatus, setSelectedStatus] = useState("all");
  const [selectedStaff, setSelectedStaff] = useState("all");
  const [sortBy, setSortBy] = useState<"expense_date" | "amount" | "voucher_number" | "created_at">("expense_date");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const limit = 25;

  const effectiveRange = useMemo(() => {
    if (datePreset === "all") return { from: undefined, to: undefined };
    if (datePreset === "today") return { from: todayIso, to: todayIso };
    if (datePreset === "week") {
      const d = new Date();
      d.setDate(d.getDate() - 6);
      return { from: d.toISOString().slice(0, 10), to: todayIso };
    }
    if (datePreset === "month") return { from: `${todayIso.slice(0, 7)}-01`, to: todayIso };
    if (datePreset === "fy") {
      const fy = years[Number(fyIndex)] ?? years[0]!;
      return { from: fy.start, to: fy.end };
    }
    return { from: customFrom || undefined, to: customTo || undefined };
  }, [datePreset, fyIndex, years, customFrom, customTo, todayIso]);

  // Create Dialog State
  const [openCreate, setOpenCreate] = useState(false);
  const [expDate, setExpDate] = useState(todayIso);
  const [expAccount, setExpAccount] = useState("");
  const [expCategory, setExpCategory] = useState("");
  const [expAmount, setExpAmount] = useState("");
  const [expMode, setExpMode] = useState<"cash" | "bank">("cash");
  const [expInstrument, setExpInstrument] = useState("cash");
  const [expPaidTo, setExpPaidTo] = useState("");
  const [expRef, setExpRef] = useState("");
  const [expRemarks, setExpRemarks] = useState("");
  const [expDocName, setExpDocName] = useState("");
  const [expDocData, setExpDocData] = useState("");
  const [idemKey, setIdemKey] = useState(newIdemKey);

  // Edit Dialog + Confirmation State
  const [editTarget, setEditTarget] = useState<ExpenseItem | null>(null);
  const [editConfirmOpen, setEditConfirmOpen] = useState(false);
  const [editReason, setEditReason] = useState("");

  // Details / History / Journal / Cancel Modals
  const [detailExpenseId, setDetailExpenseId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<"details" | "history" | "journal">("details");
  const [cancelTarget, setCancelTarget] = useState<ExpenseItem | null>(null);
  const [cancelReason, setCancelReason] = useState("");

  const fetchList = useServerFn(listExpenses);
  const fetchAccounts = useServerFn(listExpenseAccounts);
  const fetchStaff = useServerFn(listExpenseStaff);
  const fetchBalance = useServerFn(getExpenseCashBalance);
  const fetchDetails = useServerFn(getExpenseDetails);
  const submitCreate = useServerFn(createExpense);
  const submitEdit = useServerFn(editExpense);
  const submitReverse = useServerFn(reverseExpense);

  const accountsQuery = useQuery({
    queryKey: ["expense-accounts"],
    queryFn: () => fetchAccounts(),
  });
  const staffQuery = useQuery({
    queryKey: ["expense-staff"],
    queryFn: () => fetchStaff(),
  });
  const balanceQuery = useQuery({
    queryKey: ["expense-cash-balance"],
    queryFn: () => fetchBalance(),
    refetchInterval: 30_000,
  });

  const listQuery = useQuery({
    queryKey: [
      "expenses-list",
      effectiveRange.from,
      effectiveRange.to,
      search,
      selectedAccount,
      selectedMode,
      selectedInstrument,
      selectedStatus,
      selectedStaff,
      sortBy,
      sortDir,
      page,
    ],
    queryFn: () =>
      fetchList({
        data: {
          from: effectiveRange.from,
          to: effectiveRange.to,
          search: search.trim() || undefined,
          account_id: selectedAccount,
          payment_mode: selectedMode,
          payment_instrument: selectedInstrument,
          status: selectedStatus,
          staff_id: selectedStaff,
          sort_by: sortBy,
          sort_dir: sortDir,
          page,
          limit,
        },
      }),
  });

  const detailsQuery = useQuery({
    queryKey: ["expense-details", detailExpenseId],
    queryFn: () => fetchDetails({ data: { expense_id: detailExpenseId! } }),
    enabled: Boolean(detailExpenseId),
  });

  const accounts = accountsQuery.data ?? [];
  const staffList = staffQuery.data ?? [];
  const items = listQuery.data?.items ?? [];
  const totals = listQuery.data?.totals;
  const availableCash = balanceQuery.data?.cash ?? totals?.availableCash ?? 0;
  const availableBank = balanceQuery.data?.bank ?? totals?.availableBank ?? 0;

  const invalidateAll = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["expenses-list"] }),
      queryClient.invalidateQueries({ queryKey: ["expense-cash-balance"] }),
      queryClient.invalidateQueries({ queryKey: ["expense-details"] }),
      queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
    ]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_500_000) {
      toast.error("Attachment must be under 1.5 MB");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setExpDocName(file.name);
      setExpDocData(String(reader.result || ""));
    };
    reader.readAsDataURL(file);
  };

  const createMutation = useMutation({
    mutationFn: () =>
      submitCreate({
        data: {
          expense_date: expDate,
          account_id: expAccount,
          expense_category: expCategory,
          amount: Number(expAmount),
          payment_mode: expMode,
          payment_instrument: expInstrument,
          paid_to: expPaidTo,
          reference_no: expRef,
          remarks: expRemarks,
          supporting_doc_name: expDocName,
          supporting_doc_data: expDocData,
          idempotency_key: idemKey,
        },
      }),
    onSuccess: async (res) => {
      toast.success(`Expense recorded — Voucher ${res.voucher_number}`);
      setOpenCreate(false);
      setExpAmount("");
      setExpPaidTo("");
      setExpRef("");
      setExpRemarks("");
      setExpDocName("");
      setExpDocData("");
      setIdemKey(newIdemKey());
      await invalidateAll();
    },
    onError: (err: Error) => toast.error(err.message || "Failed to record expense"),
  });

  const editMutation = useMutation({
    mutationFn: () =>
      submitEdit({
        data: {
          expense_id: editTarget!.id,
          expense_date: expDate,
          account_id: expAccount,
          expense_category: expCategory,
          amount: Number(expAmount),
          payment_mode: expMode,
          payment_instrument: expInstrument,
          paid_to: expPaidTo,
          reference_no: expRef,
          remarks: expRemarks,
          supporting_doc_name: expDocName,
          supporting_doc_data: expDocData,
          edit_reason: editReason.trim(),
        },
      }),
    onSuccess: async (res) => {
      toast.success(`Expense updated — Voucher ${res.voucher_number}`);
      setEditConfirmOpen(false);
      setEditTarget(null);
      setEditReason("");
      await invalidateAll();
    },
    onError: (err: Error) => toast.error(err.message || "Failed to update expense"),
  });

  const cancelMutation = useMutation({
    mutationFn: () =>
      submitReverse({
        data: {
          expense_id: cancelTarget!.id,
          reason: cancelReason.trim(),
          txn_date: todayIso,
        },
      }),
    onSuccess: async (res) => {
      toast.success(`Expense cancelled — ${res.voucher_number}`);
      setCancelTarget(null);
      setCancelReason("");
      await invalidateAll();
    },
    onError: (err: Error) => toast.error(err.message || "Failed to cancel expense"),
  });

  const openEditDialog = (item: ExpenseItem) => {
    setEditTarget(item);
    setExpDate(String(item.expense_date).slice(0, 10));
    setExpAccount(item.account_id);
    setExpCategory(item.expense_category || item.account_name);
    setExpAmount(String(item.amount));
    setExpMode(item.payment_mode);
    setExpInstrument(item.payment_instrument || item.payment_mode);
    setExpPaidTo(item.paid_to || "");
    setExpRef(item.reference_no || "");
    setExpRemarks(item.remarks || "");
    setExpDocName(item.supporting_doc_name || "");
    setExpDocData(item.supporting_doc_data || "");
    setEditReason("");
  };

  // Validate effective available balance on edit (accounting for original reversal)
  const parsedAmount = Number(expAmount || 0);
  const editEffectiveAvailable = editTarget
    ? editTarget.payment_mode === expMode
      ? (expMode === "bank" ? availableBank : availableCash) + Number(editTarget.amount)
      : expMode === "bank"
        ? availableBank
        : availableCash
    : expMode === "bank"
      ? availableBank
      : availableCash;

  const isInsufficient = parsedAmount > editEffectiveAvailable + 0.005;

  const exportColumns: ExportColumn<ExpenseItem>[] = [
    { header: "Expense ID", value: (r) => r.expense_number },
    { header: "Voucher No.", value: (r) => r.voucher_number },
    { header: "Expense Date", value: (r) => r.expense_date },
    { header: "Category", value: (r) => r.expense_category },
    { header: "Account Head", value: (r) => `${r.account_code} - ${r.account_name}` },
    { header: "Description", value: (r) => r.remarks || r.paid_to || "" },
    { header: "Amount", value: (r) => r.amount },
    { header: "Payment Source", value: (r) => (r.payment_mode === "bank" ? "Bank Account (1010)" : "Cash in Hand (1000)") },
    { header: "Payment Mode", value: (r) => r.payment_instrument },
    { header: "Reference No.", value: (r) => r.reference_no || "" },
    { header: "Created By", value: (r) => r.created_by_name || "" },
    { header: "Last Updated By", value: (r) => r.updated_by_name || "" },
    { header: "Status", value: (r) => r.status },
  ];

  const handleExport = async (kind: "csv" | "pdf") => {
    const allRes = await fetchList({
      data: {
        from: effectiveRange.from,
        to: effectiveRange.to,
        search: search.trim() || undefined,
        account_id: selectedAccount,
        payment_mode: selectedMode,
        payment_instrument: selectedInstrument,
        status: selectedStatus,
        staff_id: selectedStaff,
        sort_by: sortBy,
        sort_dir: sortDir,
        page: 1,
        limit: 500,
      },
    });
    const exportRows = allRes.items ?? [];
    const fname = `expenses-${datePreset}-${todayIso}`;
    if (kind === "csv") {
      exportToCsv(fname, exportColumns, exportRows);
    } else {
      exportToPdf(
        {
          societyName: session?.society?.name || "Unity Credit Co-operative Society",
          reportTitle: "Expense History Report",
          range: effectiveRange.from && effectiveRange.to ? `${effectiveRange.from} to ${effectiveRange.to}` : "All History",
        },
        exportColumns,
        exportRows,
      );
    }
  };

  const totalCount = totals?.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / limit));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Expense Management & History"
        description="Complete expense ledger, CPV/BPV payment vouchers, audited editing, and accounting reconciliation."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => void handleExport("csv")}>
              <FileSpreadsheet className="mr-1.5 size-4" /> Excel/CSV
            </Button>
            <Button variant="outline" size="sm" onClick={() => void handleExport("pdf")}>
              <FileText className="mr-1.5 size-4" /> Export PDF
            </Button>
            {canCreate && (
              <Button
                size="sm"
                onClick={() => {
                  setExpDate(todayIso);
                  setExpAccount(accounts[0]?.id ?? "");
                  setExpCategory(accounts[0]?.name ?? "");
                  setExpAmount("");
                  setExpMode("cash");
                  setExpInstrument("cash");
                  setExpPaidTo("");
                  setExpRef("");
                  setExpRemarks("");
                  setExpDocName("");
                  setExpDocData("");
                  setIdemKey(newIdemKey());
                  setOpenCreate(true);
                }}
              >
                <Plus className="mr-1.5 size-4" /> Record Expense
              </Button>
            )}
          </div>
        }
      />

      {/* 5 Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">Total Active Expenses</p>
            <p className="mt-1 text-xl font-bold tabular-nums">{formatCurrency(totals?.totalAmount ?? 0)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
              <Wallet className="size-3.5 text-emerald-600" /> Cash Expenses (1000)
            </p>
            <p className="mt-1 text-xl font-bold tabular-nums">{formatCurrency(totals?.cashTotal ?? 0)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
              <Building className="size-3.5 text-blue-600" /> Bank Expenses (1010)
            </p>
            <p className="mt-1 text-xl font-bold tabular-nums">{formatCurrency(totals?.bankTotal ?? 0)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">Active Transactions</p>
            <p className="mt-1 text-xl font-bold tabular-nums">{totals?.activeCount ?? 0}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-muted-foreground">Cancelled Expenses</p>
            <p className="mt-1 text-xl font-bold text-red-600 tabular-nums">
              {formatCurrency(totals?.reversedAmount ?? 0)} ({totals?.cancelledCount ?? 0})
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Filters & Search */}
      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ["today", "Daily (Today)"],
                ["week", "Weekly"],
                ["month", "Monthly"],
                ["fy", "Financial Year"],
                ["all", "All History"],
                ["custom", "Custom Range"],
              ] as const
            ).map(([k, lbl]) => (
              <Button
                key={k}
                type="button"
                size="sm"
                variant={datePreset === k ? "default" : "outline"}
                onClick={() => { setDatePreset(k); setPage(1); }}
              >
                {lbl}
              </Button>
            ))}

            {datePreset === "fy" && (
              <Select value={fyIndex} onValueChange={(v) => { setFyIndex(v); setPage(1); }}>
                <SelectTrigger className="h-8 w-44 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {years.map((y, idx) => (
                    <SelectItem key={y.label} value={String(idx)}>{y.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            {datePreset === "custom" && (
              <div className="flex flex-wrap items-center gap-2">
                <Input type="date" className="h-8 w-36 text-xs" value={customFrom} onChange={(e) => { setCustomFrom(e.target.value); setPage(1); }} />
                <span className="text-xs text-muted-foreground">to</span>
                <Input type="date" className="h-8 w-36 text-xs" value={customTo} onChange={(e) => { setCustomTo(e.target.value); setPage(1); }} />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <div className="relative lg:col-span-2">
              <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                placeholder="Search ID, voucher, category, amount, ref, payee…"
                className="pl-9"
              />
            </div>

            <select
              className="h-9 rounded-md border bg-background px-2.5 text-xs"
              value={selectedAccount}
              onChange={(e) => { setSelectedAccount(e.target.value); setPage(1); }}
            >
              <option value="all">All Account Heads</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>{a.code} — {a.name}</option>
              ))}
            </select>

            <select
              className="h-9 rounded-md border bg-background px-2.5 text-xs"
              value={selectedMode}
              onChange={(e) => { setSelectedMode(e.target.value); setPage(1); }}
            >
              <option value="all">All Payment Sources</option>
              <option value="cash">Cash in Hand (1000)</option>
              <option value="bank">Bank Account (1010)</option>
            </select>

            <select
              className="h-9 rounded-md border bg-background px-2.5 text-xs"
              value={selectedInstrument}
              onChange={(e) => { setSelectedInstrument(e.target.value); setPage(1); }}
            >
              <option value="all">All Payment Modes</option>
              {INSTRUMENTS.map((i) => (
                <option key={i.value} value={i.value}>{i.label}</option>
              ))}
            </select>

            <select
              className="h-9 rounded-md border bg-background px-2.5 text-xs"
              value={selectedStatus}
              onChange={(e) => { setSelectedStatus(e.target.value); setPage(1); }}
            >
              <option value="all">All Statuses</option>
              <option value="posted">Posted</option>
              <option value="revised">Revised</option>
              <option value="cancelled">Cancelled</option>
            </select>

            <select
              className="h-9 rounded-md border bg-background px-2.5 text-xs"
              value={selectedStaff}
              onChange={(e) => { setSelectedStaff(e.target.value); setPage(1); }}
            >
              <option value="all">All Staff</option>
              {staffList.map((u) => (
                <option key={u.id} value={u.id}>{u.full_name}</option>
              ))}
            </select>

            <div className="flex items-center gap-2 lg:col-span-2">
              <select
                className="h-9 flex-1 rounded-md border bg-background px-2.5 text-xs"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              >
                <option value="expense_date">Sort: Expense Date</option>
                <option value="amount">Sort: Amount</option>
                <option value="voucher_number">Sort: Voucher Number</option>
                <option value="created_at">Sort: Created At</option>
              </select>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSortDir((d) => (d === "desc" ? "asc" : "desc"))}
              >
                {sortDir === "desc" ? "Desc ↓" : "Asc ↑"}
              </Button>
            </div>

            <div className="flex justify-end lg:col-span-3">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearch("");
                  setSelectedAccount("all");
                  setSelectedMode("all");
                  setSelectedInstrument("all");
                  setSelectedStatus("all");
                  setSelectedStaff("all");
                  setPage(1);
                }}
              >
                Clear Filters
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 16-Column Expense History Table */}
      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b bg-muted/50 text-[11px] uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-3 py-3">#</th>
                  <th className="px-3 py-3">Expense ID</th>
                  <th className="px-3 py-3">Voucher No.</th>
                  <th className="px-3 py-3">Date</th>
                  <th className="px-3 py-3">Category</th>
                  <th className="px-3 py-3">Account Head</th>
                  <th className="px-3 py-3">Description</th>
                  <th className="px-3 py-3 text-right">Amount</th>
                  <th className="px-3 py-3">Source</th>
                  <th className="px-3 py-3">Mode</th>
                  <th className="px-3 py-3">Ref No.</th>
                  <th className="px-3 py-3">Created By</th>
                  <th className="px-3 py-3">Created At</th>
                  <th className="px-3 py-3">Updated By</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={16} className="px-4 py-10 text-center text-sm text-muted-foreground">
                      No expenses match the selected filters.
                    </td>
                  </tr>
                ) : (
                  items.map((item, idx) => (
                    <tr key={item.id} className={item.is_reversed ? "bg-red-50/40 dark:bg-red-950/10" : "hover:bg-muted/30"}>
                      <td className="px-3 py-2.5 tabular-nums">{(page - 1) * limit + idx + 1}</td>
                      <td className="px-3 py-2.5 font-mono">{item.expense_number}</td>
                      <td className="px-3 py-2.5 font-mono font-semibold">{item.voucher_number}</td>
                      <td className="px-3 py-2.5 tabular-nums">{formatDate(item.expense_date)}</td>
                      <td className="px-3 py-2.5">{item.expense_category}</td>
                      <td className="px-3 py-2.5">{item.account_code} — {item.account_name}</td>
                      <td className="max-w-44 truncate px-3 py-2.5" title={item.remarks || item.paid_to || ""}>
                        {item.remarks || item.paid_to || "—"}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{formatCurrency(item.amount)}</td>
                      <td className="px-3 py-2.5">{item.payment_mode === "bank" ? "Bank (1010)" : "Cash (1000)"}</td>
                      <td className="px-3 py-2.5 uppercase">{item.payment_instrument}</td>
                      <td className="px-3 py-2.5 font-mono">{item.reference_no || "—"}</td>
                      <td className="px-3 py-2.5">{item.created_by_name || "—"}</td>
                      <td className="px-3 py-2.5 tabular-nums">{formatDateTime(item.created_at)}</td>
                      <td className="px-3 py-2.5">{item.updated_by_name || item.created_by_name || "—"}</td>
                      <td className="px-3 py-2.5">
                        {item.is_reversed ? (
                          <Badge variant="destructive">Cancelled</Badge>
                        ) : item.is_revised ? (
                          <Badge className="bg-blue-600 text-white hover:bg-blue-600">Revised</Badge>
                        ) : (
                          <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">Posted</Badge>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button type="button" variant="ghost" size="icon" className="size-8" aria-label="Expense actions">
                              <MoreHorizontal className="size-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-48">
                            <DropdownMenuItem onClick={() => { setDetailExpenseId(item.id); setDetailTab("details"); }}>
                              <Eye className="mr-2 size-4" /> View Details
                            </DropdownMenuItem>
                            {canEdit && !item.is_reversed && (
                              <DropdownMenuItem onClick={() => openEditDialog(item)}>
                                <Edit3 className="mr-2 size-4" /> Edit Expense
                              </DropdownMenuItem>
                            )}
                            <DropdownMenuItem onClick={() => printExpenseVoucher(session?.society, item)}>
                              <Printer className="mr-2 size-4" /> Print Voucher
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => void downloadExpenseVoucherPdf(session?.society, item)}>
                              <Download className="mr-2 size-4" /> Download PDF
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => { setDetailExpenseId(item.id); setDetailTab("history"); }}>
                              <History className="mr-2 size-4" /> View Edit History
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => { setDetailExpenseId(item.id); setDetailTab("journal"); }}>
                              <BookOpen className="mr-2 size-4" /> View Journal Entry
                            </DropdownMenuItem>
                            {canCancel && !item.is_reversed && (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  className="text-destructive focus:text-destructive"
                                  onClick={() => { setCancelTarget(item); setCancelReason(""); }}
                                >
                                  <Undo2 className="mr-2 size-4" /> Cancel Expense
                                </DropdownMenuItem>
                              </>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between border-t px-4 py-3 text-xs text-muted-foreground">
            <span>
              Page {page} of {totalPages} ({totalCount} total matching records)
            </span>
            <div className="flex gap-2">
              <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                Previous
              </Button>
              <Button type="button" variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>
                Next
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Record / Edit Expense Dialog */}
      <Dialog
        open={openCreate || Boolean(editTarget)}
        onOpenChange={(o) => {
          if (!o) {
            setOpenCreate(false);
            setEditTarget(null);
            setEditConfirmOpen(false);
          }
        }}
      >
        <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editTarget ? `Edit Expense — ${editTarget.expense_number}` : "Record Expense"}</DialogTitle>
            <DialogDescription>
              {editTarget
                ? "Financial changes create an audited reversal & replacement journal without overwriting history."
                : "Generates a sequential CPV/BPV payment voucher and balanced double-entry journal."}
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
            <div>
              <Label>Expense Date *</Label>
              <Input type="date" className="mt-1" value={expDate} onChange={(e) => setExpDate(e.target.value)} />
            </div>

            <div>
              <Label>Expense Account Head *</Label>
              <select
                className="mt-1 h-9 w-full rounded-md border bg-background px-3 text-sm"
                value={expAccount}
                onChange={(e) => {
                  setExpAccount(e.target.value);
                  const found = accounts.find((a) => a.id === e.target.value);
                  if (found) setExpCategory(found.name);
                }}
              >
                <option value="">Select Account Head</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.code} — {a.name}</option>
                ))}
              </select>
            </div>

            <div>
              <Label>Expense Category</Label>
              <Input className="mt-1" value={expCategory} onChange={(e) => setExpCategory(e.target.value)} placeholder="Category name" />
            </div>

            <div>
              <Label>Amount (₹) *</Label>
              <Input type="number" min="0.01" step="0.01" className="mt-1" value={expAmount} onChange={(e) => setExpAmount(e.target.value)} />
              {parsedAmount > 0 && <AmountInWords value={parsedAmount} />}
            </div>

            <div>
              <Label>Payment Source *</Label>
              <select
                className="mt-1 h-9 w-full rounded-md border bg-background px-3 text-sm"
                value={expMode}
                onChange={(e) => {
                  const m = e.target.value as "cash" | "bank";
                  setExpMode(m);
                  if (m === "cash") setExpInstrument("cash");
                  else if (expInstrument === "cash") setExpInstrument("bank_transfer");
                }}
              >
                <option value="cash">Cash in Hand (1000) — Avail: {formatCurrency(availableCash)}</option>
                <option value="bank">Bank Account (1010) — Avail: {formatCurrency(availableBank)}</option>
              </select>
            </div>

            <div>
              <Label>Payment Mode</Label>
              <select
                className="mt-1 h-9 w-full rounded-md border bg-background px-3 text-sm"
                value={expInstrument}
                onChange={(e) => setExpInstrument(e.target.value)}
              >
                {INSTRUMENTS.map((i) => (
                  <option key={i.value} value={i.value}>{i.label}</option>
                ))}
              </select>
            </div>

            <div>
              <Label>Payee / Paid To</Label>
              <Input className="mt-1" value={expPaidTo} onChange={(e) => setExpPaidTo(e.target.value)} placeholder="Recipient name" />
            </div>

            <div>
              <Label>Transaction / Bill Reference</Label>
              <Input className="mt-1" value={expRef} onChange={(e) => setExpRef(e.target.value)} placeholder="UTR / Cheque / Bill No." />
            </div>

            <div className="sm:col-span-2">
              <Label>Description / Remarks</Label>
              <Textarea className="mt-1" rows={2} value={expRemarks} onChange={(e) => setExpRemarks(e.target.value)} placeholder="Expense particulars…" />
            </div>

            <div className="sm:col-span-2">
              <Label>Supporting Document (Optional, max 1.5 MB)</Label>
              <Input type="file" accept="image/*,.pdf" className="mt-1" onChange={handleFileUpload} />
              {expDocName && <p className="mt-1 text-xs text-muted-foreground">Attached: {expDocName}</p>}
            </div>

            {editTarget && (
              <div className="sm:col-span-2">
                <Label>Mandatory Edit Reason *</Label>
                <Textarea
                  className="mt-1"
                  rows={2}
                  value={editReason}
                  onChange={(e) => setEditReason(e.target.value)}
                  placeholder="Explain why this expense record is being corrected (min 5 characters)…"
                />
              </div>
            )}

            <div className="sm:col-span-2 rounded-md border bg-muted/40 p-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span>Available {expMode === "bank" ? "Bank (1010)" : "Cash in Hand (1000)"} Balance{editTarget ? " (incl. reversal)" : ""}:</span>
                <strong className={isInsufficient ? "text-destructive" : "text-emerald-700"}>
                  {formatCurrency(editEffectiveAvailable)}
                </strong>
              </div>
              {isInsufficient && (
                <p className="mt-1 flex items-center gap-1 text-destructive">
                  <AlertCircle className="size-3.5" /> Insufficient balance in selected payment source. Entry blocked.
                </p>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => { setOpenCreate(false); setEditTarget(null); }}
            >
              Cancel
            </Button>
            {editTarget ? (
              <Button
                type="button"
                disabled={!expAccount || parsedAmount <= 0 || isInsufficient || editReason.trim().length < 5}
                onClick={() => setEditConfirmOpen(true)}
              >
                Review &amp; Confirm Changes
              </Button>
            ) : (
              <Button
                type="button"
                disabled={!expAccount || parsedAmount <= 0 || isInsufficient || createMutation.isPending}
                onClick={() => createMutation.mutate()}
              >
                {createMutation.isPending ? "Recording…" : "Save & Generate Voucher"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Confirmation (Original vs Updated Comparison) */}
      <Dialog open={editConfirmOpen} onOpenChange={setEditConfirmOpen}>
        <DialogContent className="max-h-[90vh] max-w-md overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Confirm Expense Correction</DialogTitle>
            <DialogDescription>
              Verify original vs updated values before posting the audited correction.
            </DialogDescription>
          </DialogHeader>
          {editTarget && (
            <div className="space-y-2 rounded-md border p-3 text-xs">
              <div className="grid grid-cols-3 font-semibold border-b pb-1">
                <span>Field</span>
                <span>Original</span>
                <span>Updated</span>
              </div>
              <div className="grid grid-cols-3">
                <span className="text-muted-foreground">Date</span>
                <span>{formatDate(editTarget.expense_date)}</span>
                <span className="font-semibold">{formatDate(expDate)}</span>
              </div>
              <div className="grid grid-cols-3">
                <span className="text-muted-foreground">Amount</span>
                <span>{formatCurrency(editTarget.amount)}</span>
                <span className="font-semibold">{formatCurrency(parsedAmount)}</span>
              </div>
              <div className="grid grid-cols-3">
                <span className="text-muted-foreground">Source</span>
                <span className="uppercase">{editTarget.payment_mode}</span>
                <span className="font-semibold uppercase">{expMode}</span>
              </div>
              <div className="grid grid-cols-3">
                <span className="text-muted-foreground">Account</span>
                <span>{editTarget.account_name}</span>
                <span className="font-semibold">{accounts.find((a) => a.id === expAccount)?.name || "—"}</span>
              </div>
              <div className="pt-2 border-t">
                <span className="text-muted-foreground">Reason:</span> <span className="font-medium">{editReason}</span>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setEditConfirmOpen(false)}>Back</Button>
            <Button type="button" disabled={editMutation.isPending} onClick={() => editMutation.mutate()}>
              <CheckCircle2 className="mr-1.5 size-4" />
              {editMutation.isPending ? "Updating…" : "Confirm & Post Correction"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Complete Details / Edit History / Journal Modal */}
      <Dialog open={Boolean(detailExpenseId)} onOpenChange={(o) => { if (!o) setDetailExpenseId(null); }}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {detailsQuery.data?.expense
                ? `${detailsQuery.data.expense.expense_number} — ${detailsQuery.data.expense.voucher_number}`
                : "Expense Record"}
            </DialogTitle>
          </DialogHeader>

          <div className="flex flex-wrap gap-2 border-b pb-2">
            <Button size="sm" variant={detailTab === "details" ? "default" : "outline"} onClick={() => setDetailTab("details")}>
              Complete Details
            </Button>
            <Button size="sm" variant={detailTab === "history" ? "default" : "outline"} onClick={() => setDetailTab("history")}>
              Edit &amp; Voucher History
            </Button>
            <Button size="sm" variant={detailTab === "journal" ? "default" : "outline"} onClick={() => setDetailTab("journal")}>
              Journal Entry
            </Button>
          </div>

          {detailsQuery.data && detailTab === "details" && (
            <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
              <div><span className="text-muted-foreground">Expense ID:</span> <p className="font-mono font-semibold">{detailsQuery.data.expense.expense_number}</p></div>
              <div><span className="text-muted-foreground">Voucher Number:</span> <p className="font-mono font-semibold">{detailsQuery.data.expense.voucher_number}</p></div>
              <div><span className="text-muted-foreground">Expense Date:</span> <p>{formatDate(detailsQuery.data.expense.expense_date)}</p></div>
              <div><span className="text-muted-foreground">Status:</span> <p className="capitalize font-semibold">{detailsQuery.data.expense.status}</p></div>
              <div><span className="text-muted-foreground">Category:</span> <p>{detailsQuery.data.expense.expense_category}</p></div>
              <div><span className="text-muted-foreground">Account Head:</span> <p>{detailsQuery.data.expense.account_code} — {detailsQuery.data.expense.account_name}</p></div>
              <div><span className="text-muted-foreground">Amount:</span> <p className="font-bold">{formatCurrency(detailsQuery.data.expense.amount)}</p></div>
              <div><span className="text-muted-foreground">Payment Source / Mode:</span> <p className="uppercase">{detailsQuery.data.expense.payment_mode} / {detailsQuery.data.expense.payment_instrument}</p></div>
              <div><span className="text-muted-foreground">Payee:</span> <p>{detailsQuery.data.expense.paid_to || "—"}</p></div>
              <div><span className="text-muted-foreground">Reference No.:</span> <p>{detailsQuery.data.expense.reference_no || "—"}</p></div>
              <div><span className="text-muted-foreground">Created By:</span> <p>{detailsQuery.data.expense.created_by_name || "—"} ({formatDateTime(detailsQuery.data.expense.created_at)})</p></div>
              <div><span className="text-muted-foreground">Last Updated By:</span> <p>{detailsQuery.data.expense.updated_by_name || "—"}</p></div>
              <div className="col-span-2"><span className="text-muted-foreground">Description / Remarks:</span> <p>{detailsQuery.data.expense.remarks || "—"}</p></div>
              {detailsQuery.data.expense.supporting_doc_data && (
                <div className="col-span-2 rounded border p-2">
                  <p className="font-semibold mb-1">Supporting Document: {detailsQuery.data.expense.supporting_doc_name}</p>
                  <a
                    href={detailsQuery.data.expense.supporting_doc_data}
                    download={detailsQuery.data.expense.supporting_doc_name || "attachment"}
                    className="text-primary underline"
                  >
                    Download Attachment
                  </a>
                </div>
              )}
            </div>
          )}

          {detailsQuery.data && detailTab === "history" && (
            <div className="max-h-80 space-y-2 overflow-y-auto text-xs">
              {detailsQuery.data.revisions.length === 0 ? (
                <p className="py-4 text-center text-muted-foreground">No revision records found.</p>
              ) : (
                detailsQuery.data.revisions.map((rv) => (
                  <div key={rv.id} className="rounded border p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">Rev #{rv.revision_no}</Badge>
                        <span className="font-mono font-semibold">{rv.voucher_number}</span>
                        {rv.is_superseded && <Badge variant="secondary">Superseded</Badge>}
                      </div>
                      <span className="text-muted-foreground">
                        {rv.edited_by_name || "Staff"} • {formatDateTime(rv.created_at)}
                      </span>
                    </div>
                    {rv.edit_reason && <p><strong>Reason:</strong> {rv.edit_reason}</p>}
                    <div className="flex flex-wrap gap-3 text-[11px] text-muted-foreground">
                      {rv.original_journal_ref && <span>Original JV: {rv.original_journal_ref}</span>}
                      {rv.reversal_journal_ref && <span>Reversal JV: {rv.reversal_journal_ref}</span>}
                      {rv.replacement_journal_ref && <span>Replacement JV: {rv.replacement_journal_ref}</span>}
                    </div>
                    {rv.new_values && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-6 px-2 text-[11px]"
                        onClick={() =>
                          printExpenseVoucher(session?.society, {
                            expense_number: String(rv.new_values?.['expense_number'] || detailsQuery.data!.expense.expense_number),
                            voucher_number: rv.voucher_number,
                            expense_date: String(rv.new_values?.['expense_date'] || detailsQuery.data!.expense.expense_date),
                            account_code: String(rv.new_values?.['account_code'] || ""),
                            account_name: String(rv.new_values?.['account_name'] || ""),
                            amount: Number(rv.new_values?.['amount'] || 0),
                            payment_mode: String(rv.new_values?.['payment_mode'] || "cash"),
                            payment_instrument: String(rv.new_values?.['payment_instrument'] || "cash"),
                            paid_to: rv.new_values?.['paid_to'] ? String(rv.new_values['paid_to']) : null,
                            reference_no: rv.new_values?.['reference_no'] ? String(rv.new_values['reference_no']) : null,
                            remarks: rv.new_values?.['remarks'] ? String(rv.new_values['remarks']) : null,
                            created_by_name: rv.edited_by_name,
                            is_superseded: rv.is_superseded,
                            is_reversed: rv.edit_type === "cancel",
                          })
                        }
                      >
                        <Printer className="mr-1 size-3" /> View / Print Version {rv.voucher_number}
                      </Button>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {detailsQuery.data && detailTab === "journal" && (
            <div className="space-y-2 text-xs">
              <p>
                <strong>Active Journal Reference:</strong>{" "}
                <span className="font-mono">{detailsQuery.data.expense.journal_voucher_number || "—"}</span>
              </p>
              <div className="overflow-x-auto">
              <table className="w-full border text-left">
                <thead className="bg-muted/50">
                  <tr>
                    <th className="p-2">Account</th>
                    <th className="p-2">Narration</th>
                    <th className="p-2 text-right">Debit</th>
                    <th className="p-2 text-right">Credit</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {detailsQuery.data.journal_lines.map((jl, i) => (
                    <tr key={i}>
                      <td className="p-2">{jl.account_code} — {jl.account_name}</td>
                      <td className="p-2">{jl.narration || "—"}</td>
                      <td className="p-2 text-right tabular-nums">{formatCurrency(jl.debit)}</td>
                      <td className="p-2 text-right tabular-nums">{formatCurrency(jl.credit)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDetailExpenseId(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cancel Expense Dialog */}
      <Dialog open={Boolean(cancelTarget)} onOpenChange={(o) => { if (!o) setCancelTarget(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancel Expense — {cancelTarget?.voucher_number}</DialogTitle>
            <DialogDescription>
              Posts an audited reversal journal entry and marks the expense &amp; voucher as Cancelled. Original records are preserved.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 text-sm">
            <Label>Mandatory Cancellation Reason *</Label>
            <Textarea
              rows={3}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Enter reason for cancelling this expense (min 5 characters)…"
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setCancelTarget(null)}>Back</Button>
            <Button
              type="button"
              variant="destructive"
              disabled={cancelReason.trim().length < 5 || cancelMutation.isPending}
              onClick={() => cancelMutation.mutate()}
            >
              <RotateCcw className="mr-1.5 size-4" />
              {cancelMutation.isPending ? "Cancelling…" : "Confirm Cancellation"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
