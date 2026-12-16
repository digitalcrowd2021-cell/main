import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  Banknote,
  CheckCircle2,
  FileUp,
  Landmark,
  Loader2,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import { AmountInWords } from "@/components/ui/amount-in-words";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatCurrency, formatDate } from "@/lib/format";
import {
  walletTransfersApi,
  type CashOrBankAccount,
} from "@/lib/wallet.functions";

function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function WalletTransferDialog({
  open,
  onOpenChange,
  mode,
  cashAccount,
  bankAccounts,
  onSuccess,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: "wallet_to_bank" | "bank_to_wallet";
  cashAccount: CashOrBankAccount | null;
  bankAccounts: CashOrBankAccount[];
  onSuccess?: () => void;
}) {
  const queryClient = useQueryClient();
  const isW2B = mode === "wallet_to_bank";

  const activeBanks = useMemo(() => bankAccounts.filter((b) => b.is_active), [bankAccounts]);

  const [step, setStep] = useState<"form" | "confirm">("form");
  const [selectedBankId, setSelectedBankId] = useState<string>("");
  const [bankSearch, setBankSearch] = useState("");
  const [amountInput, setAmountInput] = useState("");
  const [txDate, setTxDate] = useState(todayIso());
  const [reference, setReference] = useState("");
  const [narration, setNarration] = useState("");
  const [docDataUrl, setDocDataUrl] = useState<string | undefined>(undefined);
  const [docName, setDocName] = useState<string | undefined>(undefined);
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setStep("form");
      setSelectedBankId(activeBanks[0]?.id ?? "");
      setBankSearch("");
      setAmountInput("");
      setTxDate(todayIso());
      setReference("");
      setNarration("");
      setDocDataUrl(undefined);
      setDocName(undefined);
      setIdempotencyKey(`wbt_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`);
    }
  }, [open, mode, activeBanks]);

  const filteredBanks = useMemo(() => {
    const q = bankSearch.trim().toLowerCase();
    if (!q) return activeBanks;
    return activeBanks.filter(
      (b) => b.name.toLowerCase().includes(q) || b.code.toLowerCase().includes(q),
    );
  }, [activeBanks, bankSearch]);

  const selectedBank = useMemo(
    () => activeBanks.find((b) => b.id === selectedBankId) ?? null,
    [activeBanks, selectedBankId],
  );

  const sourceAccount = isW2B ? cashAccount : selectedBank;
  const destAccount = isW2B ? selectedBank : cashAccount;

  const amountNum = Number(amountInput || 0);
  const validAmount = Number.isFinite(amountNum) && amountNum > 0;
  const sourceBal = Number(sourceAccount?.balance ?? 0);
  const destBal = Number(destAccount?.balance ?? 0);
  const sourceAfter = Math.round((sourceBal - amountNum) * 100) / 100;
  const destAfter = Math.round((destBal + amountNum) * 100) / 100;

  const validationError = useMemo(() => {
    if (!cashAccount || !cashAccount.is_active) return "Cash in Hand (1000) account is unavailable or inactive.";
    if (!selectedBank) return "Please select an active Bank account.";
    if (!validAmount) return "Enter a transfer amount greater than ₹0.";
    if (amountNum > sourceBal) {
      return `Insufficient balance in ${sourceAccount?.name}. Available: ${formatCurrency(sourceBal)}`;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(txDate)) return "Please select a valid transaction date.";
    return null;
  }, [cashAccount, selectedBank, validAmount, amountNum, sourceBal, sourceAccount?.name, txDate]);

  async function handleFileChange(file: File | undefined) {
    if (!file) return;
    if (!["application/pdf", "image/png", "image/jpeg", "image/jpg"].includes(file.type)) {
      toast.error("Only PDF, PNG, or JPEG supporting documents are allowed.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Supporting document must be 2 MB or smaller.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setDocDataUrl(reader.result);
        setDocName(file.name);
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleConfirmSubmit() {
    if (busy || validationError || !sourceAccount || !destAccount) return;
    setBusy(true);
    try {
      const res = await walletTransfersApi.create({
        transfer_type: mode,
        source_account_id: sourceAccount.id,
        destination_account_id: destAccount.id,
        amount: Math.round(amountNum * 100) / 100,
        transaction_date: txDate,
        ...(reference.trim() ? { bank_reference: reference.trim() } : {}),
        ...(narration.trim() ? { narration: narration.trim() } : {}),
        ...(docDataUrl ? { document_data_url: docDataUrl } : {}),
        ...(docDataUrl && docName ? { document_name: docName } : {}),
        idempotency_key: idempotencyKey,
      });

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["wallet-summary"] }),
        queryClient.invalidateQueries({ queryKey: ["wallet-transfers"] }),
        queryClient.invalidateQueries({ queryKey: ["journal"] }),
        queryClient.invalidateQueries({ queryKey: ["trial-balance"] }),
        queryClient.invalidateQueries({ queryKey: ["balance-sheet"] }),
      ]);

      toast.success(
        `${isW2B ? "Wallet to Bank" : "Bank to Wallet"} transfer posted! Contra Voucher ${res.transfer.contra_voucher_number}`,
      );
      onSuccess?.();
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not complete transfer");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!busy) onOpenChange(o); }}>
      <DialogContent className="max-h-[92vh] max-w-xl overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2.5">
            <span
              className={`grid size-9 place-items-center rounded-xl ${
                isW2B ? "bg-blue-100 text-blue-700" : "bg-emerald-100 text-emerald-700"
              }`}
            >
              {isW2B ? <Landmark className="size-5" /> : <Banknote className="size-5" />}
            </span>
            <div>
              <DialogTitle>
                {isW2B ? "Wallet to Bank Transfer" : "Bank to Wallet Transfer"}
              </DialogTitle>
              <DialogDescription>
                {isW2B
                  ? "Deposit Cash in Hand (Society Wallet) into a Society Bank Account."
                  : "Withdraw funds from a Society Bank Account into Cash in Hand (Society Wallet)."}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {step === "form" ? (
          <div className="space-y-4 py-1">
            {/* Balances Banner */}
            <div className="grid gap-3 rounded-xl border bg-muted/30 p-3 text-sm sm:grid-cols-2">
              <div>
                <p className="text-xs text-muted-foreground">
                  {isW2B ? "Source: Cash in Hand (1000)" : "Destination: Cash in Hand (1000)"}
                </p>
                <p className="font-bold text-emerald-700 tabular-nums">
                  {formatCurrency(cashAccount?.balance ?? 0)}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">
                  {isW2B ? "Selected Bank Balance" : "Source Bank Balance"}
                </p>
                <p className="font-bold text-blue-700 tabular-nums">
                  {selectedBank ? formatCurrency(selectedBank.balance) : "—"}
                </p>
              </div>
            </div>

            {/* Searchable Bank Account Selector */}
            <div className="space-y-1.5">
              <Label>
                {isW2B ? "Destination Bank Account *" : "Source Bank Account *"}
              </Label>
              {activeBanks.length > 1 && (
                <div className="relative">
                  <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
                  <Input
                    value={bankSearch}
                    onChange={(e) => setBankSearch(e.target.value)}
                    placeholder="Search bank account by name or code…"
                    className="pl-8"
                  />
                </div>
              )}
              <select
                value={selectedBankId}
                onChange={(e) => setSelectedBankId(e.target.value)}
                className="h-10 w-full rounded-md border bg-background px-3 text-sm"
              >
                {filteredBanks.length === 0 ? (
                  <option value="">No matching active bank accounts</option>
                ) : (
                  filteredBanks.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.code} · {b.name} ({formatCurrency(b.balance)})
                    </option>
                  ))
                )}
              </select>
            </div>

            {/* Amount + Words */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="wbt-amount">Transfer Amount (₹) *</Label>
                <span className="text-xs text-muted-foreground tabular-nums">
                  Max: {formatCurrency(sourceBal)}
                </span>
              </div>
              <Input
                id="wbt-amount"
                type="number"
                min="0.01"
                step="0.01"
                max={sourceBal}
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="Enter amount (e.g. 50000)"
                className="font-semibold tabular-nums"
              />
              {validAmount && <AmountInWords value={amountNum} />}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="wbt-date">Transaction Date *</Label>
                <Input
                  id="wbt-date"
                  type="date"
                  value={txDate}
                  onChange={(e) => setTxDate(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="wbt-ref">
                  {isW2B ? "Deposit Slip / Bank Ref No." : "Cheque / Bank Ref No."}
                </Label>
                <Input
                  id="wbt-ref"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder={isW2B ? "e.g. SLIP-4821 / UTR" : "e.g. CHQ-1042 / Ref"}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="wbt-narration">Narration / Remarks</Label>
              <Textarea
                id="wbt-narration"
                rows={2}
                value={narration}
                onChange={(e) => setNarration(e.target.value)}
                placeholder="Enter contra transfer remarks…"
              />
            </div>

            <div className="space-y-1.5">
              <Label>Supporting Document (Optional · PDF/PNG/JPEG, max 2 MB)</Label>
              <label className="flex cursor-pointer items-center justify-between rounded-md border border-dashed px-3 py-2 text-xs text-muted-foreground hover:bg-muted/30">
                <span className="flex items-center gap-2 truncate">
                  <FileUp className="size-4 text-primary" />
                  {docName ? docName : "Attach deposit slip / cheque copy"}
                </span>
                <span className="font-semibold text-primary">Browse</span>
                <input
                  type="file"
                  accept=".pdf,image/png,image/jpeg"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    void handleFileChange(f);
                  }}
                />
              </label>
            </div>

            {validationError && validAmount && (
              <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {validationError}
              </p>
            )}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                disabled={Boolean(validationError)}
                onClick={() => setStep("confirm")}
                className={isW2B ? "bg-blue-600 text-white hover:bg-blue-700" : "bg-emerald-600 text-white hover:bg-emerald-700"}
              >
                Review Transfer <ArrowRight className="ml-1.5 size-4" />
              </Button>
            </DialogFooter>
          </div>
        ) : (
          /* Confirmation Preview */
          <div className="space-y-4 py-1">
            <div className="rounded-xl border bg-muted/20 p-4 space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Transfer Direction</span>
                <Badge className={isW2B ? "bg-blue-100 text-blue-900" : "bg-emerald-100 text-emerald-900"}>
                  {isW2B ? "Wallet to Bank" : "Bank to Wallet"}
                </Badge>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <div>
                  <p className="text-xs text-muted-foreground">Source Account</p>
                  <p className="font-semibold">{sourceAccount?.code} · {sourceAccount?.name}</p>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {formatCurrency(sourceBal)} → <strong className="text-foreground">{formatCurrency(sourceAfter)}</strong>
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Destination Account</p>
                  <p className="font-semibold">{destAccount?.code} · {destAccount?.name}</p>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {formatCurrency(destBal)} → <strong className="text-foreground">{formatCurrency(destAfter)}</strong>
                  </p>
                </div>
              </div>
              <div className="border-t pt-2.5">
                <p className="text-xs text-muted-foreground">Transfer Amount</p>
                <p className="text-xl font-bold text-primary tabular-nums">{formatCurrency(amountNum)}</p>
                <AmountInWords value={amountNum} />
              </div>
              <div className="grid gap-2 border-t pt-2.5 sm:grid-cols-2 text-xs">
                <div>
                  <span className="text-muted-foreground">Transaction Date: </span>
                  <strong>{formatDate(txDate)}</strong>
                </div>
                <div>
                  <span className="text-muted-foreground">Reference: </span>
                  <strong className="font-mono">{reference.trim() || "—"}</strong>
                </div>
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" disabled={busy} onClick={() => setStep("form")}>
                Back
              </Button>
              <Button
                type="button"
                disabled={busy}
                onClick={() => void handleConfirmSubmit()}
                className={isW2B ? "bg-blue-600 text-white hover:bg-blue-700" : "bg-emerald-600 text-white hover:bg-emerald-700"}
              >
                {busy ? (
                  <>
                    <Loader2 className="mr-1.5 size-4 animate-spin" /> Posting Contra Voucher…
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="mr-1.5 size-4" /> Confirm Transfer
                  </>
                )}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
