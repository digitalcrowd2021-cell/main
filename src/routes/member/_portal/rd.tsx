import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Repeat } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { QueryErrorBanner } from "@/components/ui/loading";
import { FadeIn } from "@/components/motion";
import { formatCurrency, formatDate } from "@/lib/format";
import { useMemberDeposits } from "@/hooks/use-member-portal";

export const Route = createFileRoute("/member/_portal/rd")({
  head: () => ({
    meta: [
      { title: "My Deposits | Member Portal" },
      { name: "description", content: "Recurring deposit installments paid, pending and maturity details." },
      { property: "og:title", content: "My Deposits | Member Portal" },
      { property: "og:description", content: "Track daily, recurring and fixed deposit progress in the member portal." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: MemberDeposits,
});

/* eslint-disable @typescript-eslint/no-explicit-any */
function MemberDeposits() {
  const deposits = useMemberDeposits();
  const accounts = deposits.data?.accounts ?? [];
  const activity = new Map<string, any[]>();
  for (const payment of deposits.data?.transactions ?? []) {
    const list = activity.get(payment.deposit_account_id) ?? [];
    list.push(payment);
    activity.set(payment.deposit_account_id, list);
  }

  if (deposits.isLoading) return <Skeleton className="h-80 w-full rounded-2xl" />;

  if (deposits.isError) {
    return (
      <div className="space-y-5">
        <QueryErrorBanner
          title="Could not load deposit accounts"
          message={deposits.error instanceof Error ? deposits.error.message : undefined}
          onRetry={() => void deposits.refetch()}
          isRetrying={deposits.isFetching}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {accounts.length === 0 && (
        <Card className="rounded-2xl border border-[#E5ECF6] bg-white">
          <CardContent className="py-10 text-center text-sm text-[#64748B]">
            No deposit accounts yet.
          </CardContent>
        </Card>
      )}

      {accounts.map((a: any) => {
        const recurring = a.deposit_type === "recurring";
        const label = recurring ? "Recurring Deposit" : a.deposit_type === "daily" ? "Daily Deposit" : a.deposit_type === "fixed" ? "Fixed Deposit" : a.product_name;
        const frequency = a.installment_frequency ?? "monthly";
        const heading = recurring ? "Installments & maturity" : "Account details";
        const total = Number(a.installments_total ?? 0);
        const paid = Number(a.installments_paid ?? 0);
        const percent = total ? Math.min(Math.round((paid / total) * 100), 100) : 0;
        const pending = Math.max(total - paid, 0);

        return (
          <div key={a.id} className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-stretch lg:gap-6">
            <FadeIn className="lg:col-span-5">
              <div className="relative flex h-full flex-col justify-between overflow-hidden rounded-2xl bg-gradient-to-br from-[#0E5A64] via-[#0039A8] to-[#0B4ED9] p-5 text-white shadow-[0_12px_30px_-10px_rgba(14,72,120,0.4)] lg:p-7">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/15 lg:size-11">
                      <Repeat className="size-5" />
                    </span>
                    <div>
                      <p className="text-xs text-teal-100 lg:text-[15px] lg:font-semibold lg:text-white">
                        {label}
                      </p>
                      <p className="break-all font-mono text-sm font-semibold text-[#B5C4FF] tabular-nums">#{a.account_number}</p>
                    </div>
                  </div>
                  {a.interest_rate ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#D1FAE5] px-3 py-1 text-[11px] font-semibold text-[#065F46] lg:text-[12px]">
                      <span className="size-1.5 rounded-full bg-[#047857]" />
                      {a.interest_rate}% p.a.
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#D1FAE5] px-3 py-1 text-[11px] font-semibold capitalize text-[#065F46] lg:text-[12px]">
                      {a.status}
                    </span>
                  )}
                </div>

                <div className="mt-5">
                  <p className="text-xs text-[#B5C4FF]">Current balance</p>
                  <p className="mt-1 break-all text-2xl font-bold tracking-tight tabular-nums sm:text-4xl">
                    {formatCurrency(a.balance)}
                  </p>
                </div>

                {a.deposit_type === "recurring" && total > 0 && (
                  <div className="mt-4 space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-[#B5C4FF]">
                      <span>{paid} of {total} installments paid</span>
                      <span className="font-semibold text-white">{percent}%</span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/20">
                      <div className="h-full rounded-full bg-white transition-all" style={{ width: `${percent}%` }} />
                    </div>
                  </div>
                )}
              </div>
            </FadeIn>

            <section className="flex flex-col gap-2 lg:col-span-7">
              <h2 className="text-sm font-bold text-[#0F2357] lg:hidden">{heading}</h2>
              <Card className="h-full rounded-2xl border border-[#E5ECF6] bg-white shadow-xs lg:border-[#D5DCE8]">
                <CardContent className="flex h-full flex-col justify-between gap-5 p-4 lg:p-6">
                  <h2 className="hidden text-[18px] font-semibold text-[#191B23] lg:block">
                    {heading}
                  </h2>
                  <div className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-3 lg:gap-6">
                  {recurring && a.installment_amount ? (
                    <div>
                      <p className="text-xs text-[#64748B]"><span className="capitalize">{frequency}</span> installment</p>
                      <p className="mt-0.5 text-base font-bold text-[#0F2357] tabular-nums">
                        {formatCurrency(a.installment_amount)}
                      </p>
                    </div>
                  ) : null}
                  {a.maturity_amount ? (
                    <div>
                      <p className="text-xs text-[#64748B]">Expected Maturity</p>
                      <p className="mt-0.5 text-base font-bold text-emerald-600 tabular-nums">
                        {formatCurrency(a.maturity_amount)}
                      </p>
                    </div>
                  ) : null}
                  {recurring && a.next_installment_date && <div>
                    <p className="text-xs text-[#64748B]">Next Due Date</p>
                    <p className="mt-0.5 font-semibold text-[#0F2357]">
                      {a.next_installment_date ? formatDate(a.next_installment_date) : "—"}
                    </p>
                  </div>}
                  <div>
                    <p className="text-xs text-[#64748B]">Status</p>
                    <p className="mt-0.5 font-semibold capitalize text-[#0F2357]">{a.status}</p>
                  </div>
                  <div>
                    <p className="text-xs text-[#64748B]">Maturity Date</p>
                    <p className="mt-0.5 font-semibold text-[#0F2357]">
                      {a.maturity_date ? formatDate(a.maturity_date) : "—"}
                    </p>
                  </div>
                  {a.deposit_type === "recurring" && (
                    <>
                      <div>
                        <p className="text-xs text-[#64748B]">Paid Installments</p>
                        <p className="mt-0.5 font-semibold text-[#0F2357]">{paid}</p>
                      </div>
                      <div>
                        <p className="text-xs text-[#64748B]">Pending Installments</p>
                        <p className="mt-0.5 font-semibold text-[#0F2357]">{a.installments_total == null ? "—" : pending}</p>
                      </div>
                    </>
                  )}
                  </div>
                </CardContent>
              </Card>
            </section>
            <DepositActivity rows={activity.get(a.id) ?? []} />
          </div>
        );
      })}
    </div>
  );
}

function DepositActivity({ rows }: { rows: any[] }) {
  const [limit, setLimit] = useState(10);
  return (
    <details className="min-w-0 rounded-2xl border border-[#E5ECF6] bg-white px-4 lg:col-span-12">
      <summary className="cursor-pointer py-3 text-sm font-semibold text-[#0039A8]">
        Account activity ({rows.length})
      </summary>
      {rows.length === 0 && <p className="pb-4 text-sm text-slate-600">No transactions yet.</p>}
      <ol className="divide-y">
        {rows.slice(0, limit).map(row => (
          <li key={row.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
            <div className="min-w-0">
              <p className="font-medium capitalize">
                {row.txn_type.replaceAll("_", " ")}
                {Boolean(row.is_revised) && " · Revised"}
                {Boolean(row.is_reversed) && " · Reversed"}
              </p>
              <p className="break-all text-xs text-slate-600">{formatDate(row.txn_date)} · {row.receipt_number || row.txn_number}</p>
            </div>
            <div className="text-right tabular-nums">
              <p className="font-semibold">{formatCurrency(row.amount)}</p>
              <p className="text-xs text-slate-600">Balance {formatCurrency(row.balance_after)}</p>
            </div>
          </li>
        ))}
      </ol>
      {rows.length > limit && (
        <button type="button" className="py-3 text-sm font-medium text-[#0039A8]" onClick={() => setLimit(limit + 20)}>
          Show earlier transactions
        </button>
      )}
    </details>
  );
}
