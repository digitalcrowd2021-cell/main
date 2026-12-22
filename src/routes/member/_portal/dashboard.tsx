import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  WalletMinimal,
  Repeat,
  Banknote,
  Wallet,
  QrCode,
  ArrowDownLeft,
  ArrowUpRight,
  ChevronRight,
  Eye,
  EyeOff,
  Landmark,
  ReceiptText,
  IdCard,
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

  const rdAccounts = (deposits.data?.accounts ?? []).filter((a: any) => a.deposit_type === "recurring" || a.deposit_type === "daily");
  const rdBalance = rdAccounts.reduce((sum: number, a: any) => sum + Number(a.balance ?? 0), 0);
  const primaryRd = rdAccounts.length === 1 && rdAccounts[0].deposit_type === "recurring" ? rdAccounts[0] : null;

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

      {/* Top Row: Savings Hero Card + Quick Actions */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-stretch lg:gap-6">
        <FadeIn className="lg:col-span-7">
          <div className="relative flex h-full flex-col justify-between overflow-hidden rounded-2xl bg-gradient-to-br from-[#0F1E4A] via-[#0039A8] to-[#3C28B8] p-5 text-white shadow-[0_12px_30px_-10px_rgba(37,56,214,0.45)] lg:p-7">
            <div className="pointer-events-none absolute -right-10 -top-10 size-40 rounded-full bg-white/10" />
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="grid size-10 place-items-center rounded-xl bg-white/15 backdrop-blur-xs lg:size-11">
                  <Landmark className="size-5 text-white" />
                </div>
                <div>
                  <p className="text-xs font-medium text-blue-100 lg:text-[15px] lg:font-semibold lg:text-white">
                    Savings Account
                  </p>
                  <p className="font-mono text-sm font-semibold tracking-wide text-[#B5C4FF] tabular-nums">
                    {maskedAcc}
                  </p>
                </div>
              </div>
              {primarySavings && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#D1FAE5] px-3 py-1 text-[11px] font-semibold text-[#065F46] lg:text-[12px]">
                  <span className="size-1.5 rounded-full bg-[#047857]" />
                  <span className="capitalize">{primarySavings.status}</span>
                </span>
              )}
            </div>

            <div className="mt-5 flex items-end justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[#B5C4FF]">Available Balance</p>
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
                className="grid size-9 place-items-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25 lg:size-11"
              >
                {hideBalance ? <EyeOff className="size-4.5" /> : <Eye className="size-4.5" />}
              </button>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/15 pt-3 text-xs text-[#B5C4FF] lg:text-[14px]">
              <span>Member ID: {member?.member_number ?? "—"}</span>
              <div className="flex items-center gap-3">
                {primarySavings?.interest_rate ? (
                  <span className="font-semibold text-white tabular-nums">{primarySavings.interest_rate}% p.a.</span>
                ) : null}
                <Link
                  to="/member/id-card"
                  className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold text-white transition-colors hover:bg-white/25"
                >
                  <IdCard className="size-3.5" /> My ID Card
                </Link>
              </div>
            </div>
          </div>
        </FadeIn>

        {/* Quick Actions */}
        <section className="flex flex-col justify-between gap-3 lg:col-span-5 lg:rounded-2xl lg:border lg:border-[#D5DCE8] lg:bg-white lg:p-6 lg:shadow-xs">
          <h2 className="text-sm font-bold text-[#0F2357] lg:text-[18px] lg:font-semibold lg:text-[#191B23]">
            Quick Actions
          </h2>
          <div className="grid grid-cols-4 gap-2.5 sm:gap-3 lg:flex-1 lg:grid-cols-2 lg:gap-3.5">
            <QuickAction to="/member/fund-transfer" search={{ tab: "scan-pay" }} icon={QrCode} label="Scan & Pay" tone="bg-[#DCE1FF] text-[#0039A8]" />
            <QuickAction to="/member/savings" icon={WalletMinimal} label="Savings" tone="bg-[#D1FAE5] text-[#065F46]" />
            <QuickAction to="/member/payment-history" icon={ReceiptText} label="Payments" tone="bg-[#FEF3C7] text-[#78350F]" />
            <QuickAction to="/member/fd" icon={Wallet} label="Fixed Deposit" tone="bg-[#EDEDF9] text-[#3C28B8]" />
          </div>
        </section>
      </section>

      {/* Your Accounts */}
      <section className="space-y-2.5 lg:space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#0F2357] lg:text-[18px] lg:font-semibold lg:text-[#191B23]">
            Your Accounts
          </h2>
          <span className="text-xs font-medium text-[#64748B] lg:text-[14px] lg:text-[#434655] tabular-nums">
            {activeAccountCount} active {activeAccountCount === 1 ? "account" : "accounts"}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 lg:gap-6 lg:items-stretch">
          <Link to="/member/fd" className="block">
            <Card className="h-full rounded-2xl border border-[#E5ECF6] bg-white shadow-xs transition-all hover:border-[#0039A8] hover:shadow-md">
              <CardContent className="flex h-full flex-col justify-between gap-4 p-4 lg:p-6">
                <div className="flex items-center justify-between gap-2">
                  <span className="grid size-9 place-items-center rounded-xl bg-[#EDEDF9] text-[#3C28B8] lg:size-10">
                    <Wallet className="size-4.5" />
                  </span>
                  {primaryFd?.interest_rate ? (
                    <span className="rounded-full bg-[#EDEDF9] px-2.5 py-1 text-[11px] font-semibold text-[#3C28B8] lg:text-[12px] tabular-nums">
                      {primaryFd.interest_rate}%
                    </span>
                  ) : null}
                </div>
                <div>
                  <p className="text-xs font-medium text-[#64748B] lg:text-[14px] lg:text-[#434655]">Fixed Deposit</p>
                  <p className="mt-0.5 text-base font-bold text-[#0F2357] tabular-nums sm:text-lg lg:text-[22px] lg:text-[#191B23]">
                    {deposits.isLoading ? "—" : deposits.isError ? "Unavailable" : formatCurrency(fdBalance)}
                  </p>
                  <p className="mt-1 truncate text-[11px] text-[#64748B] lg:text-[12px] lg:text-[#434655]">
                    {primaryFd?.maturity_date ? `Matures ${formatDate(primaryFd.maturity_date)}` : `${fdAccounts.length} account(s)`}
                  </p>
                </div>
              </CardContent>
            </Card>
          </Link>

          <Link to="/member/rd" className="block">
            <Card className="h-full rounded-2xl border border-[#E5ECF6] bg-white shadow-xs transition-all hover:border-[#0039A8] hover:shadow-md">
              <CardContent className="flex h-full flex-col justify-between gap-4 p-4 lg:p-6">
                <div className="flex items-center justify-between gap-2">
                  <span className="grid size-9 place-items-center rounded-xl bg-[#D1FAE5] text-[#065F46] lg:size-10">
                    <Repeat className="size-4.5" />
                  </span>
                  {primaryRd?.installments_total ? (
                    <span className="rounded-full bg-[#D1FAE5] px-2.5 py-1 text-[11px] font-semibold text-[#065F46] lg:text-[12px] tabular-nums">
                      {primaryRd.installments_paid ?? 0}/{primaryRd.installments_total} Paid
                    </span>
                  ) : null}
                </div>
                <div>
                  <p className="text-xs font-medium text-[#64748B] lg:text-[14px] lg:text-[#434655]">Recurring &amp; daily deposits</p>
                  <p className="mt-0.5 text-base font-bold text-[#0F2357] tabular-nums sm:text-lg lg:text-[22px] lg:text-[#191B23]">
                    {deposits.isLoading ? "—" : deposits.isError ? "Unavailable" : formatCurrency(rdBalance)}
                  </p>
                  <p className="mt-1 truncate text-[11px] text-[#64748B] lg:text-[12px] lg:text-[#434655]">
                    {primaryRd?.installment_amount
                      ? `${formatCurrency(primaryRd.installment_amount)} / ${primaryRd.installment_frequency === "daily" ? "day" : primaryRd.installment_frequency === "weekly" ? "week" : "month"}`
                      : `${rdAccounts.length} account(s)`}
                  </p>
                </div>
              </CardContent>
            </Card>
          </Link>

          <Link to="/member/loan" className="col-span-2 block lg:col-span-1">
            <Card className="h-full rounded-2xl border border-[#E5ECF6] bg-white shadow-xs transition-all hover:border-[#0039A8] hover:shadow-md">
              <CardContent className="flex h-full items-center justify-between gap-3 p-4 lg:flex-col lg:items-stretch lg:justify-between lg:gap-4 lg:p-6">
                <div className="flex min-w-0 items-center gap-3 lg:items-center lg:justify-between">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#DCE1FF] text-[#0039A8]">
                    <Banknote className="size-5" />
                  </span>
                  {loan?.next_payment_date && (
                    <span className="hidden rounded-full bg-[#FEF3C7] px-2.5 py-1 text-[12px] font-semibold text-[#78350F] lg:inline-flex">
                      EMI Due {formatDate(loan.next_payment_date)}
                    </span>
                  )}
                  <div className="min-w-0 lg:hidden">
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
                <ChevronRight className="size-4 shrink-0 text-[#64748B] lg:hidden" />
                <div className="hidden lg:block">
                  <p className="text-[14px] font-medium text-[#434655]">Loan Account</p>
                  <p className="mt-0.5 text-[22px] font-bold text-[#191B23] tabular-nums">
                    {loans.isLoading ? "—" : loans.isError ? "Unavailable" : formatCurrency(pendingLoanAmount)}
                  </p>
                  <p className="mt-1 truncate text-[12px] text-[#434655]">
                    {loan
                      ? `${loan.interest_rate ? `${loan.interest_rate}% p.a.` : "Active loan"}`
                      : "No active loan"}
                  </p>
                </div>
              </CardContent>
            </Card>
          </Link>
        </div>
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
  search,
  icon: Icon,
  label,
  tone,
}: {
  to: string;
  search?: Record<string, string>;
  icon: typeof WalletMinimal;
  label: string;
  tone: string;
}) {
  return (
    <Link
      to={to as never}
      search={search as never}
      className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-[#E5ECF6] bg-white px-2 py-3 text-center shadow-xs transition-all hover:border-[#0039A8] hover:shadow-md lg:rounded-xl lg:p-4 lg:shadow-none"
    >
      <span className={`grid size-10 place-items-center rounded-xl lg:size-11 ${tone}`}>
        <Icon className="size-4.5" />
      </span>
      <span className="text-[11px] font-semibold leading-tight text-[#0F2357] lg:text-[14px] lg:text-[#191B23]">
        {label}
      </span>
    </Link>
  );
}
