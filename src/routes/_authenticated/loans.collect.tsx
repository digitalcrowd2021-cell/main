import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { api } from "@/lib/api";
import {
  ArrowLeft,
  Banknote,
  CheckCircle2,
  Download,
  Eye,
  Printer,
  Search,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import {
  getLoanRepaymentReceipt,
  getMemberActiveLoans,
  listLoanCollectors,
  listLoanRepayments,
  previewLoanRepayment,
  recordLoanRepayment,
} from "@/lib/loans.functions";
import { useSession } from "@/hooks/use-session";
import { PageHeader, PermissionGate } from "@/components/app-shell";
import { MemberPicker, type MemberRow } from "@/components/member-picker";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AmountInWords } from "@/components/ui/amount-in-words";
import { formatCurrency, formatDate, formatLoanTenure } from "@/lib/format";
import {
  downloadLoanRepaymentReceiptPdf,
  type LoanRepaymentReceiptData,
  type PrintSociety,
} from "@/lib/print";
import { ThermalReceiptDialog } from "@/components/thermal-receipt-dialog";
import { loanReceiptToThermal, type ThermalReceiptData } from "@/lib/thermal-print";

export const Route = createFileRoute("/_authenticated/loans/collect")({
  head: () => ({
    meta: [
      { title: "Collect Loan | Unity Co-operative Society" },
      { name: "description", content: "Collect loan repayments from members with FIFO allocation and instant receipt." },
    ],
  }),
  component: () => (
    <PermissionGate module="loans" action="create">
      <CollectLoanPage />
    </PermissionGate>
  ),
});

type ActiveLoan = {
  id: string;
  application_number: string;
  product_code: string;
  product_name: string;
  sanctioned_amount: number;
  disbursed_amount: number;
  principal_repaid: number;
  principal_outstanding: number;
  interest_outstanding: number;
  total_outstanding: number;
  overdue_amount: number;
  next_due_date: string | null;
  next_installment_amount: number;
  next_original_emi?: number;
  next_round_off?: number;
  next_paid_amount?: number;
  next_scheduled_payable?: number;
  emi_rounding_enabled?: boolean;
  emi_rounding_treatment?: string | null;
  maturity_date: string | null;
  status: string;
  interest_rate: number;
  interest_method: string;
  repayment_frequency: string;
  tenure_months: number;
  tenure_days: number;
};

type RepaymentRow = {
  id: string;
  receipt_number: string;
  txn_number: string;
  txn_date: string;
  created_at?: string;
  amount: number | string;
  principal_component: number | string;
  interest_component: number | string;
  penalty_component?: number | string;
  payment_mode: string;
  reference_no?: string | null;
  narration?: string | null;
  collector_name?: string | null;
  collector_id?: string | null;
  voucher_number?: string | null;
  remaining_outstanding?: number;
  status?: string;
  is_reversed?: number | boolean;
  members: { member_number: string; full_name: string };
  loan_applications: { application_number: string; product_name?: string };
};

function newIdemKey() {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function CollectLoanPage() {
  const { session } = useSession();
  const queryClient = useQueryClient();

  const [memberId, setMemberId] = useState("");
  const [selectedMember, setSelectedMember] = useState<MemberRow | null>(null);
  const [selectedLoanId, setSelectedLoanId] = useState("");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const qMember = params.get("member_id");
    const qLoan = params.get("loan_id");
    if (qMember) setMemberId(qMember);
    if (qLoan) setSelectedLoanId(qLoan);
  }, []);

  const [txnDate, setTxnDate] = useState(new Date().toISOString().slice(0, 10));
  const [amount, setAmount] = useState("");
  const [penalty, setPenalty] = useState("0");
  const [paymentMode, setPaymentMode] = useState<"cash" | "bank" | "transfer" | "adjustment">("cash");
  const [referenceNo, setReferenceNo] = useState("");
  const [remarks, setRemarks] = useState("");
  const [idemKey, setIdemKey] = useState(newIdemKey);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [receiptModal, setReceiptModal] = useState<LoanRepaymentReceiptData | null>(null);
  const [thermalReceipt, setThermalReceipt] = useState<ThermalReceiptData | null>(null);
  const [thermalSociety, setThermalSociety] = useState<PrintSociety | null | undefined>(undefined);
  const [detailRow, setDetailRow] = useState<RepaymentRow | null>(null);
  const [busyReceiptId, setBusyReceiptId] = useState<string | null>(null);

  // History filters
  const todayIso = new Date().toISOString().slice(0, 10);
  const [rangePreset, setRangePreset] = useState<"today" | "yesterday" | "week" | "month" | "prev_month" | "all" | "custom">("all");
  const [histFrom, setHistFrom] = useState(() => `${todayIso.slice(0, 7)}-01`);
  const [histTo, setHistTo] = useState(todayIso);
  const [histMode, setHistMode] = useState("all");
  const [histStatus, setHistStatus] = useState<"all" | "completed" | "reversed">("all");
  const [histCollector, setHistCollector] = useState("all");
  const [histSearch, setHistSearch] = useState("");

  const fetchActiveLoans = useServerFn(getMemberActiveLoans);
  const fetchPreview = useServerFn(previewLoanRepayment);
  const postRepayment = useServerFn(recordLoanRepayment);
  const fetchHistory = useServerFn(listLoanRepayments);
  const fetchCollectors = useServerFn(listLoanCollectors);
  const fetchReceipt = useServerFn(getLoanRepaymentReceipt);

  const handleReceiptAction = async (repaymentId: string, action: "view" | "print" | "pdf", fallback?: LoanRepaymentReceiptData) => {
    setBusyReceiptId(repaymentId);
    try {
      const saved = (await fetchReceipt({ data: { repayment_id: repaymentId } })) as unknown as LoanRepaymentReceiptData;
      if (action === "view") {
        setReceiptModal(saved);
      } else if (action === "print") {
        setThermalSociety(saved.society ?? session?.society);
        setThermalReceipt(loanReceiptToThermal(saved));
      } else {
        await downloadLoanRepaymentReceiptPdf(saved.society ?? session?.society, saved);
        toast.success(`Downloaded Loan_Receipt_${saved.receipt_number}.pdf`);
      }
    } catch (err) {
      if (fallback && action === "view") {
        setReceiptModal(fallback);
      }
      toast.error(err instanceof Error ? err.message : "Failed to load loan repayment receipt");
    } finally {
      setBusyReceiptId(null);
    }
  };

  const collectorsQuery = useQuery({
    queryKey: ["loan-collectors"],
    queryFn: () =>
      typeof window !== "undefined"
        ? api.post<Array<{ id: string; name: string }>>("/loans/repayments/collectors", {})
        : fetchCollectors({}),
  });

  const activeLoansQuery = useQuery({
    queryKey: ["member-active-loans", memberId],
    queryFn: () =>
      typeof window !== "undefined"
        ? api.post("/loans/member-active-loans", { member_id: memberId })
        : fetchActiveLoans({ data: { member_id: memberId } }),
    enabled: Boolean(memberId),
  });

  const activeLoans = (activeLoansQuery.data ?? []) as unknown as ActiveLoan[];
  const selectedLoan = activeLoans.find((l) => l.id === selectedLoanId) ?? null;

  const parsedAmount = Number(amount || 0);
  const parsedPenalty = Math.max(0, Number(penalty || 0));
  const amountValid = Number.isFinite(parsedAmount) && parsedAmount > 0 && parsedPenalty <= parsedAmount;
  const exceedsOutstanding =
    selectedLoan != null && parsedAmount - parsedPenalty > selectedLoan.total_outstanding + 0.01;

  const previewQuery = useQuery({
    queryKey: ["repayment-preview", selectedLoan?.id, parsedAmount, parsedPenalty],
    queryFn: () =>
      typeof window !== "undefined"
        ? api.post("/loans/repayments/preview", {
            application_id: selectedLoan!.id,
            amount: parsedAmount,
            penalty_component: parsedPenalty,
          })
        : fetchPreview({
            data: {
              application_id: selectedLoan!.id,
              amount: parsedAmount,
              penalty_component: parsedPenalty,
            },
          }),
    enabled: Boolean(selectedLoan && amountValid && !exceedsOutstanding),
  });

  const effectiveDates = useMemo(() => {
    const now = new Date();
    if (rangePreset === "all") return { from: "", to: "" };
    if (rangePreset === "today") return { from: todayIso, to: todayIso };
    if (rangePreset === "yesterday") {
      const y = new Date(now);
      y.setDate(now.getDate() - 1);
      const yIso = y.toISOString().slice(0, 10);
      return { from: yIso, to: yIso };
    }
    if (rangePreset === "week") {
      const start = new Date(now);
      start.setDate(now.getDate() - 6);
      return { from: start.toISOString().slice(0, 10), to: todayIso };
    }
    if (rangePreset === "month") return { from: `${todayIso.slice(0, 7)}-01`, to: todayIso };
    if (rangePreset === "prev_month") {
      const firstThisMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      const lastPrev = new Date(firstThisMonth.getTime() - 86_400_000);
      const firstPrev = new Date(lastPrev.getFullYear(), lastPrev.getMonth(), 1);
      return { from: firstPrev.toISOString().slice(0, 10), to: lastPrev.toISOString().slice(0, 10) };
    }
    return { from: histFrom, to: histTo };
  }, [rangePreset, histFrom, histTo, todayIso]);

  const historyQuery = useQuery({
    queryKey: [
      "loan-collection-history",
      effectiveDates.from,
      effectiveDates.to,
      histMode,
      histStatus,
      histCollector,
      histSearch,
    ],
    queryFn: () =>
      fetchHistory({
        data: {
          from: effectiveDates.from || undefined,
          to: effectiveDates.to || undefined,
          payment_mode: histMode,
          status: histStatus,
          collector_id: histCollector !== "all" ? histCollector : undefined,
          search: histSearch || undefined,
        },
      }),
  });

  const historyRows = (historyQuery.data ?? []) as unknown as RepaymentRow[];

  const collectMutation = useMutation({
    mutationFn: () =>
      postRepayment({
        data: {
          application_id: selectedLoan!.id,
          amount: parsedAmount,
          penalty_component: parsedPenalty,
          payment_mode: paymentMode,
          txn_date: txnDate,
          reference_no: referenceNo,
          narration: remarks || `Loan repayment collection (${selectedLoan!.application_number})`,
          idempotency_key: idemKey,
        },
      }),
    onSuccess: async (res) => {
      toast.success(`Collection posted — Receipt ${res.receipt_number}`);
      setConfirmOpen(false);
      setReceiptModal({
        id: res.id,
        receipt_number: res.receipt_number,
        txn_number: res.txn_number,
        txn_date: res.txn_date || txnDate,
        created_at: new Date().toISOString(),
        amount: res.amount ?? parsedAmount,
        principal_component: res.principal_component,
        interest_component: res.interest_component,
        penalty_component: res.penalty_component ?? parsedPenalty,
        previous_outstanding: selectedLoan?.total_outstanding ?? null,
        outstanding_after: res.outstanding_after ?? previewQuery.data?.remaining_outstanding ?? null,
        payment_mode: res.payment_mode || paymentMode,
        reference_no: referenceNo || null,
        narration: remarks || null,
        collector_name: session?.profile?.full_name || "Staff",
        member_name: selectedMember?.full_name || "Member",
        member_number: selectedMember?.member_number || "",
        application_number: selectedLoan!.application_number,
        product_name: selectedLoan!.product_name,
        sanctioned_amount: selectedLoan!.sanctioned_amount,
        disbursed_amount: selectedLoan!.disbursed_amount,
      });
      setAmount("");
      setPenalty("0");
      setReferenceNo("");
      setRemarks("");
      setIdemKey(newIdemKey());
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["member-active-loans", memberId] }),
        queryClient.invalidateQueries({ queryKey: ["loan-collection-history"] }),
        queryClient.invalidateQueries({ queryKey: ["loan-application", selectedLoan?.id] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
        queryClient.invalidateQueries({ queryKey: ["staff-emi-summary"] }),
        queryClient.invalidateQueries({ queryKey: ["staff-emi-notifications"] }),
        queryClient.invalidateQueries({ queryKey: ["staff-emi-list"] }),
        queryClient.invalidateQueries({ queryKey: ["staff-emi-popup"] }),
      ]);
    },
    onError: (e: Error) => {
      toast.error(e.message || "Failed to post repayment");
    },
  });

  const toReceiptData = (r: RepaymentRow): LoanRepaymentReceiptData => ({
    receipt_number: r.receipt_number,
    txn_number: r.txn_number,
    txn_date: r.txn_date,
    created_at: r.created_at ?? null,
    amount: r.amount,
    principal_component: r.principal_component,
    interest_component: r.interest_component,
    penalty_component: r.penalty_component ?? 0,
    payment_mode: r.payment_mode,
    reference_no: r.reference_no ?? null,
    narration: r.narration ?? null,
    collector_name: r.collector_name || "Staff",
    member_name: r.members?.full_name ?? "—",
    member_number: r.members?.member_number ?? "—",
    application_number: r.loan_applications?.application_number ?? "—",
    product_name: r.loan_applications?.product_name ?? "—",
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Collect Loan Repayment"
        description="Search a member, select an active loan, verify principal & interest allocation, and issue an official receipt."
        actions={
          <Button variant="outline" asChild>
            <Link to="/loans">
              <ArrowLeft className="mr-1.5 size-4" /> All Loans
            </Link>
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Member Search & Active Loan Selection */}
        <div className="space-y-6 lg:col-span-7">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">1. Search Member</CardTitle>
              <CardDescription>Search by member name, member ID, mobile number, or loan/savings account #.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <MemberPicker
                value={memberId}
                onChange={(id, m) => {
                  setMemberId(id);
                  setSelectedMember(m);
                  setSelectedLoanId("");
                  setAmount("");
                }}
              />
              {selectedMember && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted/40 px-3 py-2 text-xs">
                  <span>
                    <strong>{selectedMember.full_name}</strong> ({selectedMember.member_number})
                  </span>
                  <span className="text-muted-foreground">Mobile: {selectedMember.mobile}</span>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">2. Select Active Loan</CardTitle>
              <CardDescription>
                {memberId
                  ? "Choose the loan account against which repayment is being collected."
                  : "Select a member above to load their active loans."}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {activeLoansQuery.isLoading && <p className="text-sm text-muted-foreground">Loading active loans…</p>}
              {memberId && !activeLoansQuery.isLoading && activeLoans.length === 0 && (
                <p className="rounded-md border border-dashed p-4 text-center text-sm text-muted-foreground">
                  No eligible active/disbursed loans found for this member.
                </p>
              )}
              {activeLoans.map((loan) => {
                const isSelected = loan.id === selectedLoanId;
                return (
                  <button
                    key={loan.id}
                    type="button"
                    onClick={() => {
                      setSelectedLoanId(loan.id);
                      setAmount(
                        loan.next_installment_amount > 0
                          ? String(loan.next_installment_amount)
                          : String(loan.total_outstanding),
                      );
                    }}
                    className={`w-full rounded-lg border p-3.5 text-left transition ${
                      isSelected ? "border-primary bg-primary/5 ring-1 ring-primary" : "hover:bg-muted/40"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold">{loan.application_number}</span>
                        <span className="ml-2 text-xs text-muted-foreground">
                          {loan.product_name} ({loan.interest_rate}% {loan.interest_method})
                        </span>
                      </div>
                      <Badge variant="outline" className="capitalize">
                        {loan.status.replace(/_/g, " ")}
                      </Badge>
                    </div>
                    <div className="mt-2.5 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                      <div>
                        <span className="text-muted-foreground">Sanctioned:</span>{" "}
                        <strong className="tabular-nums">{formatCurrency(loan.sanctioned_amount)}</strong>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Disbursed:</span>{" "}
                        <strong className="tabular-nums">{formatCurrency(loan.disbursed_amount)}</strong>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Principal Out.:</span>{" "}
                        <strong className="tabular-nums">{formatCurrency(loan.principal_outstanding)}</strong>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Interest Out.:</span>{" "}
                        <strong className="tabular-nums">{formatCurrency(loan.interest_outstanding)}</strong>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Total Out.:</span>{" "}
                        <strong className="text-primary tabular-nums">{formatCurrency(loan.total_outstanding)}</strong>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Overdue:</span>{" "}
                        <strong className={loan.overdue_amount > 0 ? "text-destructive tabular-nums" : "tabular-nums"}>
                          {formatCurrency(loan.overdue_amount)}
                        </strong>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Next Due:</span>{" "}
                        <strong>{loan.next_due_date ? formatDate(loan.next_due_date) : "—"}</strong>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Maturity:</span>{" "}
                        <strong>{loan.maturity_date ? formatDate(loan.maturity_date) : "—"}</strong>
                      </div>
                    </div>
                  </button>
                );
              })}
            </CardContent>
          </Card>
        </div>

        {/* Right: Collection Form & Live Allocation Breakdown */}
        <div className="lg:col-span-5">
          <Card className="border-primary/20">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Banknote className="size-4 text-primary" /> 3. Repayment Collection Form
              </CardTitle>
              <CardDescription>
                {selectedLoan
                  ? `Collecting for ${selectedLoan.application_number} (${formatLoanTenure(selectedLoan.tenure_months, selectedLoan.tenure_days)})`
                  : "Select an active loan to enter payment details."}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {!selectedLoan ? (
                <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
                  Select a member and an active loan account on the left to begin collection.
                </p>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2 rounded-md border bg-muted/40 p-3 text-xs">
                    <div>
                      <span className="text-muted-foreground">Member</span>
                      <p className="font-semibold">{selectedMember?.full_name}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Loan Account</span>
                      <p className="font-semibold">{selectedLoan.application_number}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Principal Repaid</span>
                      <p className="font-semibold tabular-nums">{formatCurrency(selectedLoan.principal_repaid)}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Total Outstanding</span>
                      <p className="font-semibold text-primary tabular-nums">{formatCurrency(selectedLoan.total_outstanding)}</p>
                    </div>
                  </div>

                  {selectedLoan.next_installment_amount > 0 && (
                    <div className="grid grid-cols-2 gap-1.5 rounded-md border border-blue-200 bg-blue-50/50 p-3 text-xs dark:border-blue-900/60 dark:bg-blue-950/20">
                      <span className="text-muted-foreground">Original EMI:</span>
                      <span className="text-right tabular-nums">
                        {formatCurrency(selectedLoan.next_original_emi ?? selectedLoan.next_scheduled_payable ?? selectedLoan.next_installment_amount)}
                      </span>
                      {(selectedLoan.next_round_off ?? 0) !== 0 && (
                        <>
                          <span className="text-muted-foreground">Round-Off Amount:</span>
                          <span className="text-right tabular-nums">
                            {(selectedLoan.next_round_off ?? 0) > 0 ? "+" : ""}
                            {formatCurrency(selectedLoan.next_round_off ?? 0)}
                          </span>
                        </>
                      )}
                      <span className="text-muted-foreground">Final Payable EMI:</span>
                      <span className="text-right font-semibold tabular-nums">
                        {formatCurrency(selectedLoan.next_scheduled_payable ?? selectedLoan.next_installment_amount)}
                      </span>
                      {(selectedLoan.next_paid_amount ?? 0) > 0 && (
                        <>
                          <span className="text-muted-foreground">Previously Paid:</span>
                          <span className="text-right tabular-nums text-emerald-700">
                            {formatCurrency(selectedLoan.next_paid_amount ?? 0)}
                          </span>
                        </>
                      )}
                      <span className="font-semibold">Remaining Payable:</span>
                      <span className="text-right font-bold text-primary tabular-nums">
                        {formatCurrency(selectedLoan.next_installment_amount)}
                      </span>
                    </div>
                  )}

                  <div>
                    <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                      <Label>Amount Received (₹)</Label>
                      <div className="flex flex-wrap gap-1">
                        {selectedLoan.next_installment_amount > 0 && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-6 px-2 text-[11px]"
                            onClick={() => setAmount(String(selectedLoan.next_installment_amount))}
                          >
                            EMI {formatCurrency(selectedLoan.next_installment_amount)}
                          </Button>
                        )}
                        {selectedLoan.overdue_amount > 0 && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-6 px-2 text-[11px]"
                            onClick={() => setAmount(String(selectedLoan.overdue_amount))}
                          >
                            Overdue {formatCurrency(selectedLoan.overdue_amount)}
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-6 px-2 text-[11px]"
                          onClick={() => setAmount(String(selectedLoan.total_outstanding))}
                        >
                          Full {formatCurrency(selectedLoan.total_outstanding)}
                        </Button>
                      </div>
                    </div>
                    <Input
                      type="number"
                      min={0.01}
                      step="0.01"
                      placeholder="Enter collection amount"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                    />
                    <AmountInWords value={parsedAmount} />
                    {exceedsOutstanding && (
                      <p className="mt-1 text-xs text-destructive">
                        Amount exceeds remaining outstanding ({formatCurrency(selectedLoan.total_outstanding)}).
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label className="mb-1.5 block">Collection Date</Label>
                      <Input type="date" value={txnDate} onChange={(e) => setTxnDate(e.target.value)} />
                    </div>
                    <div>
                      <Label className="mb-1.5 block">Payment Mode</Label>
                      <select
                        className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                        value={paymentMode}
                        onChange={(e) =>
                          setPaymentMode(e.target.value as "cash" | "bank" | "transfer" | "adjustment")
                        }
                      >
                        <option value="cash">Cash</option>
                        <option value="bank">Bank Transfer</option>
                        <option value="transfer">Internal Transfer</option>
                        <option value="adjustment">Adjustment</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label className="mb-1.5 block">Penalty / Charges (₹)</Label>
                      <Input
                        type="number"
                        min={0}
                        step="0.01"
                        value={penalty}
                        onChange={(e) => setPenalty(e.target.value)}
                      />
                    </div>
                    <div>
                      <Label className="mb-1.5 block">Reference / UTR</Label>
                      <Input
                        placeholder="Cheque / UTR / Ref"
                        value={referenceNo}
                        onChange={(e) => setReferenceNo(e.target.value)}
                      />
                    </div>
                  </div>

                  <div>
                    <Label className="mb-1.5 block">Remarks</Label>
                    <Input
                      placeholder="Instalment collection remarks"
                      value={remarks}
                      onChange={(e) => setRemarks(e.target.value)}
                    />
                  </div>

                  {previewQuery.data && (
                    <div className="space-y-2 rounded-md border border-primary/20 bg-primary/5 p-3 text-xs">
                      <p className="font-semibold uppercase tracking-wide text-primary">
                        FIFO Allocation Breakdown
                      </p>
                      <div className="grid grid-cols-2 gap-1.5">
                        <span className="text-muted-foreground">Principal Allocation:</span>
                        <span className="text-right font-semibold tabular-nums">
                          {formatCurrency(previewQuery.data.principal_allocation)}
                        </span>
                        <span className="text-muted-foreground">Interest Allocation:</span>
                        <span className="text-right font-semibold tabular-nums">
                          {formatCurrency(previewQuery.data.interest_allocation)}
                        </span>
                        {(previewQuery.data.round_off_allocation ?? 0) > 0 && (
                          <>
                            <span className="text-muted-foreground">Round-Off Gain Allocation:</span>
                            <span className="text-right font-semibold tabular-nums text-emerald-700">
                              {formatCurrency(previewQuery.data.round_off_allocation ?? 0)}
                            </span>
                          </>
                        )}
                        {previewQuery.data.penalty_allocation > 0 && (
                          <>
                            <span className="text-muted-foreground">Penalty Allocation:</span>
                            <span className="text-right font-semibold tabular-nums">
                              {formatCurrency(previewQuery.data.penalty_allocation)}
                            </span>
                          </>
                        )}
                        <span className="text-muted-foreground">Remaining Principal:</span>
                        <span className="text-right tabular-nums">
                          {formatCurrency(previewQuery.data.remaining_principal)}
                        </span>
                        <span className="text-muted-foreground">Remaining Interest:</span>
                        <span className="text-right tabular-nums">
                          {formatCurrency(previewQuery.data.remaining_interest)}
                        </span>
                        <span className="font-semibold">Remaining Outstanding:</span>
                        <span className="text-right font-semibold text-primary tabular-nums">
                          {formatCurrency(previewQuery.data.remaining_outstanding)}
                        </span>
                      </div>
                    </div>
                  )}

                  <Button
                    className="w-full"
                    disabled={!amountValid || exceedsOutstanding || collectMutation.isPending}
                    onClick={() => setConfirmOpen(true)}
                  >
                    <ShieldCheck className="mr-1.5 size-4" /> Review & Confirm Collection
                  </Button>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Collection History */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base">Loan Collection History</CardTitle>
              <CardDescription>Filter by period, payment mode, member, loan #, or receipt # and reprint receipts.</CardDescription>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "today", label: "Today" },
                  { id: "yesterday", label: "Yesterday" },
                  { id: "week", label: "This Week" },
                  { id: "month", label: "This Month" },
                  { id: "prev_month", label: "Prev Month" },
                  { id: "custom", label: "Custom" },
                ] as const
              ).map((p) => (
                <Button
                  key={p.id}
                  size="sm"
                  variant={rangePreset === p.id ? "default" : "outline"}
                  onClick={() => setRangePreset(p.id)}
                >
                  {p.label}
                </Button>
              ))}
            </div>
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
              <Input
                className="pl-8"
                placeholder="Receipt #, Loan #, Member, Account #…"
                value={histSearch}
                onChange={(e) => setHistSearch(e.target.value)}
              />
            </div>
            <select
              className="h-9 rounded-md border bg-background px-3 text-sm"
              value={histMode}
              onChange={(e) => setHistMode(e.target.value)}
            >
              <option value="all">All Modes</option>
              <option value="cash">Cash</option>
              <option value="bank">Bank</option>
              <option value="transfer">Transfer</option>
              <option value="adjustment">Adjustment</option>
            </select>
            <select
              className="h-9 rounded-md border bg-background px-3 text-sm"
              value={histStatus}
              onChange={(e) => setHistStatus(e.target.value as "all" | "completed" | "reversed")}
            >
              <option value="all">All Statuses</option>
              <option value="completed">Completed</option>
              <option value="reversed">Reversed</option>
            </select>
            <select
              className="h-9 rounded-md border bg-background px-3 text-sm"
              value={histCollector}
              onChange={(e) => setHistCollector(e.target.value)}
            >
              <option value="all">All Collectors</option>
              {(collectorsQuery.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            {rangePreset === "custom" && (
              <div className="flex gap-2">
                <Input type="date" value={histFrom} onChange={(e) => setHistFrom(e.target.value)} />
                <Input type="date" value={histTo} onChange={(e) => setHistTo(e.target.value)} />
              </div>
            )}
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          {historyQuery.isError && (
            <p className="p-4 text-sm text-destructive">
              Failed to load collection history:{" "}
              {historyQuery.error instanceof Error ? historyQuery.error.message : "Unknown error"}
            </p>
          )}
          <table className="w-full text-xs sm:text-sm">
            <thead className="bg-muted/60 uppercase text-muted-foreground">
              <tr>
                <th className="p-2.5 text-left">Receipt #</th>
                <th className="p-2.5 text-left">Date</th>
                <th className="p-2.5 text-left">Member Name</th>
                <th className="p-2.5 text-left">Member ID</th>
                <th className="p-2.5 text-left">Loan Account</th>
                <th className="p-2.5 text-left">Loan Product</th>
                <th className="p-2.5 text-right">Amount Collected</th>
                <th className="p-2.5 text-right">Principal Paid</th>
                <th className="p-2.5 text-right">Interest Paid</th>
                <th className="p-2.5 text-left">Payment Mode</th>
                <th className="p-2.5 text-left">Collected By</th>
                <th className="p-2.5 text-left">Status</th>
                <th className="p-2.5 text-right">Receipt</th>
              </tr>
            </thead>
            <tbody>
              {historyRows.map((r) => (
                <tr
                  key={r.id}
                  className="cursor-pointer border-t hover:bg-muted/30"
                  onClick={() => setDetailRow(r)}
                >
                  <td className="p-2.5 font-medium">{r.receipt_number}</td>
                  <td className="p-2.5">{formatDate(r.txn_date)}</td>
                  <td className="p-2.5">{r.members?.full_name}</td>
                  <td className="p-2.5 text-xs text-muted-foreground">{r.members?.member_number}</td>
                  <td className="p-2.5">{r.loan_applications?.application_number}</td>
                  <td className="p-2.5 text-xs">{r.loan_applications?.product_name || "—"}</td>
                  <td className="p-2.5 text-right font-semibold tabular-nums">{formatCurrency(r.amount)}</td>
                  <td className="p-2.5 text-right tabular-nums">{formatCurrency(r.principal_component)}</td>
                  <td className="p-2.5 text-right tabular-nums">{formatCurrency(r.interest_component)}</td>
                  <td className="p-2.5 capitalize">{r.payment_mode}</td>
                  <td className="p-2.5 text-xs text-muted-foreground">{r.collector_name || "Staff"}</td>
                  <td className="p-2.5">
                    <Badge variant={r.is_reversed ? "destructive" : "outline"} className="capitalize">
                      {r.is_reversed ? "Reversed" : "Completed"}
                    </Badge>
                  </td>
                  <td className="p-2.5 text-right" onClick={(e) => e.stopPropagation()}>
                    <div className="flex justify-end gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        title="View Receipt"
                        disabled={Boolean(r.is_reversed) || busyReceiptId === r.id}
                        onClick={() => void handleReceiptAction(r.id, "view", toReceiptData(r))}
                      >
                        <Eye className="size-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        title="Print Receipt"
                        disabled={Boolean(r.is_reversed) || busyReceiptId === r.id}
                        onClick={() => void handleReceiptAction(r.id, "print")}
                      >
                        <Printer className="size-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        title="Download PDF"
                        disabled={Boolean(r.is_reversed) || busyReceiptId === r.id}
                        onClick={() => void handleReceiptAction(r.id, "pdf")}
                      >
                        <Download className="size-3.5" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
              {!historyQuery.isLoading && historyRows.length === 0 && (
                <tr>
                  <td colSpan={13} className="p-8 text-center text-muted-foreground">
                    No collection records match the selected filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Collection Transaction Details Modal */}
      <Dialog open={detailRow !== null} onOpenChange={(o) => !o && setDetailRow(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Collection Details — {detailRow?.receipt_number}</DialogTitle>
          </DialogHeader>
          {detailRow && (
            <div className="space-y-3 text-xs">
              <div className="rounded-md border bg-muted/40 p-3 space-y-1.5">
                <div className="flex justify-between"><span className="text-muted-foreground">Receipt Number</span><strong>{detailRow.receipt_number}</strong></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Transaction No.</span><strong>{detailRow.txn_number}</strong></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Accounting Voucher</span><strong>{detailRow.voucher_number || "—"}</strong></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Status</span><strong className="capitalize">{detailRow.is_reversed ? "Reversed" : "Completed"}</strong></div>
                <div className="flex justify-between border-t pt-1.5"><span className="text-muted-foreground">Member</span><strong>{detailRow.members?.full_name} ({detailRow.members?.member_number})</strong></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Loan Account</span><strong>{detailRow.loan_applications?.application_number}</strong></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Loan Product</span><strong>{detailRow.loan_applications?.product_name || "—"}</strong></div>
                <div className="flex justify-between border-t pt-1.5"><span className="text-muted-foreground">Collection Amount</span><strong className="text-success">{formatCurrency(detailRow.amount)}</strong></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Principal Paid</span><strong>{formatCurrency(detailRow.principal_component)}</strong></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Interest Paid</span><strong>{formatCurrency(detailRow.interest_component)}</strong></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Penalty / Charges</span><strong>{formatCurrency(detailRow.penalty_component ?? 0)}</strong></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Remaining Outstanding</span><strong className="text-primary">{formatCurrency(detailRow.remaining_outstanding ?? 0)}</strong></div>
                <div className="flex justify-between border-t pt-1.5"><span className="text-muted-foreground">Payment Mode</span><strong className="capitalize">{detailRow.payment_mode}</strong></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Reference / UTR</span><strong>{detailRow.reference_no || "—"}</strong></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Collection Date</span><strong>{formatDate(detailRow.txn_date)}</strong></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Collected By</span><strong>{detailRow.collector_name || "Staff"}</strong></div>
              </div>
              <AmountInWords value={detailRow.amount} />
            </div>
          )}
          <DialogFooter className="flex-wrap gap-2">
            <Button variant="outline" onClick={() => setDetailRow(null)}>Close</Button>
            {detailRow && !detailRow.is_reversed && (
              <>
                <Button
                  variant="outline"
                  disabled={busyReceiptId === detailRow.id}
                  onClick={() => void handleReceiptAction(detailRow.id, "print")}
                >
                  <Printer className="mr-1.5 size-4" /> Print Receipt
                </Button>
                <Button
                  disabled={busyReceiptId === detailRow.id}
                  onClick={() => void handleReceiptAction(detailRow.id, "pdf")}
                >
                  <Download className="mr-1.5 size-4" /> Download PDF
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirmation Dialog */}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Confirm Loan Repayment Collection</DialogTitle>
          </DialogHeader>
          {selectedLoan && (
            <div className="space-y-3 text-sm">
              <div className="rounded-md border bg-muted/40 p-3 space-y-1.5 text-xs">
                <div className="flex justify-between"><span className="text-muted-foreground">Member</span><strong>{selectedMember?.full_name} ({selectedMember?.member_number})</strong></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Loan Account</span><strong>{selectedLoan.application_number}</strong></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Collection Date</span><strong>{formatDate(txnDate)}</strong></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Payment Mode</span><strong className="capitalize">{paymentMode}</strong></div>
                <div className="flex justify-between border-t pt-1.5"><span className="text-muted-foreground">Amount Received</span><strong className="text-success">{formatCurrency(parsedAmount)}</strong></div>
                {previewQuery.data && (
                  <>
                    <div className="flex justify-between"><span className="text-muted-foreground">Principal Allocation</span><strong>{formatCurrency(previewQuery.data.principal_allocation)}</strong></div>
                    <div className="flex justify-between"><span className="text-muted-foreground">Interest Allocation</span><strong>{formatCurrency(previewQuery.data.interest_allocation)}</strong></div>
                    <div className="flex justify-between"><span className="text-muted-foreground">Penalty / Charges</span><strong>{formatCurrency(previewQuery.data.penalty_allocation)}</strong></div>
                    <div className="flex justify-between border-t pt-1.5"><span className="text-muted-foreground">Remaining Balance</span><strong className="text-primary">{formatCurrency(previewQuery.data.remaining_outstanding)}</strong></div>
                  </>
                )}
              </div>
              <AmountInWords value={parsedAmount} />
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmOpen(false)} disabled={collectMutation.isPending}>
              Cancel
            </Button>
            <Button onClick={() => collectMutation.mutate()} disabled={collectMutation.isPending}>
              {collectMutation.isPending ? "Posting…" : "Post Repayment"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Receipt View / Print / Download Dialog */}
      <Dialog open={receiptModal !== null} onOpenChange={(o) => !o && setReceiptModal(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CheckCircle2 className="size-5 text-success" /> Repayment Receipt — {receiptModal?.receipt_number}
            </DialogTitle>
          </DialogHeader>
          {receiptModal && (
            <div className="space-y-3 text-xs">
              <div className="rounded-md border bg-muted/40 p-3 space-y-1.5">
                <div className="flex justify-between"><span className="text-muted-foreground">Receipt No.</span><strong>{receiptModal.receipt_number}</strong></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Transaction No.</span><strong>{receiptModal.txn_number}</strong></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Member</span><strong>{receiptModal.member_name} ({receiptModal.member_number})</strong></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Loan Account</span><strong>{receiptModal.application_number}</strong></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Payment Mode</span><strong className="capitalize">{receiptModal.payment_mode}</strong></div>
                <div className="flex justify-between border-t pt-1.5"><span className="text-muted-foreground">Amount Received</span><strong className="text-success">{formatCurrency(receiptModal.amount)}</strong></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Principal Paid</span><strong>{formatCurrency(receiptModal.principal_component)}</strong></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Interest Paid</span><strong>{formatCurrency(receiptModal.interest_component)}</strong></div>
                {Number(receiptModal.penalty_component ?? 0) > 0 && (
                  <div className="flex justify-between"><span className="text-muted-foreground">Penalty Paid</span><strong>{formatCurrency(receiptModal.penalty_component)}</strong></div>
                )}
                {receiptModal.outstanding_after != null && (
                  <div className="flex justify-between border-t pt-1.5"><span className="text-muted-foreground">Outstanding Balance</span><strong className="text-primary">{formatCurrency(receiptModal.outstanding_after)}</strong></div>
                )}
              </div>
              <AmountInWords value={receiptModal.amount} />
            </div>
          )}
          <DialogFooter className="flex-wrap gap-2">
            <Button variant="outline" onClick={() => setReceiptModal(null)}>
              Close
            </Button>
            {receiptModal && (
              <>
                <Button
                  variant="outline"
                  onClick={() => {
                    setThermalSociety(receiptModal.society ?? session?.society);
                    setThermalReceipt(loanReceiptToThermal(receiptModal));
                  }}
                >
                  <Printer className="mr-1.5 size-4" /> Print Receipt
                </Button>
                <Button
                  onClick={async () => {
                    try {
                      await downloadLoanRepaymentReceiptPdf(receiptModal.society ?? session?.society, receiptModal);
                      toast.success(`Downloaded Loan_Receipt_${receiptModal.receipt_number}.pdf`);
                    } catch (err) {
                      toast.error(err instanceof Error ? err.message : "Failed to download receipt PDF");
                    }
                  }}
                >
                  <Download className="mr-1.5 size-4" /> Download PDF
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ThermalReceiptDialog
        open={thermalReceipt !== null}
        onOpenChange={(o) => {
          if (!o) setThermalReceipt(null);
        }}
        society={thermalSociety ?? session?.society}
        receipt={thermalReceipt}
      />
    </div>
  );
}
