import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Calculator, Calendar, Download, Printer, RotateCcw, Table2 } from "lucide-react";
import { toast } from "sonner";
import {
  calculateStaffEmi,
  listLoanProducts,
  type EmiCalculatorResult,
} from "@/lib/loans.functions";
import { PageHeader, PermissionGate } from "@/components/app-shell";
import { useSession } from "@/hooks/use-session";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AmountInWords } from "@/components/ui/amount-in-words";
import { formatCurrency, formatDate, formatLoanTenure } from "@/lib/format";
import { downloadLoanSchedulePdf, printLoanSchedule } from "@/lib/print";

export const Route = createFileRoute("/_authenticated/loans/emi-calculator")({
  head: () => ({
    meta: [
      { title: "EMI Calculator | Co-operative Society Management System" },
      { name: "description", content: "Staff EMI calculator and estimated instalment schedule generator." },
    ],
  }),
  component: () => (
    <PermissionGate module="loans" action="view">
      <StaffEmiCalculatorPage />
    </PermissionGate>
  ),
});

type LoanProduct = {
  id: string;
  code: string;
  name: string;
  interest_method: string;
  interest_rate: number;
  max_amount: number | null;
  tenure_months?: number | null;
  tenure_days?: number | null;
  max_tenure_months: number | null;
  max_tenure_days?: number | null;
  repayment_frequency?: string | null;
  processing_fee_rate?: number | null;
  is_active: boolean;
};

function StaffEmiCalculatorPage() {
  const { session } = useSession();
  const fetchProducts = useServerFn(listLoanProducts);
  const runCalculate = useServerFn(calculateStaffEmi);

  const { data: productsData } = useQuery({
    queryKey: ["loan-products"],
    queryFn: () => fetchProducts({}),
  });
  const products = ((productsData ?? []) as unknown as LoanProduct[]).filter((p) => p.is_active);

  const todayIso = new Date().toISOString().slice(0, 10);

  const [productId, setProductId] = useState<string>("");
  const [loanAmount, setLoanAmount] = useState("50000");
  const [annualRate, setAnnualRate] = useState("12");
  const [tenureMonths, setTenureMonths] = useState("12");
  const [tenureDays, setTenureDays] = useState("0");
  const [disbursementDate, setDisbursementDate] = useState(todayIso);
  const [interestMethod, setInterestMethod] = useState<"flat" | "reducing">("reducing");
  const [interestCollection, setInterestCollection] = useState<"periodic" | "upfront_only">("periodic");
  const [frequency, setFrequency] = useState<"daily" | "weekly" | "monthly">("monthly");
  const [dayCountConvention, setDayCountConvention] = useState<"actual_365" | "actual_360">("actual_365");

  const [result, setResult] = useState<EmiCalculatorResult | null>(null);
  const [isStale, setIsStale] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [formatTarget, setFormatTarget] = useState<"print" | "pdf" | null>(null);
  const [formatChoice, setFormatChoice] = useState<"with_interest" | "without_interest">("with_interest");
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const selectedProduct = products.find((p) => p.id === productId) ?? null;

  const markDirty = () => {
    if (result) setIsStale(true);
  };

  const handleProductChange = (nextId: string) => {
    const resolved = nextId === "__custom__" ? "" : nextId;
    setProductId(resolved);
    markDirty();
    const chosen = products.find((p) => p.id === resolved);
    if (chosen) {
      setAnnualRate(String(chosen.interest_rate ?? 0));
      setInterestMethod(chosen.interest_method === "flat" ? "flat" : "reducing");
      if (chosen.tenure_months != null || (chosen.tenure_days ?? 0) > 0) {
        setTenureMonths(String(chosen.tenure_months ?? 0));
        setTenureDays(String(chosen.tenure_days ?? 0));
      }
      if (chosen.repayment_frequency === "daily" || chosen.repayment_frequency === "weekly" || chosen.repayment_frequency === "monthly") {
        setFrequency(chosen.repayment_frequency);
      }
      if (chosen.max_amount != null && Number(loanAmount) > Number(chosen.max_amount)) {
        setLoanAmount(String(chosen.max_amount));
      }
    }
  };

  const calcMutation = useMutation({
    mutationFn: () =>
      runCalculate({
        data: {
          product_id: productId || "",
          principal_amount: Number(loanAmount),
          interest_rate: Number(annualRate || 0),
          interest_method: interestMethod,
          interest_period: "annual",
          day_count_convention: dayCountConvention,
          tenure_months: Number(tenureMonths || 0),
          tenure_days: Number(tenureDays || 0),
          repayment_frequency: frequency,
          proposed_disbursement_date: disbursementDate || todayIso,
          interest_collection_policy: interestCollection,
        },
      }),
    onSuccess: (res) => {
      setResult(res);
      setIsStale(false);
    },
    onError: (e: Error) => {
      toast.error(e.message || "Unable to calculate EMI schedule");
    },
  });

  useEffect(() => {
    // Initial sample calculation on mount so staff sees immediate results
    if (!result && !calcMutation.isPending) {
      calcMutation.mutate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleReset = () => {
    setProductId("");
    setLoanAmount("50000");
    setAnnualRate("12");
    setTenureMonths("12");
    setTenureDays("0");
    setDisbursementDate(todayIso);
    setInterestMethod("reducing");
    setInterestCollection("periodic");
    setFrequency("monthly");
    setDayCountConvention("actual_365");
    setResult(null);
    setIsStale(false);
  };

  const buildPrintPayload = () => {
    if (!result) return null;
    const application = {
      application_number: "ESTIMATED",
      status: "estimated",
      requested_amount: result.loanAmount,
      approved_amount: result.loanAmount,
      disbursed_amount: 0,
      interest_rate: result.annualRate,
      interest_method: result.interestMethod,
      tenure_months: result.tenureMonths,
      tenure_days: result.tenureDays,
      maturity_date: result.maturityDate,
      disbursed_date: result.proposedDisbursementDate,
      applied_date: result.proposedDisbursementDate,
      repayment_frequency: result.repaymentFrequency,
      interest_period: "annual",
      day_count_convention: result.dayCountConvention,
      purpose: "Staff EMI Calculator Estimate",
    };
    const member = {
      member_number: "N/A",
      full_name: "Illustration Only",
    };
    const product = selectedProduct
      ? { code: selectedProduct.code, name: selectedProduct.name }
      : result.product
        ? { code: result.product.code, name: result.product.name }
        : null;
    const schedule = result.rows.map((r) => ({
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
    const options = {
      showPrincipal: true,
      showInterest: formatChoice === "with_interest",
      isCalculator: true,
      bannerText: "Estimated Instalment Schedule – For Illustration Only",
      upfrontInterest: result.upfrontInterestDeduction,
      applicableCharges: result.applicableCharges,
      netDisbursement: result.netDisbursementAmount,
      proposedDisbursementDate: result.proposedDisbursementDate,
    };
    return { application, member, product, schedule, options };
  };

  const executePrint = () => {
    const p = buildPrintPayload();
    if (!p) return;
    printLoanSchedule(session?.society, p.application, p.member, p.product, [], p.schedule, [], p.options);
  };

  const executeDownloadPdf = async () => {
    const p = buildPrintPayload();
    if (!p) return;
    setDownloadingPdf(true);
    try {
      await downloadLoanSchedulePdf(session?.society, p.application, p.member, p.product, [], p.schedule, [], p.options);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "PDF generation failed");
    } finally {
      setDownloadingPdf(false);
    }
  };

  const instalmentLabel =
    (result?.repaymentFrequency ?? frequency) === "daily"
      ? "Daily Instalment"
      : (result?.repaymentFrequency ?? frequency) === "weekly"
        ? "Weekly Instalment"
        : "Monthly EMI";

  const hasValidPreview = Boolean(result) && !isStale;

  return (
    <>
      <PageHeader
        title="EMI Calculator"
        description="Read-only loan repayment & instalment schedule estimator using Unity's loan calculation engine."
        actions={
          <Button variant="outline" asChild>
            <Link to="/loans">
              <ArrowLeft className="mr-1.5 size-4" /> Applications
            </Link>
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Input Parameters */}
        <Card className="lg:col-span-5">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Calculator className="size-4 text-primary" /> Loan Parameters
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label className="mb-1.5 block">Loan Product</Label>
              <Select value={productId || "__custom__"} onValueChange={handleProductChange}>
                <SelectTrigger>
                  <SelectValue placeholder="Custom / Manual Parameters" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__custom__">Custom / General Estimate</SelectItem>
                  {products.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.code} — {p.name} ({p.interest_rate}% {p.interest_method})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {selectedProduct && (
                <p className="mt-1 text-xs text-muted-foreground">
                  {selectedProduct.max_amount != null ? `Max ₹${Number(selectedProduct.max_amount).toLocaleString("en-IN")}` : "No amount cap"}
                  {selectedProduct.max_tenure_months != null ? ` · Max ${selectedProduct.max_tenure_months}m` : ""}
                  {Number(selectedProduct.processing_fee_rate ?? 0) > 0
                    ? ` · Processing fee ${selectedProduct.processing_fee_rate}%`
                    : ""}
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="mb-1.5 block">Loan Amount (₹)</Label>
                <Input
                  type="number"
                  min={1}
                  max={selectedProduct?.max_amount ?? undefined}
                  step="100"
                  value={loanAmount}
                  onChange={(e) => {
                    setLoanAmount(e.target.value);
                    markDirty();
                  }}
                />
              </div>
              <div>
                <Label className="mb-1.5 block">Annual Interest Rate (% p.a.)</Label>
                <Input
                  type="number"
                  min={0}
                  max={100}
                  step="0.1"
                  value={annualRate}
                  onChange={(e) => {
                    setAnnualRate(e.target.value);
                    markDirty();
                  }}
                />
                {Number(annualRate || 0) === 0 && (
                  <p className="mt-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                    Zero-interest loan mode
                  </p>
                )}
              </div>
            </div>
            <AmountInWords value={Number(loanAmount || 0)} />

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="mb-1.5 block">Tenure in Months</Label>
                <Input
                  type="number"
                  min={0}
                  max={selectedProduct?.max_tenure_months ?? 360}
                  value={tenureMonths}
                  onChange={(e) => {
                    setTenureMonths(e.target.value);
                    markDirty();
                  }}
                />
              </div>
              <div>
                <Label className="mb-1.5 block">Additional Tenure in Days</Label>
                <Input
                  type="number"
                  min={0}
                  max={selectedProduct?.max_tenure_days ?? 3650}
                  value={tenureDays}
                  onChange={(e) => {
                    setTenureDays(e.target.value);
                    markDirty();
                  }}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="mb-1.5 block">Proposed Disbursement Date</Label>
                <Input
                  type="date"
                  value={disbursementDate}
                  onChange={(e) => {
                    setDisbursementDate(e.target.value);
                    markDirty();
                  }}
                />
              </div>
              <div>
                <Label className="mb-1.5 block">Repayment Frequency</Label>
                <Select
                  value={frequency}
                  onValueChange={(v) => {
                    setFrequency(v as "daily" | "weekly" | "monthly");
                    markDirty();
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="daily">Daily</SelectItem>
                    <SelectItem value="weekly">Weekly</SelectItem>
                    <SelectItem value="monthly">Monthly</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="mb-1.5 block">Interest Calculation Method</Label>
                <Select
                  value={interestMethod}
                  onValueChange={(v) => {
                    setInterestMethod(v as "flat" | "reducing");
                    markDirty();
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="flat">Flat Interest</SelectItem>
                    <SelectItem value="reducing">Reducing Balance</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="mb-1.5 block">Interest Collection Method</Label>
                <Select
                  value={interestCollection}
                  onValueChange={(v) => {
                    setInterestCollection(v as "periodic" | "upfront_only");
                    markDirty();
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="periodic">Periodic Interest</SelectItem>
                    <SelectItem value="upfront_only">Upfront Interest</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <Label className="mb-1.5 block">Day-Count Convention</Label>
              <Select
                value={dayCountConvention}
                onValueChange={(v) => {
                  setDayCountConvention(v as "actual_365" | "actual_360");
                  markDirty();
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="actual_365">Actual / 365</SelectItem>
                  <SelectItem value="actual_360">Actual / 360</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2">
              <Button
                className="flex-1"
                onClick={() => calcMutation.mutate()}
                disabled={calcMutation.isPending}
              >
                <Calculator className="mr-1.5 size-4" />
                {calcMutation.isPending ? "Calculating…" : "Calculate EMI"}
              </Button>
              <Button variant="outline" onClick={handleReset} disabled={calcMutation.isPending}>
                <RotateCcw className="mr-1.5 size-4" /> Reset
              </Button>
            </div>

            {isStale && (
              <div className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                Parameters changed. Click <strong>Calculate EMI</strong> to refresh the schedule and figures.
              </div>
            )}
          </CardContent>
        </Card>

        {/* Right: Results Summary */}
        <div className="space-y-4 lg:col-span-7">
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
              <div>
                <CardTitle className="text-base">EMI Calculation Results</CardTitle>
                <p className="text-xs text-muted-foreground">
                  Estimated calculation only — no loan application, account, or ledger entry is created.
                </p>
              </div>
              <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                For Illustration Only
              </Badge>
            </CardHeader>
            <CardContent className="space-y-4">
              {!result ? (
                <div className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">
                  Enter loan parameters and click <strong>Calculate EMI</strong> to view the repayment breakdown.
                </div>
              ) : (
                <>
                  {/* Highlight Cards */}
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="rounded-md border bg-primary/5 p-3">
                      <p className="text-xs font-medium text-muted-foreground">{instalmentLabel}</p>
                      <p className="mt-1 text-xl font-bold tabular-nums text-primary">
                        {formatCurrency(result.regularInstalmentAmount)}
                      </p>
                      {result.roundingEnabled && (
                        <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                          Original: {formatCurrency(result.originalRegularInstalmentAmount ?? result.regularInstalmentAmount)} • Round-Off: +{formatCurrency(result.roundOffPerInstalment ?? 0)}
                        </p>
                      )}
                      {result.hasDifferentFinalInstalment && (
                        <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                          Final Instalment: <strong>{formatCurrency(result.finalInstalmentAmount)}</strong>
                        </p>
                      )}
                    </div>
                    <div className="rounded-md border bg-emerald-50/70 p-3 dark:bg-emerald-950/30">
                      <p className="text-xs font-medium text-muted-foreground">Net Disbursement Amount</p>
                      <p className="mt-1 text-xl font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                        {formatCurrency(result.netDisbursementAmount)}
                      </p>
                      {result.upfrontInterestDeduction > 0 && (
                        <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                          After ₹{result.upfrontInterestDeduction.toLocaleString("en-IN", { minimumFractionDigits: 2 })} upfront int.
                        </p>
                      )}
                    </div>
                    <div className="rounded-md border bg-muted/40 p-3">
                      <p className="text-xs font-medium text-muted-foreground">Total Repayable Amount</p>
                      <p className="mt-1 text-xl font-bold tabular-nums">
                        {formatCurrency(result.totalRepayableAmount)}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                        Across {result.installmentCount} instalments
                      </p>
                    </div>
                  </div>

                  {/* Detailed Summary Grid */}
                  <div className="grid gap-x-6 gap-y-2.5 rounded-md border bg-muted/20 p-4 text-sm sm:grid-cols-2">
                    <SummaryRow label="Loan Amount (Sanctioned)" value={formatCurrency(result.loanAmount)} />
                    <SummaryRow
                      label="Interest Rate"
                      value={`${result.annualRate}% p.a. (${result.interestMethod === "flat" ? "Flat" : "Reducing"} · ${result.dayCountConvention.replace("_", "/").toUpperCase()})`}
                    />
                    <SummaryRow
                      label="Loan Tenure"
                      value={`${formatLoanTenure(result.tenureMonths, result.tenureDays)} (${result.totalTenureDays} days)`}
                    />
                    <SummaryRow
                      label="Total Interest"
                      value={formatCurrency(result.totalInterest)}
                    />
                    <SummaryRow
                      label="Upfront Interest Deduction"
                      value={formatCurrency(result.upfrontInterestDeduction)}
                    />
                    <SummaryRow
                      label="Applicable Charges"
                      value={formatCurrency(result.applicableCharges)}
                    />
                    <SummaryRow
                      label="Net Disbursement Amount"
                      value={formatCurrency(result.netDisbursementAmount)}
                      highlight
                    />
                    <SummaryRow
                      label="Total Repayable Amount"
                      value={formatCurrency(result.totalRepayableAmount)}
                      highlight
                    />
                    {result.roundingEnabled && (
                      <>
                        <SummaryRow
                          label="Original EMI / Rounded EMI"
                          value={`${formatCurrency(result.originalRegularInstalmentAmount ?? result.regularInstalmentAmount)} → ${formatCurrency(result.regularInstalmentAmount)}`}
                        />
                        <SummaryRow
                          label="Round-Off / Total Round-Off"
                          value={`${formatCurrency(result.roundOffPerInstalment ?? 0)} / inst · Total ${formatCurrency(result.totalRoundOffAmount ?? 0)}`}
                        />
                      </>
                    )}
                    <SummaryRow
                      label="Number of Instalments"
                      value={String(result.installmentCount)}
                    />
                    <SummaryRow
                      label={result.hasDifferentFinalInstalment ? `Regular ${instalmentLabel}` : instalmentLabel}
                      value={formatCurrency(result.regularInstalmentAmount)}
                    />
                    {result.hasDifferentFinalInstalment && (
                      <SummaryRow
                        label="Final Instalment"
                        value={formatCurrency(result.finalInstalmentAmount)}
                      />
                    )}
                    <SummaryRow
                      label="Repayment Frequency"
                      value={result.repaymentFrequency.toUpperCase()}
                    />
                    <SummaryRow
                      label="Proposed Disbursement Date"
                      value={formatDate(result.proposedDisbursementDate)}
                    />
                    <SummaryRow
                      label="First EMI Date"
                      value={result.firstEmiDate ? formatDate(result.firstEmiDate) : "—"}
                    />
                    <SummaryRow
                      label="Maturity Date"
                      value={result.maturityDate ? formatDate(result.maturityDate) : "—"}
                    />
                  </div>

                  {result.interestCollectionPolicy === "upfront_only" && (
                    <div className="rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-900 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-200">
                      <strong>Upfront Interest Treatment:</strong> Upfront interest ({formatCurrency(result.upfrontInterestDeduction)}) is deducted from the sanctioned loan amount ({formatCurrency(result.loanAmount)}), yielding Net Disbursement of <strong>{formatCurrency(result.netDisbursementAmount)}</strong>. Periodic instalment interest remains <strong>₹0.00</strong> so total principal repayment equals <strong>{formatCurrency(result.totalRepayableAmount)}</strong>.
                    </div>
                  )}

                  {Array.isArray(result.warnings) && result.warnings.length > 0 && (
                    <div className="space-y-1 rounded-md border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
                      {result.warnings.map((w, i) => (
                        <p key={i}>• {w}</p>
                      ))}
                    </div>
                  )}

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2 border-t pt-3">
                    <Button
                      variant="default"
                      disabled={!hasValidPreview}
                      onClick={() => setScheduleOpen(true)}
                    >
                      <Table2 className="mr-1.5 size-4" /> View Instalment Schedule
                    </Button>
                    <Button
                      variant="outline"
                      disabled={!hasValidPreview}
                      onClick={() => {
                        setFormatChoice("with_interest");
                        setFormatTarget("print");
                      }}
                    >
                      <Printer className="mr-1.5 size-4" /> Print Schedule
                    </Button>
                    <Button
                      variant="outline"
                      disabled={!hasValidPreview || downloadingPdf}
                      onClick={() => {
                        setFormatChoice("with_interest");
                        setFormatTarget("pdf");
                      }}
                    >
                      <Download className="mr-1.5 size-4" /> {downloadingPdf ? "Generating…" : "Download PDF"}
                    </Button>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Instalment Schedule Modal (Fixed-height scrollable table with sticky header) */}
      <Dialog open={scheduleOpen} onOpenChange={setScheduleOpen}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Calendar className="size-4 text-primary" />
              Estimated Instalment Schedule — For Illustration Only
            </DialogTitle>
          </DialogHeader>
          {result && (
            <div className="space-y-3">
              {result.upfrontInterestDeduction > 0 && (
                <div className="grid grid-cols-2 gap-2 rounded-md border border-blue-200 bg-blue-50/70 p-3 text-xs sm:grid-cols-4 dark:border-blue-800 dark:bg-blue-950/30">
                  <div>
                    <span className="text-muted-foreground">Sanctioned Principal</span>
                    <p className="font-semibold tabular-nums">{formatCurrency(result.loanAmount)}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Upfront Interest ({result.upfrontInterestDays}d)</span>
                    <p className="font-semibold tabular-nums text-amber-700 dark:text-amber-300">
                      -{formatCurrency(result.upfrontInterestDeduction)}
                    </p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Net Disbursement</span>
                    <p className="font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
                      {formatCurrency(result.netDisbursementAmount)}
                    </p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Additional Periodic Interest</span>
                    <p className="font-semibold tabular-nums">{formatCurrency(result.totalPeriodicInterest)}</p>
                  </div>
                </div>
              )}

              <div className="max-h-[420px] overflow-y-auto rounded-md border">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 z-10 border-b bg-muted text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2.5">S.No.</th>
                      <th className="px-3 py-2.5">EMI Date</th>
                      <th className="px-3 py-2.5 text-right">Opening Principal</th>
                      <th className="px-3 py-2.5 text-right">Principal Amount</th>
                      <th className="px-3 py-2.5 text-right">Interest Amount</th>
                      <th className="px-3 py-2.5 text-right">Instalment Amount</th>
                      <th className="px-3 py-2.5 text-right">Closing Principal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {result.rows.map((r) => (
                      <tr key={r.installment_no} className="hover:bg-muted/30">
                        <td className="px-3 py-2 font-medium tabular-nums">{r.installment_no}</td>
                        <td className="px-3 py-2 whitespace-nowrap">{formatDate(r.due_date)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{formatCurrency(r.opening_principal)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{formatCurrency(r.principal)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{formatCurrency(r.interest)}</td>
                        <td className="px-3 py-2 text-right font-semibold tabular-nums">{formatCurrency(r.total_due)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{formatCurrency(r.outstanding)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="sticky bottom-0 z-10 border-t bg-muted font-semibold">
                    <tr>
                      <td className="px-3 py-2.5" colSpan={3}>Totals ({result.installmentCount} instalments)</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{formatCurrency(result.totalPrincipal)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{formatCurrency(result.totalPeriodicInterest)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{formatCurrency(result.totalRepayableAmount)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">₹0.00</td>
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
                setFormatChoice("with_interest");
                setFormatTarget("print");
              }}
            >
              <Printer className="mr-1.5 size-4" /> Print Schedule
            </Button>
            <Button
              variant="outline"
              disabled={downloadingPdf}
              onClick={() => {
                setFormatChoice("with_interest");
                setFormatTarget("pdf");
              }}
            >
              <Download className="mr-1.5 size-4" /> {downloadingPdf ? "Generating…" : "Download PDF"}
            </Button>
            <Button onClick={() => setScheduleOpen(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Loan Schedule Format Modal */}
      <Dialog open={Boolean(formatTarget)} onOpenChange={(o) => !o && setFormatTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Loan Schedule Format</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2 text-sm">
            <label className="flex cursor-pointer items-start gap-3 rounded-md border p-3 hover:bg-muted/40">
              <input
                type="radio"
                name="calcScheduleFormat"
                checked={formatChoice === "with_interest"}
                onChange={() => setFormatChoice("with_interest")}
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
                name="calcScheduleFormat"
                checked={formatChoice === "without_interest"}
                onChange={() => setFormatChoice("without_interest")}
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
            <Button variant="outline" onClick={() => setFormatTarget(null)}>Cancel</Button>
            <Button
              onClick={() => {
                const target = formatTarget;
                setFormatTarget(null);
                if (target === "print") executePrint();
                else if (target === "pdf") void executeDownloadPdf();
              }}
            >
              Continue
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function SummaryRow({
  label,
  value,
  highlight,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-border/50 pb-1.5">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className={`text-right tabular-nums ${highlight ? "font-bold text-primary" : "font-medium"}`}>
        {value}
      </span>
    </div>
  );
}
