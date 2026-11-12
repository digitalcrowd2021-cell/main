import { useMemo } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowRight, TriangleAlert } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { getLoanReport } from "@/lib/reports.functions";
import { useSession } from "@/hooks/use-session";
import { financialYearFor } from "@/lib/fy";
import { formatCurrency, formatNumber } from "@/lib/format";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { FadeIn } from "@/components/motion";

/** Dashboard widget: at-risk members plus interest/penalty earned in the financial year. */
export function OverdueWidget() {
  const { session, can } = useSession();
  const fy = useMemo(
    () => financialYearFor(new Date(), session?.society?.financial_year_start ?? null),
    [session?.society?.financial_year_start],
  );
  const fetchReport = useServerFn(getLoanReport);
  const today = new Date().toISOString().slice(0, 10);
  const enabled = can("loans", "view");
  const { data, isLoading } = useQuery({
    queryKey: ["dashboard-overdue", fy.start, today],
    queryFn: () => fetchReport({ data: { asOf: today, from: fy.start, to: today } }),
    enabled,
  });

  if (!enabled) return null;

  const portfolio = data?.portfolio ?? { overdue: 0, defaulters: 0 };
  const period = data?.period ?? { interest: 0, penalty: 0, collected: 0, count: 0 };
  const atRisk = data?.atRisk ?? [];
  const aging = data?.aging ?? [];

  return (
    <FadeIn className="lg:col-span-3">
      <Card className="border-destructive/25">
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle className="flex items-center gap-2">
            <TriangleAlert className="size-4 text-destructive" /> Overdue & defaulters
            <Badge variant="outline">{fy.label}</Badge>
          </CardTitle>
          <Button asChild variant="ghost" size="sm">
            <Link to="/loans/overdue">
              Full report <ArrowRight className="ml-1 size-3.5" />
            </Link>
          </Button>
        </CardHeader>
        <CardContent className="grid gap-6 lg:grid-cols-3">
          {isLoading ? (
            <Skeleton className="h-40 w-full lg:col-span-3" />
          ) : (
            <>
              <div className="space-y-3">
                <Tile label="Overdue outstanding" value={formatCurrency(portfolio.overdue)} tone="text-destructive" />
                <Tile label="At-risk members" value={formatNumber(portfolio.defaulters)} />
                <Tile label={`Interest + penalty (${fy.label})`} value={formatCurrency(period.interest + period.penalty)} />
                <p className="text-xs text-muted-foreground">
                  Penalty {formatCurrency(period.penalty)} · Interest {formatCurrency(period.interest)} · Collected{" "}
                  {formatCurrency(period.collected)}
                </p>
              </div>

              <div className="h-40 lg:col-span-1">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={aging}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                    <XAxis dataKey="bucket" tickLine={false} axisLine={false} fontSize={11} />
                    <YAxis tickLine={false} axisLine={false} fontSize={11} width={54} />
                    <Tooltip formatter={(v) => formatCurrency(Number(v))} contentStyle={{ fontSize: 12, borderRadius: 8 }} />
                    <Bar dataKey="amount" name="Overdue" fill="var(--color-destructive)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="space-y-2">
                {atRisk.slice(0, 4).map((r: any) => (
                  <div key={`${r.loan}-${r.member_number}`} className="flex items-center justify-between gap-2 border-b pb-1.5 text-sm last:border-0">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{r.member}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {r.loan} · {formatNumber(r.days)} days
                      </p>
                    </div>
                    <span className="whitespace-nowrap font-medium text-destructive tabular-nums">{formatCurrency(r.amount)}</span>
                  </div>
                ))}
                {atRisk.length === 0 && <p className="text-sm text-muted-foreground">No overdue loans. Portfolio is current.</p>}
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </FadeIn>
  );
}

function Tile({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={`text-xl font-semibold tabular-nums ${tone ?? ""}`}>{value}</p>
    </div>
  );
}
