import { Suspense, lazy, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Users, UserPlus, ShieldCheck, ShieldAlert, ArrowRight, QrCode, CalendarClock, AlertTriangle, CheckCircle2, Clock } from "lucide-react";
import { useStaffEmiSummary } from "@/hooks/use-staff-emi-notifications";

const DashboardCharts = lazy(() =>
  import("@/components/dashboard-charts").then((m) => ({ default: m.DashboardCharts })),
);
const QrScannerDialog = lazy(() =>
  import("@/components/id-card/qr-scanner-dialog").then((m) => ({ default: m.QrScannerDialog })),
);
import { getDashboardData } from "@/lib/dashboard.functions";
import { api } from "@/lib/api";
import { useSession } from "@/hooks/use-session";
import { PageHeader } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { QueryErrorBanner } from "@/components/ui/loading";
import { formatCurrency, formatNumber, formatDateTime } from "@/lib/format";
import { OverdueWidget } from "@/components/overdue-widget";
import { Stagger, StaggerItem } from "@/components/motion";


export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard | Co-operative Society Management System" },
      { name: "description", content: "Membership, KYC and activity overview for your society." },
      { property: "og:title", content: "Society Dashboard" },
      { property: "og:description", content: "Membership, KYC and activity overview." },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const { session, can } = useSession();
  const [scannerOpen, setScannerOpen] = useState(false);
  const emiSummaryQuery = useStaffEmiSummary();
  const emi = emiSummaryQuery.data;
  const fetchData = useServerFn(getDashboardData);
  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["dashboard"],
    queryFn: async () => {
      if (typeof window !== "undefined") {
        return await api.get("/dashboard");
      }
      return await fetchData();
    },
  });

  const cards = [
    { label: "Total members", value: data?.stats.totalMembers, icon: Users, tone: "text-accent" },
    { label: "Active members", value: data?.stats.activeMembers, icon: ShieldCheck, tone: "text-success" },
    { label: "Joined this month", value: data?.stats.newThisMonth, icon: UserPlus, tone: "text-accent" },
    { label: "KYC pending", value: data?.stats.kycPending, icon: ShieldAlert, tone: "text-warning" },
  ];

  return (
    <>
      <PageHeader
        title={`Welcome back, ${session?.profile?.full_name?.split(" ")[0] ?? "there"}`}
        description={session?.society?.name ?? "Set up your society profile to get started"}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={() => setScannerOpen(true)}>
              <QrCode className="mr-1.5 size-4" /> Scan Member QR
            </Button>
            <Button asChild>
              <Link to="/members/new">Register member</Link>
            </Button>
          </div>
        }
      />

      {isError && (
        <div className="mb-4">
          <QueryErrorBanner
            title="Unable to load dashboard metrics"
            message={error instanceof Error ? error.message : undefined}
            onRetry={() => void refetch()}
            isRetrying={isFetching}
          />
        </div>
      )}

      <Stagger className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((c) => (
          <StaggerItem key={c.label}>
            <Card className="h-full transition-shadow hover:shadow-md">
              <CardContent className="flex items-center gap-4 p-5">
                <div className="grid size-11 place-items-center rounded-lg bg-muted">
                  <c.icon className={`size-5 ${c.tone}`} />
                </div>
                <div>
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">{c.label}</p>
                  {isLoading ? (
                    <Skeleton className="mt-1 h-7 w-16" />
                  ) : isError ? (
                    <p className="tabular text-2xl font-semibold text-muted-foreground">—</p>
                  ) : (
                    <p className="tabular text-2xl font-semibold">{formatNumber(c.value ?? 0)}</p>
                  )}
                </div>
              </CardContent>
            </Card>
          </StaggerItem>
        ))}
      </Stagger>

      {can("loans", "view") && (
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Link to="/loans/emi-reminders" search={{ tab: "today" } as never} className="block">
            <Card className="h-full border-blue-200 bg-blue-50/50 transition-all hover:border-blue-400 hover:shadow-md dark:border-blue-900/60 dark:bg-blue-950/20">
              <CardContent className="flex items-center gap-4 p-5">
                <div className="grid size-11 shrink-0 place-items-center rounded-lg bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300">
                  <Clock className="size-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wide text-blue-700 dark:text-blue-300">Today&apos;s EMIs</p>
                  {emiSummaryQuery.isLoading ? (
                    <Skeleton className="mt-1 h-7 w-24" />
                  ) : (
                    <>
                      <p className="tabular text-xl font-bold text-blue-950 dark:text-blue-100">
                        {formatNumber(emi?.todays_total_scheduled_count ?? 0)} EMIs
                      </p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {formatCurrency(emi?.todays_total_scheduled_amount ?? 0)} scheduled
                      </p>
                    </>
                  )}
                </div>
              </CardContent>
            </Card>
          </Link>

          <Link to="/loans/emi-reminders" search={{ tab: "upcoming" } as never} className="block">
            <Card className="h-full border-orange-200 bg-orange-50/50 transition-all hover:border-orange-400 hover:shadow-md dark:border-orange-900/60 dark:bg-orange-950/20">
              <CardContent className="flex items-center gap-4 p-5">
                <div className="grid size-11 shrink-0 place-items-center rounded-lg bg-orange-100 text-orange-700 dark:bg-orange-900/50 dark:text-orange-300">
                  <CalendarClock className="size-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wide text-orange-700 dark:text-orange-300">Upcoming EMIs</p>
                  {emiSummaryQuery.isLoading ? (
                    <Skeleton className="mt-1 h-7 w-24" />
                  ) : (
                    <>
                      <p className="tabular text-xl font-bold text-orange-950 dark:text-orange-100">
                        {formatNumber(emi?.upcoming_count ?? 0)} EMIs
                      </p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {formatCurrency(emi?.upcoming_amount ?? 0)} due soon
                      </p>
                    </>
                  )}
                </div>
              </CardContent>
            </Card>
          </Link>

          <Link to="/loans/emi-reminders" search={{ tab: "overdue" } as never} className="block">
            <Card className="h-full border-red-200 bg-red-50/50 transition-all hover:border-red-400 hover:shadow-md dark:border-red-900/60 dark:bg-red-950/20">
              <CardContent className="flex items-center gap-4 p-5">
                <div className="grid size-11 shrink-0 place-items-center rounded-lg bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-300">
                  <AlertTriangle className="size-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wide text-red-700 dark:text-red-300">Overdue EMIs</p>
                  {emiSummaryQuery.isLoading ? (
                    <Skeleton className="mt-1 h-7 w-24" />
                  ) : (
                    <>
                      <p className="tabular text-xl font-bold text-red-950 dark:text-red-100">
                        {formatNumber(emi?.overdue_count ?? 0)} EMIs
                      </p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {formatCurrency(emi?.overdue_amount ?? 0)} overdue
                      </p>
                    </>
                  )}
                </div>
              </CardContent>
            </Card>
          </Link>

          <Link to="/loans/emi-reminders" search={{ tab: "completed" } as never} className="block">
            <Card className="h-full border-emerald-200 bg-emerald-50/50 transition-all hover:border-emerald-400 hover:shadow-md dark:border-emerald-900/60 dark:bg-emerald-950/20">
              <CardContent className="flex items-center gap-4 p-5">
                <div className="grid size-11 shrink-0 place-items-center rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300">
                  <CheckCircle2 className="size-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">Collected Today</p>
                  {emiSummaryQuery.isLoading ? (
                    <Skeleton className="mt-1 h-7 w-24" />
                  ) : (
                    <>
                      <p className="tabular text-xl font-bold text-emerald-950 dark:text-emerald-100">
                        {formatNumber(emi?.todays_collected_count ?? 0)} Collections
                      </p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {formatCurrency(emi?.todays_collected_amount ?? 0)} received
                      </p>
                    </>
                  )}
                </div>
              </CardContent>
            </Card>
          </Link>
        </div>
      )}


      <Suspense
        fallback={
          <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Skeleton className="h-88 w-full lg:col-span-2" />
            <Skeleton className="h-88 w-full" />
          </div>
        }
      >
        <DashboardCharts growth={data?.growth ?? []} isLoading={isLoading} />
      </Suspense>

      <div className="mt-6">
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="text-base">Loan portfolio overview</CardTitle>
            <Button asChild variant="ghost" size="sm">
              <Link to="/loans">
                All loans <ArrowRight className="ml-1 size-3.5" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-md border p-3">
              <p className="text-xs text-muted-foreground">Requested loan total</p>
              {isLoading ? (
                <Skeleton className="mt-1 h-6 w-24" />
              ) : (
                <p className="tabular text-lg font-semibold">
                  {formatCurrency(data?.loanStats?.requestedAmount ?? 0)}
                </p>
              )}
            </div>
            <div className="rounded-md border p-3">
              <p className="text-xs text-muted-foreground">Approved loan total</p>
              {isLoading ? (
                <Skeleton className="mt-1 h-6 w-24" />
              ) : (
                <p className="tabular text-lg font-semibold">
                  {formatCurrency(data?.loanStats?.approvedAmount ?? 0)}
                </p>
              )}
            </div>
            <div className="rounded-md border border-emerald-200 bg-emerald-50/40 p-3 dark:border-emerald-900 dark:bg-emerald-950/20">
              <p className="text-xs text-muted-foreground">Actual disbursed</p>
              {isLoading ? (
                <Skeleton className="mt-1 h-6 w-24" />
              ) : (
                <p className="tabular text-lg font-semibold text-emerald-700 dark:text-emerald-400">
                  {formatCurrency(data?.loanStats?.disbursedAmount ?? 0)}
                </p>
              )}
            </div>
            <div className="rounded-md border p-3">
              <p className="text-xs text-muted-foreground">Remaining disbursement</p>
              {isLoading ? (
                <Skeleton className="mt-1 h-6 w-24" />
              ) : (
                <p className="tabular text-lg font-semibold">
                  {formatCurrency(data?.loanStats?.remainingDisbursementAmount ?? 0)}
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <OverdueWidget />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-3">

        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle>Recent activity</CardTitle>
            <Button asChild variant="ghost" size="sm">
              <Link to="/audit">
                Audit log <ArrowRight className="ml-1 size-3.5" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {isLoading && <Skeleton className="h-32 w-full" />}
            {data?.recentActivity.length === 0 && (
              <p className="text-sm text-muted-foreground">No activity recorded yet.</p>
            )}
            {data?.recentActivity.map((log: any) => (
              <div key={log.id} className="flex flex-wrap items-start justify-between gap-2 [overflow-wrap:anywhere] sm:flex-nowrap sm:gap-4 border-b pb-3 last:border-0">
                <div>
                  <p className="text-sm">{log.description}</p>
                  <p className="text-xs text-muted-foreground">
                    {log.user_name ?? "System"} · {log.module}
                  </p>
                </div>
                <span className="whitespace-nowrap text-xs text-muted-foreground">
                  {formatDateTime(log.created_at)}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Member status</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {Object.entries(data?.statusCounts ?? {}).map(([status, count]) => (
              <div key={status} className="flex items-center justify-between text-sm">
                <Badge variant="outline" className="capitalize">
                  {status}
                </Badge>
                <span className="tabular font-medium">{formatNumber(Number(count))}</span>
              </div>
            ))}
            <div className="mt-4 rounded-md bg-muted p-3 text-xs text-muted-foreground">
              KYC verified: <strong className="tabular">{formatNumber(data?.stats.kycVerified ?? 0)}</strong> of{" "}
              {formatNumber(data?.stats.totalMembers ?? 0)} members.
            </div>
          </CardContent>
        </Card>
      </div>
      {scannerOpen && (
        <Suspense fallback={null}>
          <QrScannerDialog open={scannerOpen} onOpenChange={setScannerOpen} />
        </Suspense>
      )}
    </>
  );
}
