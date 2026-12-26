import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ArrowDownLeft, ArrowUpRight, Copy, Eye, EyeOff, Receipt, WalletMinimal } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { QueryErrorBanner } from "@/components/ui/loading";
import { FadeIn } from "@/components/motion";
import {
  MemberTransactionReceiptDialog,
  type MemberTransactionReceipt,
} from "@/components/member/member-transaction-receipt-dialog";
import { formatCurrency, formatDate } from "@/lib/format";
import { useMemberProfile, useMemberSavings } from "@/hooks/use-member-portal";
import { cn } from "@/lib/utils";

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

const CREDIT_TYPES = new Set(["deposit", "interest", "transfer_in", "reversal_credit"]);

/* eslint-disable @typescript-eslint/no-explicit-any */
function MemberSavings() {
  const [hideBalance, setHideBalance] = useState(false);
  const [txnFilter, setTxnFilter] = useState<"all" | "credits" | "debits">("all");
  const [receiptData, setReceiptData] = useState<MemberTransactionReceipt | null>(null);
  const profile = useMemberProfile();
  const savings = useMemberSavings();
  const accounts = savings.data?.accounts ?? [];
  const transactions = savings.data?.transactions ?? [];
  const society = profile.data?.society;
  const member = profile.data?.member;

  const formatSavingsTypeLabel = (txnType: string) => {
    switch (txnType) {
      case "deposit":
        return "Savings Deposit";
      case "withdrawal":
        return "Cash Withdrawal";
      case "interest":
        return "Interest Credit";
      case "transfer_out":
        return "Fund Transfer · Debit";
      case "transfer_in":
        return "Fund Transfer · Credit";
      default:
        return txnType.replace(/_/g, " ");
    }
  };

  const toMemberReceipt = (t: any): MemberTransactionReceipt => {
    const acc = accounts.find((a: any) => a.id === t.savings_account_id) ?? accounts[0];
    return {
      status: t.is_reversed ? "Reversed" : "Completed",
      amount: Number(t.amount ?? 0),
      txnTypeLabel: formatSavingsTypeLabel(String(t.txn_type ?? "")),
      referenceNumber: t.txn_number || t.receipt_number || "—",
      accountNumber: acc?.account_number ?? "—",
      txnDate: t.txn_date,
      societyName: society?.name ?? null,
      paymentMode: t.payment_mode ?? null,
      narration: t.narration ?? null,
      isReversed: Boolean(t.is_reversed),
    };
  };

  const filteredTxns = transactions.filter((t: any) => {
    const isCredit = CREDIT_TYPES.has(t.txn_type);
    if (txnFilter === "credits") return isCredit;
    if (txnFilter === "debits") return !isCredit;
    return true;
  });

  if (savings.isLoading) return <Skeleton className="h-80 w-full rounded-2xl" />;

  if (savings.isError) {
    return (
      <div className="space-y-5">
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
      {accounts.length === 0 && (
        <Card className="rounded-2xl border border-[#E5ECF6] bg-white">
          <CardContent className="py-10 text-center text-sm text-[#64748B]">
            You do not have a savings account yet. Please contact the society office.
          </CardContent>
        </Card>
      )}

      {accounts.map((a: any) => {
        const maskedAcc = a.account_number ? `•••• ${String(a.account_number).slice(-4)}` : "—";
        return (
          <div key={a.id} className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-stretch lg:gap-6">
            <FadeIn className="lg:col-span-6">
              <div className="relative flex h-full flex-col justify-between overflow-hidden rounded-2xl bg-gradient-to-br from-[#0E5A64] via-[#0039A8] to-[#3C28B8] p-5 text-white shadow-[0_12px_30px_-10px_rgba(14,72,120,0.4)] lg:p-7">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="grid size-10 place-items-center rounded-xl bg-white/15 lg:size-11">
                      <WalletMinimal className="size-5" />
                    </span>
                    <div>
                      <p className="text-xs text-teal-100 lg:text-[15px] lg:font-semibold lg:text-white">Regular Savings</p>
                      <p className="font-mono text-sm font-semibold text-[#B5C4FF] tabular-nums">{maskedAcc}</p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#D1FAE5] px-3 py-1 text-[11px] font-semibold text-[#065F46] lg:text-[12px]">
                    <span className="size-1.5 rounded-full bg-[#047857]" />
                    <span className="capitalize">{a.status}</span>
                  </span>
                </div>

                <div className="mt-5 flex items-end justify-between gap-3">
                  <div>
                    <p className="text-xs text-[#B5C4FF]">Available Savings Balance</p>
                    <p className="mt-1 text-3xl font-bold tracking-tight tabular-nums sm:text-4xl">
                      {hideBalance ? "₹ ••••••" : formatCurrency(a.balance)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setHideBalance((v) => !v)}
                    aria-label={hideBalance ? "Show balance" : "Hide balance"}
                    className="grid size-9 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25 lg:size-11"
                  >
                    {hideBalance ? <EyeOff className="size-4.5" /> : <Eye className="size-4.5" />}
                  </button>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-white/15 pt-3 text-xs text-[#B5C4FF] lg:text-[14px]">
                  <span>{a.interest_rate ? `Interest Rate: ${a.interest_rate}% p.a.` : "Savings Account"}</span>
                  <span>Opened {formatDate(a.opened_date)}</span>
                </div>
              </div>
            </FadeIn>

            {/* Account Information */}
            <section className="flex flex-col gap-2 lg:col-span-6">
              <h2 className="text-sm font-bold text-[#0F2357] lg:hidden">Account Information</h2>
              <Card className="h-full rounded-2xl border border-[#E5ECF6] bg-white shadow-xs lg:border-[#D5DCE8]">
                <CardContent className="flex h-full flex-col justify-between gap-4 p-4 lg:p-6">
                  <div className="flex items-center justify-between gap-3 border-b border-[#F1F5F9] pb-3 lg:border-[#D5DCE8] lg:pb-4">
                    <div>
                      <p className="text-xs text-[#64748B] lg:text-[#434655]">Account Number</p>
                      <p className="mt-0.5 font-mono text-sm font-bold text-[#0F2357] tabular-nums lg:text-[16px] lg:text-[#191B23]">
                        {a.account_number}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(a.account_number);
                        toast.success("Account number copied");
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#DCE1FF] px-3 py-1.5 text-xs font-semibold text-[#1A2D64] hover:bg-[#DFE1F4] lg:px-4 lg:py-2 lg:text-[14px]"
                    >
                      <Copy className="size-3.5" /> Copy
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-sm lg:gap-5">
                    <div>
                      <p className="text-xs text-[#64748B] lg:text-[#434655]">Account Holder</p>
                      <p className="mt-0.5 font-semibold text-[#0F2357] lg:text-[16px] lg:text-[#191B23]">
                        {member?.full_name ?? "—"}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#64748B] lg:text-[#434655]">Member Number</p>
                      <p className="mt-0.5 font-mono font-semibold text-[#0F2357] tabular-nums lg:text-[16px] lg:text-[#191B23]">
                        {member?.member_number ?? "—"}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </section>
          </div>
        );
      })}

      {/* Transactions */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#0F2357]">Transactions</h2>
          <span className="text-xs text-[#64748B]">{filteredTxns.length} entries</span>
        </div>

        <div className="flex gap-2">
          {(
            [
              { id: "all", label: "All" },
              { id: "credits", label: "Credits" },
              { id: "debits", label: "Debits" },
            ] as const
          ).map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setTxnFilter(pill.id)}
              className={cn(
                "rounded-full px-4 py-1.5 text-xs font-semibold transition-colors",
                txnFilter === pill.id
                  ? "bg-[#1D4ED8] text-white shadow-xs"
                  : "border border-[#E2E8F0] bg-white text-[#475569] hover:bg-slate-50",
              )}
            >
              {pill.label}
            </button>
          ))}
        </div>

        <Card className="rounded-2xl border border-[#E5ECF6] bg-white shadow-xs">
          <CardContent className="divide-y divide-[#F1F5F9] p-0">
            {filteredTxns.map((t: any) => {
              const isCredit = CREDIT_TYPES.has(t.txn_type);
              const typeLabel =
                t.txn_type === "transfer_out"
                  ? "Fund Transfer · Debit"
                  : t.txn_type === "transfer_in"
                    ? "Fund Transfer · Credit"
                    : t.txn_type;
              const eligibleReceipt = !t.is_reversed && Boolean(t.receipt_number);
              return (
                <div key={t.id} className="px-4 py-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`grid size-9 shrink-0 place-items-center rounded-full ${
                          isCredit ? "bg-emerald-50 text-emerald-600" : "bg-rose-50 text-rose-500"
                        }`}
                      >
                        {isCredit ? <ArrowDownLeft className="size-4" /> : <ArrowUpRight className="size-4" />}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#0F2357]">{t.narration || t.receipt_number}</p>
                        <p className="truncate text-[11px] capitalize text-[#64748B]">
                          {formatDate(t.txn_date)} · {typeLabel} · {t.receipt_number}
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
                      <p className="text-[11px] text-[#64748B] tabular-nums">Bal {formatCurrency(t.balance_after)}</p>
                    </div>
                  </div>
                  {eligibleReceipt && (
                    <div className="flex flex-wrap items-center gap-1.5 pl-12">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 rounded-lg px-2.5 text-[11px]"
                        onClick={() => setReceiptData(toMemberReceipt(t))}
                      >
                        <Receipt className="mr-1 size-3" /> View Receipt
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
            {filteredTxns.length === 0 && (
              <p className="p-6 text-center text-sm text-[#64748B]">No transactions found.</p>
            )}
          </CardContent>
        </Card>
      </section>

      <MemberTransactionReceiptDialog
        open={receiptData !== null}
        onOpenChange={(o) => {
          if (!o) setReceiptData(null);
        }}
        receipt={receiptData}
      />
    </div>
  );
}
