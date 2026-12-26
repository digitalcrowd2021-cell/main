import { useState } from "react";
import { Download, Loader2, Printer, QrCode, RotateCw } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/format";
import type { CardSides, IdCardPayload } from "@/lib/id-cards.functions";

function initialsOf(name?: string | null) {
  return (
    String(name || "M")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || "")
      .join("") || "M"
  );
}

/**
 * 85.35 x 53.98 mm Front & Back Digital Membership ID Card.
 */
export function MembershipIdCardView({
  payload,
  side = "both",
}: {
  payload: IdCardPayload;
  side?: "front" | "back" | "both";
}) {
  const { member, card, society } = payload;
  if (!card) return null;

  const isActive = String(member.status || "").toLowerCase() === "active";

  const frontCard = (
    <div
      className="relative flex w-full max-w-[460px] flex-col justify-between overflow-hidden rounded-2xl border border-[#CBD5E8] bg-white shadow-[0_12px_32px_-10px_rgba(15,30,74,0.22)]"
      style={{ aspectRatio: "85.35 / 53.98" }}
    >
      {/* Top Navy Header (matches PDF Page 1) */}
      <div className="flex shrink-0 items-center gap-3 border-b-2 border-[#1D65D1] bg-[#082764] px-4 py-2.5 text-white">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-sm border border-[#CBD5E8] bg-white p-0.5">
          <img src="/Cslogo.webp" alt="Unity Credit" className="h-full w-full object-contain" />
        </div>
        <div className="min-w-0 flex-1 space-y-1 text-center leading-none">
          <p className="truncate text-[11px] font-bold tracking-wide sm:text-[12px]">
            UNITY MUTUALLY AIDED THRIFT &amp; CREDIT
          </p>
          <p className="truncate text-[10px] font-bold tracking-wider text-white/95 sm:text-[11px]">
            CO-OPERATIVE SOCIETY LTD.
          </p>
          <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-white/90 sm:text-[9.5px]">
            MEMBERSHIP ID CARD
          </p>
        </div>
      </div>

      {/* Body */}
      <div className="relative flex min-h-0 flex-1 items-stretch gap-3.5 px-4 py-2.5">
        {/* Photo + Status */}
        <div className="flex w-[86px] shrink-0 flex-col items-center justify-between gap-1.5 sm:w-[96px]">
          <div className="flex aspect-[4/5] w-full items-center justify-center overflow-hidden rounded-sm border border-[#CBD5E8] bg-[#F4F7FC]">
            {member.photo_data_url ? (
              <img
                src={member.photo_data_url}
                alt={member.full_name}
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="text-xl font-bold text-[#1D65D1]">{initialsOf(member.full_name)}</span>
            )}
          </div>
          <span
            className={`w-full rounded-xs py-0.5 text-center text-[9.5px] font-bold uppercase tracking-wide ${
              isActive
                ? "border border-[#065F46]/40 bg-[#D1FAE5] text-[#065F46]"
                : "border border-slate-300 bg-slate-100 text-slate-700"
            }`}
          >
            {member.status}
          </span>
        </div>

        {/* Member Info + Signature + Stamp */}
        <div className="flex min-w-0 flex-1 flex-col justify-between">
          <div className="space-y-1">
            <div>
              <p className="text-[8px] font-bold uppercase tracking-wider text-[#4B5569]">Member Name</p>
              <p className="truncate text-[13.5px] font-bold uppercase leading-tight text-[#082764] sm:text-[15px]">
                {member.full_name}
              </p>
            </div>
            <div>
              <p className="text-[8px] font-bold uppercase tracking-wider text-[#4B5569]">Membership ID</p>
              <p className="text-[13px] font-bold tracking-tight text-[#1D65D1] tabular-nums sm:text-[14.5px]">
                {member.member_number}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-0.5">
              <div>
                <p className="text-[8px] font-bold uppercase tracking-wider text-[#4B5569]">Joining Date</p>
                <p className="truncate text-[11px] font-bold text-[#191B23] sm:text-[12px]">
                  {formatDate(member.joined_date)}
                </p>
              </div>
              <div>
                <p className="text-[8px] font-bold uppercase tracking-wider text-[#4B5569]">Branch</p>
                <p className="truncate text-[11px] font-bold text-[#191B23] sm:text-[12px]">
                  {member.branch_name || "Main Branch"}
                </p>
              </div>
            </div>
          </div>

          {/* Signature at bottom + Stamp on right */}
          <div className="flex items-end justify-between gap-2">
            <div className="flex w-[56%] flex-col items-center">
              <div className="flex h-6 w-full items-end justify-center">
                {member.signature_data_url ? (
                  <img
                    src={member.signature_data_url}
                    alt="Member signature"
                    className="max-h-6 w-auto object-contain"
                  />
                ) : null}
              </div>
              <div className="w-full border-t border-[#CBD5E8] pt-0.5 text-center text-[8.5px] font-normal text-[#4B5569]">
                Member Signature
              </div>
            </div>
            <div className="flex shrink-0 items-end justify-end pr-1">
              <img
                src="/society-stamp.png"
                alt="Unity Society Official Stamp"
                className="h-14 w-14 object-contain sm:h-16 sm:w-16"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="flex shrink-0 items-center justify-between bg-[#F4F7FC] px-4 py-1.5 text-[10px]">
        <span className="font-bold text-[#1D65D1]">{society.website || "www.unitycredit.in"}</span>
      </div>
    </div>
  );

  const backCard = (
    <div
      className="relative flex w-full max-w-[460px] flex-col justify-between overflow-hidden rounded-2xl border border-[#CBD5E8] bg-white shadow-[0_12px_32px_-10px_rgba(15,30,74,0.22)]"
      style={{ aspectRatio: "85.35 / 53.98" }}
    >
      {/* Top Header (matches PDF Page 2) */}
      <div className="shrink-0 bg-[#082764] px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-white sm:text-[12px]">
        OFFICIAL MEMBERSHIP VERIFICATION
      </div>

      <div className="flex min-h-0 flex-1 items-center gap-4 px-4 py-2.5">
        <div className="shrink-0 rounded-sm border border-[#CBD5E8] bg-white p-1.5">
          <img
            src={card.qr_data_url}
            alt={`QR verification code for ${member.member_number}`}
            className="h-28 w-28 object-contain sm:h-32 sm:w-32"
          />
        </div>

        <div className="min-w-0 flex-1 space-y-1.5">
          <div>
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#1D65D1] sm:text-[11.5px]">
              SCAN TO VERIFY OR PAY
            </p>
            <p className="text-[10px] leading-snug text-[#191B23] sm:text-[10.5px]">
              Use a camera to verify membership. Members can use Scan &amp; Pay in the Unity Credit member portal.
            </p>
          </div>
          <div>
            <p className="text-[8px] font-bold uppercase tracking-wider text-[#4B5569]">Card Number</p>
            <p className="text-[12px] font-bold text-[#082764] tabular-nums sm:text-[13px]">
              {card.card_number}
            </p>
          </div>
          {society.address ? (
            <div>
              <p className="text-[8px] font-bold uppercase tracking-wider text-[#4B5569]">Registered Office</p>
              <p className="line-clamp-2 text-[9px] leading-tight text-[#4B5569] sm:text-[9.5px]">{society.address}</p>
              <p className="pt-0.5 text-[9.5px] font-bold text-[#191B23] sm:text-[10px]">Ph: +91 94407 77484</p>
            </div>
          ) : (
            <div>
              <p className="text-[8px] font-bold uppercase tracking-wider text-[#4B5569]">Office Contact</p>
              <p className="text-[9.5px] font-bold text-[#191B23] sm:text-[10px]">+91 94407 77484</p>
            </div>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center justify-between border-t border-[#CBD5E8] bg-[#F4F7FC] px-4 py-1.5 text-[9.5px]">
        <span className="font-bold text-[#1D65D1]">Official Website: {society.website || "www.unitycredit.in"}</span>
        <span className="hidden text-[#4B5569] sm:inline">If found, please return to nearest branch</span>
      </div>
    </div>
  );

  if (side === "front") return frontCard;
  if (side === "back") return backCard;

  return (
    <div className="grid grid-cols-1 justify-items-center gap-4 lg:grid-cols-2">
      <div className="flex w-full flex-col items-center gap-1.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">Front Side</span>
        {frontCard}
      </div>
      <div className="flex w-full flex-col items-center gap-1.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">Back Side (QR Verification)</span>
        {backCard}
      </div>
    </div>
  );
}

export function CardSideSelect({
  sides,
  onChange,
  bulk = false,
}: {
  sides: CardSides;
  onChange: (side: CardSides) => void;
  bulk?: boolean;
}) {
  return (
    <label className="flex flex-wrap items-center gap-2 text-sm">
      Print sides
      <select
        className="h-9 rounded-md border bg-background px-2"
        value={sides}
        onChange={(e) => onChange(e.target.value as CardSides)}
      >
        <option value="front">Front only</option>
        <option value="back">Back only</option>
        <option value="both">{bulk ? "Double-sided" : "Front and back"}</option>
      </select>
      {!bulk && (
        <span className="text-xs text-muted-foreground">85.35 × 53.98 mm · Print at Actual Size (100%)</span>
      )}
    </label>
  );
}

export function IdCardPreviewDialog({
  sides,
  onSidesChange,
  open,
  onOpenChange,
  payload,
  onDownloadPdf,
  onPrintPdf,
  busyAction,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  payload: IdCardPayload | null;
  onDownloadPdf: () => Promise<void>;
  onPrintPdf: () => Promise<void>;
  busyAction: string | null;
  sides: CardSides;
  onSidesChange: (side: CardSides) => void;
}) {
  const [flipMobile, setFlipMobile] = useState<"both" | "front" | "back">("both");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl sm:max-w-[1040px]">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center justify-between gap-2 pr-6">
            <span>Membership ID Card — {payload?.member.member_number}</span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setFlipMobile((s) => (s === "both" ? "front" : s === "front" ? "back" : "both"))}
              className="lg:hidden"
            >
              <RotateCw className="mr-1.5 size-3.5" />
              {flipMobile === "both" ? "Focus Front" : flipMobile === "front" ? "Show Back" : "Show Both"}
            </Button>
          </DialogTitle>
        </DialogHeader>

        {payload && payload.card ? (
          <div className="space-y-4">
            <MembershipIdCardView payload={payload} side={flipMobile} />
            <CardSideSelect sides={sides} onChange={onSidesChange} />
            <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-3">
              <Button
                type="button"
                variant="outline"
                disabled={Boolean(busyAction)}
                onClick={() => void onPrintPdf()}
              >
                {busyAction === "print" ? (
                  <Loader2 className="mr-1.5 size-4 animate-spin" />
                ) : (
                  <Printer className="mr-1.5 size-4" />
                )}
                Print ID Card
              </Button>
              <Button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={() => void onDownloadPdf()}
              >
                {busyAction === "download" ? (
                  <Loader2 className="mr-1.5 size-4 animate-spin" />
                ) : (
                  <Download className="mr-1.5 size-4" />
                )}
                Download PDF
              </Button>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

export function IdCardQrDialog({
  open,
  onOpenChange,
  payload,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  payload: IdCardPayload | null;
}) {
  if (!payload?.card) return null;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm text-center">
        <DialogHeader>
          <DialogTitle className="flex items-center justify-center gap-2">
            <QrCode className="size-5 text-[#0039A8]" />
            Member Verification QR
          </DialogTitle>
        </DialogHeader>
        <div className="flex flex-col items-center gap-3 py-2">
          <div className="rounded-2xl border border-[#CBD5E8] bg-white p-3 shadow-xs">
            <img
              src={payload.card.qr_data_url}
              alt={`QR code for ${payload.member.member_number}`}
              className="h-56 w-56 object-contain"
            />
          </div>
          <div className="space-y-0.5">
            <p className="text-sm font-bold text-[#0F1E4A]">{payload.member.full_name}</p>
            <p className="font-mono text-xs font-semibold text-[#0039A8]">{payload.member.member_number}</p>
            <p className="text-[11px] text-[#64748B]">
              Scan with a camera to verify or use Scan &amp; Pay to send money.
            </p>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
