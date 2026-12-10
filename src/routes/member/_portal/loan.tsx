import { createFileRoute, Link } from "@tanstack/react-router";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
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

  if (loans.isLoading) return <Skeleton className="h-80 w-full" />;

  if (loans.isError) {
    return (
      <div className="space-y-5">
        <div>
          <h1 className="text-xl font-semibold sm:text-2xl">Loan details</h1>
          <p className="text-sm text-muted-foreground">
            Requested, approved, actual disbursed amounts, disbursement history, and repayment progress.
          </p>
        </div>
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
      <div>
        <h1 className="text-xl font-semibold sm:text-2xl">Loan details</h1>
        <p className="text-sm text-muted-foreground">
          Requested, approved, actual disbursed amounts, disbursement history, and repayment progress.
        </p>
      </div>

      {list.length === 0 && (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            You have no active loan accounts.
          </CardContent>
        </Card>
      )}

      {list.map((loan: any) => (
        <FadeIn key={loan.id}>
          <Card>
            <CardHeader className="pb-2">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="text-base">{loan.loan_account_number}</CardTitle>
                <Badge variant="secondary" className="capitalize">
                  {String(loan.status).replace(/_/g, " ")}
                </Badge>
              </div>
              <CardDescription>
                {loan.loan_type} · Started {formatDate(loan.start_date)} · {loan.frequency} installments
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Metric label="Requested loan" value={formatCurrency(loan.requested_amount ?? 0)} />
                <Metric label="Approved loan" value={formatCurrency(loan.approved_amount ?? 0)} />
                <Metric label="Disbursed loan (received)" value={formatCurrency(loan.disbursed_amount ?? 0)} />
                <Metric
                  label="Remaining disbursement"
                  value={formatCurrency(loan.remaining_disbursement_amount ?? 0)}
                />
                <Metric
                  label="Installment amount"
                  value={loan.installment_amount != null ? formatCurrency(loan.installment_amount) : "—"}
                />
                <Metric label="Installments paid" value={String(loan.installments_paid)} />
                <Metric label="Installments pending" value={String(loan.installments_pending)} />
                <Metric label="Total amount paid" value={formatCurrency(loan.total_amount_paid)} />
                <Metric
                  label="Pending loan balance"
                  value={formatCurrency(loan.pending_loan_balance ?? 0)}
                />
                <Metric
                  label="Last payment"
                  value={loan.last_payment_date ? formatDate(loan.last_payment_date) : "—"}
                />
                <Metric
                  label="Next payment"
                  value={loan.next_payment_date ? formatDate(loan.next_payment_date) : "—"}
                />
              </div>

              {Array.isArray(loan.disbursements) && loan.disbursements.length > 0 && (
                <div className="space-y-2">
                  <p className="text-sm font-medium">Disbursement history</p>
                  <div className="divide-y rounded-md border text-xs">
                    {loan.disbursements.map((d: any) => (
                      <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                        <div>
                          <span className="font-medium">{d.disbursement_number}</span>
                          <span className="ml-2 text-muted-foreground">
                            {formatDate(d.txn_date)} · {d.payment_mode}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant={d.status === "completed" ? "default" : d.status === "failed" ? "destructive" : "secondary"} className="capitalize">
                            {d.status}
                          </Badge>
                          <span className="font-semibold tabular-nums">{formatCurrency(d.amount)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <p className="mb-2 text-sm font-medium">Loan repayment progress</p>
                <Progress value={loan.progress_percent} className="h-3" />
                <p className="mt-2 text-xs text-muted-foreground">
                  {loan.installments_paid} paid / {loan.total_installments} total · {loan.progress_percent}% completed
                </p>
              </div>

              <Button asChild variant="outline" size="sm">
                <Link to="/member/payment-history">View payment history</Link>
              </Button>
            </CardContent>
          </Card>
        </FadeIn>
      ))}
    </div>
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
