import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Banknote, Receipt, ArrowRight, IdCard, Loader2, RefreshCw, PieChart } from "lucide-react";
import { toast } from "sonner";
import { createMember } from "@/lib/members.functions";
import { staffIdCardApi } from "@/lib/id-cards.functions";
import {
  collectMembershipFee,
  getMembershipFeeReceipt,
  type MembershipFeeReceiptPayload,
  type MembershipFeeRecord,
} from "@/lib/membership-fees.functions";
import { MemberForm, emptyMember, type MembershipFeeFormMeta } from "@/components/member-form";
import { PageHeader, PermissionGate } from "@/components/app-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  idCardGenerated: boolean;
  idCardError: string | null;
};

function NewMember() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { session } = useSession();
  const submit = useServerFn(createMember);
  const [busy, setBusy] = useState(false);
  const [collecting, setCollecting] = useState(false);
  const [retryingIdCard, setRetryingIdCard] = useState(false);
  const [registered, setRegistered] = useState<RegisteredMemberState | null>(null);
  const [feeMeta, setFeeMeta] = useState<MembershipFeeFormMeta>({
    paymentMode: "cash",
    collectionDate: new Date().toISOString().slice(0, 10),
    paymentReference: "",
    remarks: "",
  });
  const [receipt, setReceipt] = useState<MembershipFeeReceiptPayload | null>(null);
  const [receiptOpen, setReceiptOpen] = useState(false);

  async function handleConfirmPayment() {
    if (!registered || collecting) return;
    if ((feeMeta.paymentMode === "upi" || feeMeta.paymentMode === "bank") && !feeMeta.paymentReference.trim()) {
      toast.error("Please enter a transaction reference for UPI / Bank Transfer");
      return;
    }
    setCollecting(true);
    try {
      const res = await collectMembershipFee({
        member_id: registered.id,
        amount: 100,
        payment_mode: feeMeta.paymentMode,
        payment_reference: feeMeta.paymentReference.trim() || undefined,
        collection_date: feeMeta.collectionDate || undefined,
        remarks: feeMeta.remarks.trim() || undefined,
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
      toast.success(`₹100 membership fee recorded! Receipt ${res.fee.receipt_number} generated.`);
      const r = await getMembershipFeeReceipt(res.fee.id);
      setReceipt(r);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not record fee payment");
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
                  {registered.full_name} · Confirm ₹100 membership fee collection to post accounting &amp; generate receipt.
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
            {registered.idCardGenerated ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-900">
                <span className="flex items-center gap-2 font-medium">
                  <IdCard className="size-4 text-emerald-700" />
                  Membership ID Card &amp; QR Code generated automatically and available in Staff &amp; Member Portals.
                </span>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                <span>
                  Member saved, but automatic ID card generation failed:{" "}
                  <strong>{registered.idCardError || "Unknown error"}</strong>
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={retryingIdCard}
                  onClick={async () => {
                    setRetryingIdCard(true);
                    try {
                      await staffIdCardApi.generate(registered.id);
                      setRegistered((prev) =>
                        prev ? { ...prev, idCardGenerated: true, idCardError: null } : prev,
                      );
                      toast.success("Membership ID Card generated!");
                    } catch (err) {
                      toast.error(err instanceof Error ? err.message : "Retry failed");
                    } finally {
                      setRetryingIdCard(false);
                    }
                  }}
                >
                  {retryingIdCard ? (
                    <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="mr-1.5 size-3.5" />
                  )}
                  Retry ID Card
                </Button>
              </div>
            )}

            {registered.fee?.payment_status === "paid" ? (
              <>
                <div className="grid gap-3 rounded-md border bg-muted/30 p-4 text-sm sm:grid-cols-2">
                  <div>
                    <span className="text-muted-foreground">Membership Fee</span>
                    <p className="font-semibold text-base">₹100.00</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Payment Mode</span>
                    <p className="font-semibold uppercase">
                      {registered.fee.payment_mode === "bank" ? "Bank Transfer" : registered.fee.payment_mode}
                    </p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Payment Date</span>
                    <p className="font-medium">{formatDate(registered.fee.collection_date)}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Transaction Reference</span>
                    <p className="font-mono font-medium">{registered.fee.payment_reference || "—"}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Collected By</span>
                    <p className="font-medium">{session?.profile?.full_name || "Staff"}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Receipt Number</span>
                    <p className="font-mono font-semibold text-primary">{registered.fee.receipt_number}</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-success/30 bg-success/10 p-4">
                  <div className="flex items-center gap-2 text-sm font-medium text-success">
                    <CheckCircle2 className="size-4" />
                    ₹100 Membership Fee recorded &amp; posted to General Ledger.
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="outline" onClick={handleOpenReceipt}>
                      <Receipt className="mr-1.5 size-4" /> View / Print Receipt
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => navigate({ to: "/shares" })}
                    >
                      <PieChart className="mr-1.5 size-4" /> Shares
                    </Button>
                    <Button
                      type="button"
                      onClick={() => navigate({ to: "/members/$id", params: { id: registered.id } })}
                    >
                      Member Profile <ArrowRight className="ml-1.5 size-4" />
                    </Button>
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="grid gap-4 rounded-md border bg-muted/30 p-4 text-sm sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label className="text-xs">Membership Fee</Label>
                    <Input value="₹100.00" readOnly disabled className="font-semibold" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Payment Mode *</Label>
                    <select
                      className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                      value={feeMeta.paymentMode}
                      onChange={(e) =>
                        setFeeMeta((f) => ({ ...f, paymentMode: e.target.value as "cash" | "upi" | "bank" }))
                      }
                    >
                      <option value="cash">Cash</option>
                      <option value="upi">UPI</option>
                      <option value="bank">Bank Transfer</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Payment Date *</Label>
                    <Input
                      type="date"
                      value={feeMeta.collectionDate}
                      onChange={(e) => setFeeMeta((f) => ({ ...f, collectionDate: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">
                      {feeMeta.paymentMode === "cash" ? "Transaction Reference (optional)" : "Transaction Reference *"}
                    </Label>
                    <Input
                      placeholder={feeMeta.paymentMode === "cash" ? "Optional slip ref" : "UTR / UPI Transaction ID"}
                      value={feeMeta.paymentReference}
                      onChange={(e) => setFeeMeta((f) => ({ ...f, paymentReference: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <Label className="text-xs">Collection Details / Remarks</Label>
                    <Input
                      placeholder="Optional collection notes"
                      value={feeMeta.remarks}
                      onChange={(e) => setFeeMeta((f) => ({ ...f, remarks: e.target.value }))}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => navigate({ to: "/members/$id", params: { id: registered.id } })}
                    disabled={collecting}
                  >
                    Keep Pending &amp; View Profile
                  </Button>
                  <Button type="button" onClick={handleConfirmPayment} disabled={collecting}>
                    <Banknote className="mr-1.5 size-4" />
                    {collecting ? "Recording Payment..." : "Confirm Payment Received (₹100)"}
                  </Button>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      ) : (
        <MemberForm
          initial={emptyMember}
          submitLabel="Register member"
          busy={busy}
          onSubmit={async (values, meta) => {
            setBusy(true);
            try {
              const res = await submit({ data: values });
              await queryClient.invalidateQueries({ queryKey: ["members"] });
              if (meta) setFeeMeta(meta);
              const cardGenerated = Boolean((res as { id_card_generated?: boolean }).id_card_generated);
              const cardError = (res as { id_card_error?: string | null }).id_card_error ?? null;
              if (cardGenerated) {
                toast.success(`Member ${res.member_number} registered & Membership ID Card generated!`);
              } else {
                toast.warning(`Member ${res.member_number} registered, but ID Card generation needs retry.`);
              }
              setRegistered({
                id: res.id,
                member_number: res.member_number,
                full_name: values.full_name,
                idempotencyKey: `mf_${res.id}_${Date.now()}`,
                idCardGenerated: cardGenerated,
                idCardError: cardError,
                fee: {
                  id: "",
                  society_id: "",
                  member_id: res.id,
                  fee_amount: 100,
                  payment_mode: meta?.paymentMode || "cash",
                  payment_status: "pending",
                  receipt_number: null,
                  payment_reference: meta?.paymentReference || null,
                  collected_by: null,
                  collected_at: null,
                  collection_date: meta?.collectionDate || null,
                  journal_entry_id: null,
                  reversal_journal_id: null,
                  reversed_at: null,
                  reversal_reason: null,
                  cancelled_at: null,
                  cancellation_reason: null,
                  remarks: meta?.remarks || null,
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
