import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  WalletMinimal,
  Repeat,
  Banknote,
  Wallet,
  ArrowLeftRight,
  ArrowDownLeft,
  ArrowUpRight,
  ChevronRight,
  Eye,
  EyeOff,
  Landmark,
  ReceiptText,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { QueryErrorBanner } from "@/components/ui/loading";
import { FadeIn } from "@/components/motion";
import { formatCurrency, formatDate } from "@/lib/format";
import {
  useMemberDeposits,
  useMemberLoans,
  useMemberProfile,
  useMemberSavings,
} from "@/hooks/use-member-portal";

export const Route = createFileRoute("/member/_portal/dashboard")({
  head: () => ({
    meta: [
      { title: "My Dashboard | Member Portal" },
      { name: "description", content: "Your savings balance, fixed and recurring deposit amounts, and pending loan summary." },
      { property: "og:title", content: "My Dashboard | Member Portal" },
      { property: "og:description", content: "Savings, FD, RD and loan summary at a glance." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: MemberDashboard,
});

const CREDIT_TYPES = new Set(["deposit", "interest", "transfer_in", "reversal_credit"]);

/* eslint-disable @typescript-eslint/no-explicit-any */
function MemberDashboard() {
  const [hideBalance, setHideBalance] = useState(false);
  const profile = useMemberProfile();
  const savings = useMemberSavings();
  const deposits = useMemberDeposits();
  const loans = useMemberLoans();

  const member = profile.data?.member;
  const savingsAccounts = savings.data?.accounts ?? [];
  const primarySavings = savingsAccounts.find((a: any) => a.status === "active") ?? savingsAccounts[0];
  const savingsBalance = savingsAccounts.reduce((sum: number, a: any) => sum + Number(a.balance ?? 0), 0);

  const fdAccounts = (deposits.data?.accounts ?? []).filter((a: any) => a.deposit_type === "fixed");
  const fdBalance = fdAccounts.reduce((sum: number, a: any) => sum + Number(a.balance ?? 0), 0);
  const primaryFd = fdAccounts[0];

  const rdAccounts = (deposits.data?.accounts ?? []).filter((a: any) => a.deposit_type === "recurring");
  const rdBalance = rdAccounts.reduce((sum: number, a: any) => sum + Number(a.balance ?? 0), 0);
  const primaryRd = rdAccounts[0];

  const loan = (loans.data?.loans ?? [])[0];
  const pendingLoanAmount = loan ? Number(loan.pending_loan_balance ?? 0) : 0;

  const activeAccountCount =
    savingsAccounts.filter((a: any) => a.status === "active").length +
    fdAccounts.filter((a: any) => a.status === "active").length +
    rdAccounts.filter((a: any) => a.status === "active").length +
    (loans.data?.loans ?? []).length;

  if (profile.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-44 w-full rounded-2xl" />
        <div className="grid grid-cols-4 gap-2.5">
          <Skeleton className="h-20 rounded-2xl" />
          <Skeleton className="h-20 rounded-2xl" />
          <Skeleton className="h-20 rounded-2xl" />
          <Skeleton className="h-20 rounded-2xl" />
        </div>
        <Skeleton className="h-44 w-full rounded-2xl" />
      </div>
    );
  }

  const anyError = profile.isError || savings.isError || deposits.isError || loans.isError;
  const anyFetching = profile.isFetching || savings.isFetching || deposits.isFetching || loans.isFetching;

  function retryFailed() {
    if (profile.isError) void profile.refetch();
    if (savings.isError) void savings.refetch();
    if (deposits.isError) void deposits.refetch();
    if (loans.isError) void loans.refetch();
  }

  const maskedAcc = primarySavings?.account_number
    ? `•••• ${String(primarySavings.account_number).slice(-4)}`
    : "No account";

  return (
    <div className="space-y-5">
      {anyError && (
        <QueryErrorBanner
          title="Some account balances could not be loaded"
          message="Balances shown as Unavailable could not be retrieved from the server."
          onRetry={retryFailed}
          isRetrying={anyFetching}
        />
      )}

      {Boolean(member?.must_change_password) && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900 sm:text-sm">
          Please change the temporary password issued by the society office.{" "}
          <Link to="/member/settings" className="font-semibold underline">
            Change now
          </Link>
        </div>
      )}

      {/* Hero Savings Balance Card */}
      <FadeIn>
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0F3CC9] via-[#2738D6] to-[#5B21B6] p-5 text-white shadow-[0_12px_30px_-10px_rgba(37,56,214,0.45)]">
          <div className="pointer-events-none absolute -right-10 -top-10 size-40 rounded-full bg-white/10" />
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="grid size-10 place-items-center rounded-xl bg-white/15 backdrop-blur-xs">
                <Landmark className="size-5 text-white" />
              </div>
              <div>
                <p className="text-xs font-medium text-blue-100">Savings Account</p>
                <p className="text-sm font-semibold tracking-wide">{maskedAcc}</p>
              </div>
            </div>
            {primarySavings && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100/95 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-900">
                <span className="size-1.5 rounded-full bg-emerald-600" />
                <span className="capitalize">{primarySavings.status}</span>
              </span>
            )}
          </div>

          <div className="mt-5 flex items-end justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-blue-100">Available Balance</p>
              <p className="mt-1 text-3xl font-bold tracking-tight tabular-nums sm:text-4xl">
                {savings.isLoading
                  ? "—"
                  : savings.isError
                    ? "Unavailable"
                    : hideBalance
                      ? "₹ ••••••"
                      : formatCurrency(savingsBalance)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setHideBalance((v) => !v)}
              aria-label={hideBalance ? "Show balance" : "Hide balance"}
              className="grid size-9 place-items-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25"
            >
              {hideBalance ? <EyeOff className="size-4.5" /> : <Eye className="size-4.5" />}
            </button>
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-white/15 pt-3 text-xs text-blue-100">
            <span>Member ID: {member?.member_number ?? "—"}</span>
            {primarySavings?.interest_rate ? <span>{primarySavings.interest_rate}% p.a.</span> : null}
          </div>
        </div>
      </FadeIn>

      {/* Quick Actions */}
      <section className="space-y-2.5">
        <h2 className="text-sm font-bold text-[#0F2357]">Quick Actions</h2>
        <div className="grid grid-cols-4 gap-2.5 sm:gap-3">
          <QuickAction to="/member/fund-transfer" icon={ArrowLeftRight} label="Fund Transfer" tone="bg-[#EEF3FF] text-[#1D4ED8]" />
          <QuickAction to="/member/savings" icon={WalletMinimal} label="Savings" tone="bg-emerald-50 text-emerald-600" />
          <QuickAction to="/member/payment-history" icon={ReceiptText} label="Payments" tone="bg-amber-50 text-amber-600" />
          <QuickAction to="/member/fd" icon={Wallet} label="Fixed Deposit" tone="bg-violet-50 text-violet-600" />
        </div>
      </section>

      {/* Your Accounts */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#0F2357]">Your Accounts</h2>
          <span className="text-xs font-medium text-[#64748B]">
            {activeAccountCount} active {activeAccountCount === 1 ? "account" : "accounts"}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Link to="/member/fd" className="block">
            <Card className="h-full rounded-2xl border border-[#E5ECF6] bg-white shadow-xs transition-shadow hover:shadow-md">
              <CardContent className="p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="grid size-9 place-items-center rounded-xl bg-violet-50 text-violet-600">
                    <Wallet className="size-4.5" />
                  </span>
                  {primaryFd?.interest_rate ? (
                    <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-700">
                      {primaryFd.interest_rate}%
                    </span>
                  ) : null}
                </div>
                <p className="mt-3 text-xs font-medium text-[#64748B]">Fixed Deposit</p>
                <p className="mt-0.5 text-base font-bold text-[#0F2357] tabular-nums sm:text-lg">
                  {deposits.isLoading ? "—" : deposits.isError ? "Unavailable" : formatCurrency(fdBalance)}
                </p>
                <p className="mt-1 truncate text-[11px] text-[#64748B]">
                  {primaryFd?.maturity_date ? `Matures ${formatDate(primaryFd.maturity_date)}` : `${fdAccounts.length} account(s)`}
                </p>
              </CardContent>
            </Card>
          </Link>

          <Link to="/member/rd" className="block">
            <Card className="h-full rounded-2xl border border-[#E5ECF6] bg-white shadow-xs transition-shadow hover:shadow-md">
              <CardContent className="p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="grid size-9 place-items-center rounded-xl bg-emerald-50 text-emerald-600">
                    <Repeat className="size-4.5" />
                  </span>
                  {primaryRd && (primaryRd.installments_total || primaryRd.tenure_months) ? (
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                      {primaryRd.installments_paid ?? 0}/{primaryRd.installments_total ?? primaryRd.tenure_months} Paid
                    </span>
                  ) : null}
                </div>
                <p className="mt-3 text-xs font-medium text-[#64748B]">RD Account</p>
                <p className="mt-0.5 text-base font-bold text-[#0F2357] tabular-nums sm:text-lg">
                  {deposits.isLoading ? "—" : deposits.isError ? "Unavailable" : formatCurrency(rdBalance)}
                </p>
                <p className="mt-1 truncate text-[11px] text-[#64748B]">
                  {primaryRd?.installment_amount
                    ? `${formatCurrency(primaryRd.installment_amount)} / month`
                    : `${rdAccounts.length} account(s)`}
                </p>
              </CardContent>
            </Card>
          </Link>
        </div>

        <Link to="/member/loan" className="block">
          <Card className="rounded-2xl border border-[#E5ECF6] bg-white shadow-xs transition-shadow hover:shadow-md">
            <CardContent className="flex items-center justify-between gap-3 p-4">
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#EEF3FF] text-[#1D4ED8]">
                  <Banknote className="size-5" />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-bold text-[#0F2357]">Loan Account</p>
                    {loan?.next_payment_date && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                        EMI Due {formatDate(loan.next_payment_date)}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-xs text-[#64748B]">
                    {loans.isLoading
                      ? "Loading…"
                      : loans.isError
                        ? "Unavailable"
                        : loan
                          ? `Outstanding ${formatCurrency(pendingLoanAmount)}${loan.interest_rate ? ` · ${loan.interest_rate}% p.a.` : ""}`
                          : "No active loan"}
                  </p>
                </div>
              </div>
              <ChevronRight className="size-4 shrink-0 text-[#64748B]" />
            </CardContent>
          </Card>
        </Link>
      </section>

      {/* Recent Activity */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#0F2357]">Recent Activity</h2>
          <Link to="/member/savings" className="text-xs font-semibold text-[#1D4ED8] hover:underline">
            View All
          </Link>
        </div>

        <Card className="rounded-2xl border border-[#E5ECF6] bg-white shadow-xs">
          <CardContent className="divide-y divide-[#F1F5F9] p-0">
            {(savings.data?.transactions ?? []).slice(0, 5).map((t: any) => {
              const isCredit = CREDIT_TYPES.has(t.txn_type);
              const label =
                t.narration ||
                (t.txn_type === "transfer_out"
                  ? "Fund Transfer · Debit"
                  : t.txn_type === "transfer_in"
                    ? "Fund Transfer · Credit"
                    : t.receipt_number || t.txn_type);
              return (
                <div key={t.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={`grid size-9 shrink-0 place-items-center rounded-full ${
                        isCredit ? "bg-emerald-50 text-emerald-600" : "bg-rose-50 text-rose-500"
                      }`}
                    >
                      {isCredit ? <ArrowDownLeft className="size-4" /> : <ArrowUpRight className="size-4" />}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#0F2357]">{label}</p>
                      <p className="truncate text-[11px] text-[#64748B]">
                        {formatDate(t.txn_date)} · {t.receipt_number || t.txn_type}
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <p
                      className={`text-sm font-bold tabular-nums ${
                        t.is_reversed
                          ? "text-[#64748B] line-through"
                          : isCredit
                            ? "text-emerald-600"
                            : "text-rose-600"
                      }`}
                    >
                      {isCredit ? "+" : "-"}
                      {formatCurrency(t.amount)}
                    </p>
                  </div>
                </div>
              );
            })}
            {!savings.isLoading && (savings.data?.transactions ?? []).length === 0 && (
              <p className="p-6 text-center text-sm text-[#64748B]">No recent transactions yet.</p>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

function QuickAction({
  to,
  icon: Icon,
  label,
  tone,
}: {
  to: string;
  icon: typeof WalletMinimal;
  label: string;
  tone: string;
}) {
  return (
    <Link
      to={to}
      className="flex flex-col items-center gap-2 rounded-2xl border border-[#E5ECF6] bg-white px-2 py-3 text-center shadow-xs transition-shadow hover:shadow-md"
    >
      <span className={`grid size-10 place-items-center rounded-xl ${tone}`}>
        <Icon className="size-4.5" />
      </span>
      <span className="text-[11px] font-semibold leading-tight text-[#0F2357]">{label}</span>
    </Link>
  );
}
