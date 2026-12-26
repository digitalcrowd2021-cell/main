import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import QRCode from "qrcode";
import jsQR from "jsqr";
import { useScanCamera } from "./use-scan-camera";
import {
  Camera,
  Download,
  Flashlight,
  Image as ImageIcon,
  Printer,
  QrCode,
  RefreshCw,
  Share2,
  ShieldX,
  StopCircle,
} from "lucide-react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api";
import { getMemberToken } from "@/lib/member-api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";

export interface QrAccountItem {
  savings_account_id: string;
  account_number: string;
  masked_account_number: string;
  member_name: string;
  member_number: string;
  qr_id: string | null;
  qr_payload: string | null;
  is_active: boolean;
}

export interface ResolvedQrReceiver {
  qr_payload: string;
  from_gallery: boolean;
  accounts: { account_id: string; masked_account_number: string }[];
  qr_token_id: string;
  member_id: string;
  account_id: string;
  full_name: string;
  masked_account_number: string;
}

const qrApi = {
  my: () =>
    apiRequest<{
      qr_transfer_enabled: boolean;
      qr_generation_enabled: boolean;
      qr_gallery_scan_enabled: boolean;
      member_qr: string | null;
      accounts: QrAccountItem[];
    }>("/member/qr/my", { token: getMemberToken() }),
  regenerate: (savings_account_id: string) =>
    apiRequest<{ ok: boolean; qr_payload: string }>("/member/qr/regenerate", {
      method: "POST",
      token: getMemberToken(),
      body: { savings_account_id },
    }),
  revoke: (savings_account_id: string) =>
    apiRequest<{ ok: boolean }>("/member/qr/revoke", {
      method: "POST",
      token: getMemberToken(),
      body: { savings_account_id },
    }),
  resolve: (qr_payload: string, from_gallery = false) =>
    apiRequest<Omit<ResolvedQrReceiver, "qr_payload" | "from_gallery">>("/member/qr/resolve", {
      method: "POST",
      token: getMemberToken(),
      body: { qr_payload, from_gallery },
    }),
};

export function MyQrCodePanel() {
  const queryClient = useQueryClient();
  const qrQuery = useQuery({ queryKey: ["member-my-qr"], queryFn: qrApi.my });
  const [selectedAcctId, setSelectedAcctId] = useState<string>("");
  const [qrDataUrl, setQrDataUrl] = useState<string>("");

  const accounts = qrQuery.data?.accounts ?? [];
  const memberQr = qrQuery.data?.member_qr;
  const unified = !!memberQr && (!selectedAcctId || selectedAcctId === "member");
  const activeAcct = accounts.find((a) => a.savings_account_id === selectedAcctId) ?? accounts[0] ?? null;
  const payload = unified ? memberQr : activeAcct?.qr_payload;
  const destination = unified ? "Member ID card QR" : activeAcct?.masked_account_number;

  useEffect(() => {
    let cancelled = false;
    setQrDataUrl("");
    if (payload) {
      QRCode.toDataURL(payload, {
        width: 320,
        margin: 4,
        color: { dark: "#0f172a", light: "#ffffff" },
      })
        .then((url) => {
          if (!cancelled) setQrDataUrl(url);
        })
        .catch(() => {
          if (!cancelled) setQrDataUrl("");
        });
    }
    return () => {
      cancelled = true;
    };
  }, [payload]);

  const regenMut = useMutation({
    mutationFn: (id: string) => qrApi.regenerate(id),
    onSuccess: () => {
      toast.success("New QR code generated. Previous QR is now revoked.");
      void queryClient.invalidateQueries({ queryKey: ["member-my-qr"] });
    },
    onError: (e: Error) => toast.error(e.message || "Could not regenerate QR"),
  });

  const revokeMut = useMutation({
    mutationFn: (id: string) => qrApi.revoke(id),
    onSuccess: () => {
      toast.success("QR code revoked");
      if (memberQr) setSelectedAcctId("member");
      void queryClient.invalidateQueries({ queryKey: ["member-my-qr"] });
    },
    onError: (e: Error) => toast.error(e.message || "Could not revoke QR"),
  });

  function handleDownload() {
    if (!qrDataUrl || !activeAcct) return;
    const a = document.createElement("a");
    a.href = qrDataUrl;
    a.download = `UnityPay_${activeAcct.member_number}.png`;
    a.click();
  }

  async function handleShare() {
    if (!qrDataUrl || !activeAcct) return;
    try {
      const res = await fetch(qrDataUrl);
      const blob = await res.blob();
      const file = new File([blob], `UnityPay_${activeAcct.member_number}.png`, { type: "image/png" });
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          title: "Unity Credit Payment QR",
          text: `Pay ${activeAcct.member_name} (${destination}) via Unity Credit`,
          files: [file],
        });
      } else {
        handleDownload();
        toast.info("QR downloaded for sharing");
      }
    } catch {
      /* user cancelled */
    }
  }

  function handlePrint() {
    if (!qrDataUrl || !activeAcct) return;
    const w = window.open("", "_blank", "width=480,height=620");
    if (!w) return;
    w.document.write(`<!doctype html><html><head><title>Unity Credit QR</title><style>
      body{font-family:system-ui,sans-serif;text-align:center;padding:32px;color:#0f172a}
      .card{border:2px solid #1e293b;border-radius:16px;padding:24px;max-width:340px;margin:0 auto}
      img{width:240px;height:240px}
      h2{margin:8px 0 4px;font-size:18px}
      p{margin:2px 0;color:#475569;font-size:13px}
    </style></head><body>
      <div class="card">
        <p style="font-weight:700;letter-spacing:.05em;color:#1e3a8a">UNITY CREDIT</p>
        <img src="${qrDataUrl}" />
        <h2></h2>
        <p id="destination"></p>
        <p id="number"></p>
      </div>
      <script>window.onload=()=>window.print();</script>
    </body></html>`);
    w.document.querySelector("h2")!.textContent = activeAcct.member_name;
    w.document.getElementById("destination")!.textContent = destination ?? "";
    w.document.getElementById("number")!.textContent = activeAcct.member_number;
    w.document.close();
  }

  if (qrQuery.isLoading) return <Skeleton className="h-80 w-full rounded-xl" />;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <QrCode className="size-4 text-primary" /> My Unity Pay QR Code
        </CardTitle>
        <CardDescription>
          Share this QR code to receive instant internal transfers from other Unity Credit members.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {(memberQr ? accounts.some((a) => a.is_active) : accounts.length > 1) && activeAcct && (
          <Select value={unified ? "member" : activeAcct.savings_account_id} onValueChange={setSelectedAcctId}>
            <SelectTrigger>
              <SelectValue placeholder="Select savings account" />
            </SelectTrigger>
            <SelectContent>
              {memberQr && <SelectItem value="member">Member ID card QR · All eligible accounts</SelectItem>}
              {accounts
                .filter((a) => !memberQr || a.is_active)
                .map((a) => (
                  <SelectItem key={a.savings_account_id} value={a.savings_account_id}>
                    {a.masked_account_number}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        )}

        {!activeAcct ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No active savings account found.</p>
        ) : (
          <div className="flex flex-col items-center gap-4 rounded-xl border bg-background p-5 text-center">
            <div className="flex items-center gap-2">
              <img src="/Cslogo.webp" alt="Unity" className="size-6 object-contain" />
              <span className="text-xs font-bold uppercase tracking-wider text-primary">Unity Credit Pay</span>
            </div>

            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt="Member Payment QR"
                className="size-56 rounded-lg border bg-white p-2 shadow-sm"
              />
            ) : (
              <div className="flex size-56 flex-col items-center justify-center rounded-lg border border-dashed text-xs text-muted-foreground">
                <ShieldX className="mb-2 size-6" />
                QR is revoked or disabled
              </div>
            )}

            <div>
              <p className="font-semibold text-foreground">{activeAcct.member_name}</p>
              <p className="text-xs text-muted-foreground">
                {destination} · {activeAcct.member_number}
              </p>
            </div>

            <div className="flex flex-wrap justify-center gap-2">
              <Button size="sm" variant="outline" disabled={!qrDataUrl} onClick={handleDownload}>
                <Download className="mr-1.5 size-3.5" /> Download
              </Button>
              <Button size="sm" variant="outline" disabled={!qrDataUrl} onClick={() => void handleShare()}>
                <Share2 className="mr-1.5 size-3.5" /> Share
              </Button>
              <Button size="sm" variant="outline" disabled={!qrDataUrl} onClick={handlePrint}>
                <Printer className="mr-1.5 size-3.5" /> Print
              </Button>
            </div>

            {unified ? (
              <p className="text-xs text-muted-foreground">
                The sender chooses an eligible savings account in Scan &amp; Pay. Contact your branch to replace
                this card QR.
              </p>
            ) : (
              <div className="flex flex-wrap justify-center gap-2 border-t pt-3">
                <Button
                  size="sm"
                  variant="secondary"
                  loading={regenMut.isPending}
                  onClick={() => regenMut.mutate(activeAcct.savings_account_id)}
                >
                  <RefreshCw className="mr-1.5 size-3.5" /> Regenerate QR
                </Button>
                {activeAcct.is_active && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive"
                    loading={revokeMut.isPending}
                    onClick={() => revokeMut.mutate(activeAcct.savings_account_id)}
                  >
                    Revoke QR
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function ScanAndPayPanel({
  onResolved,
  autoStartCamera = false,
}: {
  onResolved: (receiver: ResolvedQrReceiver) => void;
  autoStartCamera?: boolean;
}) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const active = useRef(false);
  const autoStarted = useRef(false);
  const [resolving, setResolving] = useState(false);
  const scanner = useScanCamera((payload) => void handleDecoded(payload, false));

  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);

  useEffect(() => {
    if (autoStartCamera && !autoStarted.current) {
      autoStarted.current = true;
      scanner.start();
    }
  }, [autoStartCamera, scanner]);

  async function handleDecoded(rawPayload: string, fromGallery: boolean) {
    if (!active.current) return;
    setResolving(true);
    try {
      const payload = rawPayload.trim();
      if (payload.length < 10 || payload.length > 500) {
        throw new Error("Invalid QR code. Scan a Unity Credit member payment QR.");
      }
      // Only the server verifies the signature, active account and eligible recipient.
      const resolved = await qrApi.resolve(payload, fromGallery);
      if (!active.current) return;
      toast.success(`Verified: ${resolved.full_name} (${resolved.masked_account_number})`);
      onResolved({ ...resolved, qr_payload: payload, from_gallery: fromGallery });
    } catch (err) {
      if (active.current) toast.error(err instanceof Error ? err.message : "Invalid or unsupported QR code");
    } finally {
      if (active.current) setResolving(false);
    }
  }

  async function handleGalleryFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    scanner.stop();
    setResolving(true);
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      if (!active.current) return;
      const canvas = document.createElement("canvas");
      const scale = Math.min(1, 2048 / Math.max(img.width, img.height));
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Image unavailable");
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(data.data, data.width, data.height);
      if (!code?.data) toast.error("No QR code detected in the selected image");
      else await handleDecoded(code.data, true);
    } catch {
      if (active.current) toast.error("Could not read selected image");
    } finally {
      URL.revokeObjectURL(url);
      if (active.current) setResolving(false);
    }
  }

  return (
    <div className="rounded-xl border border-[#C4C5D7] bg-white p-4 flex flex-col gap-3 shadow-xs">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <QrCode className="size-5 text-[#1D4ED8]" />
          <h2 className="text-base font-semibold text-[#0B1C30]">Scan Member QR</h2>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-[#EFEFFF] px-2.5 py-0.5 text-xs font-semibold text-[#1D4ED8]">
          {scanner.phase === "live" || scanner.phase === "starting" ? "Camera Active" : "Ready"}
        </span>
      </div>

      {/* 4:3 Camera Viewfinder */}
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-[#C4C5D7] bg-[#0B1C30]">
        {scanner.phase !== "idle" ? (
          <video
            ref={scanner.videoRef}
            playsInline
            muted
            autoPlay
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-gradient-to-b from-[#0B1C30] to-[#102034] p-4 text-center text-white">
            {scanner.blocked ? (
              <Button type="button" onClick={() => void scanner.openSettings()} className="rounded-full bg-[#1D4ED8] text-white">
                Open Camera Settings
              </Button>
            ) : (
              <Button type="button" loading={resolving} onClick={scanner.start} className="rounded-full bg-[#1D4ED8] text-white hover:bg-[#1E40AF]">
                <Camera className="mr-1.5 size-4" /> Open Camera Scanner
              </Button>
            )}
          </div>
        )}

        {/* Corner Target Reticle */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="relative h-40 w-40">
            <span className="absolute left-0 top-0 h-6 w-6 rounded-tl-sm border-l-4 border-t-4 border-white" />
            <span className="absolute right-0 top-0 h-6 w-6 rounded-tr-sm border-r-4 border-t-4 border-white" />
            <span className="absolute bottom-0 left-0 h-6 w-6 rounded-bl-sm border-b-4 border-l-4 border-white" />
            <span className="absolute bottom-0 right-0 h-6 w-6 rounded-br-sm border-b-4 border-r-4 border-white" />
          </div>
        </div>

        {/* Floating Torch & Stop Controls */}
        <div className="absolute right-2 top-2 flex items-center gap-1.5">
          {scanner.torch !== null && (
            <button
              type="button"
              aria-label="Toggle flashlight"
              aria-pressed={scanner.torch}
              onClick={() => void scanner.toggleTorch()}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0B1C30]/75 text-white transition-opacity hover:opacity-90"
            >
              <Flashlight className="size-4" />
            </button>
          )}
          {scanner.phase !== "idle" && (
            <button
              type="button"
              aria-label="Stop camera"
              onClick={scanner.stop}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-red-600/90 text-white transition-opacity hover:opacity-90"
            >
              <StopCircle className="size-4" />
            </button>
          )}
        </div>
      </div>

      {scanner.error && (
        <p role="alert" className="text-xs font-medium text-[#BA1A1A]">
          {scanner.error}
        </p>
      )}
      {scanner.phase === "starting" && (
        <p role="status" className="text-xs text-[#434655]">
          Starting camera...
        </p>
      )}

      <p className="text-xs text-[#434655]">
        Scan a Unity Credit member&apos;s QR code using your camera or select a QR image from your gallery.
      </p>

      <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleGalleryFile} />
      <Button
        type="button"
        variant="outline"
        loading={resolving}
        onClick={() => {
          scanner.stop();
          fileInputRef.current?.click();
        }}
        className="w-full rounded-full border-[#C4C5D7] bg-white font-semibold text-[#0B1C30] hover:bg-[#EFF4FF]"
      >
        <ImageIcon className="mr-1.5 size-4 text-[#1D4ED8]" /> Scan from Gallery
      </Button>
    </div>
  );
}
