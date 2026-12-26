import { useState, useRef, useEffect } from "react";
import { ArrowDownToLine, ArrowUpFromLine, Search, ZoomIn } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useSession } from "@/hooks/use-session";
import { getWithdrawalContext, listSavingsAccounts, postSavingsTransaction } from "@/lib/savings.functions";
import { formatCurrency } from "@/lib/format";
import type { ThermalReceiptData } from "@/lib/thermal-print";
import { ThermalReceiptDialog } from "./thermal-receipt-dialog";
import { AmountInWords } from "./ui/amount-in-words";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Skeleton } from "./ui/skeleton";
import { Dialog, DialogContent, DialogTitle, DialogHeader, DialogFooter } from "./ui/dialog";

type Purpose = "deposit" | "withdrawal";
type Account = { id: string; account_number: string; members: { full_name: string; member_number: string } };
// getRandomValues also works on local office networks without a secure origin.
function requestId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) => n.toString(16).padStart(2, "0")).join("");
}

const green = "bg-emerald-700 text-white hover:bg-emerald-800";
const red = "bg-red-700 text-white hover:bg-red-800";

export function SavingsActions({ fixed }: { fixed?: string }) {
  const { can, session } = useSession();
  const [purpose, setPurpose] = useState<Purpose>();
  const [receipt, setReceipt] = useState<ThermalReceiptData | null>(null);
  const [busy, setBusy] = useState(false);
  if (!can("savings", "create")) return null;
  return (
    <>
      <Button className={green} onClick={() => setPurpose("deposit")}>
        <ArrowDownToLine className="size-4" />
        Deposit
      </Button>
      <Button className={red} onClick={() => setPurpose("withdrawal")}>
        <ArrowUpFromLine className="size-4" />
        Withdraw
      </Button>
      <Dialog
        open={!!purpose}
        onOpenChange={(v) => {
          if (!v && !busy) setPurpose(undefined);
        }}
      >
        {purpose && (
          <SavingsForm
            purpose={purpose}
            fixed={fixed}
            busy={busy}
            setBusy={setBusy}
            close={() => setPurpose(undefined)}
            done={(data) => {
              setPurpose(undefined);
              setReceipt(data);
            }}
          />
        )}
      </Dialog>
      <ThermalReceiptDialog
        receipt={receipt}
        open={!!receipt}
        society={session?.society}
        onOpenChange={(open) => {
          if (!open) setReceipt(null);
        }}
      />
    </>
  );
}

function Identity({
  label,
  src,
  checked,
  onCheck,
  children,
}: {
  label: string;
  src: string | null;
  checked: boolean;
  onCheck: (b: boolean) => void;
  children: React.ReactNode;
}) {
  const [large, setLarge] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <section className="min-w-0 rounded-lg border bg-white p-3 text-slate-900">
      <h4 className="font-semibold">{label}</h4>
      {src && !failed ? (
        <>
          <button
            className="relative my-2 block h-32 w-full rounded border"
            onClick={() => setLarge(true)}
            aria-label={"Enlarge " + label}
          >
            <img
              className="size-full object-contain"
              src={src}
              alt={label}
              onLoad={() => setReady(true)}
              onError={() => {
                setFailed(true);
                onCheck(false);
              }}
            />
            <ZoomIn className="absolute bottom-2 right-2 size-4" />
          </button>
          <Dialog open={large} onOpenChange={setLarge}>
            <DialogContent className="max-w-3xl">
              <DialogTitle>{label}</DialogTitle>
              <img src={src} alt={label} className="max-h-[72dvh] w-full bg-white object-contain" />
            </DialogContent>
          </Dialog>
        </>
      ) : (
        <div className="my-2 grid h-32 place-items-center rounded bg-amber-50 p-4 text-center text-amber-900">
          {label} is not available.
        </div>
      )}
      <label
        className={"flex items-start gap-2 text-xs leading-5 " + (checked ? "font-semibold text-emerald-800" : "")}
      >
        <input
          type="checkbox"
          className="mt-1 size-4 shrink-0 accent-emerald-700"
          disabled={!ready || failed}
          checked={checked}
          onChange={(e) => onCheck(e.target.checked)}
        />
        {children}
      </label>
    </section>
  );
}

function SavingsForm({
  purpose,
  fixed,
  close,
  done,
  busy,
  setBusy,
}: {
  purpose: Purpose;
  fixed?: string | undefined;
  close: () => void;
  done: (r: ThermalReceiptData) => void;
  busy: boolean;
  setBusy: (v: boolean) => void;
}) {
  const withdrawal = purpose === "withdrawal";
  const title = withdrawal ? "Withdrawal" : "Deposit";
  const { can } = useSession();
  const client = useQueryClient();
  const list = useServerFn(listSavingsAccounts);
  const context = useServerFn(getWithdrawalContext);
  const post = useServerFn(postSavingsTransaction);
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const [id, setId] = useState(fixed || "");
  const [key, setKey] = useState(() => requestId());
  const [photo, setPhoto] = useState(false);
  const [signature, setSignature] = useState(false);
  const [amount, setAmount] = useState("");
  const [mode, setMode] = useState<"cash" | "bank" | "adjustment">("cash");
  const [date, setDate] = useState(() =>
    new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date()),
  );
  const [ref, setRef] = useState("");
  const [remarks, setRemarks] = useState("");
  const [review, setReview] = useState(false);
  const [error, setError] = useState("");
  const sending = useRef(false);
  useEffect(() => {
    const timer = setTimeout(() => setTerm(search), 220);
    return () => clearTimeout(timer);
  }, [search]);
  const matches = useQuery({
    queryKey: ["savings-search", term],
    queryFn: () => list({ data: { search: term } }),
    enabled: !id,
    gcTime: 0,
  });
  const details = useQuery({
    queryKey: ["savings-withdrawal-context", purpose, id, key],
    queryFn: () => context({ data: { savings_account_id: id, purpose } }),
    enabled: !!id,
    gcTime: 0,
    staleTime: Infinity,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const info = details.data?.account.id === id ? details.data : undefined;
  const a = info?.account,
    m = info?.member;
  const value = Number(amount);
  const valid = /^\d+(\.\d{1,2})?$/.test(amount) && value > 0 && Number.isSafeInteger(Math.round(value * 100));
  const after = (Math.round((a?.balance || 0) * 100) + (withdrawal ? -1 : 1) * Math.round(value * 100)) / 100;
  const reqPhoto = (info as { verification_settings?: { require_photo_verification?: boolean } } | undefined)?.verification_settings?.require_photo_verification ?? true;
  const reqSig = (info as { verification_settings?: { require_signature_verification?: boolean } } | undefined)?.verification_settings?.require_signature_verification ?? true;
  const missingPhoto = reqPhoto && !info?.photo_data_url;
  const missingSig = reqSig && !info?.signature_data_url;
  const missing = missingPhoto || missingSig;
  const verified = (!reqPhoto || photo) && (!reqSig || signature) && !missing && !!info?.verification_token;
  const invalid = !a
    ? "Select an account"
    : a.status !== "active"
      ? "Account is " + a.status
      : !valid
        ? "Enter a positive amount with up to two decimal places."
        : withdrawal && value > a.available_withdrawal_balance
          ? "Insufficient available balance."
          : !date
            ? "Choose a transaction date."
            : withdrawal && !verified
              ? "Identity verification is incomplete."
              : "";
  const narration = [mode !== "cash" && ref.trim() ? "Ref: " + ref.trim() : "", remarks.trim()]
    .filter(Boolean)
    .join(" - ");
  function select(next: string) {
    setKey(requestId());
    setId(next);
    setPhoto(false);
    setSignature(false);
    setReview(false);
    setError("");
    setAmount("");
    setRemarks("");
    setRef("");
    setMode("cash");
  }
  async function submit() {
    if (!a || !m || invalid || sending.current || (withdrawal && !review)) return;
    sending.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await post({
        data: {
          savings_account_id: id,
          txn_type: purpose,
          amount: value,
          payment_mode: mode,
          txn_date: date,
          narration,
          idempotency_key: info?.idempotency_key || key,
          verification_token: info?.verification_token,
          photo_verified: photo,
          signature_verified: signature,
        },
      });
      void client.invalidateQueries({
        predicate: (q) =>
          /savings|wallet|dashboard|journal|trial-balance/.test(String(q.queryKey[0])) &&
          q.queryKey[0] !== "savings-withdrawal-context",
      });
      done({
        receiptNumber: result.receipt_number,
        txnNumber: result.txn_number,
        txnDate: date,
        txnType: purpose,
        paymentMode: mode,
        amount: value,
        previousBalance: result.balance + (withdrawal ? value : -value),
        newBalance: result.balance,
        accountNumber: a.account_number,
        memberNumber: m.member_number,
        memberName: m.full_name,
        narration,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Posting failed");
      setReview(false);
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }
  const rows = (matches.data?.items || []) as Account[];
  return (
    <DialogContent className="flex max-h-[94dvh] w-[96vw] max-w-3xl flex-col gap-0 overflow-hidden rounded-xl p-0 text-sm">
      <DialogHeader className="border-b px-5 py-4 text-left">
        <DialogTitle className="text-primary">Savings {title}</DialogTitle>
      </DialogHeader>
      <div className="min-h-0 space-y-4 overflow-y-auto overflow-x-hidden p-5">
        {!id ? (
          <>
            <label className="block font-medium">
              Search member or savings account
              <div className="relative mt-2">
                <Search className="absolute left-3 top-3 size-4 text-muted-foreground" />
                <Input
                  className="pl-9"
                  placeholder="Name, member no., account no. or mobile"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </label>
            {matches.isLoading || search !== term ? (
              <Skeleton className="h-32" />
            ) : matches.isError ? (
              <p role="alert">{matches.error.message}</p>
            ) : !rows.length ? (
              <p>No matching accounts</p>
            ) : (
              <div className="max-h-60 divide-y overflow-y-auto rounded-lg border">
                {rows.map((r) => (
                  <button
                    key={r.id}
                    className="flex w-full flex-wrap justify-between gap-1 p-3 text-left hover:bg-muted"
                    onClick={() => select(r.id)}
                  >
                    <strong>{r.members.full_name}</strong>
                    <span>
                      {r.members.member_number} · {r.account_number}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </>
        ) : details.isError ? (
          <div role="alert">
            {details.error.message}{" "}
            <Button variant="outline" onClick={() => select(fixed || "")}>
              Retry
            </Button>
          </div>
        ) : !a || !m ? (
          <Skeleton className="h-48" />
        ) : (
          <div key={key} className="space-y-4">
            <section className="space-y-2 rounded-lg border bg-muted/40 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="break-all text-primary">
                  {m.full_name} · {m.member_number}
                </strong>
                <Button size="sm" variant="outline" onClick={() => select(fixed || "")}>
                  {fixed ? "Refresh" : "Change account"}
                </Button>
              </div>
              <div className="grid gap-2 text-xs sm:grid-cols-2">
                <span>
                  Account <b>{a.account_number}</b> · {a.status}
                </span>
                <span>
                  Current balance <b>{formatCurrency(a.balance)}</b>
                </span>
                {withdrawal && (
                  <>
                    <span>Mobile {m.mobile || "Unavailable"}</span>
                    <span>
                      Minimum {formatCurrency(a.minimum_balance)} · Available{" "}
                      <b>{formatCurrency(a.available_withdrawal_balance)}</b>
                    </span>
                  </>
                )}
              </div>
            </section>
            {withdrawal && (
              <>
                <div className="flex flex-wrap justify-between gap-1 font-semibold">
                  <h3>Member identity verification</h3>
                  <span className={verified ? "text-emerald-700" : "text-amber-700"}>
                    {verified ? "Verified" : "Verification incomplete"}
                  </span>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Identity
                    label={`Member Photograph ${reqPhoto ? "(Required)" : "(Optional)"}`}
                    src={info.photo_data_url}
                    checked={photo}
                    onCheck={setPhoto}
                  >
                    <span>
                      {m.full_name} · {m.member_number}
                      <br />I have verified the member’s identity against the registered photograph.
                    </span>
                  </Identity>
                  <Identity
                    label={`Specimen Signature ${reqSig ? "(Required)" : "(Optional)"}`}
                    src={info.signature_data_url}
                    checked={signature}
                    onCheck={setSignature}
                  >
                    I have verified the withdrawal signature on the physical voucher against the registered
                    specimen signature.
                  </Identity>
                </div>
                {missing && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded bg-amber-50 p-3 text-amber-900">
                    {reqPhoto && reqSig
                      ? "Both images are required for withdrawal."
                      : reqPhoto
                        ? "Member photograph is required for withdrawal."
                        : "Member specimen signature is required for withdrawal."}
                    {can("members", "edit") && (
                      <Button asChild size="sm">
                        <a href={"/members/" + m.id + "?tab=edit"}>Update Member Details</a>
                      </Button>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <label>
            {title} amount (₹)
            <Input
              className="mt-1"
              inputMode="decimal"
              type="number"
              min="0.01"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
            {valid && <AmountInWords value={amount} />}
          </label>
          <label>
            Payment method
            <select
              className="mt-1 block h-10 w-full rounded-md border bg-background px-3"
              value={mode}
              onChange={(e) => setMode(e.target.value as typeof mode)}
            >
              <option value="cash">Cash</option>
              <option value="bank">Bank</option>
              <option value="adjustment">Adjustment</option>
            </select>
          </label>
          <label className="min-w-0">
            Transaction date
            <Input className="mt-1" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          {mode !== "cash" && (
            <label>
              Reference number
              <Input maxLength={80} className="mt-1" value={ref} onChange={(e) => setRef(e.target.value)} />
            </label>
          )}
          <label>
            Remarks
            <Input maxLength={400} className="mt-1" value={remarks} onChange={(e) => setRemarks(e.target.value)} />
          </label>
        </div>
        <div className="flex justify-between rounded-lg bg-muted p-3">
          Balance after {purpose}
          <strong>{a && valid ? formatCurrency(after) : "—"}</strong>
        </div>
      </div>
      <div className="border-t p-4">
        {(error || (a && (amount || a.status !== "active") && invalid)) && (
          <p className="mb-2 text-destructive" role="alert">
            {error || invalid}
          </p>
        )}
        <DialogFooter className="flex-row justify-end gap-2">
          <Button variant="outline" disabled={busy} onClick={close}>
            Cancel
          </Button>
          <Button
            disabled={!!invalid || busy}
            className={withdrawal ? red : green}
            onClick={() => (withdrawal ? setReview(true) : void submit())}
          >
            {busy ? "Posting…" : "Confirm " + title}
          </Button>
        </DialogFooter>
      </div>
      {a && m && (
        <Dialog
          open={review}
          onOpenChange={(v) => {
            if (!busy) setReview(v);
          }}
        >
          <DialogContent className="max-h-[92dvh] w-[96vw] overflow-y-auto break-words text-sm">
            <DialogTitle>Confirm withdrawal</DialogTitle>
            <div>
              <strong>
                {m.full_name} · {m.member_number}
              </strong>
              <p>Account {a.account_number}</p>
            </div>
            <div className="rounded-lg bg-muted p-3">
              Current balance {formatCurrency(a.balance)}
              <p className="font-semibold">
                Withdraw {formatCurrency(value)} · {mode}
              </p>
              <AmountInWords value={amount} />
              <p>Balance after withdrawal {formatCurrency(after)}</p>
            </div>
            <p>
              {date} · Remarks {narration || "—"}
            </p>
            <p className="text-emerald-700">
              {[
                reqPhoto ? (photo ? "Photograph verified" : "Photograph pending") : "Photograph check optional",
                reqSig ? (signature ? "Specimen signature verified" : "Signature pending") : "Signature check optional",
              ].join(" · ")}
            </p>
            <DialogFooter className="gap-2">
              <Button variant="outline" disabled={busy} onClick={() => setReview(false)}>
                Cancel
              </Button>
              <Button disabled={busy || !!invalid} className={red} onClick={submit}>
                {busy ? "Posting…" : "Confirm & Post Withdrawal"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </DialogContent>
  );
}
