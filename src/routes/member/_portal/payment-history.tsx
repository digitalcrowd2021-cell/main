import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency, formatDate } from "@/lib/format";
import { memberApi } from "@/lib/member-api";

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

  const query = useQuery({
    queryKey: ["member-loan-payments", page, from, to],
    queryFn: () => memberApi.loanPayments({ page, pageSize: PAGE_SIZE, from, to }),
  });

  const payments = query.data?.payments ?? [];
  const total = query.data?.total ?? 0;
  const pages = Math.max(Math.ceil(total / PAGE_SIZE), 1);

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-semibold sm:text-2xl">Payment history</h1>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Filter by date</CardTitle>
          <CardDescription>Leave blank to see all payments.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <div className="space-y-1.5">
            <Label htmlFor="from">From</Label>
            <Input
              id="from"
              type="date"
              value={from}
              onChange={(e) => {
                setPage(1);
                setFrom(e.target.value);
              }}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="to">To</Label>
            <Input
              id="to"
              type="date"
              value={to}
              onChange={(e) => {
                setPage(1);
                setTo(e.target.value);
              }}
            />
          </div>
          <Button
            variant="outline"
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
        <Skeleton className="h-64 w-full" />
      ) : payments.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            No loan payments found for this period.
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Card list on phones, table from small screens up. */}
          <div className="space-y-3 sm:hidden">
            {payments.map((p: any) => (
              <Card key={p.id}>
                <CardContent className="flex items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{p.receipt_number}</p>
                    <p className="text-xs text-muted-foreground">{formatDate(p.txn_date)}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold">{formatCurrency(p.amount)}</p>
                    <Badge variant={p.status === "reversed" ? "destructive" : "secondary"} className="capitalize">
                      {p.status}
                    </Badge>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="hidden overflow-x-auto rounded-lg border sm:block">
            <table className="w-full min-w-[34rem] text-sm">
              <thead className="bg-muted/50 text-left">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Date</th>
                  <th className="px-4 py-2.5 font-medium">Receipt no.</th>
                  <th className="px-4 py-2.5 font-medium">Loan</th>
                  <th className="px-4 py-2.5 text-right font-medium">Installment</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {payments.map((p: any) => (
                  <tr key={p.id}>
                    <td className="px-4 py-2.5">{formatDate(p.txn_date)}</td>
                    <td className="px-4 py-2.5">{p.receipt_number}</td>
                    <td className="px-4 py-2.5">{p.loan_account_number}</td>
                    <td className="px-4 py-2.5 text-right font-medium">{formatCurrency(p.amount)}</td>
                    <td className="px-4 py-2.5">
                      <Badge variant={p.status === "reversed" ? "destructive" : "secondary"} className="capitalize">
                        {p.status}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              Page {page} of {pages} · {total} payments
            </p>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Previous
              </Button>
              <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
                Next
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
