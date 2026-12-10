import { createFileRoute } from "@tanstack/react-router";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { QueryErrorBanner } from "@/components/ui/loading";
import { FadeIn } from "@/components/motion";
import { formatCurrency, formatDate } from "@/lib/format";
import { useMemberDeposits } from "@/hooks/use-member-portal";

export const Route = createFileRoute("/member/_portal/rd")({
  head: () => ({
    meta: [
      { title: "My RD & Deposits | Member Portal" },
      { name: "description", content: "Recurring deposit installments paid, pending and maturity details." },
      { property: "og:title", content: "My RD & Deposits | Member Portal" },
      { property: "og:description", content: "Track recurring and fixed deposit progress in the member portal." },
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

  if (deposits.isLoading) return <Skeleton className="h-80 w-full" />;

  if (deposits.isError) {
    return (
      <div className="space-y-5">
        <h1 className="text-xl font-semibold sm:text-2xl">RD &amp; deposits</h1>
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
      <h1 className="text-xl font-semibold sm:text-2xl">RD &amp; deposits</h1>

      {accounts.length === 0 && (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            No recurring or fixed deposit accounts yet.
          </CardContent>
        </Card>
      )}

      {accounts.map((a: any) => {
        const total = Number(a.installments_total ?? a.tenure_months ?? 0);
        const paid = Number(a.installments_paid ?? 0);
        const percent = total ? Math.min(Math.round((paid / total) * 100), 100) : 0;
        return (
          <FadeIn key={a.id}>
            <Card>
              <CardHeader className="pb-2">
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle className="text-base">{a.account_number}</CardTitle>
                  <Badge variant="secondary" className="uppercase">
                    {a.deposit_type}
                  </Badge>
                  <Badge variant="outline" className="capitalize">
                    {a.status}
                  </Badge>
                </div>
                <CardDescription>
                  {a.product_name} · Opened {formatDate(a.opened_date)}
                  {a.maturity_date ? ` · Matures ${formatDate(a.maturity_date)}` : ""}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Metric label="Balance" value={formatCurrency(a.balance)} />
                  {a.installment_amount ? (
                    <Metric label="Installment" value={formatCurrency(a.installment_amount)} />
                  ) : null}
                  {a.deposit_type === "recurring" ? (
                    <>
                      <Metric label="Paid" value={String(paid)} />
                      <Metric label="Pending" value={String(Math.max(total - paid, 0))} />
                    </>
                  ) : null}
                  {a.next_installment_date ? (
                    <Metric label="Next installment" value={formatDate(a.next_installment_date)} />
                  ) : null}
                  {a.maturity_amount ? (
                    <Metric label="Maturity value" value={formatCurrency(a.maturity_amount)} />
                  ) : null}
                </div>
                {a.deposit_type === "recurring" && total > 0 && (
                  <div>
                    <Progress value={percent} className="h-3" />
                    <p className="mt-2 text-xs text-muted-foreground">
                      {paid} paid / {total} total · {percent}% completed
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          </FadeIn>
        );
      })}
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
