import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { api } from "@/lib/api";
import { ArrowLeft, Check, Download, IndianRupee, Printer, Table2, X } from "lucide-react";
import { toast } from "sonner";
import {
  decideLoanApplication,
  disburseLoan,
  previewPreDisbursementSchedule,
  resolveLoanDisbursement,
  getLoanApplication,
  getLoanRepaymentReceipt,
  recordLoanRepayment,
  toggleLoanDocument,
  type EmiCalculatorResult,
} from "@/lib/loans.functions";
import { PageHeader, PermissionGate } from "@/components/app-shell";
import { SuperAdminCorrectButton } from "@/components/correction-centre-modal";
import { LoanDocumentsMenu } from "@/components/loan-documents-menu";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { computeLoanMaturityDate, formatCurrency, formatDate, formatLoanTenure } from "@/lib/format";
import { AmountInWords } from "@/components/ui/amount-in-words";
import { EditDateButton } from "@/components/edit-date-dialog";
import { LoanInstallmentSchedule } from "@/components/loan-installment-schedule";
import {
  downloadLoanDisbursementReceiptPdf,
  downloadLoanSchedulePdf,
  printLoanSchedule,
  printLoanDisbursementReceipt,
  type LoanRepaymentReceiptData,
  type PrintSociety,
} from "@/lib/print";
import { ThermalReceiptDialog } from "@/components/thermal-receipt-dialog";
import { loanReceiptToThermal, type ThermalReceiptData } from "@/lib/thermal-print";
import { loanProfitApi } from "@/lib/ca-audit.functions";
import { useSession } from "@/hooks/use-session";

export const Route = createFileRoute("/_authenticated/loans/$id")({
  head: () => ({
    meta: [
      { title: "Loan Application | Co-operative Society Management System" },
      { name: "description", content: "Sanction a loan, review guarantors and print the instalment schedule." },
      { property: "og:title", content: "Loan Application Review" },
      { property: "og:description", content: "Approve or reject a member loan request with full audit trail." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <PermissionGate module="loans" action="view">
      <LoanDetail />
    </PermissionGate>
  ),
});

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

function LoanDetail() {
  const { id } = Route.useParams();
  const queryClient = useQueryClient();
  const { can, session } = useSession();

  const fetchApplication = useServerFn(getLoanApplication);
  const decide = useServerFn(decideLoanApplication);
  const disburse = useServerFn(disburseLoan);
  const resolveDisb = useServerFn(resolveLoanDisbursement);
  const [disburseAmount, setDisburseAmount] = useState("");
  const [disburseMode, setDisburseMode] = useState<"cash" | "bank">("cash");
  const [disburseDate, setDisburseDate] = useState(new Date().toISOString().slice(0, 10));
  const [disburseStatus, setDisburseStatus] = useState<"completed" | "pending" | "failed">("completed");
  const [disburseRef, setDisburseRef] = useState("");
  const [disburseRemarks, setDisburseRemarks] = useState("");
  const [disburseFailureReason, setDisburseFailureReason] = useState("");
  const [disburseKey, setDisburseKey] = useState(() =>
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );
  const [disbursing, setDisbursing] = useState(false);
  const [disburseModalOpen, setDisburseModalOpen] = useState(false);
  const [upfrontEnabled, setUpfrontEnabled] = useState(false);
  const [upfrontDays, setUpfrontDays] = useState("30");
  const [upfrontDestCode, setUpfrontDestCode] = useState<"2410" | "4000">("2410");
  const [upfrontPolicy, setUpfrontPolicy] = useState<"periodic" | "upfront_only" | "upfront_and_periodic">("upfront_only");
  const [upfrontDayCount, setUpfrontDayCount] = useState<"actual_365" | "actual_360">("actual_365");
  const [recalcOpen, setRecalcOpen] = useState(false);
  const [recalculating, setRecalculating] = useState(false);
  const [recalcPreview, setRecalcPreview] = useState<any>(null);
  const [scheduleFormatTarget, setScheduleFormatTarget] = useState<"print" | "pdf" | null>(null);
  const [scheduleFormatChoice, setScheduleFormatChoice] = useState<"with_interest" | "without_interest">("with_interest");
  const [recalcReason, setRecalcReason] = useState("Correct interest to Actual/365 annual reducing balance");
  const [recalcBusy, setRecalcBusy] = useState(false);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [showPrincipal, setShowPrincipal] = useState(true);
  const [showInterest, setShowInterest] = useState(true);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const runPreDisbPreview = useServerFn(previewPreDisbursementSchedule);
  const [preDisbPreview, setPreDisbPreview] = useState<EmiCalculatorResult | null>(null);
  const [preDisbOpen, setPreDisbOpen] = useState(false);
  const [preDisbLoading, setPreDisbLoading] = useState(false);
  const [preDisbFormatTarget, setPreDisbFormatTarget] = useState<"print" | "pdf" | null>(null);
  const [preDisbFormatChoice, setPreDisbFormatChoice] = useState<"with_interest" | "without_interest">("with_interest");
  const toggleDoc = useServerFn(toggleLoanDocument);
  const postRepayment = useServerFn(recordLoanRepayment);
  const fetchRepaymentReceipt = useServerFn(getLoanRepaymentReceipt);
  const [thermalReceipt, setThermalReceipt] = useState<ThermalReceiptData | null>(null);
  const [thermalSociety, setThermalSociety] = useState<PrintSociety | null | undefined>(undefined);
  const [lastPostedReceipt, setLastPostedReceipt] = useState<ThermalReceiptData | null>(null);
  const [busyReceiptId, setBusyReceiptId] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["loan-application", id],
    queryFn: () =>
      typeof window !== "undefined" ? api.post("/loans/applications/get", { id }) : fetchApplication({ data: { id } }),
  });

  const [approvedAmount, setApprovedAmount] = useState("");
  const [firstDue, setFirstDue] = useState("");
  const [remarks, setRemarks] = useState("");
  const [repayAmount, setRepayAmount] = useState("");
  const [repayMode, setRepayMode] = useState("cash");
  const [repayDate, setRepayDate] = useState(new Date().toISOString().slice(0, 10));

  const decision = useMutation({
    mutationFn: (kind: "approve" | "reject" | "review") =>
      decide({
        data: {
          application_id: id,
          decision: kind,
          ...(kind === "approve" && approvedAmount ? { approved_amount: Number(approvedAmount) } : {}),
          first_due_date: firstDue,
          remarks,
        },
      }),
    onSuccess: (res) => {
      toast.success(`Application ${res.status.replace("_", " ")}`);
      queryClient.invalidateQueries({ queryKey: ["loan-application", id] });
      queryClient.invalidateQueries({ queryKey: ["loan-applications"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const repayment = useMutation({
    mutationFn: () =>
      postRepayment({
        data: {
          application_id: id,
          amount: Number(repayAmount),
          payment_mode: repayMode as "cash" | "bank" | "transfer" | "adjustment",
          txn_date: repayDate,
          narration: "Loan repayment collection",
        },
      }),
    onSuccess: async (res) => {
      toast.success(`Repayment posted — receipt ${res.receipt_number}`);
      queryClient.invalidateQueries({ queryKey: ["loan-application", id] });
      queryClient.invalidateQueries({ queryKey: ["loan-report"] });
      setRepayAmount("");
      if (res.id) {
        try {
          const saved = (await fetchRepaymentReceipt({ data: { repayment_id: res.id } })) as unknown as LoanRepaymentReceiptData;
          const thermal = loanReceiptToThermal(saved);
          setLastPostedReceipt(thermal);
          setThermalSociety(saved.society ?? session?.society);
          setThermalReceipt(thermal);
        } catch {
          // Fallback if receipt fetch fails
        }
      }
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const docToggle = useMutation({
    mutationFn: (v: { id: string; is_received: boolean }) => toggleDoc({ data: v }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["loan-application", id] }),
    onError: (e: Error) => toast.error(e.message),
  });

  if (isLoading || !data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-12 w-72" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const app = data.application as unknown as {
    id: string;
    application_number: string;
    status: string;
    requested_amount: number;
    approved_amount: number | null;
    disbursed_amount: number;
    remaining_disbursement_amount: number | null;
    pending_disbursement_amount?: number;
    interest_rate: number;
    interest_method: string;
    repayment_frequency?: string;
    interest_period?: string;
    processing_fee_amount?: number;
    terms_confirmed_at?: string | null;
    tenure_months: number;
    tenure_days?: number;
    maturity_date?: string | null;
    disbursed_date?: string | null;
    applied_date: string;
    first_due_date: string | null;
    purpose: string | null;
    decision_remarks: string | null;
    members: {
      id: string;
      member_number: string;
      full_name: string;
      mobile: string;
      address: string | null;
      city: string | null;
      state: string | null;
    };
    loan_products: { code: string; name: string; interest_method: string } | null;
  };
  const guarantors = data.guarantors as unknown as Array<{
    id: string;
    full_name: string;
    relationship: string | null;
    mobile: string | null;
    address: string | null;
  }>;
  const documents = data.documents as unknown as Array<{
    id: string;
    doc_type: string;
    party: string;
    is_received: boolean;
  }>;
  const schedule = data.schedule as unknown as Array<{
    id: string;
    installment_no: number;
    due_date: string;
    opening_principal?: number;
    principal: number;
    interest: number;
    total_due: number;
    outstanding: number;
    paid_amount: number;
    status: string;
  }>;
  const disbursements = ((data as { disbursements?: unknown }).disbursements ?? []) as Array<{
    id: string;
    disbursement_number: string;
    voucher_number?: string | null;
    amount: number;
    payment_mode: string;
    txn_date: string;
    status: string;
    reference_no: string | null;
    failure_reason: string | null;
    remarks: string | null;
    disbursed_by_name?: string | null;
  }>;

  const remainingDisbursement =
    app.approved_amount != null
      ? Number(app.remaining_disbursement_amount ?? Math.max(0, Number(app.approved_amount) - Number(app.disbursed_amount ?? 0)))
      : 0;
  const decidable = ["submitted", "pending", "under_review"].includes(app.status);
  const termsConfirmed = Boolean(app.terms_confirmed_at) || Number(app.disbursed_amount ?? 0) > 0;
  const disbursable = ["approved", "partially_disbursed"].includes(app.status) && remainingDisbursement > 0 && termsConfirmed;
  const totals = schedule.reduce(
    (a, r) => ({ p: a.p + Number(r.principal), i: a.i + Number(r.interest), t: a.t + Number(r.total_due) }),
    { p: 0, i: 0, t: 0 },
  );

  const executePrintSchedule = (includeInterest: boolean) =>
    printLoanSchedule(
      session?.society,
      app,
      {
        member_number: app.members.member_number,
        full_name: app.members.full_name,
        mobile: app.members.mobile,
        address: [app.members.address, app.members.city, app.members.state].filter(Boolean).join(", "),
      },
      app.loan_products,
      guarantors,
      schedule,
      disbursements,
      { showPrincipal, showInterest: includeInterest },
    );

  const executeDownloadPdf = async (includeInterest: boolean) => {
    setDownloadingPdf(true);
    try {
      await downloadLoanSchedulePdf(
        session?.society,
        app,
        {
          member_number: app.members.member_number,
          full_name: app.members.full_name,
          mobile: app.members.mobile,
          address: [app.members.address, app.members.city, app.members.state].filter(Boolean).join(", "),
        },
        app.loan_products,
        guarantors,
        schedule,
        disbursements,
        { showPrincipal, showInterest: includeInterest },
      );
      toast.success("PDF downloaded");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to generate PDF");
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handlePrintSchedule = () => setScheduleFormatTarget("print");
  const handleDownloadPdf = () => setScheduleFormatTarget("pdf");

  const handleOpenPreDisbursementPreview = async () => {
    setPreDisbLoading(true);
    try {
      const res = await runPreDisbPreview({
        data: {
          application_id: app.id,
          amount: grossDisburseAmt > 0 ? grossDisburseAmt : undefined,
          net_amount: effectiveUpfrontEnabled && computedNetDisbursement > 0 ? computedNetDisbursement : undefined,
          txn_date: disburseDate || new Date().toISOString().slice(0, 10),
          upfront_interest_enabled: effectiveUpfrontEnabled,
          upfront_interest_days: effectiveUpfrontEnabled ? upfrontDaysNum : 0,
          interest_collection_policy: effectiveUpfrontEnabled ? upfrontPolicy : "periodic",
          day_count_convention: upfrontDayCount,
        },
      });
      setPreDisbPreview(res);
      setPreDisbOpen(true);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Unable to generate pre-disbursement schedule preview");
    } finally {
      setPreDisbLoading(false);
    }
  };

  const executePreDisbPrint = (includeInterest: boolean) => {
    if (!preDisbPreview) return;
    const mappedRows = preDisbPreview.rows.map((r) => ({
      installment_no: r.installment_no,
      due_date: r.due_date,
      opening_principal: r.opening_principal,
      principal: r.principal,
      interest: r.interest,
      total_due: r.total_due,
      paid_amount: 0,
      outstanding: r.outstanding,
      status: "upcoming",
    }));
    printLoanSchedule(
      session?.society,
      {
        ...app,
        approved_amount: preDisbPreview.loanAmount,
        disbursed_date: preDisbPreview.proposedDisbursementDate,
        maturity_date: preDisbPreview.maturityDate,
        day_count_convention: preDisbPreview.dayCountConvention,
      },
      app.members,
      app.loan_products,
      guarantors,
      mappedRows,
      [],
      {
        showPrincipal: true,
        showInterest: includeInterest,
        isProvisional: true,
        bannerText: "Provisional Instalment Schedule – Loan Not Yet Disbursed",
        upfrontInterest: preDisbPreview.upfrontInterestDeduction,
        netDisbursement: preDisbPreview.netDisbursementAmount,
        proposedDisbursementDate: preDisbPreview.proposedDisbursementDate,
      },
    );
  };

  const executePreDisbPdf = async (includeInterest: boolean) => {
    if (!preDisbPreview) return;
    setDownloadingPdf(true);
    try {
      const mappedRows = preDisbPreview.rows.map((r) => ({
        installment_no: r.installment_no,
        due_date: r.due_date,
        opening_principal: r.opening_principal,
        principal: r.principal,
        interest: r.interest,
        total_due: r.total_due,
        paid_amount: 0,
        outstanding: r.outstanding,
        status: "upcoming",
      }));
      await downloadLoanSchedulePdf(
        session?.society,
        {
          ...app,
          approved_amount: preDisbPreview.loanAmount,
          disbursed_date: preDisbPreview.proposedDisbursementDate,
          maturity_date: preDisbPreview.maturityDate,
          day_count_convention: preDisbPreview.dayCountConvention,
        },
        app.members,
        app.loan_products,
        guarantors,
        mappedRows,
        [],
        {
          showPrincipal: true,
          showInterest: includeInterest,
          isProvisional: true,
          bannerText: "Provisional Instalment Schedule – Loan Not Yet Disbursed",
          upfrontInterest: preDisbPreview.upfrontInterestDeduction,
          netDisbursement: preDisbPreview.netDisbursementAmount,
          proposedDisbursementDate: preDisbPreview.proposedDisbursementDate,
        },
      );
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Failed to generate provisional schedule PDF");
    } finally {
      setDownloadingPdf(false);
    }
  };

  const dayBasisNum = upfrontDayCount === "actual_360" ? 360 : 365;
  const upfrontDaysNum = Math.max(0, Math.round(Number(upfrontDays || 0)));
  const effectiveUpfrontEnabled = upfrontEnabled && upfrontPolicy !== "periodic";
  const calcUpfrontForPrincipal = (principal: number, days: number, basis: number) =>
    principal > 0 && days > 0
      ? Math.round(((principal * Number(app.interest_rate) * days) / (100 * basis)) * 100) / 100
      : 0;

  const tenureMaturityIso = computeLoanMaturityDate(disburseDate || app.applied_date, app.tenure_months, app.tenure_days);
  const totalTenureDays = (() => {
    const startIso = (disburseDate || app.applied_date || "").slice(0, 10);
    if (!startIso || !tenureMaturityIso) return 0;
    const ms = new Date(`${tenureMaturityIso}T00:00:00Z`).getTime() - new Date(`${startIso}T00:00:00Z`).getTime();
    return Math.max(1, Math.round(ms / 86_400_000));
  })();
  const upfrontPeriodExceedsTenure =
    effectiveUpfrontEnabled && upfrontPolicy === "upfront_and_periodic" && totalTenureDays > 0 && upfrontDaysNum > totalTenureDays;

  const maxFullUpfrontInterest = effectiveUpfrontEnabled
    ? calcUpfrontForPrincipal(remainingDisbursement, upfrontDaysNum, dayBasisNum)
    : 0;
  const maxNetDisbursement = effectiveUpfrontEnabled
    ? Math.max(0, Math.round((remainingDisbursement - maxFullUpfrontInterest) * 100) / 100)
    : remainingDisbursement;
  const maxInputAmount = effectiveUpfrontEnabled ? maxNetDisbursement : remainingDisbursement;

  const enteredAmountNum = disburseAmount ? Number(disburseAmount) : maxInputAmount;
  const amountExceedsMax =
    disburseAmount !== "" && (!Number.isFinite(enteredAmountNum) || enteredAmountNum <= 0 || enteredAmountNum > maxInputAmount);

  let grossDisburseAmt = remainingDisbursement;
  let computedUpfrontInterest = 0;
  let computedNetDisbursement = remainingDisbursement;

  if (effectiveUpfrontEnabled) {
    const targetNet = Math.min(maxNetDisbursement, Math.max(0, Number.isFinite(enteredAmountNum) ? enteredAmountNum : maxNetDisbursement));
    if (Math.abs(targetNet - maxNetDisbursement) < 0.005) {
      grossDisburseAmt = remainingDisbursement;
      computedUpfrontInterest = maxFullUpfrontInterest;
      computedNetDisbursement = maxNetDisbursement;
    } else {
      const rateRatio = (Number(app.interest_rate) * upfrontDaysNum) / (100 * dayBasisNum);
      grossDisburseAmt =
        rateRatio < 1
          ? Math.min(remainingDisbursement, Math.round((targetNet / (1 - rateRatio)) * 100) / 100)
          : remainingDisbursement;
      computedUpfrontInterest = Math.max(0, Math.round((grossDisburseAmt - targetNet) * 100) / 100);
      computedNetDisbursement = Math.max(0, Math.round(targetNet * 100) / 100);
    }
  } else {
    grossDisburseAmt = Math.min(remainingDisbursement, Number.isFinite(enteredAmountNum) ? enteredAmountNum : remainingDisbursement);
    computedUpfrontInterest = 0;
    computedNetDisbursement = grossDisburseAmt;
  }

  const estimatedPeriodicDays =
    !effectiveUpfrontEnabled
      ? totalTenureDays
      : upfrontPolicy === "upfront_only"
        ? 0
        : Math.max(0, totalTenureDays - upfrontDaysNum);
  const estimatedPeriodicInterest =
    estimatedPeriodicDays > 0 ? calcUpfrontForPrincipal(grossDisburseAmt, estimatedPeriodicDays, dayBasisNum) : 0;
  const estimatedTotalRepayment = Math.round((grossDisburseAmt + estimatedPeriodicInterest) * 100) / 100;

  const handleUpfrontToggle = (checked: boolean) => {
    setUpfrontEnabled(checked);
    if (checked && upfrontPolicy !== "periodic") {
      const nextInt = calcUpfrontForPrincipal(remainingDisbursement, upfrontDaysNum || 30, dayBasisNum);
      const nextMaxNet = Math.max(0, Math.round((remainingDisbursement - nextInt) * 100) / 100);
      setDisburseAmount(String(nextMaxNet));
    } else {
      setDisburseAmount(String(remainingDisbursement));
    }
  };

  const handleUpfrontPolicyChange = (nextPolicy: "periodic" | "upfront_only" | "upfront_and_periodic") => {
    setUpfrontPolicy(nextPolicy);
    if (nextPolicy === "periodic") {
      setDisburseAmount(String(remainingDisbursement));
    } else {
      const nextInt = calcUpfrontForPrincipal(remainingDisbursement, upfrontDaysNum || 30, dayBasisNum);
      const nextMaxNet = Math.max(0, Math.round((remainingDisbursement - nextInt) * 100) / 100);
      setDisburseAmount(String(nextMaxNet));
    }
  };

  const handleUpfrontDaysChange = (val: string) => {
    setUpfrontDays(val);
    if (!effectiveUpfrontEnabled) return;
    const nextDays = Math.max(0, Math.round(Number(val || 0)));
    const nextInt = calcUpfrontForPrincipal(remainingDisbursement, nextDays, dayBasisNum);
    const nextMaxNet = Math.max(0, Math.round((remainingDisbursement - nextInt) * 100) / 100);
    if (disburseAmount === "" || Math.abs(Number(disburseAmount) - maxNetDisbursement) < 0.01 || Number(disburseAmount) > nextMaxNet) {
      setDisburseAmount(String(nextMaxNet));
    }
  };

  const handleDayCountChange = (val: "actual_365" | "actual_360") => {
    setUpfrontDayCount(val);
    if (!effectiveUpfrontEnabled) return;
    const nextBasis = val === "actual_360" ? 360 : 365;
    const nextInt = calcUpfrontForPrincipal(remainingDisbursement, upfrontDaysNum, nextBasis);
    const nextMaxNet = Math.max(0, Math.round((remainingDisbursement - nextInt) * 100) / 100);
    if (disburseAmount === "" || Math.abs(Number(disburseAmount) - maxNetDisbursement) < 0.01 || Number(disburseAmount) > nextMaxNet) {
      setDisburseAmount(String(nextMaxNet));
    }
  };

  const submitDisbursement = async () => {
    const parsedInput = disburseAmount ? Number(disburseAmount) : maxInputAmount;
    if (!Number.isFinite(parsedInput) || parsedInput <= 0) {
      toast.error("Disbursement amount must be greater than zero");
      return;
    }
    if (parsedInput > maxInputAmount) {
      toast.error(
        effectiveUpfrontEnabled
          ? `Amount cannot exceed maximum net disbursement (${formatCurrency(maxNetDisbursement)})`
          : `Amount cannot exceed remaining disbursement (${formatCurrency(remainingDisbursement)})`,
      );
      return;
    }
    if (upfrontPeriodExceedsTenure) {
      toast.error(`Upfront interest period (${upfrontDaysNum} days) cannot exceed total loan tenure (${totalTenureDays} days).`);
      return;
    }
    setDisbursing(true);
    try {
      const res = (await disburse({
        data: {
          application_id: app.id,
          amount: grossDisburseAmt,
          net_amount: effectiveUpfrontEnabled ? computedNetDisbursement : undefined,
          payment_mode: disburseMode,
          txn_date: disburseDate,
          status: disburseStatus,
          reference_no: disburseRef,
          failure_reason: disburseFailureReason,
          remarks: disburseRemarks,
          idempotency_key: disburseKey,
          upfront_interest_enabled: effectiveUpfrontEnabled,
          upfront_interest_days: effectiveUpfrontEnabled ? upfrontDaysNum : undefined,
          interest_destination_code: effectiveUpfrontEnabled ? upfrontDestCode : "2410",
          interest_collection_policy: effectiveUpfrontEnabled ? upfrontPolicy : "periodic",
          day_count_convention: upfrontDayCount,
        },
      })) as { status?: string; disbursement_number?: string };
      toast.success(
        disburseStatus === "completed"
          ? `Disbursed net ${formatCurrency(computedNetDisbursement)} (${res.disbursement_number ?? ""})`
          : `Disbursement recorded as ${disburseStatus}`,
      );
      setDisburseAmount("");
      setDisburseRef("");
      setDisburseRemarks("");
      setDisburseFailureReason("");
      setDisburseStatus("completed");
      setDisburseModalOpen(false);
      setDisburseKey(
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      );
      await queryClient.invalidateQueries({ queryKey: ["loan-application", id] });
      await queryClient.invalidateQueries({ queryKey: ["loan-applications"] });
      await queryClient.invalidateQueries({ queryKey: ["loan-report"] });
      await queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Disbursement failed");
    } finally {
      setDisbursing(false);
    }
  };

  const upfrontInterestPanel = (
    <div className="space-y-3 rounded-md border border-primary/20 bg-primary/5 p-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <Label className="text-xs font-semibold uppercase tracking-wide">Upfront Interest Deduction</Label>
          <p className="text-[11px] text-muted-foreground">Deduct interest upfront</p>
        </div>
        <Switch checked={upfrontEnabled} onCheckedChange={handleUpfrontToggle} aria-label="Deduct interest upfront" />
      </div>
      {upfrontEnabled && (
        <div className="space-y-2.5 text-xs">
          <div className="grid grid-cols-2 gap-2 rounded border bg-background/80 p-2 text-[11px]">
            <div>
              <span className="text-muted-foreground">Approved Principal:</span>{" "}
              <strong className="tabular-nums">{formatCurrency(app.approved_amount ?? 0)}</strong>
            </div>
            <div>
              <span className="text-muted-foreground">Interest Rate:</span>{" "}
              <strong>{app.interest_rate}% p.a.</strong>
            </div>
            <div>
              <span className="text-muted-foreground">Interest Basis:</span>{" "}
              <strong>Annual (% p.a.)</strong>
            </div>
            <div>
              <span className="text-muted-foreground">Calc. Method:</span>{" "}
              <strong>{app.interest_method === "reducing" || app.interest_method === "reducing_balance" ? "Reducing Balance" : "Flat"}</strong>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label className="mb-1 block text-[11px]">Interest Period (Days)</Label>
              <Input
                type="number"
                min={1}
                disabled={upfrontPolicy === "periodic"}
                value={upfrontPolicy === "periodic" ? "0" : upfrontDays}
                onChange={(e) => handleUpfrontDaysChange(e.target.value)}
              />
            </div>
            <div>
              <Label className="mb-1 block text-[11px]">Day-Count Convention</Label>
              <select
                className="h-9 w-full rounded-md border bg-background px-2 text-xs disabled:opacity-50"
                value={upfrontDayCount}
                onChange={(e) => handleDayCountChange(e.target.value as "actual_365" | "actual_360")}
              >
                <option value="actual_365">Actual/365</option>
                <option value="actual_360">Actual/360</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label className="mb-1 block text-[11px]">Interest Destination</Label>
              <select
                className="h-9 w-full rounded-md border bg-background px-2 text-xs disabled:opacity-50"
                disabled={upfrontPolicy === "periodic"}
                value={upfrontDestCode}
                onChange={(e) => setUpfrontDestCode(e.target.value as "2410" | "4000")}
              >
                <option value="2410">2410 · Unearned Interest (Liability)</option>
                <option value="4000">4000 · Loan Interest Income</option>
              </select>
            </div>
            <div>
              <Label className="mb-1 block text-[11px]">Repayment Treatment</Label>
              <select
                className="h-9 w-full rounded-md border bg-background px-2 text-xs"
                value={upfrontPolicy}
                onChange={(e) => handleUpfrontPolicyChange(e.target.value as "periodic" | "upfront_only" | "upfront_and_periodic")}
              >
                <option value="upfront_only">Interest Deducted Upfront Only</option>
                <option value="upfront_and_periodic">Upfront + Remaining Periodic</option>
                <option value="periodic">Periodic Only</option>
              </select>
            </div>
          </div>
          {upfrontPeriodExceedsTenure && (
            <p className="rounded border border-destructive/40 bg-destructive/10 px-2 py-1.5 text-[11px] text-destructive">
              Upfront interest period ({upfrontDaysNum} days) cannot exceed total loan tenure ({totalTenureDays} days).
            </p>
          )}
          <div className="grid grid-cols-3 gap-2 rounded border bg-background p-2">
            <div>
              <span className="text-muted-foreground">Gross Loan</span>
              <p className="font-semibold tabular-nums">{formatCurrency(grossDisburseAmt)}</p>
            </div>
            <div>
              <span className="text-muted-foreground">Upfront Int. ({app.interest_rate}%)</span>
              <p className="font-semibold text-destructive tabular-nums">
                {computedUpfrontInterest > 0 ? `-${formatCurrency(computedUpfrontInterest)}` : formatCurrency(0)}
              </p>
            </div>
            <div>
              <span className="text-muted-foreground">Net Disbursement</span>
              <p className="font-semibold text-success tabular-nums">{formatCurrency(computedNetDisbursement)}</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 rounded border bg-background/70 p-2 text-[11px]">
            <div>
              <span className="text-muted-foreground">Est. Periodic Interest ({estimatedPeriodicDays}d):</span>{" "}
              <strong className="tabular-nums">{formatCurrency(estimatedPeriodicInterest)}</strong>
            </div>
            <div className="text-right">
              <span className="text-muted-foreground">Total Repayment:</span>{" "}
              <strong className="tabular-nums">{formatCurrency(estimatedTotalRepayment)}</strong>
            </div>
          </div>
          <AmountInWords value={computedNetDisbursement} />
          <p className="rounded border border-primary/20 bg-background/80 px-2 py-1.5 text-[11px] text-muted-foreground">
            {!effectiveUpfrontEnabled
              ? `Periodic Only: Full principal (${formatCurrency(grossDisburseAmt)}) is disbursed with ₹0.00 upfront deduction; standard periodic interest applies.`
              : upfrontPolicy === "upfront_only"
                ? `Repayment obligation: Member repays full sanctioned principal (${formatCurrency(grossDisburseAmt)}) with ₹0.00 installment interest (interest deducted upfront).`
                : `Repayment obligation: First ${upfrontDaysNum} days deducted upfront (${formatCurrency(computedUpfrontInterest)}); remaining ${estimatedPeriodicDays} days charged periodically (${formatCurrency(estimatedPeriodicInterest)}).`}
          </p>
        </div>
      )}
    </div>
  );

  return (
    <>
      <PageHeader
        title={app.application_number}
        description={`${app.members.full_name} (${app.members.member_number}) · ${app.loan_products?.name ?? ""}`}
        actions={
          <>
            <Button variant="outline" asChild>
              <Link to="/loans">
                <ArrowLeft className="mr-1.5 size-4" /> Applications
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <Link to="/ledger/$memberId" params={{ memberId: app.members.id }}>
                Member ledger
              </Link>
            </Button>
            <SuperAdminCorrectButton target={{ module: "loans", record_id: app.id, record_ref: app.application_number, title: app.application_number }} />
            <LoanDocumentsMenu loanId={app.id} loanNumber={app.application_number} />
            {disbursable && can("loans", "disburse") && (
              <>
                <Button variant="outline" onClick={handleOpenPreDisbursementPreview} disabled={preDisbLoading}>
                  <Table2 className="mr-1.5 size-4" /> {preDisbLoading ? "Loading Preview…" : "Preview Instalment Schedule"}
                </Button>
                <Button onClick={() => setDisburseModalOpen(true)}>
                  <IndianRupee className="mr-1.5 size-4" /> Disburse Loan
                </Button>
              </>
            )}
            <Button variant="outline" disabled={schedule.length === 0 || downloadingPdf} onClick={handleDownloadPdf}>
              <Download className="mr-1.5 size-4" /> {downloadingPdf ? "Generating…" : "Download PDF"}
            </Button>
            <Button disabled={schedule.length === 0} onClick={handlePrintSchedule}>
              <Printer className="mr-1.5 size-4" /> Print schedule
            </Button>
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <CardTitle className="text-base">Application details</CardTitle>
              <div className="flex items-center gap-2">
                <EditDateButton
                  variant="outline"
                  label="Edit Applied Date"
                  target={{
                    recordType: "loan_application",
                    recordId: app.id,
                    recordLabel: "Loan Application",
                    reference: app.application_number,
                    memberName: app.members.full_name,
                    accountNumber: app.application_number,
                    currentDate: app.applied_date,
                    invalidateKeys: [["loan", id]],
                  }}
                />
                <Badge variant="outline" className={`capitalize ${statusTone[app.status] ?? ""}`}>
                  {app.status.replace(/_/g, " ")}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <Field label="Requested loan" value={formatCurrency(app.requested_amount)} />
              <Field
                label="Approved loan"
                value={app.approved_amount != null ? formatCurrency(app.approved_amount) : "—"}
              />
              <Field
                label="Disbursed loan (actual)"
                value={formatCurrency(app.disbursed_amount ?? 0)}
              />
              <Field
                label="Remaining disbursement"
                value={app.approved_amount != null ? formatCurrency(remainingDisbursement) : "—"}
              />
              <Field label="Interest" value={`${app.interest_rate}% (${app.interest_period ?? "annual"}, ${app.interest_method})`} />
              <Field
                label="Tenure & Frequency"
                value={`${formatLoanTenure(app.tenure_months, app.tenure_days)} · ${(app.repayment_frequency ?? "monthly").toUpperCase()}`}
              />
              <Field
                label="Maturity Date"
                value={formatDate(
                  app.maturity_date ||
                    computeLoanMaturityDate(app.disbursed_date || app.applied_date, app.tenure_months, app.tenure_days),
                )}
              />
              {app.status === "approved" && !app.terms_confirmed_at && can("loans", "approve") && (
                <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 rounded-md border border-warning/40 bg-warning/10 p-3 text-xs">
                  <span>Review interest rate, frequency & schedule, then confirm loan terms before disbursement.</span>
                  <Button
                    size="sm"
                    onClick={async () => {
                      await loanProfitApi.confirmTerms(app.id);
                      toast.success("Loan terms confirmed");
                      await queryClient.invalidateQueries({ queryKey: ["loan-application", id] });
                    }}
                  >
                    <Check className="mr-1.5 size-3.5" /> Confirm Terms
                  </Button>
                </div>
              )}
              <Field label="Applied on" value={formatDate(app.applied_date)} />
              <Field
                label="First EMI Date"
                value={
                  schedule[0]?.due_date
                    ? formatDate(schedule[0].due_date)
                    : app.first_due_date
                      ? formatDate(app.first_due_date)
                      : "—"
                }
              />
              <Field label="Purpose" value={app.purpose || "—"} className="sm:col-span-2" />
              {app.decision_remarks && (
                <Field label="Decision remarks" value={app.decision_remarks} className="sm:col-span-2" />
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
              <CardTitle className="text-base">Disbursement transactions</CardTitle>
              <span className="text-xs text-muted-foreground">
                Completed total: {formatCurrency(app.disbursed_amount ?? 0)}
              </span>
            </CardHeader>
            <div className="grid grid-cols-2 gap-3 border-y bg-muted/30 px-6 py-3 text-xs sm:grid-cols-4">
              <div>
                <p className="text-muted-foreground">Approved Amount</p>
                <p className="font-semibold tabular-nums">{formatCurrency(app.approved_amount ?? 0)}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Total Disbursed</p>
                <p className="font-semibold tabular-nums text-success">{formatCurrency(app.disbursed_amount ?? 0)}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Remaining Amount</p>
                <p className="font-semibold tabular-nums">{formatCurrency(remainingDisbursement)}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Disbursements</p>
                <p className="font-semibold tabular-nums">{disbursements.length}</p>
              </div>
            </div>
            <CardContent className="p-0">
              {disbursements.length === 0 ? (
                <p className="p-6 text-center text-sm text-muted-foreground">
                  No disbursement transactions recorded yet.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                      <tr>
                        <th className="p-3 text-left">Transaction ID</th>
                        <th className="p-3 text-left">Voucher No.</th>
                        <th className="p-3 text-left">Date</th>
                        <th className="p-3 text-left">Method</th>
                        <th className="p-3 text-left">Account</th>
                        <th className="p-3 text-left">Processed By</th>
                        <th className="p-3 text-left">Status</th>
                        <th className="p-3 text-left">Reference</th>
                        <th className="p-3 text-right">Amount</th>
                        <th className="p-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {disbursements.map((d) => (
                        <tr key={d.id} className="border-t">
                          <td className="p-3 font-medium">{d.disbursement_number}</td>
                          <td className="p-3 font-mono text-xs">{d.voucher_number || "—"}</td>
                          <td className="p-3">{formatDate(d.txn_date)}</td>
                          <td className="p-3 capitalize">{d.payment_mode}</td>
                          <td className="p-3 text-xs text-muted-foreground">
                            {d.payment_mode === "bank" ? "Bank Account (1010)" : "Cash in Hand (1000)"}
                          </td>
                          <td className="p-3 text-xs text-muted-foreground">{d.disbursed_by_name || "—"}</td>
                          <td className="p-3">
                            <Badge
                              variant={
                                d.status === "completed"
                                  ? "default"
                                  : d.status === "failed" || d.status === "cancelled"
                                    ? "destructive"
                                    : "secondary"
                              }
                              className="capitalize"
                            >
                              {d.status}
                            </Badge>
                          </td>
                          <td className="p-3 text-xs text-muted-foreground">
                            {d.failure_reason || d.reference_no || d.remarks || "—"}
                          </td>
                          <td className="p-3 text-right font-medium tabular-nums">
                            {formatCurrency(d.amount)}
                          </td>
                          <td className="p-3 text-right">
                            <div className="flex justify-end gap-1.5">
                              {d.status === "completed" && (
                                <>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() =>
                                      printLoanDisbursementReceipt(
                                        session?.society,
                                        app,
                                        {
                                          member_number: app.members.member_number,
                                          full_name: app.members.full_name,
                                          mobile: app.members.mobile,
                                          address: [app.members.address, app.members.city, app.members.state]
                                            .filter(Boolean)
                                            .join(", "),
                                        },
                                        app.loan_products,
                                        d,
                                      )
                                    }
                                  >
                                    <Printer className="mr-1 size-3.5" /> Receipt
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={async () => {
                                      try {
                                        await downloadLoanDisbursementReceiptPdf(
                                          session?.society,
                                          app,
                                          {
                                            member_number: app.members.member_number,
                                            full_name: app.members.full_name,
                                            mobile: app.members.mobile,
                                            address: [app.members.address, app.members.city, app.members.state]
                                              .filter(Boolean)
                                              .join(", "),
                                          },
                                          app.loan_products,
                                          d,
                                        );
                                        toast.success("Receipt PDF downloaded");
                                      } catch (err) {
                                        toast.error(err instanceof Error ? err.message : "Failed to download receipt PDF");
                                      }
                                    }}
                                  >
                                    <Download className="mr-1 size-3.5" /> PDF
                                  </Button>
                                </>
                              )}
                              <EditDateButton
                                size="icon"
                                target={{
                                  recordType: "loan_disbursement",
                                  recordId: d.id,
                                  recordLabel: "Loan Disbursement",
                                  reference: d.disbursement_number,
                                  memberName: app.members.full_name,
                                  accountNumber: app.application_number,
                                  currentDate: d.txn_date,
                                  invalidateKeys: [["loan", id]],
                                }}
                              />
                              {d.status === "pending" && can("loans", "disburse") && (
                                <>
                                  <Button
                                    size="sm"
                                    disabled={resolvingId === d.id}
                                    onClick={async () => {
                                      setResolvingId(d.id);
                                      try {
                                        await resolveDisb({
                                          data: { disbursement_id: d.id, status: "completed" },
                                        });
                                        toast.success("Pending disbursement completed");
                                        await queryClient.invalidateQueries({ queryKey: ["loan-application", id] });
                                        await queryClient.invalidateQueries({ queryKey: ["loan-applications"] });
                                        await queryClient.invalidateQueries({ queryKey: ["loan-report"] });
                                      } catch (err) {
                                        toast.error(err instanceof Error ? err.message : "Failed to complete disbursement");
                                      } finally {
                                        setResolvingId(null);
                                      }
                                    }}
                                  >
                                    Complete
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="destructive"
                                    disabled={resolvingId === d.id}
                                    onClick={async () => {
                                      setResolvingId(d.id);
                                      try {
                                        await resolveDisb({
                                          data: {
                                            disbursement_id: d.id,
                                            status: "failed",
                                            failure_reason: "Marked failed by operator",
                                          },
                                        });
                                        toast.success("Disbursement marked failed");
                                        await queryClient.invalidateQueries({ queryKey: ["loan-application", id] });
                                      } catch (err) {
                                        toast.error(err instanceof Error ? err.message : "Update failed");
                                      } finally {
                                        setResolvingId(null);
                                      }
                                    }}
                                  >
                                    Fail
                                  </Button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

        </div>

        <div className="space-y-6">
          {decidable && can("loans", "approve") && (
            <Card className="border-primary/30 bg-primary/5">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Sanction decision</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <Label className="mb-1.5 block">Approved amount</Label>
                  <Input
                    type="number"
                    placeholder={String(app.requested_amount)}
                    value={approvedAmount}
                    onChange={(e) => setApprovedAmount(e.target.value)}
                  />
                </div>
                <div>
                  <Label className="mb-1.5 block">First instalment due</Label>
                  <Input type="date" value={firstDue} onChange={(e) => setFirstDue(e.target.value)} />
                </div>
                <div>
                  <Label className="mb-1.5 block">Remarks</Label>
                  <Textarea rows={3} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button className="flex-1" disabled={decision.isPending} onClick={() => decision.mutate("approve")}>
                    <Check className="mr-1.5 size-4" /> Approve
                  </Button>
                  <Button
                    variant="destructive"
                    className="flex-1"
                    disabled={decision.isPending}
                    onClick={() => decision.mutate("reject")}
                  >
                    <X className="mr-1.5 size-4" /> Reject
                  </Button>
                </div>
                <Button
                  variant="outline"
                  className="w-full"
                  disabled={decision.isPending}
                  onClick={() => decision.mutate("review")}
                >
                  Mark under review
                </Button>
              </CardContent>
            </Card>
          )}


          {disbursable && can("loans", "disburse") && (
            <Card className="border-accent/30 bg-accent/5">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">
                  {Number(app.disbursed_amount ?? 0) > 0 ? "Record additional disbursement" : "Disburse approved loan"}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-xs text-muted-foreground">
                  Approved: <strong>{formatCurrency(app.approved_amount ?? 0)}</strong> · Disbursed:{" "}
                  <strong>{formatCurrency(app.disbursed_amount ?? 0)}</strong> · Remaining:{" "}
                  <strong>{formatCurrency(remainingDisbursement)}</strong>
                </p>
                <div>
                  <Label className="mb-1.5 block">Amount to Disburse (max {formatCurrency(maxInputAmount)})</Label>
                  <Input
                    type="number"
                    min={0.01}
                    step="0.01"
                    max={maxInputAmount}
                    placeholder={String(maxInputAmount)}
                    value={disburseAmount}
                    onChange={(e) => setDisburseAmount(e.target.value)}
                  />
                  {amountExceedsMax && (
                    <p className="mt-1 text-xs text-destructive">
                      Amount cannot exceed {formatCurrency(maxInputAmount)}.
                    </p>
                  )}
                  <AmountInWords value={effectiveUpfrontEnabled ? computedNetDisbursement : grossDisburseAmt} />
                </div>
                {upfrontInterestPanel}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label className="mb-1.5 block">Mode</Label>
                    <select
                      className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                      value={disburseMode}
                      onChange={(e) => setDisburseMode(e.target.value as "cash" | "bank")}
                    >
                      <option value="cash">Cash</option>
                      <option value="bank">Bank</option>
                    </select>
                  </div>
                  <div>
                    <Label className="mb-1.5 block">Date</Label>
                    <Input type="date" value={disburseDate} onChange={(e) => setDisburseDate(e.target.value)} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label className="mb-1.5 block">Transaction status</Label>
                    <select
                      className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                      value={disburseStatus}
                      onChange={(e) => setDisburseStatus(e.target.value as "completed" | "pending" | "failed")}
                    >
                      <option value="completed">Completed (paid)</option>
                      <option value="pending">Pending</option>
                      <option value="failed">Failed</option>
                    </select>
                  </div>
                  <div>
                    <Label className="mb-1.5 block">Reference / UTR</Label>
                    <Input
                      placeholder="Cheque / UTR / Ref"
                      value={disburseRef}
                      onChange={(e) => setDisburseRef(e.target.value)}
                    />
                  </div>
                </div>
                {disburseStatus === "failed" && (
                  <div>
                    <Label className="mb-1.5 block">Failure reason</Label>
                    <Input
                      placeholder="Bank transfer timeout / rejected"
                      value={disburseFailureReason}
                      onChange={(e) => setDisburseFailureReason(e.target.value)}
                    />
                  </div>
                )}
                <div>
                  <Label className="mb-1.5 block">Disbursement remarks</Label>
                  <Input
                    placeholder="Tranche 1 / Cash counter payout"
                    value={disburseRemarks}
                    onChange={(e) => setDisburseRemarks(e.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    disabled={preDisbLoading || amountExceedsMax || upfrontPeriodExceedsTenure}
                    onClick={handleOpenPreDisbursementPreview}
                  >
                    <Table2 className="mr-1.5 size-4" /> {preDisbLoading ? "Generating Preview…" : "Preview Instalment Schedule"}
                  </Button>
                  <Button className="w-full" disabled={disbursing || amountExceedsMax} onClick={submitDisbursement}>
                    {disbursing ? "Processing…" : disburseStatus === "completed" ? "Disburse Now" : `Record as ${disburseStatus}`}
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {can("loans", "create") &&
            ["partially_disbursed", "disbursed", "active"].includes(app.status) &&
            Number(app.disbursed_amount ?? 0) > 0 && (
            <Card className="border-success/30 bg-success/5">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <IndianRupee className="size-4 text-success" /> Record collection
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <Label className="mb-1.5 block">Amount received</Label>
                  <Input type="number" min={1} value={repayAmount} onChange={(e) => setRepayAmount(e.target.value)} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label className="mb-1.5 block">Mode</Label>
                    <Select value={repayMode} onValueChange={setRepayMode}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="cash">Cash</SelectItem>
                        <SelectItem value="bank">Bank</SelectItem>
                        <SelectItem value="transfer">Transfer</SelectItem>
                        <SelectItem value="adjustment">Adjustment</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="mb-1.5 block">Date</Label>
                    <Input type="date" value={repayDate} onChange={(e) => setRepayDate(e.target.value)} />
                  </div>
                </div>
                <Button className="w-full" disabled={!repayAmount || repayment.isPending} onClick={() => repayment.mutate()}>
                  {repayment.isPending ? "Posting…" : "Post repayment"}
                </Button>
                {lastPostedReceipt && (
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    onClick={() => setThermalReceipt(lastPostedReceipt)}
                  >
                    <Printer className="mr-1.5 size-4" /> Print Receipt ({lastPostedReceipt.receiptNumber})
                  </Button>
                )}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Guarantors</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {guarantors.length === 0 && <p className="text-muted-foreground">No guarantors recorded.</p>}
              {guarantors.map((g) => (
                <div key={g.id} className="rounded-md border p-3">
                  <p className="font-medium">{g.full_name}</p>
                  <p className="text-xs text-muted-foreground">
                    {g.relationship ?? "—"} · {g.mobile ?? "—"}
                  </p>
                  {g.address && <p className="mt-1 text-xs text-muted-foreground">{g.address}</p>}
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Documents</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {documents.length === 0 && <p className="text-muted-foreground">No documents listed.</p>}
              {documents.map((d) => (
                <label key={d.id} className="flex items-center justify-between gap-3">
                  <span>
                    {d.doc_type}
                    <span className="ml-1 text-xs capitalize text-muted-foreground">({d.party})</span>
                  </span>
                  <Switch
                    checked={d.is_received}
                    disabled={!can("loans", "edit")}
                    onCheckedChange={(v) => docToggle.mutate({ id: d.id, is_received: v })}
                  />
                </label>
              ))}
            </CardContent>
          </Card>

          {Array.isArray((data as { repayments?: unknown[] }).repayments) &&
            ((data as { repayments?: unknown[] }).repayments?.length ?? 0) > 0 && (
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Repayment Receipts</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-xs">
                  {((data as {
                    repayments?: Array<{
                      id?: string;
                      receipt_number?: string;
                      is_reversed?: number | boolean;
                      txn_date?: string;
                      amount?: number | string;
                      payment_mode?: string;
                    }>;
                  }).repayments ?? []).map((rep) => {
                    const repId = String(rep.id ?? "");
                    const receiptNo = String(rep.receipt_number ?? "");
                    const reversed = Boolean(rep.is_reversed);
                    return (
                      <div key={repId} className="flex items-center justify-between gap-2 rounded-md border p-2.5">
                        <div className="min-w-0">
                          <p className="font-semibold truncate">{receiptNo}</p>
                          <p className="text-muted-foreground">
                            {formatDate(String(rep.txn_date ?? ""))} · {formatCurrency(Number(rep.amount ?? 0))} ·{" "}
                            <span className="capitalize">{String(rep.payment_mode ?? "cash")}</span>
                          </p>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={reversed || busyReceiptId === repId}
                          onClick={async () => {
                            setBusyReceiptId(repId);
                            try {
                              const saved = (await fetchRepaymentReceipt({
                                data: { repayment_id: repId },
                              })) as unknown as LoanRepaymentReceiptData;
                              setThermalSociety(saved.society ?? session?.society);
                              setThermalReceipt(loanReceiptToThermal(saved));
                            } catch (err) {
                              toast.error(err instanceof Error ? err.message : "Failed to load receipt");
                            } finally {
                              setBusyReceiptId(null);
                            }
                          }}
                        >
                          <Printer className="mr-1 size-3.5" />
                          {reversed ? "Reversed" : busyReceiptId === repId ? "Loading…" : "Print"}
                        </Button>
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
            )}
        </div>

        <div className="lg:col-span-3">
          <LoanInstallmentSchedule
            applicationNumber={app.application_number}
            productName={app.loan_products ? `${app.loan_products.code} — ${app.loan_products.name}` : "—"}
            repaymentFrequency={app.repayment_frequency ?? "monthly"}
            disbursementDate={app.disbursed_date || disbursements[0]?.txn_date || null}
            appliedDate={app.applied_date}
            tenureMonths={app.tenure_months}
            tenureDays={app.tenure_days}
            maturityDate={app.maturity_date ?? null}
            schedule={schedule}
            repayments={((data as { repayments?: unknown[] }).repayments ?? []) as any}
            showPrincipal={showPrincipal}
            setShowPrincipal={setShowPrincipal}
            showInterest={showInterest}
            setShowInterest={setShowInterest}
            downloadingPdf={downloadingPdf}
            onDownloadPdf={handleDownloadPdf}
            onPrintSchedule={handlePrintSchedule}
            canRecalculate={can("loans", "approve")}
            recalculating={recalculating}
            onRecalculate={async () => {
              setRecalculating(true);
              try {
                const prev = await loanProfitApi.recalculatePreview(app.id);
                setRecalcPreview(prev);
                setRecalcOpen(true);
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Failed to recalculate interest preview");
              } finally {
                setRecalculating(false);
              }
            }}
          />
        </div>
      </div>

      <Dialog open={disburseModalOpen} onOpenChange={setDisburseModalOpen}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Disburse Loan — {app.application_number}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3 rounded-md border bg-muted/40 p-3 text-xs">
              <div>
                <p className="text-muted-foreground">Approved Amount</p>
                <p className="font-semibold tabular-nums">{formatCurrency(app.approved_amount ?? 0)}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Already Disbursed</p>
                <p className="font-semibold tabular-nums">{formatCurrency(app.disbursed_amount ?? 0)}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Remaining</p>
                <p className="font-semibold tabular-nums text-primary">{formatCurrency(remainingDisbursement)}</p>
              </div>
            </div>
            <div>
              <Label className="mb-1.5 block">Amount to Disburse (max {formatCurrency(maxInputAmount)})</Label>
              <Input
                type="number"
                min={0.01}
                step="0.01"
                max={maxInputAmount}
                placeholder={String(maxInputAmount)}
                value={disburseAmount}
                onChange={(e) => setDisburseAmount(e.target.value)}
              />
              {amountExceedsMax && (
                <p className="mt-1 text-xs text-destructive">
                  Amount cannot exceed {formatCurrency(maxInputAmount)}.
                </p>
              )}
              <AmountInWords value={effectiveUpfrontEnabled ? computedNetDisbursement : grossDisburseAmt} />
            </div>
            {upfrontInterestPanel}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="mb-1.5 block">Payment Method</Label>
                <select
                  className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                  value={disburseMode}
                  onChange={(e) => setDisburseMode(e.target.value as "cash" | "bank")}
                >
                  <option value="cash">Cash (Cash in Hand)</option>
                  <option value="bank">Bank (Bank Account)</option>
                </select>
              </div>
              <div>
                <Label className="mb-1.5 block">Disbursement Date</Label>
                <Input type="date" value={disburseDate} onChange={(e) => setDisburseDate(e.target.value)} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="mb-1.5 block">Transaction Reference</Label>
                <Input
                  placeholder="Cheque / UTR / Ref"
                  value={disburseRef}
                  onChange={(e) => setDisburseRef(e.target.value)}
                />
              </div>
              <div>
                <Label className="mb-1.5 block">Status</Label>
                <select
                  className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                  value={disburseStatus}
                  onChange={(e) => setDisburseStatus(e.target.value as "completed" | "pending" | "failed")}
                >
                  <option value="completed">Completed</option>
                  <option value="pending">Pending</option>
                  <option value="failed">Failed</option>
                </select>
              </div>
            </div>
            {disburseStatus === "failed" && (
              <div>
                <Label className="mb-1.5 block">Failure Reason</Label>
                <Input
                  placeholder="Bank transfer timeout / rejected"
                  value={disburseFailureReason}
                  onChange={(e) => setDisburseFailureReason(e.target.value)}
                />
              </div>
            )}
            <div>
              <Label className="mb-1.5 block">Narration</Label>
              <Input
                placeholder="Tranche 1 / Cash counter payout"
                value={disburseRemarks}
                onChange={(e) => setDisburseRemarks(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDisburseModalOpen(false)} disabled={disbursing}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={handleOpenPreDisbursementPreview}
              disabled={disbursing || preDisbLoading || amountExceedsMax || upfrontPeriodExceedsTenure}
            >
              <Table2 className="mr-1.5 size-4" /> {preDisbLoading ? "Loading…" : "Preview Instalment Schedule"}
            </Button>
            <Button onClick={submitDisbursement} disabled={disbursing || amountExceedsMax || upfrontPeriodExceedsTenure}>
              {disbursing ? "Processing…" : disburseStatus === "completed" ? "Disburse Now" : `Record as ${disburseStatus}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={recalcOpen} onOpenChange={setRecalcOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Recalculate Interest Preview — {app.application_number}</DialogTitle>
          </DialogHeader>
          {recalcPreview && (
            <div className="space-y-4 text-sm">
              <div className="overflow-hidden rounded-md border">
                <table className="w-full text-xs">
                  <thead className="bg-muted/60 text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 text-left font-medium">Field</th>
                      <th className="px-3 py-2 text-right font-medium">Existing</th>
                      <th className="px-3 py-2 text-right font-medium">Proposed</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    <tr>
                      <td className="px-3 py-1.5 text-muted-foreground">First EMI Date</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{recalcPreview.original?.first_emi_date ? formatDate(recalcPreview.original.first_emi_date) : "—"}</td>
                      <td className="px-3 py-1.5 text-right font-semibold tabular-nums text-success">{recalcPreview.corrected?.first_emi_date ? formatDate(recalcPreview.corrected.first_emi_date) : "—"}</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-1.5 text-muted-foreground">Maturity Date</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{recalcPreview.original?.maturity_date ? formatDate(recalcPreview.original.maturity_date) : "—"}</td>
                      <td className="px-3 py-1.5 text-right font-semibold tabular-nums text-success">{recalcPreview.corrected?.maturity_date ? formatDate(recalcPreview.corrected.maturity_date) : "—"}</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-1.5 text-muted-foreground">Installment Count</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{recalcPreview.original?.installments ?? 0}</td>
                      <td className="px-3 py-1.5 text-right font-semibold tabular-nums">{recalcPreview.corrected?.installmentCount ?? 0}</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-1.5 text-muted-foreground">Total Principal</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{formatCurrency(recalcPreview.original?.total_principal ?? 0)}</td>
                      <td className="px-3 py-1.5 text-right font-semibold tabular-nums">{formatCurrency(recalcPreview.corrected?.totalPrincipal ?? 0)}</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-1.5 text-muted-foreground">Total Interest</td>
                      <td className="px-3 py-1.5 text-right tabular-nums text-destructive">{formatCurrency(recalcPreview.original?.total_interest ?? 0)}</td>
                      <td className="px-3 py-1.5 text-right font-semibold tabular-nums text-success">{formatCurrency(recalcPreview.corrected?.totalInterest ?? 0)}</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-1.5 text-muted-foreground">Total Repayment</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{formatCurrency(recalcPreview.original?.total_repayment ?? 0)}</td>
                      <td className="px-3 py-1.5 text-right font-semibold tabular-nums">{formatCurrency(recalcPreview.corrected?.totalRepayment ?? 0)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              {Array.isArray(recalcPreview.corrected?.warnings) && recalcPreview.corrected.warnings.length > 0 && (
                <div className="rounded-md border border-warning/40 bg-warning/10 p-2.5 text-xs text-warning-foreground">
                  {recalcPreview.corrected.warnings.map((w: string, i: number) => (
                    <p key={i}>{w}</p>
                  ))}
                </div>
              )}
              <div>
                <p className="text-xs text-muted-foreground">
                  Interest difference: <strong>{formatCurrency(recalcPreview.interest_difference ?? 0)}</strong>.
                  {(recalcPreview.original?.paid_installments ?? 0) > 0
                    ? ` ${recalcPreview.original.paid_installments} paid installment(s) and all posted receipts/GL entries will remain untouched.`
                    : " Existing receipts, disbursements, and posted accounting entries remain untouched."}
                </p>
              </div>
              <div>
                <Label className="mb-1.5 block">Approval Reason</Label>
                <Input value={recalcReason} onChange={(e) => setRecalcReason(e.target.value)} />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setRecalcOpen(false)} disabled={recalcBusy}>Cancel</Button>
            <Button
              disabled={recalcBusy || recalcReason.trim().length < 5}
              onClick={async () => {
                setRecalcBusy(true);
                try {
                  await loanProfitApi.applyRecalculation(app.id, recalcReason.trim());
                  toast.success("Loan schedule corrected & audit logged");
                  setRecalcOpen(false);
                  await queryClient.invalidateQueries({ queryKey: ["loan-application", id] });
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : "Recalculation failed");
                } finally {
                  setRecalcBusy(false);
                }
              }}
            >
              {recalcBusy ? "Applying…" : "Approve & Apply Correction"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(scheduleFormatTarget)} onOpenChange={(o) => !o && setScheduleFormatTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Loan Schedule Format</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2 text-sm">
            <label className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 hover:bg-muted/40">
              <input
                type="radio"
                name="scheduleFormat"
                checked={scheduleFormatChoice === "with_interest"}
                onChange={() => setScheduleFormatChoice("with_interest")}
                className="mt-1"
              />
              <div>
                <p className="font-medium">With Interest Details</p>
                <p className="text-xs text-muted-foreground">
                  Includes interest rate, calculation method, individual interest column, and total interest.
                </p>
              </div>
            </label>
            <label className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 hover:bg-muted/40">
              <input
                type="radio"
                name="scheduleFormat"
                checked={scheduleFormatChoice === "without_interest"}
                onChange={() => setScheduleFormatChoice("without_interest")}
                className="mt-1"
              />
              <div>
                <p className="font-medium">Without Interest Details</p>
                <p className="text-xs text-muted-foreground">
                  Simplified schedule hiding interest rate/method and the interest column while retaining total repayment and outstanding balance.
                </p>
              </div>
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setScheduleFormatTarget(null)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                const target = scheduleFormatTarget;
                const includeInterest = scheduleFormatChoice === "with_interest";
                setScheduleFormatTarget(null);
                if (target === "print") executePrintSchedule(includeInterest);
                else if (target === "pdf") void executeDownloadPdf(includeInterest);
              }}
            >
              Continue
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Pre-Disbursement Provisional Schedule Preview Dialog */}
      <Dialog open={preDisbOpen} onOpenChange={setPreDisbOpen}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Table2 className="size-4 text-primary" />
              Pre-Disbursement Schedule Preview — {app.application_number}
            </DialogTitle>
          </DialogHeader>
          {preDisbPreview && (
            <div className="space-y-3">
              <div className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-center text-xs font-semibold text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                Provisional Instalment Schedule – Loan Not Yet Disbursed
              </div>
              <div className="grid grid-cols-2 gap-3 rounded-md border bg-muted/30 p-3 text-xs sm:grid-cols-4">
                <div>
                  <span className="text-muted-foreground">Sanctioned / Gross</span>
                  <p className="font-semibold tabular-nums">{formatCurrency(preDisbPreview.loanAmount)}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">Upfront Interest</span>
                  <p className="font-semibold tabular-nums text-amber-700 dark:text-amber-300">
                    {formatCurrency(preDisbPreview.upfrontInterestDeduction)}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Net Disbursement</span>
                  <p className="font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
                    {formatCurrency(preDisbPreview.netDisbursementAmount)}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Total Repayment</span>
                  <p className="font-semibold tabular-nums">{formatCurrency(preDisbPreview.totalRepayableAmount)}</p>
                  {preDisbPreview.roundingEnabled && (
                    <p className="text-[11px] text-muted-foreground tabular-nums">
                      Original: {formatCurrency(preDisbPreview.originalTotalRepayableAmount ?? preDisbPreview.totalRepayableAmount)} • Round-Off: {formatCurrency(preDisbPreview.totalRoundOffAmount ?? 0)}
                    </p>
                  )}
                </div>
                <div>
                  <span className="text-muted-foreground">Instalment Amount</span>
                  <p className="font-semibold tabular-nums">
                    {formatCurrency(preDisbPreview.regularInstalmentAmount)}
                    {preDisbPreview.hasDifferentFinalInstalment
                      ? ` (Final: ${formatCurrency(preDisbPreview.finalInstalmentAmount)})`
                      : ""}
                  </p>
                  {preDisbPreview.roundingEnabled && (
                    <p className="text-[11px] text-muted-foreground tabular-nums">
                      Original EMI: {formatCurrency(preDisbPreview.originalRegularInstalmentAmount ?? preDisbPreview.regularInstalmentAmount)}
                    </p>
                  )}
                </div>
                <div>
                  <span className="text-muted-foreground">Proposed Date</span>
                  <p className="font-semibold">{formatDate(preDisbPreview.proposedDisbursementDate)}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">First EMI Date</span>
                  <p className="font-semibold">{preDisbPreview.firstEmiDate ? formatDate(preDisbPreview.firstEmiDate) : "—"}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">Maturity Date</span>
                  <p className="font-semibold">{preDisbPreview.maturityDate ? formatDate(preDisbPreview.maturityDate) : "—"}</p>
                </div>
              </div>

              <div className="max-h-[380px] overflow-y-auto rounded-md border">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 z-10 border-b bg-muted text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2">S.No.</th>
                      <th className="px-3 py-2">EMI Date</th>
                      <th className="px-3 py-2 text-right">Opening Principal</th>
                      <th className="px-3 py-2 text-right">Principal Amount</th>
                      <th className="px-3 py-2 text-right">Interest Amount</th>
                      <th className="px-3 py-2 text-right">Instalment Amount</th>
                      <th className="px-3 py-2 text-right">Closing Principal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {preDisbPreview.rows.map((r) => (
                      <tr key={r.installment_no} className="hover:bg-muted/30">
                        <td className="px-3 py-1.5 font-medium tabular-nums">{r.installment_no}</td>
                        <td className="px-3 py-1.5 whitespace-nowrap">{formatDate(r.due_date)}</td>
                        <td className="px-3 py-1.5 text-right tabular-nums">{formatCurrency(r.opening_principal)}</td>
                        <td className="px-3 py-1.5 text-right tabular-nums">{formatCurrency(r.principal)}</td>
                        <td className="px-3 py-1.5 text-right tabular-nums">{formatCurrency(r.interest)}</td>
                        <td className="px-3 py-1.5 text-right font-semibold tabular-nums">{formatCurrency(r.total_due)}</td>
                        <td className="px-3 py-1.5 text-right tabular-nums">{formatCurrency(r.outstanding)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="sticky bottom-0 z-10 border-t bg-muted font-semibold">
                    <tr>
                      <td className="px-3 py-2" colSpan={3}>Totals ({preDisbPreview.installmentCount} instalments)</td>
                      <td className="px-3 py-2 text-right tabular-nums">{formatCurrency(preDisbPreview.totalPrincipal)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{formatCurrency(preDisbPreview.totalPeriodicInterest)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{formatCurrency(preDisbPreview.totalRepayableAmount)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">₹0.00</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setPreDisbFormatChoice("with_interest");
                setPreDisbFormatTarget("print");
              }}
            >
              <Printer className="mr-1.5 size-4" /> Print Schedule
            </Button>
            <Button
              variant="outline"
              disabled={downloadingPdf}
              onClick={() => {
                setPreDisbFormatChoice("with_interest");
                setPreDisbFormatTarget("pdf");
              }}
            >
              <Download className="mr-1.5 size-4" /> {downloadingPdf ? "Generating…" : "Download PDF"}
            </Button>
            <Button onClick={() => setPreDisbOpen(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Pre-Disbursement Format Modal */}
      <Dialog open={Boolean(preDisbFormatTarget)} onOpenChange={(o) => !o && setPreDisbFormatTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Loan Schedule Format</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2 text-sm">
            <label className="flex cursor-pointer items-start gap-3 rounded-md border p-3 hover:bg-muted/40">
              <input
                type="radio"
                name="preDisbScheduleFormat"
                checked={preDisbFormatChoice === "with_interest"}
                onChange={() => setPreDisbFormatChoice("with_interest")}
                className="mt-0.5"
              />
              <div>
                <p className="font-medium">With Interest Details</p>
                <p className="text-xs text-muted-foreground">
                  Includes interest rate, method, interest column, and total interest breakdown.
                </p>
              </div>
            </label>
            <label className="flex cursor-pointer items-start gap-3 rounded-md border p-3 hover:bg-muted/40">
              <input
                type="radio"
                name="preDisbScheduleFormat"
                checked={preDisbFormatChoice === "without_interest"}
                onChange={() => setPreDisbFormatChoice("without_interest")}
                className="mt-0.5"
              />
              <div>
                <p className="font-medium">Without Interest Details</p>
                <p className="text-xs text-muted-foreground">
                  Simplified schedule hiding interest rate/method and the interest column while retaining total repayment.
                </p>
              </div>
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPreDisbFormatTarget(null)}>Cancel</Button>
            <Button
              onClick={() => {
                const target = preDisbFormatTarget;
                const includeInterest = preDisbFormatChoice === "with_interest";
                setPreDisbFormatTarget(null);
                if (target === "print") executePreDisbPrint(includeInterest);
                else if (target === "pdf") void executePreDisbPdf(includeInterest);
              }}
            >
              Continue
            </Button>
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
    </>
  );
}

function Field({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className={className}>
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-0.5 font-medium">{value}</p>
    </div>
  );
}
