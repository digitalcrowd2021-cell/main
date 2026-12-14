import { createFileRoute } from "@tanstack/react-router";
import { Award, CheckCircle2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { QueryErrorBanner } from "@/components/ui/loading";
import { FadeIn } from "@/components/motion";
import { formatCurrency, formatDate } from "@/lib/format";
import { useMemberDeposits } from "@/hooks/use-member-portal";

export const Route = createFileRoute("/member/_portal/fd")({
  head: () => ({
    meta: [
      { title: "My Fixed Deposits | Member Portal" },
      { name: "description", content: "Fixed deposit accounts, balance, interest rate and maturity details." },
      { property: "og:title", content: "My Fixed Deposits | Member Portal" },
      { property: "og:description", content: "View fixed deposit balances and maturity values in the member portal." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: MemberFixedDeposits,
});

/* eslint-disable @typescript-eslint/no-explicit-any */
function MemberFixedDeposits() {
  const deposits = useMemberDeposits();
  const accounts = (deposits.data?.accounts ?? []).filter((a: any) => a.deposit_type === "fixed");
  const totalPrincipal = accounts.reduce((s: number, a: any) => s + Number(a.balance ?? 0), 0);
  const totalMaturity = accounts.reduce((s: number, a: any) => s + Number(a.maturity_amount ?? a.balance ?? 0), 0);
  const primary = accounts[0];

  if (deposits.isLoading) return <Skeleton className="h-80 w-full rounded-2xl" />;

  if (deposits.isError) {
    return (
      <div className="space-y-5">
        <QueryErrorBanner
          title="Could not load fixed deposit accounts"
          message={deposits.error instanceof Error ? deposits.error.message : undefined}
          onRetry={() => void deposits.refetch()}
          isRetrying={deposits.isFetching}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {accounts.length === 0 ? (
        <Card className="rounded-2xl border border-[#E5ECF6] bg-white">
          <CardContent className="py-10 text-center text-sm text-[#64748B]">
            No fixed deposit accounts yet.
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start lg:gap-8">
          <FadeIn className="lg:col-span-5">
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#3C28B8] via-[#5B3DF5] to-[#0B4ED9] p-5 text-white shadow-[0_12px_30px_-10px_rgba(79,38,212,0.45)] lg:p-7">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="grid size-10 place-items-center rounded-xl bg-white/15 lg:size-11">
                    <Award className="size-5" />
                  </span>
                  <div>
                    <p className="text-xs text-indigo-100 lg:text-[15px] lg:font-semibold lg:text-white">
                      Total Fixed Deposits
                    </p>
                    <p className="text-sm font-semibold text-indigo-100">
                      {accounts.length} {accounts.length === 1 ? "Active Deposit" : "Deposits"}
                    </p>
                  </div>
                </div>
                {primary?.interest_rate ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#D1FAE5] px-3 py-1 text-[11px] font-semibold text-[#065F46] lg:text-[12px]">
                    <span className="size-1.5 rounded-full bg-[#047857]" />
                    {primary.interest_rate}% p.a.
                  </span>
                ) : null}
              </div>

              <div className="mt-5 lg:mt-8">
                <p className="text-xs text-indigo-100">Principal Deposited</p>
                <p className="mt-1 text-3xl font-bold tracking-tight tabular-nums sm:text-4xl">
                  {formatCurrency(totalPrincipal)}
                </p>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-white/15 pt-3 text-xs text-indigo-100 lg:mt-8 lg:pt-4">
                <div>
                  <p className="text-[11px] text-indigo-200">Maturity Value</p>
                  <p className="text-sm font-semibold text-white tabular-nums lg:text-base">{formatCurrency(totalMaturity)}</p>
                </div>
                {primary?.maturity_date && (
                  <div className="text-right">
                    <p className="text-[11px] text-indigo-200">Maturity Date</p>
                    <p className="text-sm font-semibold text-white lg:text-base">{formatDate(primary.maturity_date)}</p>
                  </div>
                )}
              </div>
            </div>
          </FadeIn>

          <section className="space-y-3 lg:col-span-7 lg:space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#0F2357] lg:text-[18px] lg:font-semibold lg:text-[#191B23]">
                Deposit Details
              </h2>
              {primary && <span className="font-mono text-xs font-medium text-[#64748B] lg:text-[13px] lg:text-[#434655]">#{primary.account_number}</span>}
            </div>

            {accounts.map((a: any) => (
              <FadeIn key={a.id}>
                <Card className="rounded-2xl border border-[#E5ECF6] bg-white shadow-xs">
                  <CardContent className="space-y-4 p-4">
                    <div className="flex items-start justify-between gap-3 border-b border-[#F1F5F9] pb-3">
                      <div className="flex items-center gap-3">
                        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-violet-50 text-violet-600">
                          <CheckCircle2 className="size-5" />
                        </span>
                        <div>
                          <p className="text-sm font-bold text-[#0F2357]">
                            {a.product_name || "Term Deposit"}
                            {a.tenure_months ? ` · ${a.tenure_months} Months` : ""}
                          </p>
                          <p className="text-xs text-[#64748B]">
                            #{a.account_number} · Started {formatDate(a.opened_date)}
                          </p>
                        </div>
                      </div>
                      <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold capitalize text-emerald-700">
                        {a.status}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-4 text-sm">
                      <div>
                        <p className="text-xs text-[#64748B]">Deposit Amount</p>
                        <p className="mt-0.5 text-base font-bold text-[#0F2357] tabular-nums">
                          {formatCurrency(a.balance)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-[#64748B]">Maturity Value</p>
                        <p className="mt-0.5 text-base font-bold text-emerald-600 tabular-nums">
                          {a.maturity_amount ? formatCurrency(a.maturity_amount) : "—"}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-[#64748B]">Interest Rate</p>
                        <p className="mt-0.5 font-semibold text-[#0F2357]">
                          {a.interest_rate ? `${a.interest_rate}% p.a.` : "—"}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-[#64748B]">Maturity Date</p>
                        <p className="mt-0.5 font-semibold text-[#0F2357]">
                          {a.maturity_date ? formatDate(a.maturity_date) : "—"}
                        </p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </FadeIn>
            ))}
          </section>
        </div>
      )}
    </div>
  );
}
