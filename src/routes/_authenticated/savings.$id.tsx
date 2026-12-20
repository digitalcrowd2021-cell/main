import { toast } from "sonner";
import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { api } from "@/lib/api";
import { ArrowLeft, ArrowLeftRight, BookOpen, Download, Printer } from "lucide-react";
import { getSavingsStatement } from "@/lib/savings.functions";
import { SavingsActions } from "@/components/savings-actions";
import { TransactionDialog, type SavingsAccountRow } from "./savings.index";
import { useSession } from "@/hooks/use-session";
import { PageHeader, PermissionGate } from "@/components/app-shell";
import { ReversalDialog } from "@/components/reversal-dialog";
import { SuperAdminCorrectButton } from "@/components/correction-centre-modal";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency, formatDate } from "@/lib/format";
import { downloadTablePdf, exportToCsv, type ExportColumn } from "@/lib/export";
import { printSavingsStatement } from "@/lib/print";
import type { ThermalReceiptData } from "@/lib/thermal-print";
import { ThermalReceiptDialog } from "@/components/thermal-receipt-dialog";
import { EditDateButton } from "@/components/edit-date-dialog";
import { recentFinancialYears } from "@/lib/fy";

export const Route = createFileRoute("/_authenticated/savings/$id")({
  head: () => ({
    meta: [
      { title: "Savings Passbook | Co-operative Society Management System" },
      { name: "description", content: "Financial-year savings statement with receipt numbers and printable passbook." },
      { property: "og:title", content: "Savings Passbook & Statement" },
      { property: "og:description", content: "Member savings statement for the selected financial year." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <PermissionGate module="savings" action="view">
      <StatementPage />
    </PermissionGate>
  ),
});

type Txn = {
  id: string;
  txn_date: string;
  txn_type: string;
  amount: number;
  balance_after: number;
  receipt_number: string;
  txn_number: string;
  narration: string | null;
  payment_mode: string;
  is_reversed?: boolean;
  reversal_of?: string | null;
  reversal_reason?: string | null;
  is_revised?: boolean | number;
};

function StatementPage() {
  const { id } = Route.useParams();
  const { session, can } = useSession();
  const queryClient = useQueryClient();
  const years = recentFinancialYears(5, session?.society?.financial_year_start ?? null);
  const [fyIndex, setFyIndex] = useState("0");
  const [selectedReceipt, setSelectedReceipt] = useState<ThermalReceiptData | null>(null);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const fy = years[Number(fyIndex)] ?? years[0]!;

  const fetchStatement = useServerFn(getSavingsStatement);
  const { data, isLoading } = useQuery({
    queryKey: ["savings-statement", id, fy.start],
    queryFn: () =>
      typeof window !== "undefined"
        ? api.post("/savings/statement", { accountId: id, from: fy.start, to: fy.end })
        : fetchStatement({ data: { accountId: id, from: fy.start, to: fy.end } }),
  });

  const account = data?.account as
    | (SavingsAccountRow & { members: { id: string; member_number: string; full_name: string; mobile: string | null; address: string | null } })
    | undefined;
  const txns = (data?.transactions ?? []) as unknown as Txn[];
  const summary = data?.summary ?? { opening: 0, credits: 0, debits: 0, closing: 0 };

  const columns: ExportColumn<Txn>[] = [
    { header: "Date", value: (r) => formatDate(r.txn_date) },
    { header: "Receipt / Reference", value: (r) => r.receipt_number || r.txn_number },
    { header: "Type", value: (r) => formatSavingsTxnType(r.txn_type) },
    { header: "Narration", value: (r) => r.narration },
    { header: "Amount", value: (r) => r.amount },
    { header: "Balance", value: (r) => r.balance_after },
  ];

  const isCredit = (t: string) => ["deposit", "interest", "transfer_in", "reversal_credit", "adjustment_credit", "principal_correction_credit"].includes(t);
  const formatSavingsTxnType = (t: string) => {
    if (t.startsWith("principal_correction")) return "Principal Correction";
    if (t.startsWith("adjustment_")) return "Accounting Adjustment";
    return t.replace(/_/g, " ");
  };

  return (
    <>
      <PageHeader
        title={account ? `Savings ${account.account_number}` : "Savings passbook"}
        description={account ? `${account.members.full_name} · ${account.members.member_number}` : ""}
        actions={
          <>
            <Button variant="outline" asChild>
              <Link to="/savings">
                <ArrowLeft className="mr-1.5 size-4" /> Savings
              </Link>
            </Button>
            {account && (
              <SuperAdminCorrectButton target={{ module: "savings", record_id: account.id, record_ref: account.account_number, title: `Savings ${account.account_number}` }} />
            )}
            <Select value={fyIndex} onValueChange={setFyIndex}>
              <SelectTrigger className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {years.map((y, i) => (
                  <SelectItem key={y.start} value={String(i)}>
                    {y.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="outline" onClick={() => exportToCsv(`Unity_Savings_Statement_${account?.account_number ?? id}`, columns, txns)}>
              <Download className="mr-1.5 size-4" /> Excel/CSV
            </Button>
            <Button
              variant="outline"
              disabled={!account}
              onClick={async () => {
                if (!account) return;
                await downloadTablePdf(
                  `Unity_Savings_Statement_${account.account_number}`,
                  {
                    societyName: session?.society?.name ?? "Unity Co-operative Society",
                    reportTitle: `Savings Statement — ${account.account_number} (${account.members.full_name})`,
                    range: `${formatDate(fy.start)} – ${formatDate(fy.end)}`,
                    generatedBy: session?.profile?.full_name ?? undefined,
                  },
                  columns,
                  txns,
                );
                toast.success("PDF downloaded");
              }}
            >
              <Download className="mr-1.5 size-4" /> Download PDF
            </Button>
            <Button
              variant="outline"
              disabled={!account}
              onClick={() =>
                account &&
                printSavingsStatement(
                  session?.society ?? null,
                  account,
                  account.members,
                  { label: fy.label, from: fy.start, to: fy.end },
                  summary,
                  txns,
                )
              }
            >
              <Printer className="mr-1.5 size-4" /> Print Passbook
            </Button>
            {account && <SavingsActions fixed={account.id} />}
            {account && can("savings", "create") && (
              <TransactionDialog
                accounts={[account]}
                fixedAccountId={account.id}
                trigger={
                  <Button>
                    <ArrowLeftRight className="mr-1.5 size-4" /> Other transactions
                  </Button>
                }
              />
            )}
          </>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-4">
        <Stat label="Opening" value={formatCurrency(summary.opening)} />
        <Stat label="Credits" value={formatCurrency(summary.credits)} />
        <Stat label="Debits" value={formatCurrency(summary.debits)} />
        <Stat label="Closing balance" value={formatCurrency(summary.closing)} accent />
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <BookOpen className="size-4 text-primary" /> Passbook entries — {fy.label}
          </CardTitle>
          {account && (
            <Badge variant="outline" className="capitalize">
              {account.status} · {account.interest_rate}% p.a.
            </Badge>
          )}
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="space-y-2 p-4">
              {[...Array(5)].map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="p-3 text-left">Date</th>
                    <th className="p-3 text-left">Receipt / Reference</th>
                    <th className="p-3 text-left">Particulars</th>
                    <th className="p-3 text-right">Withdrawal</th>
                    <th className="p-3 text-right">Deposit</th>
                    <th className="p-3 text-right">Balance</th>
                    <th className="p-3 text-right">Receipt / Action</th>
                  </tr>
                </thead>
                <tbody>
                  {txns.map((t) => (
                    <tr key={t.id} className="border-t hover:bg-muted/40">
                      <td className="p-3">{formatDate(t.txn_date)}</td>
                      <td className="p-3 font-medium">
                        {t.receipt_number || t.txn_number}
                        {Boolean(t.is_reversed) && (
                          <Badge variant="destructive" className="ml-2 text-[10px]">
                            reversed
                          </Badge>
                        )}
                        {Boolean(t.reversal_of) && (
                          <Badge variant="outline" className="ml-2 text-[10px]">
                            correction
                          </Badge>
                        )}
                        {t.receipt_number?.startsWith("COR-") && (
                          <Badge variant="secondary" className="ml-2 text-[10px]">
                            adjustment
                          </Badge>
                        )}
                        {Boolean(t.is_revised) && (
                          <Badge variant="secondary" className="ml-2 text-[10px]">
                            Revised Receipt
                          </Badge>
                        )}
                      </td>
                      <td className={`p-3 capitalize ${t.is_reversed ? "line-through opacity-60" : ""}`}>
                        {t.narration ?? formatSavingsTxnType(t.txn_type)}
                      </td>
                      <td className="p-3 text-right tabular-nums text-destructive">
                        {isCredit(t.txn_type) ? "" : formatCurrency(t.amount)}
                      </td>
                      <td className="p-3 text-right tabular-nums text-success">
                        {isCredit(t.txn_type) ? formatCurrency(t.amount) : ""}
                      </td>
                      <td className="p-3 text-right font-medium tabular-nums">{formatCurrency(t.balance_after)}</td>
                      <td className="p-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {account && !t.is_reversed && (
                            <SuperAdminCorrectButton
                              label="Edit"
                              target={{ module: "savings_txn", record_id: t.id, record_ref: t.receipt_number || t.txn_number, title: `${t.receipt_number || t.txn_number} (${account.account_number})` }}
                            />
                          )}
                          {account && !t.is_reversed && (
                            <Button
                              variant="ghost"
                              size="sm"
                              title="Print 58mm LD0801 Receipt"
                              onClick={() => {
                                const amt = Number(t.amount);
                                const newBal = Number(t.balance_after);
                                const prevBal = isCredit(t.txn_type) ? newBal - amt : newBal + amt;
                                setSelectedReceipt({
                                  receiptNumber: t.receipt_number || t.txn_number,
                                  txnNumber: t.txn_number,
                                  txnDate: t.txn_date,
                                  txnType: t.txn_type,
                                  paymentMode: t.payment_mode,
                                  amount: amt,
                                  previousBalance: prevBal,
                                  newBalance: newBal,
                                  accountNumber: account.account_number,
                                  memberNumber: account.members.member_number,
                                  memberName: account.members.full_name,
                                  narration: t.narration,
                                });
                                setReceiptOpen(true);
                              }}
                            >
                              <Printer className="size-3.5" />
                            </Button>
                          )}
                          {can("savings", "approve") && !t.reversal_of && (
                            <ReversalDialog
                              kind="savings"
                              transactionId={t.id}
                              reference={t.receipt_number || t.txn_number}
                              disabled={t.is_reversed}
                              onDone={() => queryClient.invalidateQueries({ queryKey: ["savings-statement"] })}
                            />
                          )}
                          {account && (
                            <EditDateButton
                              size="icon"
                              target={{
                                recordType: "savings_txn",
                                recordId: t.id,
                                recordLabel: "Savings Transaction",
                                reference: t.receipt_number || t.txn_number,
                                memberName: account.members.full_name,
                                accountNumber: account.account_number,
                                currentDate: t.txn_date,
                                invalidateKeys: [["savings-statement"]],
                              }}
                            />
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {txns.length === 0 && (
                    <tr>
                      <td colSpan={7} className="p-10 text-center text-muted-foreground">
                        No transactions in {fy.label}.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
      <ThermalReceiptDialog
        open={receiptOpen}
        onOpenChange={setReceiptOpen}
        society={session?.society ?? null}
        receipt={selectedReceipt}
      />
    </>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <Card className={accent ? "border-primary/30 bg-primary/5" : undefined}>
      <CardContent className="p-4">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
        <p className="mt-1 text-xl font-semibold tabular-nums">{value}</p>
      </CardContent>
    </Card>
  );
}
