import { useState, useId } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { api } from "@/lib/api";
import {
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  Plus,
  Printer,
  Receipt,
  RotateCcw,
  Search,
  Undo2,
  Wallet,
  Building,
  AlertCircle,
  CheckCircle2,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import {
  listExpenses,
  listExpenseAccounts,
  getExpenseCashBalance,
  createExpense,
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
  DialogTrigger,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatCurrency, formatDate } from "@/lib/format";
import { AmountInWords } from "@/components/ui/amount-in-words";
import { exportToCsv, exportToPdf, type ExportColumn } from "@/lib/export";
import { recentFinancialYears } from "@/lib/fy";
import { printExpenseVoucher } from "@/lib/print";

export const Route = createFileRoute("/_authenticated/expenses")({
  head: () => ({
    meta: [
      { title: "Expense Management | Co-operative Society Management System" },
      {
        name: "description",
        content: "Record society expenses, automatic voucher generation, double-entry posting, and cash book validation.",
      },
      { property: "og:title", content: "Expense Entry Module" },
      {
        property: "og:description",
        content: "Record expenses, print payment vouchers, track cash/bank disbursements and reverse entries.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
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

function ExpensesPage() {
  const { session, can } = useSession();
  const queryClient = useQueryClient();

  const years = recentFinancialYears(5, session?.society?.financial_year_start ?? null);
  const [fyIndex, setFyIndex] = useState("0");
  const fy = years[Number(fyIndex)] ?? years[0]!;

  const [search, setSearch] = useState("");
  const [selectedAccount, setSelectedAccount] = useState("all");
  const [selectedMode, setSelectedMode] = useState("all");

  // Record Expense Dialog State
  const [openCreate, setOpenCreate] = useState(false);
  const [expenseDate, setExpenseDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [accountId, setAccountId] = useState("");
  const [amount, setAmount] = useState("");
  const [paymentMode, setPaymentMode] = useState<"cash" | "bank">("cash");
  const [paidTo, setPaidTo] = useState("");
  const [referenceNo, setReferenceNo] = useState("");
  const [remarks, setRemarks] = useState("");

  // Reversal Dialog State
  const [reversalTarget, setReversalTarget] = useState<ExpenseItem | null>(null);
  const [reversalReason, setReversalReason] = useState("");
  const [reversalDate, setReversalDate] = useState(() => new Date().toISOString().slice(0, 10));

  // Server functions
  const fetchExpenses = useServerFn(listExpenses);
  const fetchAccounts = useServerFn(listExpenseAccounts);
  const fetchCashBalance = useServerFn(getExpenseCashBalance);
  const submitExpense = useServerFn(createExpense);
  const submitReversal = useServerFn(reverseExpense);

  const { data: accountsData } = useQuery({
    queryKey: ["expense-accounts"],
    queryFn: () =>
      typeof window !== "undefined"
        ? api.get<Awaited<ReturnType<typeof fetchAccounts>>>("/expenses/accounts")
        : fetchAccounts({}),
  });

  const { data: cashData, isLoading: cashLoading, isError: cashError, refetch: refetchCash } = useQuery({
    queryKey: ["expense-cash-balance"],
    queryFn: () =>
      typeof window !== "undefined"
        ? api.get<Awaited<ReturnType<typeof fetchCashBalance>>>("/expenses/cash-balance")
        : fetchCashBalance({}),
  });

  const expensesQuery = useQuery({
    queryKey: ["expenses", fy.start, fy.end, search, selectedAccount, selectedMode],
    queryFn: () => {
      const payload = {
        from: fy.start,
        to: fy.end,
        search: search.trim() || undefined,
        account_id: selectedAccount !== "all" ? selectedAccount : undefined,
        payment_mode: selectedMode !== "all" ? selectedMode : undefined,
      };
      return typeof window !== "undefined"
        ? api.post<Awaited<ReturnType<typeof fetchExpenses>>>("/expenses/list", payload)
        : fetchExpenses({ data: payload });
    },
  });

  const accounts = accountsData ?? [];
  const rows = expensesQuery.data?.items ?? [];
  const totals = expensesQuery.data?.totals ?? {
    totalAmount: 0,
    reversedAmount: 0,
    cashTotal: 0,
    bankTotal: 0,
    count: 0,
    availableCash: 0,
  };

  const liveCash = cashData?.cash ?? totals.availableCash;
  const liveBank = cashData?.bank ?? 0;
  const selectedAvailable = paymentMode === "cash" ? liveCash : liveBank;
  const numAmount = Number(amount) || 0;
  const isBalanceInsufficient = !cashLoading && !cashError && numAmount > 0 && numAmount > selectedAvailable;

  const createMutation = useMutation({
    mutationFn: (values: {
      expense_date: string;
      account_id: string;
      amount: number;
      payment_mode: "cash" | "bank";
      paid_to: string;
      reference_no: string;
      remarks: string;
    }) => submitExpense({ data: values }),
    onSuccess: (res) => {
      toast.success(`Expense voucher ${res.voucher_number} recorded successfully!`, {
        action: {
          label: "Print Voucher",
          onClick: () => {
            const acc = accounts.find((a) => a.id === accountId);
            printExpenseVoucher(session?.society, {
              voucher_number: res.voucher_number,
              expense_date: res.expense_date,
              account_name: acc?.name ?? res.account_name,
              account_code: acc?.code,
              amount: res.amount,
              payment_mode: paymentMode,
              paid_to: paidTo,
              reference_no: res.reference_no || referenceNo || `REF-${res.voucher_number}`,
              remarks,
              created_by_name: session?.profile?.full_name,
            });
          },
        },
      });
      setOpenCreate(false);
      resetForm();
      queryClient.invalidateQueries({ queryKey: ["expenses"] });
      queryClient.invalidateQueries({ queryKey: ["expense-cash-balance"] });
      queryClient.invalidateQueries({ queryKey: ["wallet-summary"] });
      queryClient.invalidateQueries({ queryKey: ["trial-balance"] });
      queryClient.invalidateQueries({ queryKey: ["journal"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (err: any) => {
      toast.error(err.message || "Failed to record expense");
    },
  });

  const reverseMutation = useMutation({
    mutationFn: (values: { expense_id: string; reason: string; txn_date: string }) =>
      submitReversal({ data: values }),
    onSuccess: (res) => {
      toast.success(`Expense voucher ${res.voucher_number} has been reversed.`);
      setReversalTarget(null);
      setReversalReason("");
      queryClient.invalidateQueries({ queryKey: ["expenses"] });
      queryClient.invalidateQueries({ queryKey: ["expense-cash-balance"] });
      queryClient.invalidateQueries({ queryKey: ["wallet-summary"] });
      queryClient.invalidateQueries({ queryKey: ["trial-balance"] });
      queryClient.invalidateQueries({ queryKey: ["journal"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["corrections"] });
    },
    onError: (err: any) => {
      toast.error(err.message || "Failed to reverse expense");
    },
  });

  function handleAutoGenerateRefNo() {
    const d = new Date(expenseDate || new Date());
    const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
    const rand = Math.floor(1000 + Math.random() * 9000);
    setReferenceNo(`BILL-${ymd}-${rand}`);
  }

  function resetForm() {
    setExpenseDate(new Date().toISOString().slice(0, 10));
    setAccountId("");
    setAmount("");
    setPaymentMode("cash");
    setPaidTo("");
    setReferenceNo("");
    setRemarks("");
  }

  function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!accountId) {
      toast.error("Please select an expense account");
      return;
    }
    if (numAmount <= 0) {
      toast.error("Please enter an amount greater than zero");
      return;
    }
    if (isBalanceInsufficient) {
      toast.error(
        `Insufficient ${paymentMode === "cash" ? "Cash in Hand" : "Bank balance"}. Available: ${formatCurrency(selectedAvailable)}, Required: ${formatCurrency(numAmount)}.`,
      );
      return;
    }

    createMutation.mutate({
      expense_date: expenseDate,
      account_id: accountId,
      amount: numAmount,
      payment_mode: paymentMode,
      paid_to: paidTo.trim(),
      reference_no: referenceNo.trim(),
      remarks: remarks.trim(),
    });
  }

  function handleReverseSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!reversalTarget) return;
    if (reversalReason.trim().length < 5) {
      toast.error("Please provide a valid reason (minimum 5 characters)");
      return;
    }
    reverseMutation.mutate({
      expense_id: reversalTarget.id,
      reason: reversalReason.trim(),
      txn_date: reversalDate,
    });
  }

  const exportColumns: ExportColumn<ExpenseItem>[] = [
    { header: "Date", value: (r) => formatDate(r.expense_date) },
    { header: "Voucher No.", value: (r) => r.voucher_number },
    { header: "Account Head", value: (r) => `${r.account_code ? `[${r.account_code}] ` : ""}${r.account_name}` },
    { header: "Paid To", value: (r) => r.paid_to ?? "—" },
    { header: "Mode", value: (r) => r.payment_mode.toUpperCase() },
    { header: "Bill/Ref No.", value: (r) => r.reference_no ?? "—" },
    { header: "Remarks", value: (r) => r.remarks ?? "—" },
    { header: "Amount", value: (r) => r.amount },
    { header: "Status", value: (r) => (r.is_reversed ? `REVERSED (${r.reversal_reason ?? ""})` : "Active") },
    { header: "Entered By", value: (r) => r.created_by_name ?? "—" },
  ];

  const canManage = can("expenses", "manage") || can("expenses", "create") || can("accounting", "manage");
  const canReverse = can("expenses", "reverse") || can("expenses", "manage") || can("accounting", "approve");

  return (
    <>
      <PageHeader
        title="Expense Register"
        description="Record operating and administrative expenses with automatic double-entry journal vouchers and cash-in-hand validation."
        actions={
          <div className="flex flex-wrap items-center gap-2">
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

            <Button
              variant="outline"
              size="sm"
              onClick={() => exportToCsv(`expenses-${fy.label}`, exportColumns, rows)}
            >
              <FileSpreadsheet className="mr-2 size-4 text-emerald-600" /> Excel/CSV
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                exportToPdf(
                  {
                    societyName: session?.society?.name ?? "Unity Co-operative Society Ltd.",
                    reportTitle: `Expenses Register (${fy.label})`,
                    range: `${formatDate(fy.start)} to ${formatDate(fy.end)}`,
                    generatedBy: session?.profile?.full_name ?? undefined,
                  },
                  exportColumns,
                  rows,
                )
              }
            >
              <FileText className="mr-2 size-4 text-rose-600" /> PDF
            </Button>

            {canManage && (
              <Dialog open={openCreate} onOpenChange={(o) => { setOpenCreate(o); if (o) refetchCash(); }}>
                <DialogTrigger asChild>
                  <Button className="bg-primary text-primary-foreground shadow-sm">
                    <Plus className="mr-2 size-4" /> Record Expense
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-lg">
                  <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                      <Receipt className="size-5 text-primary" /> Record New Expense
                    </DialogTitle>
                    <DialogDescription>
                      Debits the chosen expense account and credits Cash or Bank automatically.
                    </DialogDescription>
                  </DialogHeader>

                  <form onSubmit={handleCreateSubmit} className="space-y-4 pt-2">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <Label htmlFor="expense-date">Expense Date *</Label>
                        <Input
                          id="expense-date"
                          type="date"
                          required
                          value={expenseDate}
                          onChange={(e) => setExpenseDate(e.target.value)}
                        />
                      </div>
                      <div>
                        <Label htmlFor="payment-mode">Payment Mode *</Label>
                        <Select
                          value={paymentMode}
                          onValueChange={(v) => setPaymentMode(v as "cash" | "bank")}
                        >
                          <SelectTrigger id="payment-mode">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="cash">💵 Cash in Hand</SelectItem>
                            <SelectItem value="bank">🏦 Bank Account</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <AmountInWords value={amount} />
                    </div>

                    <div
                      className={`flex items-center justify-between rounded-md border p-2.5 text-xs ${
                        isBalanceInsufficient
                          ? "border-destructive/40 bg-destructive/10 text-destructive"
                          : "border-primary/20 bg-primary/5 text-primary"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        {paymentMode === "cash" ? (
                          <Wallet className="size-4 shrink-0" />
                        ) : (
                          <Building className="size-4 shrink-0" />
                        )}
                        <span>
                          Available {paymentMode === "cash" ? "Cash in Hand" : "Bank Balance"}:{" "}
                          <strong>
                            {cashLoading
                              ? "Loading…"
                              : cashError
                                ? "Unavailable"
                                : formatCurrency(selectedAvailable)}
                          </strong>
                        </span>
                      </div>
                      {isBalanceInsufficient && (
                        <span className="font-semibold text-destructive">
                          ⚠️ Insufficient {paymentMode === "cash" ? "cash" : "bank"}!
                        </span>
                      )}
                    </div>

                    <div>
                      <Label htmlFor="expense-account">Account Head (Expense / Fixed Asset) *</Label>
                      <Select value={accountId} onValueChange={setAccountId}>
                        <SelectTrigger id="expense-account">
                          <SelectValue placeholder="Select expense or fixed asset head..." />
                        </SelectTrigger>
                        <SelectContent className="max-h-60">
                          {accounts.map((acc) => (
                            <SelectItem key={acc.id} value={acc.id}>
                              {acc.name} ({acc.code}){acc.account_type === "asset" ? " • Fixed Asset" : ""}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div>
                      <Label htmlFor="expense-amount">Amount (₹) *</Label>
                      <div className="relative">
                        <span className="absolute left-3 top-2.5 text-sm font-semibold text-muted-foreground">₹</span>
                        <Input
                          id="expense-amount"
                          type="number"
                          step="0.01"
                          min="0.01"
                          required
                          placeholder="0.00"
                          className="pl-7 font-medium tabular-nums"
                          value={amount}
                          onChange={(e) => setAmount(e.target.value)}
                        />
                      </div>
                      <AmountInWords value={amount} />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <Label htmlFor="paid-to">Paid To (Beneficiary / Vendor)</Label>
                        <Input
                          id="paid-to"
                          placeholder="e.g. Landlord, Office Mart"
                          value={paidTo}
                          onChange={(e) => setPaidTo(e.target.value)}
                        />
                      </div>
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <Label htmlFor="ref-no">Bill / Reference No.</Label>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={handleAutoGenerateRefNo}
                            className="h-6 px-1.5 text-xs text-primary hover:text-primary/90 flex items-center gap-1 font-medium"
                            title="Auto generate Bill / Reference Number"
                          >
                            <Sparkles className="size-3" /> Auto Generate
                          </Button>
                        </div>
                        <Input
                          id="ref-no"
                          placeholder="e.g. INV-9842 or auto-generated"
                          value={referenceNo}
                          onChange={(e) => setReferenceNo(e.target.value)}
                        />
                        <p className="mt-1 text-[11px] text-muted-foreground">
                          Click "Auto Generate" or leave empty to auto-assign from voucher.
                        </p>
                      </div>
                      <AmountInWords value={amount} />
                    </div>

                    <div>
                      <Label htmlFor="remarks">Narration / Remarks</Label>
                      <Textarea
                        id="remarks"
                        rows={2}
                        placeholder="Details of the payment..."
                        value={remarks}
                        onChange={(e) => setRemarks(e.target.value)}
                      />
                    </div>

                    {isBalanceInsufficient && (
                      <p className="rounded bg-destructive/10 p-2 text-xs font-medium text-destructive">
                        Cannot record expense: The entered amount ({formatCurrency(numAmount)}) exceeds the available{" "}
                        {paymentMode === "cash" ? "cash in hand" : "bank balance"} ({formatCurrency(selectedAvailable)}).
                      </p>
                    )}

                    <DialogFooter className="pt-2">
                      <Button type="button" variant="outline" onClick={() => setOpenCreate(false)}>
                        Cancel
                      </Button>
                      <Button
                        type="submit"
                        loading={createMutation.isPending}
                        loadingText="Posting…"
                        disabled={createMutation.isPending || isBalanceInsufficient || !accountId || numAmount <= 0}
                      >
                        Record &amp; Post Voucher
                      </Button>
                    </DialogFooter>
                  </form>
                </DialogContent>
              </Dialog>
            )}
          </div>
        }
      />

      {/* Summary KPI Cards */}
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs uppercase tracking-wide font-medium">Total Expenses</span>
              <Receipt className="size-4 text-primary" />
            </div>
            <p className="mt-2 text-2xl font-bold tabular-nums text-foreground">
              {formatCurrency(totals.totalAmount)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {totals.count} voucher(s) in {fy.label}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs uppercase tracking-wide font-medium">Cash Paid</span>
              <Wallet className="size-4 text-emerald-600" />
            </div>
            <p className="mt-2 text-2xl font-bold tabular-nums text-emerald-700">
              {formatCurrency(totals.cashTotal)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">Disbursed via Cash in Hand</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs uppercase tracking-wide font-medium">Bank Paid</span>
              <Building className="size-4 text-sky-600" />
            </div>
            <p className="mt-2 text-2xl font-bold tabular-nums text-sky-700">
              {formatCurrency(totals.bankTotal)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">Disbursed via Bank Transfer</p>
          </CardContent>
        </Card>

        <Card className="border-primary/30 bg-primary/5">
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-primary">
              <span className="text-xs uppercase tracking-wide font-medium">Available Cash</span>
              <Wallet className="size-4" />
            </div>
            <p className="mt-2 text-2xl font-bold tabular-nums text-primary">
              {formatCurrency(liveCash)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">Live Cash in Hand Balance</p>
          </CardContent>
        </Card>
      </div>

      {/* Filter and Search Bar */}
      <Card className="mb-4">
        <CardContent className="p-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-56 flex-1">
              <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
              <Input
                placeholder="Search voucher #, paid to, bill #, category, remarks..."
                className="pl-9 text-sm"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <Select value={selectedAccount} onValueChange={setSelectedAccount}>
              <SelectTrigger className="w-60">
                <SelectValue placeholder="All Categories" />
              </SelectTrigger>
              <SelectContent className="max-h-56">
                <SelectItem value="all">All Heads (Expense & Asset)</SelectItem>
                {accounts.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.name} ({a.code})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={selectedMode} onValueChange={setSelectedMode}>
              <SelectTrigger className="w-36">
                <SelectValue placeholder="All Modes" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Modes</SelectItem>
                <SelectItem value="cash">Cash Only</SelectItem>
                <SelectItem value="bank">Bank Only</SelectItem>
              </SelectContent>
            </Select>

            {(search || selectedAccount !== "all" || selectedMode !== "all") && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearch("");
                  setSelectedAccount("all");
                  setSelectedMode("all");
                }}
              >
                Reset
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Expense List Table */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base font-semibold">
              Vouchers ({rows.length})
            </CardTitle>
            {totals.reversedAmount > 0 && (
              <span className="text-xs text-muted-foreground">
                Reversed: <span className="font-semibold text-rose-600">{formatCurrency(totals.reversedAmount)}</span>
              </span>
            )}
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="p-3 text-left">Date</th>
                  <th className="p-3 text-left">Voucher No.</th>
                  <th className="p-3 text-left">Expense Account</th>
                  <th className="p-3 text-left">Paid To</th>
                  <th className="p-3 text-left">Bill / Ref</th>
                  <th className="p-3 text-center">Mode</th>
                  <th className="p-3 text-right">Amount</th>
                  <th className="p-3 text-center">Status</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((row) => (
                  <tr
                    key={row.id}
                    className={`hover:bg-muted/40 transition-colors ${
                      row.is_reversed ? "bg-muted/20 opacity-75" : ""
                    }`}
                  >
                    <td className="p-3 whitespace-nowrap">{formatDate(row.expense_date)}</td>
                    <td className="p-3 font-mono font-medium text-primary">
                      {row.voucher_number}
                    </td>
                    <td className="p-3">
                      <span className="font-medium text-foreground">{row.account_name}</span>
                      {row.remarks && (
                        <p className="line-clamp-1 text-xs text-muted-foreground">{row.remarks}</p>
                      )}
                    </td>
                    <td className="p-3 text-muted-foreground">{row.paid_to || "—"}</td>
                    <td className="p-3 font-mono text-xs text-muted-foreground">
                      {row.reference_no || "—"}
                    </td>
                    <td className="p-3 text-center">
                      <Badge
                        variant="outline"
                        className={
                          row.payment_mode === "cash"
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                            : "border-sky-200 bg-sky-50 text-sky-700"
                        }
                      >
                        {row.payment_mode.toUpperCase()}
                      </Badge>
                    </td>
                    <td
                      className={`p-3 text-right font-semibold tabular-nums whitespace-nowrap ${
                        row.is_reversed ? "line-through text-muted-foreground" : "text-foreground"
                      }`}
                    >
                      {formatCurrency(row.amount)}
                    </td>
                    <td className="p-3 text-center whitespace-nowrap">
                      {row.is_reversed ? (
                        <Badge
                          variant="destructive"
                          className="bg-rose-100 text-rose-800 hover:bg-rose-100 border-rose-200"
                          title={row.reversal_reason ?? "Reversed"}
                        >
                          Reversed
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="bg-emerald-50 text-emerald-700 border-emerald-200"
                        >
                          Posted
                        </Badge>
                      )}
                    </td>
                    <td className="p-3 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          title="Print Expense Voucher"
                          onClick={() => printExpenseVoucher(session?.society, row)}
                        >
                          <Printer className="size-4" />
                        </Button>

                        {!row.is_reversed && canReverse && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="text-destructive hover:bg-destructive/10"
                            title="Reverse Expense Entry"
                            onClick={() => {
                              setReversalTarget(row);
                              setReversalReason("");
                              setReversalDate(new Date().toISOString().slice(0, 10));
                            }}
                          >
                            <Undo2 className="size-4" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}

                {rows.length === 0 && (
                  <tr>
                    <td colSpan={9} className="p-12 text-center text-muted-foreground">
                      <div className="mx-auto max-w-sm space-y-2">
                        <Receipt className="mx-auto size-8 text-muted-foreground/50" />
                        <p className="font-medium text-foreground">No expenses recorded</p>
                        <p className="text-xs">
                          {search || selectedAccount !== "all" || selectedMode !== "all"
                            ? "Try adjusting your filters or search terms."
                            : `No expenses have been recorded for ${fy.label} yet.`}
                        </p>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Reversal Confirmation Dialog */}
      <Dialog
        open={!!reversalTarget}
        onOpenChange={(o) => {
          if (!o) setReversalTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <RotateCcw className="size-5" /> Reverse Expense Voucher
            </DialogTitle>
            <DialogDescription>
              This will create a balanced contra journal entry reversing the debit to{" "}
              <strong>{reversalTarget?.account_name}</strong> and refunding{" "}
              <strong>{formatCurrency(reversalTarget?.amount ?? 0)}</strong> to{" "}
              {reversalTarget?.payment_mode?.toUpperCase()}.
            </DialogDescription>
          </DialogHeader>

          {reversalTarget && (
            <form onSubmit={handleReverseSubmit} className="space-y-4 pt-2">
              <div className="rounded-md border bg-muted/30 p-3 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Voucher:</span>
                  <span className="font-mono font-semibold">{reversalTarget.voucher_number}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Account:</span>
                  <span className="font-medium">{reversalTarget.account_name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Amount:</span>
                  <span className="font-bold">{formatCurrency(reversalTarget.amount)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Mode:</span>
                  <span className="uppercase">{reversalTarget.payment_mode}</span>
                </div>
              </div>

              <div>
                <Label htmlFor="rev-date">Reversal Date *</Label>
                <Input
                  id="rev-date"
                  type="date"
                  required
                  value={reversalDate}
                  onChange={(e) => setReversalDate(e.target.value)}
                />
              </div>

              <div>
                <Label htmlFor="rev-reason">Reason for Reversal *</Label>
                <Textarea
                  id="rev-reason"
                  required
                  rows={3}
                  placeholder="Explain why this expense entry is being cancelled (minimum 5 characters)..."
                  value={reversalReason}
                  onChange={(e) => setReversalReason(e.target.value)}
                />
              </div>

              <DialogFooter className="pt-2">
                <Button type="button" variant="outline" onClick={() => setReversalTarget(null)}>
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="destructive"
                  disabled={reverseMutation.isPending || reversalReason.trim().length < 5}
                >
                  {reverseMutation.isPending ? "Reversing..." : "Confirm Reversal"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
