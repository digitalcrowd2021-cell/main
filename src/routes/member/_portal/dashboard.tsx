import { createFileRoute, Link } from "@tanstack/react-router";
import { WalletMinimal, Repeat, Banknote, Wallet, ArrowRight } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { QueryErrorBanner } from "@/components/ui/loading";
import { FadeIn, Stagger, StaggerItem } from "@/components/motion";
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

/* eslint-disable @typescript-eslint/no-explicit-any */
function MemberDashboard() {
  const profile = useMemberProfile();
  const savings = useMemberSavings();
  const deposits = useMemberDeposits();
  const loans = useMemberLoans();

  const member = profile.data?.member;
  const savingsBalance = (savings.data?.accounts ?? []).reduce(
    (sum: number, a: any) => sum + Number(a.balance ?? 0),
    0,
  );
  const fdAccounts = (deposits.data?.accounts ?? []).filter((a: any) => a.deposit_type === "fixed");
  const fdBalance = fdAccounts.reduce((sum: number, a: any) => sum + Number(a.balance ?? 0), 0);
  const rdAccounts = (deposits.data?.accounts ?? []).filter((a: any) => a.deposit_type === "recurring");
  const rdBalance = rdAccounts.reduce((sum: number, a: any) => sum + Number(a.balance ?? 0), 0);
  const loan = (loans.data?.loans ?? [])[0];
  const disbursedLoanAmount = loan ? Number(loan.disbursed_amount ?? 0) : 0;
  const remainingDisbursement = loan ? Number(loan.remaining_disbursement_amount ?? 0) : 0;
  const pendingLoanAmount = loan ? Number(loan.pending_loan_balance ?? 0) : 0;

  if (profile.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-20 w-full" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
        <Skeleton className="h-44 w-full" />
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

  return (
    <div className="space-y-5">
      <FadeIn>
        <div>
          <h1 className="text-xl font-semibold sm:text-2xl">Welcome, {member?.full_name}</h1>
          <p className="text-sm text-muted-foreground">Member No: {member?.member_number}</p>
        </div>
      </FadeIn>

      {anyError && (
        <QueryErrorBanner
          title="Some account balances could not be loaded"
          message="Balances shown as Unavailable could not be retrieved from the server."
          onRetry={retryFailed}
          isRetrying={anyFetching}
        />
      )}

      {Boolean(member?.must_change_password) && (
        <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          Please change the password issued by the society office.{" "}
          <Link to="/member/settings" className="font-medium underline">
            Change now
          </Link>
        </p>
      )}

      <Stagger className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StaggerItem>
          <SummaryCard
            icon={WalletMinimal}
            label="Savings balance"
            value={savings.isLoading ? null : savings.isError ? "Unavailable" : formatCurrency(savingsBalance)}
            to="/member/savings"
            action="View savings"
          />
        </StaggerItem>
        <StaggerItem>
          <SummaryCard
            icon={Wallet}
            label="FD amount"
            value={deposits.isLoading ? null : deposits.isError ? "Unavailable" : formatCurrency(fdBalance)}
            to="/member/fd"
            action="View FD account"
          />
        </StaggerItem>
        <StaggerItem>
          <SummaryCard
            icon={Repeat}
            label="RD amount"
            value={deposits.isLoading ? null : deposits.isError ? "Unavailable" : formatCurrency(rdBalance)}
            to="/member/rd"
            action="View RD account"
          />
        </StaggerItem>
        <StaggerItem>
          <SummaryCard
            icon={Banknote}
            label="Disbursed loan"
            value={
              loans.isLoading
                ? null
                : loans.isError
                  ? "Unavailable"
                  : loan
                    ? formatCurrency(disbursedLoanAmount)
                    : "No active loan"
            }
            to="/member/loan"
            action="Loan details"
          />
        </StaggerItem>
      </Stagger>

      {loan && (
        <FadeIn delay={0.1}>
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Loan summary & repayment</CardTitle>
              <CardDescription>
                {loan.loan_type} · {loan.loan_account_number}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Metric label="Approved loan" value={formatCurrency(loan.approved_amount ?? 0)} />
                <Metric label="Disbursed loan" value={formatCurrency(disbursedLoanAmount)} />
                <Metric label="Remaining disbursement" value={formatCurrency(remainingDisbursement)} />
                <Metric label="Pending loan balance" value={formatCurrency(pendingLoanAmount)} />
                <Metric
                  label="Installment"
                  value={loan.installment_amount != null ? formatCurrency(loan.installment_amount) : "—"}
                />
                <Metric label="Paid" value={String(loan.installments_paid)} />
                <Metric label="Pending" value={String(loan.installments_pending)} />
                <Metric label="Next payment" value={loan.next_payment_date ? formatDate(loan.next_payment_date) : "—"} />
              </div>
              <div>
                <Progress value={loan.progress_percent} className="h-3" />
                <p className="mt-2 text-xs text-muted-foreground">
                  {loan.installments_paid} paid / {loan.total_installments} total · {loan.progress_percent}% completed
                </p>
              </div>
            </CardContent>
          </Card>
        </FadeIn>
      )}

      <FadeIn delay={0.15}>
        <Card>
          <CardHeader className="flex-row items-center justify-between pb-3">
            <CardTitle className="text-base">Recent payments</CardTitle>
            <Button asChild variant="ghost" size="sm">
              <Link to="/member/payment-history">
                All payments <ArrowRight className="ml-1 size-4" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="divide-y">
            {(savings.data?.transactions ?? []).slice(0, 5).map((t: any) => (
              <div key={t.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-medium">{t.receipt_number}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatDate(t.txn_date)} · {t.txn_type}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-medium">{formatCurrency(t.amount)}</span>
                  <Badge variant={t.is_reversed ? "destructive" : "secondary"}>
                    {t.is_reversed ? "Reversed" : "Posted"}
                  </Badge>
                </div>
              </div>
            ))}
            {!savings.isLoading && (savings.data?.transactions ?? []).length === 0 && (
              <p className="py-3 text-sm text-muted-foreground">No transactions yet.</p>
            )}
          </CardContent>
        </Card>
      </FadeIn>
    </div>
  );
}

function SummaryCard({
  icon: Icon,
  label,
  value,
  to,
  action,
}: {
  icon: typeof WalletMinimal;
  label: string;
  value: string | null;
  to: string;
  action: string;
}) {
  return (
    <Card className="h-full transition-shadow hover:shadow-md">
      <CardHeader className="pb-2">
        <div className="flex items-center gap-2 text-muted-foreground">
          <Icon className="size-4" />
          <CardDescription>{label}</CardDescription>
        </div>
        <CardTitle className="text-2xl">{value ?? <Skeleton className="h-7 w-24" />}</CardTitle>
      </CardHeader>
      <CardContent>
        <Button asChild variant="link" size="sm" className="h-auto p-0">
          <Link to={to}>{action}</Link>
        </Button>
      </CardContent>
    </Card>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 font-semibold">{value}</p>
    </div>
  );
}
