import { useEffect, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, FileText, Lock, ShieldCheck, Wrench } from "lucide-react";
import { api } from "@/lib/api";
import { useSession } from "@/hooks/use-session";
import { formatCurrency } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type CorrectionTarget = {
  module: string;
  record_id: string;
  record_ref?: string;
  title?: string;
};

type ActionOption = { value: string; label: string };

const MODULE_ACTIONS: Record<string, ActionOption[]> = {
  members: [{ value: "member_master_edit", label: "Edit Member Master Details" }],
  membership_fee: [{ value: "membership_fee_adjust", label: "Adjust Membership Fee / Mode / Date" }],
  share_capital: [{ value: "share_allocation_adjust", label: "Adjust Share Quantity / Face Value" }],
  savings: [{ value: "savings_balance_adjust", label: "Post Savings Balance Adjustment" }],
  savings_txn: [{ value: "txn_edit", label: "Edit Original Savings Transaction" }],
  fixed_deposit: [
    { value: "deposit_principal_adjust", label: "Correct Deposit Principal Amount" },
    { value: "deposit_terms_adjust", label: "Correct FD Rate / Tenure / Dates / Nominee" },
    { value: "deposit_txn_adjust", label: "Post FD Ledger Adjustment" },
  ],
  recurring_deposit: [
    { value: "deposit_principal_adjust", label: "Correct Deposit Principal Amount" },
    { value: "deposit_terms_adjust", label: "Correct RD Terms / Rate / Tenure / Dates" },
    { value: "deposit_txn_adjust", label: "Post RD Ledger Adjustment" },
  ],
  daily_deposit: [
    { value: "deposit_principal_adjust", label: "Correct Deposit Principal Amount" },
    { value: "deposit_terms_adjust", label: "Correct DD Terms / Rate / Tenure / Dates" },
    { value: "deposit_txn_adjust", label: "Post DD Ledger Adjustment" },
  ],
  deposit_txn: [{ value: "txn_edit", label: "Edit Original Deposit Transaction" }],
  loans: [{ value: "loan_terms_adjust", label: "Correct Loan Rate / Method / Tenure / Dates / Fees" }],
  fund_transfer: [{ value: "fund_transfer_reverse", label: "Reverse Completed Fund Transfer" }],
  accounting: [
    { value: "journal_reverse", label: "Reverse Posted Journal Voucher" },
    { value: "journal_adjustment", label: "Post Balanced Adjustment Voucher" },
  ],
  cash_bank: [
    { value: "journal_reverse", label: "Reverse Cash/Bank Voucher" },
    { value: "journal_adjustment", label: "Post Cash/Bank Adjustment Voucher" },
  ],
  products: [{ value: "product_config_edit", label: "Edit Product Configuration (Versioned)" }],
  settings: [
    { value: "account_head_edit", label: "Edit Account Head" },
    { value: "period_reopen", label: "Reopen Locked Financial Period" },
  ],
};

export function CorrectionModal({
  target,
  open,
  onOpenChange,
  onSuccess,
}: {
  target: CorrectionTarget | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}) {
  const qc = useQueryClient();
  const [detail, setDetail] = useState<any>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [actionType, setActionType] = useState("");
  const [changes, setChanges] = useState<any>({});
  const [reason, setReason] = useState("");
  const [supportingDoc, setSupportingDoc] = useState("");
  const [effectiveDate, setEffectiveDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [password, setPassword] = useState("");
  const [preview, setPreview] = useState<any>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState(() => `cor-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);

  const actions = useMemo(() => (target ? MODULE_ACTIONS[target.module] ?? [] : []), [target]);

  useEffect(() => {
    if (!open || !target) return;
    setErrorMsg(null);
    setPreview(null);
    setReason("");
    setPassword("");
    setSupportingDoc("");
    setIdempotencyKey(`cor-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
    const defaultAction = (MODULE_ACTIONS[target.module] ?? [])[0]?.value ?? "";
    setActionType(defaultAction);

    setLoadingDetail(true);
    api
      .post<any>("/correction-centre/record", {
        module: target.module,
        record_id: target.record_id,
      })
      .then((res) => {
        setDetail(res);
        const rec = res?.record ?? {};
        if (target.module === "members") {
          setChanges({
            full_name: rec.full_name ?? "",
            mobile: rec.mobile ?? "",
            address: rec.address ?? "",
            district: rec.district ?? "",
            state: rec.state ?? "",
            status: rec.status ?? "active",
            joined_date: rec.joined_date ? String(rec.joined_date).slice(0, 10) : "",
          });
        } else if (target.module === "membership_fee") {
          setChanges({
            fee_amount: rec.fee_amount ?? 100,
            payment_mode: rec.payment_mode ?? "cash",
            collection_date: rec.collection_date ? String(rec.collection_date).slice(0, 10) : "",
            remarks: rec.remarks ?? "",
          });
        } else if (target.module === "share_capital") {
          setChanges({
            shares_count: rec.shares_count ?? 0,
            share_value: rec.share_value ?? 100,
            payment_mode: "cash",
            status: rec.status ?? "active",
          });
        } else if (target.module === "savings") {
          setChanges({
            direction: "credit",
            adjustment_amount: "",
            payment_mode: "cash",
          });
        } else if (["fixed_deposit", "recurring_deposit", "daily_deposit"].includes(target.module)) {
          setChanges({
            corrected_principal: rec.balance ?? rec.principal_amount ?? 0,
            interest_rate: rec.interest_rate ?? 0,
            tenure_months: rec.tenure_months ?? 12,
            opened_date: rec.opened_date ? String(rec.opened_date).slice(0, 10) : "",
            maturity_date: rec.maturity_date ? String(rec.maturity_date).slice(0, 10) : "",
            nominee_name: rec.nominee_name ?? "",
            direction: "credit",
            adjustment_amount: "",
            payment_mode: "cash",
          });
        } else if (target.module === "deposit_txn" || target.module === "savings_txn") {
          setChanges({
            amount: rec.amount ?? 0,
            txn_date: rec.txn_date ? String(rec.txn_date).slice(0, 10) : "",
            payment_mode: rec.payment_mode ?? "cash",
            narration: rec.narration ?? "",
          });
        } else if (target.module === "loans") {
          setChanges({
            interest_rate: rec.interest_rate ?? 0,
            interest_method: rec.interest_method ?? "reducing",
            repayment_frequency: rec.repayment_frequency ?? "monthly",
            tenure_months: rec.tenure_months ?? 12,
            processing_fee_amount: rec.processing_fee_amount ?? 0,
            late_penalty_rate: rec.late_penalty_rate ?? 0,
          });
        } else if (target.module === "products") {
          setChanges({
            kind: rec.kind ?? (rec.product_type ? "deposit" : "loan"),
            name: rec.name ?? "",
            interest_rate: rec.interest_rate ?? 0,
            is_active: Boolean(rec.is_active),
          });
        } else {
          setChanges({});
        }
      })
      .catch((err) => setErrorMsg(err?.message || "Failed to load record details"))
      .finally(() => setLoadingDetail(false));
  }, [open, target]);

  const previewMut = useMutation({
    mutationFn: () =>
      api.post<any>("/correction-centre/preview", {
        module: target!.module,
        action_type: actionType,
        record_id: target!.record_id,
        changes,
        effective_date: effectiveDate,
      }),
    onSuccess: (data) => {
      setErrorMsg(null);
      setPreview(data);
    },
    onError: (err: any) => setErrorMsg(err?.message || "Preview failed"),
  });

  const applyMut = useMutation({
    mutationFn: () =>
      api.post<any>("/correction-centre/apply", {
        module: target!.module,
        action_type: actionType,
        record_id: target!.record_id,
        changes,
        reason,
        supporting_document: supportingDoc ? { note: supportingDoc } : null,
        password: password || undefined,
        idempotency_key: idempotencyKey,
        effective_date: effectiveDate,
      }),
    onSuccess: () => {
      qc.invalidateQueries();
      onOpenChange(false);
      onSuccess?.();
    },
    onError: (err: any) => setErrorMsg(err?.message || "Correction failed"),
  });

  if (!target) return null;
  const rec = detail?.record ?? {};

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="size-5 text-primary" />
            Super Admin Correction — {target.title || target.record_ref || target.module}
          </DialogTitle>
          <DialogDescription>
            Non-destructive audited correction with financial impact preview and permanent audit trail.
          </DialogDescription>
        </DialogHeader>

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {loadingDetail ? (
          <div className="py-8 text-center text-sm text-muted-foreground">Loading record details…</div>
        ) : (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Correction Action</Label>
                <Select value={actionType} onValueChange={(v) => { setActionType(v); setPreview(null); }}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {actions.map((a) => (
                      <SelectItem key={a.value} value={a.value}>
                        {a.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Effective / Posting Date</Label>
                <Input type="date" value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} />
              </div>
            </div>

            {/* Dynamic Fields by Module / Action */}
            <div className="rounded-md border bg-muted/20 p-3 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Editable Fields (Original → Corrected)
              </p>

              {actionType === "member_master_edit" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <Label>Full Name</Label>
                    <Input value={changes.full_name ?? ""} onChange={(e) => setChanges({ ...changes, full_name: e.target.value })} />
                  </div>
                  <div>
                    <Label>Mobile</Label>
                    <Input value={changes.mobile ?? ""} onChange={(e) => setChanges({ ...changes, mobile: e.target.value })} />
                  </div>
                  <div>
                    <Label>District</Label>
                    <Input value={changes.district ?? ""} onChange={(e) => setChanges({ ...changes, district: e.target.value })} />
                  </div>
                  <div>
                    <Label>State</Label>
                    <Input value={changes.state ?? ""} onChange={(e) => setChanges({ ...changes, state: e.target.value })} />
                  </div>
                  <div className="sm:col-span-2">
                    <Label>Address</Label>
                    <Input value={changes.address ?? ""} onChange={(e) => setChanges({ ...changes, address: e.target.value })} />
                  </div>
                  <div>
                    <Label>Joined Date</Label>
                    <Input type="date" value={changes.joined_date ?? ""} onChange={(e) => setChanges({ ...changes, joined_date: e.target.value })} />
                  </div>
                  <div>
                    <Label>Status</Label>
                    <Select value={changes.status ?? "active"} onValueChange={(v) => setChanges({ ...changes, status: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="active">Active</SelectItem>
                        <SelectItem value="inactive">Inactive</SelectItem>
                        <SelectItem value="suspended">Suspended</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}

              {actionType === "membership_fee_adjust" && (
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <Label>Fee Amount (₹)</Label>
                    <Input type="number" step="0.01" value={changes.fee_amount ?? ""} onChange={(e) => setChanges({ ...changes, fee_amount: e.target.value })} />
                  </div>
                  <div>
                    <Label>Payment Mode</Label>
                    <Select value={changes.payment_mode ?? "cash"} onValueChange={(v) => setChanges({ ...changes, payment_mode: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="cash">Cash</SelectItem>
                        <SelectItem value="bank">Bank</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Collection Date</Label>
                    <Input type="date" disabled={Boolean(rec.journal_entry_id)} title={rec.journal_entry_id ? "Date linked to posted journal" : undefined} value={changes.collection_date ?? ""} onChange={(e) => setChanges({ ...changes, collection_date: e.target.value })} />
                  </div>
                </div>
              )}

              {actionType === "share_allocation_adjust" && (
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <Label>Shares Count (Current: {rec.shares_count})</Label>
                    <Input type="number" value={changes.shares_count ?? ""} onChange={(e) => setChanges({ ...changes, shares_count: e.target.value })} />
                  </div>
                  <div>
                    <Label>Share Value (₹)</Label>
                    <Input type="number" step="0.01" value={changes.share_value ?? ""} onChange={(e) => setChanges({ ...changes, share_value: e.target.value })} />
                  </div>
                  <div>
                    <Label>Settlement Mode</Label>
                    <Select value={changes.payment_mode ?? "cash"} onValueChange={(v) => setChanges({ ...changes, payment_mode: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="cash">Cash in Hand (1000)</SelectItem>
                        <SelectItem value="bank">Bank Account (1010)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}

              {(actionType === "savings_balance_adjust" || actionType === "deposit_txn_adjust") && (
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <Label>Adjustment Type</Label>
                    <Select value={changes.direction ?? "credit"} onValueChange={(v) => setChanges({ ...changes, direction: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="credit">Credit (+ Increase Balance)</SelectItem>
                        <SelectItem value="debit">Debit (- Decrease Balance)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Amount (₹) • Current: {formatCurrency(Number(rec.balance ?? 0))}</Label>
                    <Input type="number" step="0.01" value={changes.adjustment_amount ?? ""} onChange={(e) => setChanges({ ...changes, adjustment_amount: e.target.value })} />
                  </div>
                  <div>
                    <Label>Cash / Bank Head</Label>
                    <Select value={changes.payment_mode ?? "cash"} onValueChange={(v) => setChanges({ ...changes, payment_mode: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="cash">Cash in Hand (1000)</SelectItem>
                        <SelectItem value="bank">Bank Account (1010)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}

              {actionType === "txn_edit" && (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                    <span>Receipt (Preserved): <strong>{rec.receipt_number || rec.txn_number}</strong></span>
                    <span>Account: <strong>{rec.account_number}</strong></span>
                    <span>Type: <strong className="capitalize">{String(rec.txn_type || "").replace(/_/g, " ")}</strong></span>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div>
                      <Label>Corrected Amount (₹)</Label>
                      <Input type="number" step="0.01" value={changes.amount ?? ""} onChange={(e) => setChanges({ ...changes, amount: e.target.value })} />
                    </div>
                    <div>
                      <Label>Transaction Date</Label>
                      <Input type="date" disabled={Boolean(rec.journal_entry_id)} title={rec.journal_entry_id ? "Date linked to posted journal" : undefined} value={changes.txn_date ?? ""} onChange={(e) => setChanges({ ...changes, txn_date: e.target.value })} />
                    </div>
                    <div>
                      <Label>Payment Mode / Account</Label>
                      <Select value={changes.payment_mode ?? "cash"} onValueChange={(v) => setChanges({ ...changes, payment_mode: v })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="cash">Cash in Hand (1000)</SelectItem>
                          <SelectItem value="bank">Bank Account (1010)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="sm:col-span-3">
                      <Label>Narration</Label>
                      <Input value={changes.narration ?? ""} onChange={(e) => setChanges({ ...changes, narration: e.target.value })} />
                    </div>
                  </div>
                </div>
              )}

              {actionType === "deposit_principal_adjust" && (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                    <span>Account: <strong>{rec.account_number}</strong></span>
                    <span>Member: <strong>{rec.full_name} ({rec.member_number})</strong></span>
                    <span>Current Valid Principal: <strong>{formatCurrency(Number(rec.balance ?? 0))}</strong></span>
                    <span>Current Maturity: <strong>{formatCurrency(Number(rec.maturity_amount ?? 0))}</strong></span>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-4">
                    <div>
                      <Label>Corrected Principal (₹)</Label>
                      <Input type="number" step="0.01" value={changes.corrected_principal ?? ""} onChange={(e) => setChanges({ ...changes, corrected_principal: e.target.value })} />
                    </div>
                    <div>
                      <Label>Payment Source</Label>
                      <Select value={changes.payment_mode ?? "cash"} onValueChange={(v) => setChanges({ ...changes, payment_mode: v })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="cash">Cash in Hand (1000)</SelectItem>
                          <SelectItem value="bank">Bank Account (1010)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>Interest Rate (%)</Label>
                      <Input type="number" step="0.01" value={changes.interest_rate ?? ""} onChange={(e) => setChanges({ ...changes, interest_rate: e.target.value })} />
                    </div>
                    <div>
                      <Label>Tenure (Months)</Label>
                      <Input type="number" value={changes.tenure_months ?? ""} onChange={(e) => setChanges({ ...changes, tenure_months: e.target.value })} />
                    </div>
                  </div>
                </div>
              )}

              {actionType === "deposit_terms_adjust" && (
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <Label>Current Principal (Read-only)</Label>
                    <Input disabled value={formatCurrency(Number(rec.balance ?? 0))} />
                  </div>
                  <div>
                    <Label>Interest Rate (%)</Label>
                    <Input type="number" step="0.01" value={changes.interest_rate ?? ""} onChange={(e) => setChanges({ ...changes, interest_rate: e.target.value })} />
                  </div>
                  <div>
                    <Label>Tenure (Months)</Label>
                    <Input type="number" value={changes.tenure_months ?? ""} onChange={(e) => setChanges({ ...changes, tenure_months: e.target.value })} />
                  </div>
                  <div>
                    <Label>Opened Date</Label>
                    <Input type="date" value={changes.opened_date ?? ""} onChange={(e) => setChanges({ ...changes, opened_date: e.target.value })} />
                  </div>
                  <div>
                    <Label>Maturity Date</Label>
                    <Input type="date" value={changes.maturity_date ?? ""} onChange={(e) => setChanges({ ...changes, maturity_date: e.target.value })} />
                  </div>
                  <div>
                    <Label>Nominee Name</Label>
                    <Input value={changes.nominee_name ?? ""} onChange={(e) => setChanges({ ...changes, nominee_name: e.target.value })} />
                  </div>
                </div>
              )}

              {actionType === "loan_terms_adjust" && (
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <Label>Interest Rate (%)</Label>
                    <Input type="number" step="0.01" value={changes.interest_rate ?? ""} onChange={(e) => setChanges({ ...changes, interest_rate: e.target.value })} />
                  </div>
                  <div>
                    <Label>Interest Method</Label>
                    <Select value={changes.interest_method ?? "reducing"} onValueChange={(v) => setChanges({ ...changes, interest_method: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="reducing">Reducing Balance</SelectItem>
                        <SelectItem value="flat">Flat</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Frequency</Label>
                    <Select value={changes.repayment_frequency ?? "monthly"} onValueChange={(v) => setChanges({ ...changes, repayment_frequency: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="daily">Daily</SelectItem>
                        <SelectItem value="weekly">Weekly</SelectItem>
                        <SelectItem value="monthly">Monthly</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Tenure (Months)</Label>
                    <Input type="number" value={changes.tenure_months ?? ""} onChange={(e) => setChanges({ ...changes, tenure_months: e.target.value })} />
                  </div>
                  <div>
                    <Label>Processing Fee (₹)</Label>
                    <Input type="number" step="0.01" value={changes.processing_fee_amount ?? ""} onChange={(e) => setChanges({ ...changes, processing_fee_amount: e.target.value })} />
                  </div>
                  <div>
                    <Label>Late Penalty (%)</Label>
                    <Input type="number" step="0.01" value={changes.late_penalty_rate ?? ""} onChange={(e) => setChanges({ ...changes, late_penalty_rate: e.target.value })} />
                  </div>
                </div>
              )}

              {actionType === "fund_transfer_reverse" && (
                <p className="text-sm text-muted-foreground">
                  Reverses completed transfer <strong>{rec.reference_number}</strong> of{" "}
                  <strong>{formatCurrency(Number(rec.amount ?? 0))}</strong> (Fee:{" "}
                  {formatCurrency(Number(rec.fee_amount ?? 0))}) via a balanced contra journal entry.
                </p>
              )}

              {actionType === "journal_reverse" && (
                <p className="text-sm text-muted-foreground">
                  Creates a balanced reversal voucher for <strong>{rec.voucher_number}</strong> (Amount:{" "}
                  <strong>{formatCurrency(Number(rec.amount ?? 0))}</strong>).
                </p>
              )}

              {actionType === "journal_adjustment" && (
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <Label>Debit Account Code</Label>
                    <Input placeholder="e.g. 1000" value={changes.debit_code ?? ""} onChange={(e) => setChanges({ ...changes, debit_code: e.target.value })} />
                  </div>
                  <div>
                    <Label>Credit Account Code</Label>
                    <Input placeholder="e.g. 5800" value={changes.credit_code ?? ""} onChange={(e) => setChanges({ ...changes, credit_code: e.target.value })} />
                  </div>
                  <div>
                    <Label>Amount (₹)</Label>
                    <Input type="number" step="0.01" value={changes.amount ?? ""} onChange={(e) => setChanges({ ...changes, amount: e.target.value })} />
                  </div>
                </div>
              )}

              {actionType === "product_config_edit" && (
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <Label>Product Name</Label>
                    <Input value={changes.name ?? ""} onChange={(e) => setChanges({ ...changes, name: e.target.value })} />
                  </div>
                  <div>
                    <Label>Interest Rate (%)</Label>
                    <Input type="number" step="0.01" value={changes.interest_rate ?? ""} onChange={(e) => setChanges({ ...changes, interest_rate: e.target.value })} />
                  </div>
                  <div>
                    <Label>Status</Label>
                    <Select value={changes.is_active ? "1" : "0"} onValueChange={(v) => setChanges({ ...changes, is_active: v === "1" })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="1">Active</SelectItem>
                        <SelectItem value="0">Inactive</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}
            </div>

            {/* Mandatory Reason & Supporting Document */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Mandatory Correction Reason *</Label>
                <Input
                  placeholder="Explain why this correction is required (min 5 chars)"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="flex items-center gap-1">
                  <FileText className="size-3.5" /> Supporting Document Ref (Optional)
                </Label>
                <Input
                  placeholder="e.g. Board Resolution #12 / Voucher scan ref"
                  value={supportingDoc}
                  onChange={(e) => setSupportingDoc(e.target.value)}
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" onClick={() => previewMut.mutate()} disabled={previewMut.isPending}>
                {previewMut.isPending ? "Calculating Impact…" : "Preview Financial Impact"}
              </Button>
            </div>

            {preview && (
              <div className="rounded-md border border-primary/30 bg-primary/5 p-3 space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="font-semibold flex items-center gap-1.5">
                    <CheckCircle2 className="size-4 text-primary" /> Financial Impact Preview
                  </span>
                  <Badge variant="outline">Diff: {formatCurrency(Number(preview.difference_amount ?? 0))}</Badge>
                </div>
                {preview.revised_balance !== null && (
                  <p className="text-xs">
                    Revised Balance: <strong>{formatCurrency(Number(preview.revised_balance))}</strong>
                  </p>
                )}
                {preview.warnings?.length > 0 && (
                  <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded p-2">
                    {preview.warnings.join(" ")}
                  </div>
                )}
                {preview.proposed_journal_lines?.length > 0 && (
                  <div className="space-y-1 pt-1">
                    <p className="text-xs font-medium text-muted-foreground">Proposed Double-Entry Journal:</p>
                    {preview.proposed_journal_lines.map((l: any, i: number) => (
                      <div key={i} className="flex justify-between text-xs font-mono">
                        <span>{l.code} – {l.name}</span>
                        <span>
                          {l.debit > 0 ? `Dr ${formatCurrency(l.debit)}` : `Cr ${formatCurrency(l.credit)}`}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="space-y-1.5 rounded-md border border-amber-300/60 bg-amber-50/40 p-3">
              <Label className="flex items-center gap-1.5 text-xs font-semibold">
                <Lock className="size-3.5" /> Super Admin Password Re-authentication (required for financial adjustments)
              </Label>
              <Input
                type="password"
                placeholder="Enter your Super Admin password to authorize"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={() => applyMut.mutate()}
            disabled={applyMut.isPending || reason.trim().length < 5}
          >
            {applyMut.isPending ? "Applying Correction…" : "Confirm & Apply Correction"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function SuperAdminCorrectButton({
  target,
  label = "Super Admin Correct",
}: {
  target: CorrectionTarget;
  label?: string;
}) {
  const { session } = useSession();
  const [open, setOpen] = useState(false);
  if (!session?.roles?.includes("super_admin")) return null;
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Wrench className="mr-1.5 size-3.5" /> {label}
      </Button>
      <CorrectionModal target={target} open={open} onOpenChange={setOpen} />
    </>
  );
}
