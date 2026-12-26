import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Eye } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  MemberTransactionReceiptDialog,
  type MemberTransactionReceipt,
} from "@/components/member/member-transaction-receipt-dialog";
import { formatCurrency, formatDate } from "@/lib/format";
import { memberApi } from "@/lib/member-api";
import { useMemberProfile } from "@/hooks/use-member-portal";

export const Route = createFileRoute("/member/_portal/payment-history")({
  head: () => ({
    meta: [
      { title: "Loan Payment History | Member Portal" },
      { name: "description", content: "Every loan installment you have paid, with receipt numbers and dates." },
      { property: "og:title", content: "Loan Payment History | Member Portal" },
      { property: "og:description", content: "Receipted loan repayment history for society members." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PaymentHistory,
});

const PAGE_SIZE = 10;

/* eslint-disable @typescript-eslint/no-explicit-any */
function PaymentHistory() {
  const [page, setPage] = useState(1);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [receiptData, setReceiptData] = useState<MemberTransactionReceipt | null>(null);
  const profile = useMemberProfile();
  const society = profile.data?.society;

  const query = useQuery({
    queryKey: ["member-loan-payments", page, from, to],
    queryFn: () => memberApi.loanPayments({ page, pageSize: PAGE_SIZE, from, to }),
  });

  const payments = query.data?.payments ?? [];
  const total = query.data?.total ?? 0;
  const pages = Math.max(Math.ceil(total / PAGE_SIZE), 1);

  const toMemberReceipt = (p: any): MemberTransactionReceipt => ({
    status: p.status === "reversed" ? "Reversed" : "Completed",
    amount: Number(p.amount ?? 0),
    txnTypeLabel: p.product_name ? `Loan Repayment · ${p.product_name}` : "Loan Repayment",
    referenceNumber: p.txn_number || p.receipt_number || "—",
    accountNumber: p.loan_account_number,
    txnDate: p.txn_date,
    societyName: society?.name ?? null,
    paymentMode: p.payment_mode ?? null,
    narration: p.narration ?? null,
    isReversed: p.status === "reversed",
  });

  return (
    <div className="space-y-5">
      <Card className="rounded-2xl border border-[#E5ECF6] bg-white shadow-xs">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-bold text-[#0F2357]">Filter by date</CardTitle>
          <CardDescription className="text-xs text-[#64748B]">Leave blank to see all payments.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <div className="space-y-1.5">
            <Label htmlFor="from" className="text-xs font-semibold text-[#0F2357]">From</Label>
            <Input
              id="from"
              type="date"
              className="h-10 rounded-xl border-[#DCE4F2] bg-[#F8FAFF]"
              value={from}
              onChange={(e) => {
                setPage(1);
                setFrom(e.target.value);
              }}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="to" className="text-xs font-semibold text-[#0F2357]">To</Label>
            <Input
              id="to"
              type="date"
              className="h-10 rounded-xl border-[#DCE4F2] bg-[#F8FAFF]"
              value={to}
              onChange={(e) => {
                setPage(1);
                setTo(e.target.value);
              }}
            />
          </div>
          <Button
            variant="outline"
            className="h-10 rounded-xl border-[#DCE4F2]"
            onClick={() => {
              setFrom("");
              setTo("");
              setPage(1);
            }}
          >
            Clear
          </Button>
        </CardContent>
      </Card>

      {query.isLoading ? (
        <Skeleton className="h-64 w-full rounded-2xl" />
      ) : payments.length === 0 ? (
        <Card className="rounded-2xl border border-[#E5ECF6] bg-white">
          <CardContent className="py-10 text-center text-sm text-[#64748B]">
            No loan payments found for this period.
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Card list on phones, table from small screens up. */}
          <div className="space-y-2.5 sm:hidden">
            {payments.map((p: any) => {
              const eligible = p.status !== "reversed" && Boolean(p.receipt_number);
              return (
                <Card key={p.id} className="rounded-2xl border border-[#E5ECF6] bg-white shadow-xs">
                  <CardContent className="space-y-3 p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[#0F2357]">{p.receipt_number}</p>
                        <p className="text-xs text-[#64748B]">
                          {formatDate(p.txn_date)} · {p.loan_account_number}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-bold text-[#0F2357] tabular-nums">{formatCurrency(p.amount)}</p>
                        <Badge variant={p.status === "reversed" ? "destructive" : "secondary"} className="mt-0.5 capitalize">
                          {p.status}
                        </Badge>
                      </div>
                    </div>
                    {eligible && (
                      <div className="flex flex-wrap gap-1.5 border-t border-[#F1F5F9] pt-2.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 rounded-lg px-2.5 text-[11px]"
                          onClick={() => setReceiptData(toMemberReceipt(p))}
                        >
                          <Eye className="mr-1 size-3" /> View Receipt
                        </Button>
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>

          <div className="hidden overflow-x-auto rounded-2xl border border-[#E5ECF6] bg-white shadow-xs sm:block">
            <table className="w-full min-w-[40rem] text-sm">
              <thead className="bg-[#F8FAFF] text-left text-xs uppercase tracking-wide text-[#64748B]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Date</th>
                  <th className="px-4 py-3 font-semibold">Receipt no.</th>
                  <th className="px-4 py-3 font-semibold">Loan</th>
                  <th className="px-4 py-3 text-right font-semibold">Installment</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 text-right font-semibold">Receipt Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {payments.map((p: any) => {
                  const eligible = p.status !== "reversed" && Boolean(p.receipt_number);
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 text-[#0F2357]">{formatDate(p.txn_date)}</td>
                      <td className="px-4 py-3 font-medium text-[#0F2357]">{p.receipt_number}</td>
                      <td className="px-4 py-3 text-[#475569]">{p.loan_account_number}</td>
                      <td className="px-4 py-3 text-right font-bold text-[#0F2357] tabular-nums">{formatCurrency(p.amount)}</td>
                      <td className="px-4 py-3">
                        <Badge variant={p.status === "reversed" ? "destructive" : "secondary"} className="capitalize">
                          {p.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {eligible ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-8 rounded-lg px-2.5 text-xs"
                            onClick={() => setReceiptData(toMemberReceipt(p))}
                          >
                            <Eye className="mr-1 size-3.5" /> View Receipt
                          </Button>
                        ) : (
                          <span className="text-xs text-[#94A3B8]">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-medium text-[#64748B]">
              Page {page} of {pages} · {total} payments
            </p>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" className="rounded-xl" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Previous
              </Button>
              <Button variant="outline" size="sm" className="rounded-xl" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
                Next
              </Button>
            </div>
          </div>
        </>
      )}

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
