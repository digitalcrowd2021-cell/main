import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Wallet,
  Landmark,
  Banknote,
  Coins,
  ArrowUpRight,
  ArrowDownRight,
  RefreshCw,
  Printer,
  Calendar,
  Layers,
} from "lucide-react";
import { getWalletSummary, type WalletSummaryResponse } from "@/lib/wallet.functions";
import { WalletTransferDialog } from "@/components/wallet/wallet-transfer-dialog";
import { WalletTransferHistory } from "@/components/wallet/wallet-transfer-history";
import { useSession } from "@/hooks/use-session";
import { api } from "@/lib/api";
import { PageHeader, PermissionGate } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatCurrency, formatDate } from "@/lib/format";
import { printWalletSummary } from "@/lib/print";

export const Route = createFileRoute("/_authenticated/accounting/wallet")({
  head: () => ({
    meta: [
      { title: "Wallet & Cash/Bank Summary | Co-operative Society Management System" },
      {
        name: "description",
        content:
          "Life-to-date available balances for Cash in Hand and Bank Accounts, daily credit/expenditure breakdown, and real-time ledger entries.",
      },
      { property: "og:title", content: "Accounting Wallet" },
      {
        property: "og:description",
        content: "Track available liquid balances and today's cash and bank movements.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AccountingWalletPage,
});

export function AccountingWalletPage() {
  return (
    <PermissionGate module="accounting" action="view">
      <WalletPage />
    </PermissionGate>
  );
}

function getTodayString() {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function WalletPage() {
  const { session, can } = useSession();
  const [selectedDate, setSelectedDate] = useState<string>(getTodayString());
  const [transferMode, setTransferMode] = useState<"wallet_to_bank" | "bank_to_wallet" | null>(null);

  const fetchSummary = useServerFn(getWalletSummary);
  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["wallet-summary", selectedDate],
    queryFn: () =>
      typeof window !== "undefined"
        ? api.post("/wallet/summary", { date: selectedDate })
        : fetchSummary({ data: { date: selectedDate } }),
  });

  const summary = data as unknown as WalletSummaryResponse | undefined;

  const balances = summary?.balances ?? {
    cash_available: 0,
    bank_available: 0,
    total_available: 0,
  };

  const today = summary?.today ?? {
    credit: { total: 0, cash: 0, bank: 0 },
    expenditure: { total: 0, cash: 0, bank: 0 },
    net: 0,
  };

  const transactions = summary?.transactions ?? [];
  const cashAccount = summary?.cash_account ?? null;
  const bankAccounts = summary?.bank_accounts ?? [];
  const canCreateTransfer = can("accounting", "create");
  const canReverseTransfer = can("accounting", "edit") || can("accounting", "approve");

  function handlePrint() {
    if (!summary) return;
    printWalletSummary(session?.society, {
      date: selectedDate,
      balances,
      today,
      transactions,
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Wallet & Cash/Bank"
        description="Liquid cash and bank balances across all financial years, plus detailed daily inflow and expenditure registers."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canCreateTransfer && (
              <>
                <Button
                  size="sm"
                  onClick={() => setTransferMode("wallet_to_bank")}
                  disabled={isLoading}
                  className="gap-2 bg-blue-600 text-white hover:bg-blue-700"
                >
                  <Landmark className="size-4" />
                  Wallet to Bank Transfer
                </Button>
                <Button
                  size="sm"
                  onClick={() => setTransferMode("bank_to_wallet")}
                  disabled={isLoading}
                  className="gap-2 bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  <Banknote className="size-4" />
                  Bank to Wallet Transfer
                </Button>
              </>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              disabled={isFetching}
              className="gap-2"
            >
              <RefreshCw className={`size-4 ${isFetching ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handlePrint}
              disabled={isLoading || !summary}
              className="gap-2"
            >
              <Printer className="size-4" />
              Print Summary
            </Button>
          </div>
        }
      />

      {/* TOP ROW: Life-to-date balances */}
      <section className="space-y-3">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          <Layers className="size-4" />
          <span>Available Balances (Life-to-Date • All Financial Years)</span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {/* Cash Available */}
          <Card className="border-emerald-200/60 bg-gradient-to-br from-emerald-500/5 via-background to-background dark:border-emerald-950">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <div className="space-y-0.5">
                <CardTitle className="text-sm font-medium text-muted-foreground">Cash Available</CardTitle>
                <CardDescription className="text-xs">Account 1000 • Cash in Hand</CardDescription>
              </div>
              <div className="grid size-10 place-items-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <Banknote className="size-5" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400">
                {isLoading ? "—" : formatCurrency(balances.cash_available)}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">Physical currency in vault / counter</p>
            </CardContent>
          </Card>

          {/* Bank Available */}
          <Card className="border-blue-200/60 bg-gradient-to-br from-blue-500/5 via-background to-background dark:border-blue-950">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <div className="space-y-0.5">
                <CardTitle className="text-sm font-medium text-muted-foreground">Bank Available</CardTitle>
                <CardDescription className="text-xs">Account 1010 • Bank Account</CardDescription>
              </div>
              <div className="grid size-10 place-items-center rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
                <Landmark className="size-5" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold tracking-tight text-blue-600 dark:text-blue-400">
                {isLoading ? "—" : formatCurrency(balances.bank_available)}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">Savings & current bank book balance</p>
            </CardContent>
          </Card>

          {/* Total Available */}
          <Card className="border-purple-200/60 bg-gradient-to-br from-purple-500/5 via-background to-background dark:border-purple-950">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <div className="space-y-0.5">
                <CardTitle className="text-sm font-medium text-muted-foreground">Total Available</CardTitle>
                <CardDescription className="text-xs">Cash + Bank Combined</CardDescription>
              </div>
              <div className="grid size-10 place-items-center rounded-lg bg-purple-500/10 text-purple-600 dark:text-purple-400">
                <Wallet className="size-5" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold tracking-tight text-purple-600 dark:text-purple-400">
                {isLoading ? "—" : formatCurrency(balances.total_available)}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">Total liquid operational reserves</p>
            </CardContent>
          </Card>
        </div>

        {bankAccounts.filter((b) => b.code !== "1010" && Math.abs(b.balance) > 0).length > 0 && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {bankAccounts
              .filter((b) => b.code !== "1010" && Math.abs(b.balance) > 0)
              .map((b) => (
              <Card key={b.id} className="border-blue-200/50 bg-blue-50/30">
                <CardContent className="flex items-center justify-between p-3.5">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-muted-foreground">
                      {b.code} · {b.name}
                    </p>
                    <p className="mt-0.5 text-base font-bold text-blue-700 tabular-nums">
                      {formatCurrency(b.balance)}
                    </p>
                  </div>
                  <Landmark className="size-4 shrink-0 text-blue-600" />
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* TODAY ROW: Date picker + inflow / expenditure / net */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            <Calendar className="size-4" />
            <span>Day Movement & Turnover ({formatDate(selectedDate)})</span>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground">Filter Date:</span>
            <Input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="h-8 w-40 text-xs"
            />
            {selectedDate !== getTodayString() && (
              <Button
                variant="ghost"
                size="sm"
                className="h-8 px-2 text-xs"
                onClick={() => setSelectedDate(getTodayString())}
              >
                Reset to Today
              </Button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {/* Today's Credit */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <div className="space-y-0.5">
                <CardTitle className="text-sm font-medium text-muted-foreground">Today's Credit (Money In)</CardTitle>
                <CardDescription className="text-xs">
                  Collections, Savings, Shares, Repayments
                </CardDescription>
              </div>
              <div className="grid size-9 place-items-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <ArrowDownRight className="size-5" />
              </div>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="text-2xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400">
                {isLoading ? "—" : formatCurrency(today.credit.total)}
              </div>
              <div className="flex items-center justify-between rounded-md bg-muted/50 px-2 py-1 text-xs text-muted-foreground">
                <span>Cash: <strong className="text-foreground">{formatCurrency(today.credit.cash)}</strong></span>
                <span>Bank: <strong className="text-foreground">{formatCurrency(today.credit.bank)}</strong></span>
              </div>
            </CardContent>
          </Card>

          {/* Today's Expenditure */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <div className="space-y-0.5">
                <CardTitle className="text-sm font-medium text-muted-foreground">Today's Expenditure (Money Out)</CardTitle>
                <CardDescription className="text-xs">
                  Expenses, Disbursements, Withdrawals, Payouts
                </CardDescription>
              </div>
              <div className="grid size-9 place-items-center rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400">
                <ArrowUpRight className="size-5" />
              </div>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="text-2xl font-bold tracking-tight text-rose-600 dark:text-rose-400">
                {isLoading ? "—" : formatCurrency(today.expenditure.total)}
              </div>
              <div className="flex items-center justify-between rounded-md bg-muted/50 px-2 py-1 text-xs text-muted-foreground">
                <span>Cash: <strong className="text-foreground">{formatCurrency(today.expenditure.cash)}</strong></span>
                <span>Bank: <strong className="text-foreground">{formatCurrency(today.expenditure.bank)}</strong></span>
              </div>
            </CardContent>
          </Card>

          {/* Net for the Day */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <div className="space-y-0.5">
                <CardTitle className="text-sm font-medium text-muted-foreground">Net for the Day</CardTitle>
                <CardDescription className="text-xs">Credit minus Expenditure</CardDescription>
              </div>
              <div className="grid size-9 place-items-center rounded-lg bg-muted text-muted-foreground">
                <Coins className="size-5" />
              </div>
            </CardHeader>
            <CardContent className="space-y-2">
              <div
                className={`text-2xl font-bold tracking-tight ${
                  today.net > 0
                    ? "text-emerald-600 dark:text-emerald-400"
                    : today.net < 0
                    ? "text-rose-600 dark:text-rose-400"
                    : "text-foreground"
                }`}
              >
                {isLoading ? "—" : formatCurrency(today.net)}
              </div>
              <div className="flex items-center justify-between rounded-md bg-muted/50 px-2 py-1 text-xs text-muted-foreground">
                <span>Status:</span>
                <span className="font-semibold text-foreground">
                  {today.net > 0 ? "Surplus (Net Inflow)" : today.net < 0 ? "Deficit (Net Outflow)" : "Balanced"}
                </span>
              </div>
            </CardContent>
          </Card>
        </div>

        {bankAccounts.filter((b) => b.code !== "1010" && Math.abs(b.balance) > 0).length > 0 && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {bankAccounts
              .filter((b) => b.code !== "1010" && Math.abs(b.balance) > 0)
              .map((b) => (
              <Card key={b.id} className="border-blue-200/50 bg-blue-50/30">
                <CardContent className="flex items-center justify-between p-3.5">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-muted-foreground">
                      {b.code} · {b.name}
                    </p>
                    <p className="mt-0.5 text-base font-bold text-blue-700 tabular-nums">
                      {formatCurrency(b.balance)}
                    </p>
                  </div>
                  <Landmark className="size-4 shrink-0 text-blue-600" />
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* BELOW: Short list of today's cash and bank transactions */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-base font-semibold">
              Cash & Bank Transactions on {formatDate(selectedDate)}
            </CardTitle>
            <CardDescription className="text-xs">
              Every ledger line touching Cash in Hand (1000) or Bank Account (1010) on this date.
            </CardDescription>
          </div>
          <Badge variant="secondary" className="font-mono text-xs">
            {transactions.length} record{transactions.length === 1 ? "" : "s"}
          </Badge>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-32">Voucher No.</TableHead>
                  <TableHead className="w-40">Account</TableHead>
                  <TableHead className="w-28">Module</TableHead>
                  <TableHead>Narration</TableHead>
                  <TableHead className="w-32 text-right">In (Credit)</TableHead>
                  <TableHead className="w-32 text-right">Out (Expenditure)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={6} className="h-28 text-center text-muted-foreground">
                      Loading wallet transactions...
                    </TableCell>
                  </TableRow>
                ) : transactions.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="h-28 text-center text-muted-foreground">
                      No cash or bank transactions recorded on {formatDate(selectedDate)}.
                    </TableCell>
                  </TableRow>
                ) : (
                  transactions.map((t) => (
                    <TableRow key={t.id}>
                      <TableCell className="font-mono text-xs font-semibold">{t.voucher_number}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1.5">
                          <Badge variant="outline" className="text-[10px] font-mono">
                            {t.account_code}
                          </Badge>
                          <span className="text-xs font-medium">{t.account_name}</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="capitalize text-[11px]">
                          {t.module.replace(/_/g, " ")}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {t.narration}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                        {t.in_amount > 0 ? formatCurrency(t.in_amount) : "—"}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs font-semibold text-rose-600 dark:text-rose-400">
                        {t.out_amount > 0 ? formatCurrency(t.out_amount) : "—"}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Cash & Bank Transfer History (Contra Vouchers) */}
      <WalletTransferHistory bankAccounts={bankAccounts} canReverse={canReverseTransfer} />

      {transferMode && (
        <WalletTransferDialog
          open={Boolean(transferMode)}
          onOpenChange={(o) => {
            if (!o) setTransferMode(null);
          }}
          mode={transferMode}
          cashAccount={cashAccount}
          bankAccounts={bankAccounts}
        />
      )}
    </div>
  );
}
