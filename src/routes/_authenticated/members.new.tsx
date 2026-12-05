import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Banknote, Receipt, ArrowRight } from "lucide-react";
import { toast } from "sonner";
import { createMember } from "@/lib/members.functions";
import {
  collectMembershipFee,
  getMembershipFeeReceipt,
  type MembershipFeeReceiptPayload,
  type MembershipFeeRecord,
} from "@/lib/membership-fees.functions";
import { MemberForm, emptyMember } from "@/components/member-form";
import { PageHeader, PermissionGate } from "@/components/app-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MembershipFeeReceiptDialog } from "@/components/membership-fee-receipt-dialog";
import { useSession } from "@/hooks/use-session";
import { formatDate } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/members/new")({
  head: () => ({
    meta: [
      { title: "Register Member | Co-operative Society Management System" },
      { name: "description", content: "Register a new member with KYC details and nominees." },
      { property: "og:title", content: "Register Member" },
      { property: "og:description", content: "Register a new member with KYC details and nominees." },
    ],
  }),
  component: () => (
    <PermissionGate module="members" action="create">
      <NewMember />
    </PermissionGate>
  ),
});

type RegisteredMemberState = {
  id: string;
  member_number: string;
  full_name: string;
  idempotencyKey: string;
  fee: MembershipFeeRecord | null;
};

function NewMember() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { session } = useSession();
  const submit = useServerFn(createMember);
  const [busy, setBusy] = useState(false);
  const [collecting, setCollecting] = useState(false);
  const [registered, setRegistered] = useState<RegisteredMemberState | null>(null);
  const [receipt, setReceipt] = useState<MembershipFeeReceiptPayload | null>(null);
  const [receiptOpen, setReceiptOpen] = useState(false);

  async function handleConfirmCash() {
    if (!registered || collecting) return;
    setCollecting(true);
    try {
      const res = await collectMembershipFee({
        member_id: registered.id,
        amount: 100,
        payment_mode: "cash",
        idempotency_key: registered.idempotencyKey,
      });
      setRegistered((prev) => (prev ? { ...prev, fee: res.fee } : prev));
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["members"] }),
        queryClient.invalidateQueries({ queryKey: ["membership-fees"] }),
        queryClient.invalidateQueries({ queryKey: ["journal"] }),
        queryClient.invalidateQueries({ queryKey: ["trial-balance"] }),
        queryClient.invalidateQueries({ queryKey: ["wallet"] }),
      ]);
      toast.success(`₹100 cash received! Receipt ${res.fee.receipt_number} generated.`);
      const r = await getMembershipFeeReceipt(res.fee.id);
      setReceipt(r);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not record cash collection");
    } finally {
      setCollecting(false);
    }
  }

  async function handleOpenReceipt() {
    if (!registered?.fee?.id) return;
    try {
      const r = receipt || (await getMembershipFeeReceipt(registered.fee.id));
      setReceipt(r);
      setReceiptOpen(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to load receipt");
    }
  }

  return (
    <>
      <PageHeader
        title="Register member"
        description="Member number is generated automatically from the society numbering series."
      />

      {registered ? (
        <Card className="mx-auto max-w-2xl">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-lg">
                  Member {registered.member_number} Registered
                </CardTitle>
                <CardDescription>
                  {registered.full_name} · Confirm physical ₹100 cash collection to post accounting &amp; generate receipt.
                </CardDescription>
              </div>
              {registered.fee?.payment_status === "paid" ? (
                <Badge className="bg-success text-success-foreground">Paid</Badge>
              ) : (
                <Badge variant="outline" className="border-warning/40 bg-warning/10 text-warning">
                  Pending Payment
                </Badge>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid gap-3 rounded-md border bg-muted/30 p-4 text-sm sm:grid-cols-2">
              <div className="flex justify-between sm:block">
                <span className="text-muted-foreground">Membership Fee</span>
                <p className="font-semibold text-base">₹100.00</p>
              </div>
              <div className="flex justify-between sm:block">
                <span className="text-muted-foreground">Payment Mode</span>
                <p className="font-semibold">CASH ONLY</p>
              </div>
              <div className="flex justify-between sm:block">
                <span className="text-muted-foreground">Collection Date</span>
                <p className="font-medium">
                  {formatDate(registered.fee?.collection_date || new Date())}
                </p>
              </div>
              <div className="flex justify-between sm:block">
                <span className="text-muted-foreground">Collected By</span>
                <p className="font-medium">{session?.profile?.full_name || "Staff"}</p>
              </div>
              {registered.fee?.receipt_number && (
                <div className="flex justify-between sm:col-span-2 sm:border-t sm:pt-2">
                  <span className="text-muted-foreground">Receipt Number</span>
                  <span className="font-mono font-semibold text-primary">
                    {registered.fee.receipt_number}
                  </span>
                </div>
              )}
            </div>

            {registered.fee?.payment_status === "paid" ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-success/30 bg-success/10 p-4">
                <div className="flex items-center gap-2 text-sm font-medium text-success">
                  <CheckCircle2 className="size-4" />
                  Cash ₹100 recorded &amp; posted to Cash Book / General Ledger.
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" onClick={handleOpenReceipt}>
                    <Receipt className="mr-1.5 size-4" /> View / Print Receipt
                  </Button>
                  <Button
                    type="button"
                    onClick={() => navigate({ to: "/members/$id", params: { id: registered.id } })}
                  >
                    Member Profile <ArrowRight className="ml-1.5 size-4" />
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => navigate({ to: "/members/$id", params: { id: registered.id } })}
                  disabled={collecting}
                >
                  Keep Pending &amp; View Profile
                </Button>
                <Button type="button" onClick={handleConfirmCash} disabled={collecting}>
                  <Banknote className="mr-1.5 size-4" />
                  {collecting ? "Recording Cash..." : "Confirm Cash Received (₹100)"}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
        <MemberForm
          initial={emptyMember}
          submitLabel="Register member"
          busy={busy}
          onSubmit={async (values) => {
            setBusy(true);
            try {
              const res = await submit({ data: values });
              await queryClient.invalidateQueries({ queryKey: ["members"] });
              toast.success(`Member ${res.member_number} registered (Membership fee pending)`);
              setRegistered({
                id: res.id,
                member_number: res.member_number,
                full_name: values.full_name,
                idempotencyKey: `mf_${res.id}_${Date.now()}`,
                fee: {
                  id: "",
                  society_id: "",
                  member_id: res.id,
                  fee_amount: 100,
                  payment_mode: "cash",
                  payment_status: "pending",
                  receipt_number: null,
                  collected_by: null,
                  collected_at: null,
                  collection_date: null,
                  journal_entry_id: null,
                  reversal_journal_id: null,
                  reversed_at: null,
                  reversal_reason: null,
                  cancelled_at: null,
                  cancellation_reason: null,
                  remarks: null,
                  created_at: new Date().toISOString(),
                },
              });
            } catch (err) {
              toast.error(err instanceof Error ? err.message : "Could not register member");
            } finally {
              setBusy(false);
            }
          }}
        />
      )}

      <MembershipFeeReceiptDialog
        open={receiptOpen}
        onOpenChange={setReceiptOpen}
        receipt={receipt}
      />
    </>
  );
}
