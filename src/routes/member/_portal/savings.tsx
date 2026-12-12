import { createFileRoute } from "@tanstack/react-router";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { QueryErrorBanner } from "@/components/ui/loading";
import { FadeIn } from "@/components/motion";
import { formatCurrency, formatDate } from "@/lib/format";
import { useMemberSavings } from "@/hooks/use-member-portal";

export const Route = createFileRoute("/member/_portal/savings")({
  head: () => ({
    meta: [
      { title: "My Savings | Member Portal" },
      { name: "description", content: "Your savings account balance and recent receipted transactions." },
      { property: "og:title", content: "My Savings | Member Portal" },
      { property: "og:description", content: "Savings balance and transaction history for society members." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: MemberSavings,
});

/* eslint-disable @typescript-eslint/no-explicit-any */
function MemberSavings() {
  const savings = useMemberSavings();
  const accounts = savings.data?.accounts ?? [];
  const transactions = savings.data?.transactions ?? [];

  if (savings.isLoading) return <Skeleton className="h-80 w-full" />;

  if (savings.isError) {
    return (
      <div className="space-y-5">
        <h1 className="text-xl font-semibold sm:text-2xl">Savings</h1>
        <QueryErrorBanner
          title="Could not load savings account"
          message={savings.error instanceof Error ? savings.error.message : undefined}
          onRetry={() => void savings.refetch()}
          isRetrying={savings.isFetching}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-semibold sm:text-2xl">Savings</h1>

      {accounts.length === 0 && (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            You do not have a savings account yet. Please contact the society office.
          </CardContent>
        </Card>
      )}

      {accounts.map((a: any) => (
        <FadeIn key={a.id}>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Account {a.account_number}</CardDescription>
              <CardTitle className="text-2xl">{formatCurrency(a.balance)}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2 text-sm text-muted-foreground">
              <Badge variant="secondary" className="capitalize">
                {a.status}
              </Badge>
              <span>Opened {formatDate(a.opened_date)}</span>
              {a.interest_rate ? <span>· {a.interest_rate}% p.a.</span> : null}
            </CardContent>
          </Card>
        </FadeIn>
      ))}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Recent transactions</CardTitle>
          <CardDescription>Each entry carries its official receipt number.</CardDescription>
        </CardHeader>
        <CardContent className="divide-y">
          {transactions.map((t: any) => {
            const typeLabel =
              t.txn_type === "transfer_out"
                ? "Fund Transfer · Debit"
                : t.txn_type === "transfer_in"
                  ? "Fund Transfer · Credit"
                  : t.txn_type;
            return (
              <div key={t.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-medium">{t.narration || t.receipt_number}</p>
                  <p className="text-xs capitalize text-muted-foreground">
                    {formatDate(t.txn_date)} · {typeLabel} · {t.receipt_number}
                  </p>
                </div>
                <div className="text-right">
                  <p className={t.is_reversed ? "font-medium line-through" : "font-medium"}>
                    {formatCurrency(t.amount)}
                  </p>
                  <p className="text-xs text-muted-foreground">Bal {formatCurrency(t.balance_after)}</p>
                </div>
              </div>
            );
          })}
          {transactions.length === 0 && <p className="py-3 text-sm text-muted-foreground">No transactions yet.</p>}
        </CardContent>
      </Card>
    </div>
  );
}
