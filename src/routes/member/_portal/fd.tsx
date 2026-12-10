import { createFileRoute } from "@tanstack/react-router";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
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

  if (deposits.isLoading) return <Skeleton className="h-80 w-full" />;

  if (deposits.isError) {
    return (
      <div className="space-y-5">
        <h1 className="text-xl font-semibold sm:text-2xl">Fixed deposits</h1>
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
      <h1 className="text-xl font-semibold sm:text-2xl">Fixed deposits</h1>

      {accounts.length === 0 && (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            No fixed deposit accounts yet.
          </CardContent>
        </Card>
      )}

      {accounts.map((a: any) => (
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
                <Metric label="Deposit amount" value={formatCurrency(a.balance)} />
                {a.interest_rate ? <Metric label="Interest rate" value={`${a.interest_rate}% p.a.`} /> : null}
                {a.tenure_months ? <Metric label="Tenure" value={`${a.tenure_months} months`} /> : null}
                {a.maturity_amount ? (
                  <Metric label="Maturity value" value={formatCurrency(a.maturity_amount)} />
                ) : null}
                {a.maturity_date ? (
                  <Metric label="Maturity date" value={formatDate(a.maturity_date)} />
                ) : null}
              </div>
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
