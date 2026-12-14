import { createFileRoute, Link } from "@tanstack/react-router";
import { Banknote, CheckCircle2, ChevronRight } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { QueryErrorBanner } from "@/components/ui/loading";
import { FadeIn } from "@/components/motion";
import { formatCurrency, formatDate } from "@/lib/format";
import { useMemberLoans } from "@/hooks/use-member-portal";

export const Route = createFileRoute("/member/_portal/loan")({
  head: () => ({
    meta: [
      { title: "My Loan Details | Member Portal" },
      { name: "description", content: "Loan installment amount, installments paid and pending, and repayment progress." },
      { property: "og:title", content: "My Loan Details | Member Portal" },
      { property: "og:description", content: "Track your loan repayment progress and next installment date." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: MemberLoan,
});

/* eslint-disable @typescript-eslint/no-explicit-any */
function MemberLoan() {
  const loans = useMemberLoans();
  const list = loans.data?.loans ?? [];

  if (loans.isLoading) return <Skeleton className="h-80 w-full rounded-2xl" />;

  if (loans.isError) {
    return (
      <div className="space-y-5">
        <QueryErrorBanner
          title="Could not load loan details"
          message={loans.error instanceof Error ? loans.error.message : undefined}
          onRetry={() => void loans.refetch()}
          isRetrying={loans.isFetching}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {list.length === 0 && (
        <Card className="rounded-2xl border border-[#E5ECF6] bg-white">
          <CardContent className="py-10 text-center text-sm text-[#64748B]">
            You have no active loan accounts.
          </CardContent>
        </Card>
      )}

      {list.map((loan: any) => {
        const percent = Math.min(Math.max(Number(loan.progress_percent ?? 0), 0), 100);
        const sanctioned = Number(loan.approved_amount ?? loan.requested_amount ?? 0);
        return (
          <div key={loan.id} className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-stretch lg:gap-6">
            <FadeIn className="lg:col-span-5">
              <div className="relative flex h-full flex-col justify-between overflow-hidden rounded-2xl bg-gradient-to-br from-[#0039A8] via-[#0B4ED9] to-[#3C28B8] p-5 text-white shadow-[0_12px_30px_-10px_rgba(37,56,214,0.45)] lg:p-7">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="grid size-10 place-items-center rounded-xl bg-white/15 lg:size-11">
                      <Banknote className="size-5" />
                    </span>
                    <div>
                      <p className="text-xs text-blue-100 lg:text-[15px] lg:font-semibold lg:text-white">
                        {loan.loan_type || "Member Loan"}
                      </p>
                      <p className="font-mono text-sm font-semibold tabular-nums">#{loan.loan_account_number}</p>
                    </div>
                  </div>
                  {loan.next_payment_date ? (
                    <span className="rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-semibold text-[#78350F] lg:px-3 lg:py-1 lg:text-[12px]">
                      EMI Due {formatDate(loan.next_payment_date)}
                    </span>
                  ) : (
                    <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-semibold capitalize text-white">
                      {String(loan.status).replace(/_/g, " ")}
                    </span>
                  )}
                </div>

                <div className="mt-5">
                  <p className="text-xs text-blue-100">Outstanding Principal</p>
                  <p className="mt-1 text-3xl font-bold tracking-tight tabular-nums sm:text-4xl">
                    {formatCurrency(loan.pending_loan_balance ?? 0)}
                  </p>
                </div>

                <div className="mt-4 space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-blue-100">
                    <span>
                      Repaid {formatCurrency(loan.total_amount_paid ?? 0)} of {formatCurrency(sanctioned)}
                    </span>
                    <span className="font-semibold text-white">{percent}%</span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/20">
                    <div className="h-full rounded-full bg-white transition-all" style={{ width: `${percent}%` }} />
                  </div>
                </div>
              </div>
            </FadeIn>

            <section className="flex flex-col gap-2 lg:col-span-7">
              <h2 className="text-sm font-bold text-[#0F2357] lg:hidden">Loan &amp; Repayment Details</h2>
              <Card className="h-full rounded-2xl border border-[#E5ECF6] bg-white shadow-xs lg:border-[#D5DCE8]">
                <CardContent className="space-y-4 p-4 lg:p-6">
                  <h2 className="hidden text-[18px] font-semibold text-[#191B23] lg:block">
                    Loan &amp; Repayment Details
                  </h2>
                  <div className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-3 lg:gap-6">
                    <div>
                      <p className="text-xs text-[#64748B]">Sanctioned Amount</p>
                      <p className="mt-0.5 text-base font-bold text-[#0F2357] tabular-nums">
                        {formatCurrency(sanctioned)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#64748B]">Installment Amount</p>
                      <p className="mt-0.5 text-base font-bold text-[#1D4ED8] tabular-nums">
                        {loan.installment_amount != null ? formatCurrency(loan.installment_amount) : "—"}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#64748B]">Disbursed Amount</p>
                      <p className="mt-0.5 font-semibold text-[#0F2357] tabular-nums">
                        {formatCurrency(loan.disbursed_amount ?? 0)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#64748B]">Remaining Disbursement</p>
                      <p className="mt-0.5 font-semibold text-[#0F2357] tabular-nums">
                        {formatCurrency(loan.remaining_disbursement_amount ?? 0)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#64748B]">Installments Paid / Total</p>
                      <p className="mt-0.5 font-semibold text-[#0F2357]">
                        {loan.installments_paid} of {loan.total_installments} ({loan.frequency})
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#64748B]">Loan Status</p>
                      <span className="mt-0.5 inline-block rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold capitalize text-emerald-700">
                        {String(loan.status).replace(/_/g, " ")}
                      </span>
                    </div>
                    <div>
                      <p className="text-xs text-[#64748B]">Next EMI Date</p>
                      <p className="mt-0.5 font-semibold text-[#0F2357]">
                        {loan.next_payment_date ? formatDate(loan.next_payment_date) : "—"}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#64748B]">Last Payment</p>
                      <p className="mt-0.5 font-semibold text-[#0F2357]">
                        {loan.last_payment_date ? formatDate(loan.last_payment_date) : "—"}
                      </p>
                    </div>
                  </div>

                  {Array.isArray(loan.disbursements) && loan.disbursements.length > 0 && (
                    <div className="border-t border-[#F1F5F9] pt-3">
                      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                        Disbursement History
                      </p>
                      <div className="divide-y divide-[#F1F5F9] rounded-xl border border-[#E5ECF6] text-xs">
                        {loan.disbursements.map((d: any) => (
                          <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                            <div>
                              <span className="font-semibold text-[#0F2357]">{d.disbursement_number}</span>
                              <span className="ml-2 text-[#64748B]">
                                {formatDate(d.txn_date)} · {d.payment_mode}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <Badge
                                variant={d.status === "completed" ? "default" : d.status === "failed" ? "destructive" : "secondary"}
                                className="capitalize"
                              >
                                {d.status}
                              </Badge>
                              <span className="font-semibold tabular-nums text-[#0F2357]">
                                {formatCurrency(d.amount)}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <Button
                    asChild
                    className="h-11 w-full rounded-xl bg-gradient-to-r from-[#0F49C8] to-[#5B21B6] font-semibold text-white shadow-sm"
                  >
                    <Link to="/member/payment-history" className="inline-flex items-center justify-center gap-1.5">
                      <CheckCircle2 className="size-4" /> View Repayment History <ChevronRight className="size-4" />
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            </section>
          </div>
        );
      })}
    </div>
  );
}
