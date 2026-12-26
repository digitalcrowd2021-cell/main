import { dismissReadPush } from "@/lib/push-notifications";
import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeftRight,
  Bell,
  BookmarkPlus,
  CheckCircle2,
  History,
  KeyRound,
  QrCode,
  Receipt,
  Search,
  Send,
  ShieldAlert,
  Smartphone,
  Trash2,
  UserCheck,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import {
  memberTransferApi,
  type MemberTransferItem,
  type RecipientLookup,
  type TransferPreview,
  type TransferReceiptPayload,
} from "@/lib/fund-transfers.functions";
import { useMemberSavings } from "@/hooks/use-member-portal";
import { MpinDialog, type MpinDialogMode } from "@/components/member/mpin-dialog";
import { TransferReceiptDialog } from "@/components/member/transfer-receipt-dialog";
import { MyQrCodePanel, ScanAndPayPanel, type ResolvedQrReceiver } from "@/components/member/qr-transfer-panels";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatCurrency, formatDateTime } from "@/lib/format";

export const Route = createFileRoute("/member/_portal/fund-transfer")({
  validateSearch: (search: Record<string, unknown>) => ({
    tab: typeof search["tab"] === "string" ? search["tab"] : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Scan & Pay / Fund Transfer | Member Portal" },
      { name: "description", content: "Scan & Pay via QR or transfer funds securely between eligible Unity Credit member accounts using your 6-digit MPIN." },
    ],
  }),
  component: MemberFundTransferPage,
});

function MemberFundTransferPage() {
  const queryClient = useQueryClient();
  const routeSearch = Route.useSearch();
  const savings = useMemberSavings();
  const mpinStatusQuery = useQuery({ queryKey: ["member-mpin-status"], queryFn: memberTransferApi.mpinStatus });
  const beneficiariesQuery = useQuery({ queryKey: ["member-beneficiaries"], queryFn: memberTransferApi.listBeneficiaries });
  const historyQuery = useQuery({ queryKey: ["member-transfer-history"], queryFn: () => memberTransferApi.history(1, 25) });
  const notifQuery = useQuery({ queryKey: ["member-notifications"], queryFn: memberTransferApi.notifications });
  const consentQuery = useQuery({ queryKey: ["member-transfer-consent"], queryFn: memberTransferApi.getConsent });

  const [tab, setTab] = useState(routeSearch.tab === "transfer" ? "transfer" : "scan-pay");

  useEffect(() => {
    if (routeSearch.tab === "scan-pay") {
      setTab("scan-pay");
    }
  }, [routeSearch.tab]);
  const [searchType, setSearchType] = useState<"mobile" | "account">("mobile");
  const [transferSource, setTransferSource] = useState<"mobile" | "account" | "qr">("mobile");
  const [scan, setScan] = useState<ResolvedQrReceiver | null>(null);
  const source = scan
    ? {
        transfer_source: "qr" as const,
        qr_token_id: scan.qr_token_id,
        qr_payload: scan.qr_payload,
        from_gallery: scan.from_gallery,
      }
    : { transfer_source: transferSource };
  const [searchValue, setSearchValue] = useState("");
  const [recipient, setRecipient] = useState<RecipientLookup | null>(null);
  const [recipientConfirmed, setRecipientConfirmed] = useState(false);

  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [preview, setPreview] = useState<TransferPreview | null>(null);
  const [mpinInput, setMpinInput] = useState("");
  const [idemKey, setIdemKey] = useState(() => `ft_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);

  const [busy, setBusy] = useState(false);
  const [transferResult, setTransferResult] = useState<{
    ok: boolean;
    transfer?: MemberTransferItem;
    error?: string;
  } | null>(null);

  const [mpinDialogOpen, setMpinDialogOpen] = useState(false);
  const [mpinMode, setMpinMode] = useState<MpinDialogMode>("setup");

  const [receipt, setReceipt] = useState<TransferReceiptPayload | null>(null);
  const [receiptOpen, setReceiptOpen] = useState(false);

  const [disputeTarget, setDisputeTarget] = useState<MemberTransferItem | null>(null);
  const [disputeReason, setDisputeReason] = useState("");

  const activeSavings = (savings.data?.accounts ?? []).find((a: any) => a.status === "active");
  const mpinStatus = mpinStatusQuery.data;
  const availableBalance = Number(activeSavings?.balance ?? mpinStatus?.account_balance ?? 0);
  const minLockEnabled = mpinStatus?.min_balance_lock_enabled ?? true;
  const minLockAmount = minLockEnabled ? Number(mpinStatus?.min_balance_lock_amount ?? 500) : 0;
  const availableTransferableBalance = Math.max(0, Number((availableBalance - minLockAmount).toFixed(2)));
  const enteredAmount = Number(amount || 0);
  const estimatedFee =
    enteredAmount > 0 && Number(mpinStatus?.charge_value || 0) > 0
      ? mpinStatus?.charge_type === "percent"
        ? Number(((enteredAmount * Number(mpinStatus.charge_value)) / 100).toFixed(2))
        : Number(mpinStatus?.charge_value || 0)
      : 0;
  const estimatedTotalDebit = Number((enteredAmount + estimatedFee).toFixed(2));
  const estimatedRemainingBalance = Number((availableBalance - estimatedTotalDebit).toFixed(2));
  const exceedsTransferableLimit = enteredAmount > 0 && estimatedTotalDebit > availableTransferableBalance;
  const beneficiaries = beneficiariesQuery.data ?? [];
  const historyRows = historyQuery.data?.rows ?? [];
  const notifications = notifQuery.data?.items ?? [];
  const unreadCount = notifQuery.data?.unreadCount ?? 0;
  const hasConsent = Boolean(consentQuery.data?.accepted);

  async function handleAcceptConsent() {
    setBusy(true);
    try {
      await memberTransferApi.acceptConsent();
      await queryClient.invalidateQueries({ queryKey: ["member-transfer-consent"] });
      toast.success("Transfer Terms & Privacy Notice accepted.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not record consent");
    } finally {
      setBusy(false);
    }
  }

  async function refreshAll() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["member-savings"] }),
      queryClient.invalidateQueries({ queryKey: ["member-mpin-status"] }),
      queryClient.invalidateQueries({ queryKey: ["member-beneficiaries"] }),
      queryClient.invalidateQueries({ queryKey: ["member-transfer-history"] }),
      queryClient.invalidateQueries({ queryKey: ["member-notifications"] }),
    ]);
  }

  async function handleSearchRecipient(e: React.FormEvent) {
    e.preventDefault();
    if (!searchValue.trim() || busy) return;
    setBusy(true);
    setPreview(null);
    setRecipientConfirmed(false);
    setTransferSource(searchType);
    setScan(null);
    setMpinInput("");
    setTransferResult(null);
    try {
      const found = await memberTransferApi.findRecipient(searchType, searchValue.trim());
      setRecipient(found);
      toast.success(`Verified: ${found.member_name}`);
    } catch (err) {
      setRecipient(null);
      toast.error(err instanceof Error ? err.message : "Recipient not found");
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveBeneficiary() {
    if (!recipient || busy) return;
    setBusy(true);
    try {
      await memberTransferApi.addBeneficiary({
        beneficiary_member_id: recipient.member_id,
        beneficiary_account_id: recipient.account_id,
        nickname: recipient.member_name,
      });
      await queryClient.invalidateQueries({ queryKey: ["member-beneficiaries"] });
      toast.success("Beneficiary saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save beneficiary");
    } finally {
      setBusy(false);
    }
  }

  async function handlePreview(e: React.FormEvent) {
    e.preventDefault();
    if (!recipient || !recipientConfirmed || busy) return;
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      toast.error("Enter a valid transfer amount");
      return;
    }
    setBusy(true);
    try {
      const p = await memberTransferApi.previewTransfer({
        ...source,
        receiver_member_id: recipient.member_id,
        receiver_account_id: recipient.account_id,
        amount: amt,
      });
      setPreview(p);
      setIdemKey(`ft_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Cannot preview transfer");
    } finally {
      setBusy(false);
    }
  }

  async function handleExecute(e: React.FormEvent) {
    e.preventDefault();
    if (!preview || busy) return;
    if (!hasConsent) {
      toast.error("Please accept the Fund Transfer Terms & Privacy Notice before transferring funds.");
      return;
    }
    if (preview.require_mpin && !/^\d{6}$/.test(mpinInput)) {
      toast.error("Enter your 6-digit MPIN");
      return;
    }

    setBusy(true);
    try {
      let authToken: string | undefined;
      if (preview.require_mpin) {
        const v = await memberTransferApi.verifyMpin({
          mpin: mpinInput,
          receiver_member_id: preview.receiver_member_id,
          receiver_account_id: preview.receiver_account_id,
          amount: preview.amount,
        });
        authToken = v.authorization_token;
      }

      const res = await memberTransferApi.executeTransfer({
        receiver_member_id: preview.receiver_member_id,
        receiver_account_id: preview.receiver_account_id,
        amount: preview.amount,
        authorization_token: authToken,
        idempotency_key: idemKey,
        description: description.trim() || undefined,
        ...source,
      });

      setTransferResult({ ok: true, transfer: res.transfer });
      setMpinInput("");
      setPreview(null);
      setAmount("");
      setDescription("");
      setScan(null);
      setRecipient(null);
      setRecipientConfirmed(false);
      setTransferSource(searchType);
      await refreshAll();
      toast.success(`Transfer ${res.transfer.reference_number} successful!`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Transfer failed";
      setTransferResult({ ok: false, error: msg });
      setMpinInput("");
      await queryClient.invalidateQueries({ queryKey: ["member-mpin-status"] });
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  }

  async function handleOpenReceipt(transferId: string) {
    try {
      const r = await memberTransferApi.receipt(transferId);
      setReceipt(r);
      setReceiptOpen(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not load receipt");
    }
  }

  async function handleRaiseDispute() {
    if (!disputeTarget || disputeReason.trim().length < 5) {
      toast.error("Please describe the issue (min 5 characters)");
      return;
    }
    setBusy(true);
    try {
      await memberTransferApi.raiseDispute(disputeTarget.id, disputeReason.trim());
      setDisputeTarget(null);
      setDisputeReason("");
      await refreshAll();
      toast.success("Dispute submitted for review");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not submit dispute");
    } finally {
      setBusy(false);
    }
  }

  const currentStep = transferResult ? 3 : preview ? 2 : 1;

  return (
    <div className="space-y-4">
      {/* Account Summary Card */}
      <div className="rounded-xl bg-gradient-to-br from-[#1D4ED8] to-[#4338CA] p-4 text-white flex flex-col gap-3 shadow-[0_12px_30px_-10px_rgba(29,78,216,0.45)]">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/15 text-white">
              <ArrowLeftRight className="size-5" />
            </div>
            <div className="flex flex-col">
              <span className="text-xs text-white/80">From Regular Savings</span>
              <span className="font-mono text-xs font-medium text-white tabular-nums">
                {activeSavings?.account_number ? `•••• ${String(activeSavings.account_number).slice(-4)}` : "No active account"}
              </span>
            </div>
          </div>
          <div className="flex flex-col items-end">
            <span className="text-xs text-white/80">Available</span>
            <span className="text-2xl font-bold leading-tight text-white tabular-nums">
              {formatCurrency(availableTransferableBalance)}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/20 pt-2.5 text-xs">
          <span className="text-white/85 tabular-nums">
            Balance: {formatCurrency(availableBalance)}
            {minLockEnabled ? ` · Locked: ${formatCurrency(minLockAmount)}` : ""}
          </span>
          <div className="flex items-center gap-2">
            {mpinStatus?.is_set ? (
              <>
                <button
                  type="button"
                  onClick={() => { setMpinMode("change"); setMpinDialogOpen(true); }}
                  className="rounded-full bg-[#FACC15] px-3 py-1 text-xs font-semibold text-[#1E1B4B] hover:opacity-90"
                >
                  Change MPIN
                </button>
                <button
                  type="button"
                  onClick={() => { setMpinMode("reset"); setMpinDialogOpen(true); }}
                  className="text-white/90 underline hover:text-white"
                >
                  Forgot MPIN?
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => { setMpinMode("setup"); setMpinDialogOpen(true); }}
                className="shrink-0 rounded-full bg-[#FACC15] px-3 py-1 text-xs font-semibold text-[#1E1B4B] hover:opacity-90"
              >
                Set 6-Digit MPIN
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Compact Inline Consent Strip */}
      {!consentQuery.isLoading && !hasConsent && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-lg border border-[#FDE047] bg-[#FEF9C3] p-3 text-[#713F12]"
        >
          <div className="flex min-w-0 flex-1 items-start gap-2">
            <ShieldAlert className="mt-0.5 size-5 shrink-0" />
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-semibold">
                Fund Transfer Terms (v{consentQuery.data?.version || "1.0"})
              </span>
              <span className="text-xs">
                Accept member transfer limits &amp; MPIN terms to pay.
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={handleAcceptConsent}
            disabled={busy}
            className="shrink-0 rounded-full bg-[#1D4ED8] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#1E40AF] disabled:opacity-50"
          >
            Accept
          </button>
        </div>
      )}

      <Tabs
        value={tab}
        onValueChange={(next) => {
          if (!busy) setTab(next);
        }}
        className="space-y-4"
      >

        <TabsContent value="scan-pay" className="space-y-4">
          <ScanAndPayPanel
            autoStartCamera={tab === "scan-pay"}
            onResolved={(r: ResolvedQrReceiver) => {
              setRecipient({
                member_id: r.member_id,
                account_id: r.account_id,
                member_name: r.full_name,
                masked_account_number: r.masked_account_number,
              });
              setRecipientConfirmed(false);
              setMpinInput("");
              setTransferResult(null);
              setTransferSource("qr");
              setScan(r);
              setAmount("");
              setDescription("");
              setSearchValue("");
              setPreview(null);
              setTab("transfer");
            }}
          />
        </TabsContent>

        <TabsContent value="my-qr" className="space-y-4">
          <MyQrCodePanel />
        </TabsContent>

        <TabsContent value="transfer" className="space-y-4">
          {transferResult && transferResult.ok && transferResult.transfer && (
            <div className="space-y-3">
              {/* Payment Success Hero Card */}
              <div className="flex flex-col items-center gap-3 rounded-xl bg-gradient-to-br from-[#1D4ED8] to-[#4338CA] p-6 text-center text-white shadow-[0_12px_30px_-10px_rgba(29,78,216,0.45)]">
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-white text-[#1D4ED8]">
                  <CheckCircle2 className="size-8" />
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-sm font-semibold text-white/90">Payment Successful</span>
                  <span className="text-3xl font-bold tracking-tight text-white tabular-nums">
                    {formatCurrency(transferResult.transfer.amount)}
                  </span>
                  <span className="text-xs text-white/80 tabular-nums">
                    {formatDateTime(transferResult.transfer.created_at)}
                  </span>
                </div>
                <div className="mt-1 flex w-full items-center justify-between gap-2 border-t border-white/20 pt-3 text-xs">
                  <span className="text-white/85">Updated Available Balance</span>
                  <span className="text-sm font-semibold text-white tabular-nums">
                    {formatCurrency(availableTransferableBalance)}
                  </span>
                </div>
              </div>

              {/* Recipient & Transaction Details */}
              <div className="flex flex-col gap-3 rounded-xl border border-[#C4C5D7] bg-white p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#DCE1FF] text-sm font-semibold text-[#001551]">
                      {(transferResult.transfer.receiver_name || "M")
                        .trim()
                        .split(/\s+/)
                        .slice(0, 2)
                        .map((p: string) => p[0]?.toUpperCase() || "")
                        .join("")}
                    </div>
                    <div className="flex flex-col">
                      <span className="text-xs text-[#434655]">Paid To</span>
                      <span className="text-sm font-semibold text-[#0B1C30]">
                        {transferResult.transfer.receiver_name || "Unity Member"}
                      </span>
                      <span className="font-mono text-xs text-[#434655] tabular-nums">
                        {transferResult.transfer.receiver_masked_account || "Unity Credit Member"}
                      </span>
                    </div>
                  </div>
                  <span className="inline-flex shrink-0 items-center rounded-full bg-[#EFEFFF] px-2.5 py-0.5 text-xs font-semibold text-[#1D4ED8]">
                    Verified
                  </span>
                </div>

                <div className="flex flex-col gap-2.5 border-t border-[#C4C5D7] pt-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#434655]">From Account</span>
                    <span className="font-mono text-[#0B1C30] tabular-nums">
                      Regular Savings {activeSavings?.account_number ? `•••• ${String(activeSavings.account_number).slice(-4)}` : ""}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#434655]">Payment Method</span>
                    <span className="font-semibold text-[#0B1C30]">
                      Unity Member Transfer
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#434655]">Transaction ID</span>
                    <span className="font-mono text-[#0B1C30] tabular-nums">
                      {transferResult.transfer.reference_number}
                    </span>
                  </div>
                  {transferResult.transfer.description && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#434655]">Note</span>
                      <span className="text-[#0B1C30]">{transferResult.transfer.description}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col gap-2">
                <Button
                  type="button"
                  onClick={() => handleOpenReceipt(transferResult.transfer!.id)}
                  className="w-full rounded-full bg-[#1D4ED8] text-white hover:bg-[#1E40AF]"
                >
                  <Receipt className="mr-1.5 size-4" /> View &amp; Share Receipt
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setTransferResult(null);
                    setTab("scan-pay");
                  }}
                  className="w-full rounded-full border-[#C4C5D7] bg-white text-[#0B1C30] hover:bg-[#EFF4FF]"
                >
                  Pay Another Member
                </Button>
              </div>
            </div>
          )}

          {transferResult && !transferResult.ok && (
            <Card className="border-destructive/40 bg-destructive/5">
              <CardContent className="flex items-center gap-3 p-4">
                <AlertCircle className="size-6 text-destructive" />
                <div>
                  <p className="font-semibold">Transfer Failed</p>
                  <p className="text-sm text-muted-foreground">{transferResult.error}</p>
                </div>
              </CardContent>
            </Card>
          )}

          {!mpinStatus?.is_set && (
            <Card className="border-warning/40 bg-warning/5">
              <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
                <span>Please set up your 6-digit MPIN before initiating an internal fund transfer.</span>
                <Button size="sm" onClick={() => { setMpinMode("setup"); setMpinDialogOpen(true); }}>
                  Set Up MPIN Now
                </Button>
              </CardContent>
            </Card>
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            {/* Step 1: Recipient Search */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">1. Find &amp; Verify Recipient</CardTitle>
                <CardDescription>Search by registered mobile number or Unity Credit savings account number.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <form onSubmit={handleSearchRecipient} className="space-y-3">
                  <div className="grid grid-cols-2 gap-2 sm:flex">
                    <Button
                      type="button"
                      size="sm"
                      variant={searchType === "mobile" ? "default" : "outline"}
                      onClick={() => setSearchType("mobile")}
                    >
                      Mobile Number
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={searchType === "account" ? "default" : "outline"}
                      onClick={() => setSearchType("account")}
                    >
                      Account Number
                    </Button>
                  </div>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Input
                      className="min-w-0 flex-1"
                      placeholder={searchType === "mobile" ? "10-digit mobile number" : "e.g. SB-000001"}
                      value={searchValue}
                      onChange={(e) => setSearchValue(e.target.value)}
                    />
                    <Button type="submit" className="w-full sm:w-auto" disabled={busy}>
                      <Search className="mr-1.5 size-4" /> Verify
                    </Button>
                  </div>
                </form>

                {beneficiaries.length > 0 && (
                  <div className="space-y-1.5">
                    <Label className="text-xs text-muted-foreground">Or Select Saved Beneficiary</Label>
                    <div className="flex flex-wrap gap-2">
                      {beneficiaries.map((b) => (
                        <Button
                          key={b.id}
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={busy || !b.is_eligible}
                          onClick={() => {
                            setTransferSource("account");
                            setScan(null);
                            setMpinInput("");
                            setPreview(null);
                            setRecipient({
                              member_id: b.member_id,
                              member_name: b.member_name,
                              account_id: b.account_id,
                              masked_account_number: b.masked_account_number,
                            });
                            setRecipientConfirmed(false);
                          }}
                        >
                          {b.nickname || b.member_name} ({b.masked_account_number})
                        </Button>
                      ))}
                    </div>
                  </div>
                )}

                {recipient && (
                  <div className="space-y-3 rounded-md border bg-muted/40 p-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <UserCheck className="size-4 text-success" />
                        <div>
                          <p className="font-semibold">{recipient.member_name}</p>
                          <p className="font-mono text-xs text-muted-foreground">
                            Account: {recipient.masked_account_number}
                          </p>
                        </div>
                      </div>
                      <Button type="button" size="sm" variant="ghost" onClick={handleSaveBeneficiary} disabled={busy}>
                        <BookmarkPlus className="mr-1 size-4" /> Save
                      </Button>
                    </div>
                    {scan && scan.accounts.length > 1 && (
                      <label className="block space-y-1">
                        <span>Recipient savings account</span>
                        <select
                          className="h-10 w-full rounded-md border bg-background px-2"
                          disabled={busy}
                          value={recipient.account_id}
                          onChange={(event) => {
                            const account = scan.accounts.find((a) => a.account_id === event.target.value);
                            if (!account) return;
                            setRecipient({ ...recipient, ...account });
                            setRecipientConfirmed(false);
                            setPreview(null);
                            setMpinInput("");
                          }}
                        >
                          {scan.accounts.map((a) => (
                            <option key={a.account_id} value={a.account_id}>
                              {a.masked_account_number}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    <label className="flex items-center gap-2 text-xs font-medium">
                      <input
                        type="checkbox"
                        checked={recipientConfirmed}
                        disabled={busy}
                        onChange={(e) => {
                          setMpinInput("");
                          setRecipientConfirmed(e.target.checked);
                          setPreview(null);
                        }}
                      />
                      I confirm this is the correct recipient name and masked account number.
                    </label>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Step 2: Amount & MPIN Confirmation */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">2. Transfer Amount &amp; MPIN Confirmation</CardTitle>
                <CardDescription>Review charges and authorize with your 6-digit MPIN.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {minLockEnabled && (
                  <div className="rounded-md border border-primary/20 bg-primary/5 px-3 py-2 text-xs text-foreground">
                    You must maintain a minimum balance of {formatCurrency(minLockAmount)} in your account. Only the balance exceeding {formatCurrency(minLockAmount)} is available for transfer.
                  </div>
                )}
                {!preview ? (
                  <form onSubmit={handlePreview} className="space-y-3">
                    <div className="space-y-1">
                      <Label>Amount (₹)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        min="1"
                        placeholder="0.00"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        disabled={!recipientConfirmed}
                        required
                      />
                    </div>
                    {enteredAmount > 0 && (
                      <div className="space-y-1 rounded-md border bg-muted/30 p-2.5 text-xs">
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Transfer Amount</span>
                          <span className="tabular font-medium">{formatCurrency(enteredAmount)}</span>
                        </div>
                        {estimatedFee > 0 && (
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Estimated Fee</span>
                            <span className="tabular font-medium">{formatCurrency(estimatedFee)}</span>
                          </div>
                        )}
                        <div className="flex justify-between font-medium">
                          <span className="text-muted-foreground">Remaining Balance After Transfer</span>
                          <span className={exceedsTransferableLimit ? "tabular text-destructive" : "tabular text-success"}>
                            {formatCurrency(estimatedRemainingBalance)}
                          </span>
                        </div>
                        {exceedsTransferableLimit && (
                          <p className="text-destructive pt-1">
                            Exceeds available transferable balance ({formatCurrency(availableTransferableBalance)}).
                          </p>
                        )}
                      </div>
                    )}
                    <div className="space-y-1">
                      <Label>Description / Remarks (optional)</Label>
                      <Input
                        placeholder="e.g. Family support"
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        disabled={!recipientConfirmed}
                      />
                    </div>
                    <Button type="submit" className="w-full" disabled={!recipientConfirmed || busy || exceedsTransferableLimit}>
                      Review Transfer Summary
                    </Button>
                  </form>
                ) : (
                  <form onSubmit={handleExecute} className="space-y-4">
                    <div className="space-y-1.5 rounded-md border bg-muted/40 p-3 text-sm">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Recipient</span>
                        <span className="font-semibold">
                          {preview.receiver_name} ({preview.receiver_masked_account})
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Transfer Amount</span>
                        <span className="tabular font-medium">{formatCurrency(preview.amount)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Transfer Charges</span>
                        <span className="tabular font-medium">{formatCurrency(preview.fee_amount)}</span>
                      </div>
                      <div className="flex justify-between border-t pt-1.5 font-semibold">
                        <span>Total Debit</span>
                        <span className="tabular">{formatCurrency(preview.total_debit)}</span>
                      </div>
                      <div className="flex justify-between text-xs text-muted-foreground">
                        <span>Remaining Balance After Transfer</span>
                        <span className="tabular font-medium">{formatCurrency(preview.remaining_balance)}</span>
                      </div>
                    </div>

                    {preview.require_mpin && (
                      <div className="space-y-1">
                        <Label>Enter 6-Digit MPIN</Label>
                        <Input
                          type="password"
                          inputMode="numeric"
                          maxLength={6}
                          pattern="\d{6}"
                          placeholder="••••••"
                          value={mpinInput}
                          onChange={(e) => setMpinInput(e.target.value.replace(/\D/g, ""))}
                          required
                        />
                      </div>
                    )}

                    <div className="flex flex-col-reverse gap-2 sm:flex-row">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setMpinInput("");
                          setPreview(null);
                        }}
                        disabled={busy}
                      >
                        Back
                      </Button>
                      <Button type="submit" className="w-full sm:flex-1" disabled={busy}>
                        <Send className="mr-1.5 size-4" />
                        {busy ? "Processing..." : `Confirm & Send ${formatCurrency(preview.amount)}`}
                      </Button>
                    </div>
                  </form>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="beneficiaries">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Saved Beneficiaries</CardTitle>
            </CardHeader>
            <CardContent>
              {beneficiaries.length === 0 ? (
                <p className="text-sm text-muted-foreground">No saved beneficiaries yet.</p>
              ) : (
                <div className="space-y-2">
                  {beneficiaries.map((b) => (
                    <div key={b.id} className="flex flex-col gap-3 rounded-md border p-3 text-sm sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <p className="font-medium truncate">{b.member_name}</p>
                        <p className="font-mono text-xs text-muted-foreground">{b.masked_account_number}</p>
                      </div>
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setTransferSource("account");
                            setScan(null);
                            setMpinInput("");
                            setPreview(null);
                            setRecipient({
                              member_id: b.member_id,
                              member_name: b.member_name,
                              account_id: b.account_id,
                              masked_account_number: b.masked_account_number,
                            });
                            setRecipientConfirmed(true);
                            setTab("transfer");
                          }}
                        >
                          Send Money
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-destructive"
                          onClick={async () => {
                            await memberTransferApi.deleteBeneficiary(b.id);
                            await queryClient.invalidateQueries({ queryKey: ["member-beneficiaries"] });
                            toast.success("Beneficiary removed");
                          }}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="history">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Transfer History</CardTitle>
            </CardHeader>
            <CardContent>
              {historyRows.length === 0 ? (
                <p className="text-sm text-muted-foreground">No transfers recorded yet.</p>
              ) : (
                <div className="space-y-2">
                  {historyRows.map((t) => (
                    <div key={t.id} className="flex flex-col gap-3 rounded-md border p-3 text-sm sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="secondary" className="text-[10px]">Fund Transfer</Badge>
                          <Badge variant="outline" className="text-[10px] capitalize">
                            {t.direction === "debit" ? "Debit" : "Credit"}
                          </Badge>
                        </div>
                        <p className="mt-1 font-medium break-words">
                          {t.direction === "debit"
                            ? `Transfer to ${t.receiver_name} (${t.receiver_masked_account})`
                            : `Received from ${t.sender_name} (${t.sender_masked_account})`}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {t.reference_number} · {formatDateTime(t.created_at)}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                        <span className={`tabular font-semibold ${t.direction === "debit" ? "text-destructive" : "text-success"}`}>
                          {t.direction === "debit" ? "-" : "+"}
                          {formatCurrency(t.direction === "debit" ? t.total_debit : t.amount)}
                        </span>
                        <Badge variant="outline">{t.status === "SUCCESS" ? "Successful" : t.status}</Badge>
                        <Button size="sm" variant="outline" onClick={() => handleOpenReceipt(t.id)}>
                          <Receipt className="size-3.5" />
                        </Button>
                        {t.status === "SUCCESS" && (
                          <Button size="sm" variant="ghost" onClick={() => setDisputeTarget(t)}>
                            Dispute
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="notifications">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Bell className="size-4" /> Transfer Notifications
              </CardTitle>
            </CardHeader>
            <CardContent>
              {notifications.length === 0 ? (
                <p className="text-sm text-muted-foreground">No notifications yet.</p>
              ) : (
                <div className="space-y-2">
                  {notifications.map((n) => (
                    <div
                      key={n.id}
                      className={`flex flex-col gap-2 rounded-md border p-3 text-sm sm:flex-row sm:items-start sm:justify-between sm:gap-3 ${
                        !n.is_read ? "bg-primary/5 border-primary/30" : ""
                      }`}
                    >
                      <div>
                        <p className="font-semibold">{n.title}</p>
                        <p className="text-xs text-muted-foreground">{n.message}</p>
                        <p className="mt-1 text-[11px] text-muted-foreground">{formatDateTime(n.created_at)}</p>
                      </div>
                      {!n.is_read && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={async () => {
                            await memberTransferApi.markNotificationRead(n.id);
                            void dismissReadPush(n.id);
                            await queryClient.invalidateQueries({ queryKey: ["member-notifications-center"] });
                            await queryClient.invalidateQueries({ queryKey: ["member-notifications"] });
                          }}
                        >
                          Mark read
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Payment Mode Options (3x2 Grid with Large Icons & Labels) */}
        <TabsList className="grid h-auto w-full grid-cols-3 gap-2 bg-transparent p-0 pt-1">
          <TabsTrigger
            value="scan-pay"
            className="group flex h-auto flex-col items-center justify-center gap-2 rounded-xl border border-[#C4C5D7] bg-white px-2 py-3 text-center text-[#0B1C30] transition-colors hover:bg-[#EFF4FF] data-[state=active]:border-[#1D4ED8] data-[state=active]:bg-[#1D4ED8] data-[state=active]:text-white"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EFEFFF] text-[#1D4ED8] group-data-[state=active]:bg-white/15 group-data-[state=active]:text-white">
              <QrCode className="size-6" />
            </span>
            <span className="text-xs font-semibold leading-tight">Scan &amp; Pay</span>
          </TabsTrigger>

          <TabsTrigger
            value="transfer"
            onClick={() => setSearchType("mobile")}
            className="group flex h-auto flex-col items-center justify-center gap-2 rounded-xl border border-[#C4C5D7] bg-white px-2 py-3 text-center text-[#0B1C30] transition-colors hover:bg-[#EFF4FF] data-[state=active]:border-[#1D4ED8] data-[state=active]:bg-[#1D4ED8] data-[state=active]:text-white"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EFEFFF] text-[#1D4ED8] group-data-[state=active]:bg-white/15 group-data-[state=active]:text-white">
              <Smartphone className="size-6" />
            </span>
            <span className="text-xs font-semibold leading-tight">Mobile Transfer</span>
          </TabsTrigger>

          <TabsTrigger
            value="my-qr"
            className="group flex h-auto flex-col items-center justify-center gap-2 rounded-xl border border-[#C4C5D7] bg-white px-2 py-3 text-center text-[#0B1C30] transition-colors hover:bg-[#EFF4FF] data-[state=active]:border-[#1D4ED8] data-[state=active]:bg-[#1D4ED8] data-[state=active]:text-white"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EFEFFF] text-[#1D4ED8] group-data-[state=active]:bg-white/15 group-data-[state=active]:text-white">
              <QrCode className="size-6" />
            </span>
            <span className="text-xs font-semibold leading-tight">My QR</span>
          </TabsTrigger>

          <TabsTrigger
            value="beneficiaries"
            className="group flex h-auto flex-col items-center justify-center gap-2 rounded-xl border border-[#C4C5D7] bg-white px-2 py-3 text-center text-[#0B1C30] tabular-nums transition-colors hover:bg-[#EFF4FF] data-[state=active]:border-[#1D4ED8] data-[state=active]:bg-[#1D4ED8] data-[state=active]:text-white"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EFEFFF] text-[#1D4ED8] group-data-[state=active]:bg-white/15 group-data-[state=active]:text-white">
              <Users className="size-6" />
            </span>
            <span className="text-xs font-semibold leading-tight">Payees ({beneficiaries.length})</span>
          </TabsTrigger>

          <TabsTrigger
            value="history"
            className="group flex h-auto flex-col items-center justify-center gap-2 rounded-xl border border-[#C4C5D7] bg-white px-2 py-3 text-center text-[#0B1C30] tabular-nums transition-colors hover:bg-[#EFF4FF] data-[state=active]:border-[#1D4ED8] data-[state=active]:bg-[#1D4ED8] data-[state=active]:text-white"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EFEFFF] text-[#1D4ED8] group-data-[state=active]:bg-white/15 group-data-[state=active]:text-white">
              <History className="size-6" />
            </span>
            <span className="text-xs font-semibold leading-tight">History ({historyRows.length})</span>
          </TabsTrigger>

          <TabsTrigger
            value="notifications"
            className="group flex h-auto flex-col items-center justify-center gap-2 rounded-xl border border-[#C4C5D7] bg-white px-2 py-3 text-center text-[#0B1C30] tabular-nums transition-colors hover:bg-[#EFF4FF] data-[state=active]:border-[#1D4ED8] data-[state=active]:bg-[#1D4ED8] data-[state=active]:text-white"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EFEFFF] text-[#1D4ED8] group-data-[state=active]:bg-white/15 group-data-[state=active]:text-white">
              <Bell className="size-6" />
            </span>
            <span className="text-xs font-semibold leading-tight">Alerts ({unreadCount})</span>
          </TabsTrigger>
        </TabsList>
      </Tabs>

      <MpinDialog
        open={mpinDialogOpen}
        onOpenChange={setMpinDialogOpen}
        mode={mpinMode}
        onSuccess={() => queryClient.invalidateQueries({ queryKey: ["member-mpin-status"] })}
      />

      <TransferReceiptDialog open={receiptOpen} onOpenChange={setReceiptOpen} receipt={receipt} />

      <Dialog open={!!disputeTarget} onOpenChange={(o) => !o && setDisputeTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Report Issue — {disputeTarget?.reference_number}</DialogTitle>
          </DialogHeader>
          <div className="space-y-2 text-sm">
            <Label>Describe the issue *</Label>
            <Input
              placeholder="Explain why you are disputing this transfer..."
              value={disputeReason}
              onChange={(e) => setDisputeReason(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDisputeTarget(null)}>Cancel</Button>
            <Button variant="destructive" onClick={handleRaiseDispute} disabled={busy}>Submit Dispute</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
