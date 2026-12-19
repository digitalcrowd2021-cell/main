import { Fragment, useMemo, useState } from "react";
import {
  Calendar,
  ChevronDown,
  ChevronUp,
  Download,
  Printer,
  RefreshCw,
  Search,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { computeLoanMaturityDate, formatCurrency, formatDate } from "@/lib/format";

export type ScheduleRowItem = {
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
};

export type RepaymentRefItem = {
  id: string;
  receipt_number?: string;
  txn_date?: string;
  schedule_id?: string | null;
  amount?: number | string;
};

type DerivedStatus = "paid" | "overdue" | "partial" | "upcoming" | "pending";

function getDerivedStatus(s: ScheduleRowItem, todayIso: string): DerivedStatus {
  const st = String(s.status || "").toLowerCase();
  const paid = Number(s.paid_amount ?? 0);
  const totalDue = Number(s.total_due ?? 0);
  if (st === "paid" || (totalDue > 0 && paid >= totalDue - 0.01)) return "paid";
  const dueIso = String(s.due_date || "").slice(0, 10);
  if (st === "partial" || paid > 0) {
    return dueIso && dueIso < todayIso ? "overdue" : "partial";
  }
  if (dueIso && dueIso < todayIso) return "overdue";
  if (dueIso && dueIso >= todayIso) return "upcoming";
  return "pending";
}

function StatusBadge({ status }: { status: DerivedStatus }) {
  const config: Record<DerivedStatus, { label: string; cls: string }> = {
    paid: { label: "Paid", cls: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300" },
    overdue: { label: "Overdue", cls: "border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300" },
    partial: { label: "Partially Paid", cls: "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300" },
    upcoming: { label: "Upcoming", cls: "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300" },
    pending: { label: "Pending", cls: "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300" },
  };
  const item = config[status];
  return (
    <Badge variant="outline" className={`font-medium ${item.cls}`}>
      {item.label}
    </Badge>
  );
}

export function LoanInstallmentSchedule({
  applicationNumber,
  productName,
  repaymentFrequency,
  disbursementDate,
  appliedDate,
  tenureMonths,
  tenureDays,
  maturityDate,
  schedule,
  repayments = [],
  showPrincipal,
  setShowPrincipal,
  showInterest,
  setShowInterest,
  downloadingPdf,
  onDownloadPdf,
  onPrintSchedule,
  canRecalculate,
  recalculating,
  onRecalculate,
}: {
  applicationNumber: string;
  productName: string;
  repaymentFrequency: string;
  disbursementDate?: string | null;
  appliedDate: string;
  tenureMonths: number;
  tenureDays?: number | undefined;
  maturityDate?: string | null;
  schedule: ScheduleRowItem[];
  repayments?: RepaymentRefItem[];
  showPrincipal: boolean;
  setShowPrincipal: (v: boolean) => void;
  showInterest: boolean;
  setShowInterest: (v: boolean) => void;
  downloadingPdf: boolean;
  onDownloadPdf: () => void;
  onPrintSchedule: () => void;
  canRecalculate: boolean;
  recalculating?: boolean;
  onRecalculate: () => void;
}) {
  const [filter, setFilter] = useState<"all" | "paid" | "upcoming" | "overdue" | "partial">("all");
  const [emiSearch, setEmiSearch] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const todayIso = new Date().toISOString().slice(0, 10);
  const effectiveDisbDate = disbursementDate || appliedDate;
  const firstEmiDate = schedule[0]?.due_date || null;
  const effectiveMaturityDate =
    maturityDate || computeLoanMaturityDate(effectiveDisbDate, tenureMonths, tenureDays);

  const totals = useMemo(
    () =>
      schedule.reduce(
        (acc, r) => ({
          principal: acc.principal + Number(r.principal ?? 0),
          interest: acc.interest + Number(r.interest ?? 0),
          repayment: acc.repayment + Number(r.total_due ?? 0),
          paid: acc.paid + Number(r.paid_amount ?? 0),
        }),
        { principal: 0, interest: 0, repayment: 0, paid: 0 },
      ),
    [schedule],
  );
  const outstandingAmount = Math.max(0, totals.repayment - totals.paid);

  const enriched = useMemo(
    () =>
      schedule.map((s) => {
        const derivedStatus = getDerivedStatus(s, todayIso);
        const opening =
          s.opening_principal != null
            ? Number(s.opening_principal)
            : Number(s.outstanding) + Number(s.principal);
        const remaining = Math.max(0, Number(s.total_due) - Number(s.paid_amount ?? 0));
        const matchedRepayment = repayments.find((r) => r.schedule_id === s.id) ?? null;
        return { ...s, derivedStatus, opening, remaining, matchedRepayment };
      }),
    [schedule, repayments, todayIso],
  );

  const filtered = useMemo(() => {
    const q = emiSearch.trim();
    return enriched.filter((s) => {
      if (filter !== "all" && s.derivedStatus !== filter) return false;
      if (q && !String(s.installment_no).includes(q)) return false;
      return true;
    });
  }, [enriched, filter, emiSearch]);

  const counts = useMemo(
    () => ({
      all: enriched.length,
      paid: enriched.filter((s) => s.derivedStatus === "paid").length,
      upcoming: enriched.filter((s) => s.derivedStatus === "upcoming").length,
      overdue: enriched.filter((s) => s.derivedStatus === "overdue").length,
      partial: enriched.filter((s) => s.derivedStatus === "partial").length,
    }),
    [enriched],
  );

  return (
    <Card className="overflow-hidden border-border/80 shadow-sm">
      {/* 1. Modern Schedule Header */}
      <CardHeader className="border-b bg-muted/25 pb-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="flex items-center gap-2 text-lg font-semibold">
                <Calendar className="size-4 text-primary" /> Instalment Schedule
              </CardTitle>
              <Badge variant="outline" className="font-mono text-xs">
                {applicationNumber}
              </Badge>
              <Badge variant="secondary" className="capitalize text-xs">
                {repaymentFrequency}
              </Badge>
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span>
                Product: <strong className="text-foreground">{productName || "—"}</strong>
              </span>
              <span>
                Disbursed: <strong className="text-foreground">{effectiveDisbDate ? formatDate(effectiveDisbDate) : "—"}</strong>
              </span>
              <span>
                First EMI Date: <strong className="text-foreground">{firstEmiDate ? formatDate(firstEmiDate) : "—"}</strong>
              </span>
              <span>
                Maturity: <strong className="text-foreground">{effectiveMaturityDate ? formatDate(effectiveMaturityDate) : "—"}</strong>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={schedule.length === 0}
              onClick={onPrintSchedule}
            >
              <Printer className="mr-1.5 size-3.5" /> Print Schedule
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={schedule.length === 0 || downloadingPdf}
              onClick={onDownloadPdf}
            >
              <Download className="mr-1.5 size-3.5" /> {downloadingPdf ? "Generating…" : "Download PDF"}
            </Button>
            {canRecalculate && schedule.length > 0 && (
              <Button
                size="sm"
                variant="outline"
                disabled={recalculating}
                onClick={onRecalculate}
              >
                <RefreshCw className={`mr-1.5 size-3.5 ${recalculating ? "animate-spin" : ""}`} />
                {recalculating ? "Loading…" : "Recalculate Interest"}
              </Button>
            )}
          </div>
        </div>

        {/* 2. Four Summary Cards */}
        {schedule.length > 0 && (
          <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-lg border bg-background p-3">
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Total Principal</p>
              <p className="mt-1 text-base font-bold tabular-nums">{formatCurrency(totals.principal)}</p>
            </div>
            <div className="rounded-lg border bg-background p-3">
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Total Interest</p>
              <p className="mt-1 text-base font-bold tabular-nums">{formatCurrency(totals.interest)}</p>
            </div>
            <div className="rounded-lg border bg-background p-3">
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Total Repayment</p>
              <p className="mt-1 text-base font-bold tabular-nums">{formatCurrency(totals.repayment)}</p>
            </div>
            <div className="rounded-lg border border-primary/25 bg-primary/5 p-3">
              <p className="text-[11px] font-medium uppercase tracking-wide text-primary">Outstanding Amount</p>
              <p className="mt-1 text-base font-bold text-primary tabular-nums">{formatCurrency(outstandingAmount)}</p>
            </div>
          </div>
        )}

        {/* 3. Filters & Search */}
        {schedule.length > 0 && (
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "all", label: `All (${counts.all})` },
                  { id: "paid", label: `Paid (${counts.paid})` },
                  { id: "upcoming", label: `Upcoming (${counts.upcoming})` },
                  { id: "overdue", label: `Overdue (${counts.overdue})` },
                  { id: "partial", label: `Partially Paid (${counts.partial})` },
                ] as const
              ).map((tab) => (
                <Button
                  key={tab.id}
                  type="button"
                  size="sm"
                  variant={filter === tab.id ? "default" : "outline"}
                  className="h-7 px-2.5 text-xs"
                  onClick={() => setFilter(tab.id)}
                >
                  {tab.label}
                </Button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative w-36">
                <Search className="absolute left-2.5 top-2 size-3.5 text-muted-foreground" />
                <Input
                  className="h-8 pl-8 text-xs"
                  placeholder="EMI #..."
                  value={emiSearch}
                  onChange={(e) => setEmiSearch(e.target.value)}
                />
              </div>
              <label className="flex cursor-pointer items-center gap-1.5 text-xs">
                <Switch checked={showPrincipal} onCheckedChange={setShowPrincipal} />
                <span>Principal</span>
              </label>
              <label className="flex cursor-pointer items-center gap-1.5 text-xs">
                <Switch checked={showInterest} onCheckedChange={setShowInterest} />
                <span>Interest</span>
              </label>
            </div>
          </div>
        )}
      </CardHeader>

      <CardContent className="p-0">
        {schedule.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted-foreground">
            The repayment schedule is generated automatically when the first disbursement is completed.
          </p>
        ) : (
          <>
            {/* Desktop Table with internal vertical scroll, sticky header & sticky totals */}
            <div className="hidden max-h-[480px] w-full overflow-x-auto overflow-y-auto [scrollbar-gutter:stable] [scrollbar-width:thin] print:max-h-none print:overflow-visible md:block">
              <table className="w-full border-collapse text-sm">
                <thead className="sticky top-0 z-20 bg-muted text-[11px] uppercase tracking-wider text-muted-foreground shadow-[0_1px_0_0_hsl(var(--border))]">
                  <tr>
                    <th className="whitespace-nowrap px-3 py-2.5 text-left">EMI No.</th>
                    <th className="whitespace-nowrap px-3 py-2.5 text-left">EMI Date</th>
                    <th className="whitespace-nowrap px-3 py-2.5 text-right">Opening Balance</th>
                    {showPrincipal && <th className="whitespace-nowrap px-3 py-2.5 text-right">Principal</th>}
                    {showInterest && <th className="whitespace-nowrap px-3 py-2.5 text-right">Interest</th>}
                    <th className="whitespace-nowrap px-3 py-2.5 text-right">EMI Amount</th>
                    <th className="whitespace-nowrap px-3 py-2.5 text-right">Paid Amount</th>
                    <th className="whitespace-nowrap px-3 py-2.5 text-right">Closing Balance</th>
                    <th className="whitespace-nowrap px-3 py-2.5 text-left">Status</th>
                    <th className="whitespace-nowrap px-3 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((s) => {
                    const isExpanded = expandedId === s.id;
                    return (
                      <Fragment key={s.id}>
                        <tr
                          className="cursor-pointer border-t odd:bg-background even:bg-muted/20 transition-colors hover:bg-muted/40"
                          onClick={() => setExpandedId(isExpanded ? null : s.id)}
                        >
                          <td className="whitespace-nowrap px-3 py-2 font-semibold">#{s.installment_no}</td>
                          <td className="whitespace-nowrap px-3 py-2">{formatDate(s.due_date)}</td>
                          <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{formatCurrency(s.opening)}</td>
                          {showPrincipal && (
                            <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{formatCurrency(s.principal)}</td>
                          )}
                          {showInterest && (
                            <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{formatCurrency(s.interest)}</td>
                          )}
                          <td className="whitespace-nowrap px-3 py-2 text-right font-semibold tabular-nums">{formatCurrency(s.total_due)}</td>
                          <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-emerald-700 dark:text-emerald-400">
                            {formatCurrency(s.paid_amount)}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{formatCurrency(s.outstanding)}</td>
                          <td className="whitespace-nowrap px-3 py-2">
                            <StatusBadge status={s.derivedStatus} />
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-right">
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-xs"
                              onClick={(e) => {
                                e.stopPropagation();
                                setExpandedId(isExpanded ? null : s.id);
                              }}
                            >
                              {isExpanded ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
                            </Button>
                          </td>
                        </tr>
                        {isExpanded && (
                          <tr className="border-t bg-muted/20">
                            <td colSpan={8 + (showPrincipal ? 1 : 0) + (showInterest ? 1 : 0)} className="px-4 py-3">
                              <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4 lg:grid-cols-6">
                                <div>
                                  <span className="text-muted-foreground">EMI Number</span>
                                  <p className="font-semibold">#{s.installment_no}</p>
                                </div>
                                <div>
                                  <span className="text-muted-foreground">EMI Date</span>
                                  <p className="font-semibold">{formatDate(s.due_date)}</p>
                                </div>
                                <div>
                                  <span className="text-muted-foreground">Opening Balance</span>
                                  <p className="font-semibold tabular-nums">{formatCurrency(s.opening)}</p>
                                </div>
                                <div>
                                  <span className="text-muted-foreground">Principal</span>
                                  <p className="font-semibold tabular-nums">{formatCurrency(s.principal)}</p>
                                </div>
                                <div>
                                  <span className="text-muted-foreground">Interest</span>
                                  <p className="font-semibold tabular-nums">{formatCurrency(s.interest)}</p>
                                </div>
                                <div>
                                  <span className="text-muted-foreground">Total EMI</span>
                                  <p className="font-semibold tabular-nums">{formatCurrency(s.total_due)}</p>
                                </div>
                                <div>
                                  <span className="text-muted-foreground">Amount Paid</span>
                                  <p className="font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                                    {formatCurrency(s.paid_amount)}
                                  </p>
                                </div>
                                <div>
                                  <span className="text-muted-foreground">Remaining Due</span>
                                  <p className="font-semibold tabular-nums text-primary">{formatCurrency(s.remaining)}</p>
                                </div>
                                <div>
                                  <span className="text-muted-foreground">Closing Balance</span>
                                  <p className="font-semibold tabular-nums">{formatCurrency(s.outstanding)}</p>
                                </div>
                                <div>
                                  <span className="text-muted-foreground">Payment Date</span>
                                  <p className="font-semibold">
                                    {s.matchedRepayment?.txn_date ? formatDate(s.matchedRepayment.txn_date) : "—"}
                                  </p>
                                </div>
                                <div>
                                  <span className="text-muted-foreground">Receipt Ref</span>
                                  <p className="font-semibold">{s.matchedRepayment?.receipt_number || "—"}</p>
                                </div>
                                <div>
                                  <span className="text-muted-foreground">Status</span>
                                  <div className="mt-0.5">
                                    <StatusBadge status={s.derivedStatus} />
                                  </div>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                  {filtered.length === 0 && (
                    <tr>
                      <td
                        colSpan={8 + (showPrincipal ? 1 : 0) + (showInterest ? 1 : 0)}
                        className="p-8 text-center text-sm text-muted-foreground"
                      >
                        No installments match the selected filter.
                      </td>
                    </tr>
                  )}
                </tbody>
                <tfoot className="sticky bottom-0 z-20 border-t bg-muted font-semibold shadow-[0_-1px_0_0_hsl(var(--border))]">
                  <tr>
                    <td className="whitespace-nowrap px-3 py-2.5" colSpan={3}>
                      Totals ({schedule.length} EMIs{filtered.length !== schedule.length ? ` · ${filtered.length} shown` : ""})
                    </td>
                    {showPrincipal && (
                      <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">{formatCurrency(totals.principal)}</td>
                    )}
                    {showInterest && (
                      <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">{formatCurrency(totals.interest)}</td>
                    )}
                    <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">{formatCurrency(totals.repayment)}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">{formatCurrency(totals.paid)}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">{formatCurrency(outstandingAmount)}</td>
                    <td colSpan={2} />
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Mobile Cards with internal vertical scroll */}
            <div className="max-h-[480px] divide-y overflow-y-auto [scrollbar-width:thin] md:hidden">
              {filtered.map((s) => {
                const isExpanded = expandedId === s.id;
                return (
                  <div key={s.id} className="p-3.5">
                    <button
                      type="button"
                      className="flex w-full items-center justify-between gap-2 text-left"
                      onClick={() => setExpandedId(isExpanded ? null : s.id)}
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold">EMI #{s.installment_no}</span>
                          <StatusBadge status={s.derivedStatus} />
                        </div>
                        <p className="mt-0.5 text-xs text-muted-foreground">EMI Date: {formatDate(s.due_date)}</p>
                      </div>
                      <div className="flex items-center gap-2 text-right">
                        <div>
                          <p className="font-semibold tabular-nums">{formatCurrency(s.total_due)}</p>
                          <p className="text-[11px] text-muted-foreground tabular-nums">
                            Paid {formatCurrency(s.paid_amount)}
                          </p>
                        </div>
                        {isExpanded ? <ChevronUp className="size-4 text-muted-foreground" /> : <ChevronDown className="size-4 text-muted-foreground" />}
                      </div>
                    </button>
                    {isExpanded && (
                      <div className="mt-3 grid grid-cols-2 gap-2 rounded-md border bg-muted/30 p-2.5 text-xs">
                        <div>
                          <span className="text-muted-foreground">Opening Bal:</span>{" "}
                          <strong className="tabular-nums">{formatCurrency(s.opening)}</strong>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Principal:</span>{" "}
                          <strong className="tabular-nums">{formatCurrency(s.principal)}</strong>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Interest:</span>{" "}
                          <strong className="tabular-nums">{formatCurrency(s.interest)}</strong>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Remaining:</span>{" "}
                          <strong className="text-primary tabular-nums">{formatCurrency(s.remaining)}</strong>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Closing Bal:</span>{" "}
                          <strong className="tabular-nums">{formatCurrency(s.outstanding)}</strong>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Receipt Ref:</span>{" "}
                          <strong>{s.matchedRepayment?.receipt_number || "—"}</strong>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
              {filtered.length === 0 && (
                <p className="p-6 text-center text-sm text-muted-foreground">No installments match the selected filter.</p>
              )}
            </div>
            <div className="border-t bg-muted/60 px-3.5 py-2.5 text-xs md:hidden">
              <div className="flex items-center justify-between font-semibold">
                <span>
                  Totals ({schedule.length} EMIs{filtered.length !== schedule.length ? ` · ${filtered.length} shown` : ""})
                </span>
                <span className="tabular-nums">{formatCurrency(totals.repayment)}</span>
              </div>
              <div className="mt-1 grid grid-cols-3 gap-2 text-[11px] text-muted-foreground tabular-nums">
                <span>Prin: <strong className="text-foreground">{formatCurrency(totals.principal)}</strong></span>
                <span>Int: <strong className="text-foreground">{formatCurrency(totals.interest)}</strong></span>
                <span className="text-right">Paid: <strong className="text-emerald-700 dark:text-emerald-400">{formatCurrency(totals.paid)}</strong></span>
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
