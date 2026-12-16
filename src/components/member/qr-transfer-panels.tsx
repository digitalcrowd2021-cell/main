import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import QRCode from "qrcode";
import jsQR from "jsqr";
import {
  Camera,
  Download,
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
  qr_token_id: string;
  member_id: string;
  account_id: string;
  full_name: string;
  member_number: string;
  masked_account_number: string;
}

const qrApi = {
  my: () =>
    apiRequest<{
      qr_transfer_enabled: boolean;
      qr_generation_enabled: boolean;
      qr_gallery_scan_enabled: boolean;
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
    apiRequest<ResolvedQrReceiver>("/member/qr/resolve", {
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
  const activeAcct = accounts.find((a) => a.savings_account_id === selectedAcctId) ?? accounts[0] ?? null;

  useEffect(() => {
    if (activeAcct?.qr_payload) {
      QRCode.toDataURL(activeAcct.qr_payload, {
        width: 320,
        margin: 2,
        color: { dark: "#0f172a", light: "#ffffff" },
      })
        .then(setQrDataUrl)
        .catch(() => setQrDataUrl(""));
    } else {
      setQrDataUrl("");
    }
  }, [activeAcct?.qr_payload]);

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
          text: `Pay ${activeAcct.member_name} (${activeAcct.masked_account_number}) via Unity Credit`,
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
        <h2>${activeAcct.member_name}</h2>
        <p>Account: ${activeAcct.masked_account_number}</p>
        <p>Member No: ${activeAcct.member_number}</p>
      </div>
      <script>window.onload=()=>window.print();</script>
    </body></html>`);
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
        {accounts.length > 1 && activeAcct && (
          <Select value={activeAcct.savings_account_id} onValueChange={setSelectedAcctId}>
            <SelectTrigger>
              <SelectValue placeholder="Select savings account" />
            </SelectTrigger>
            <SelectContent>
              {accounts.map((a) => (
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
                Savings: {activeAcct.masked_account_number} · {activeAcct.member_number}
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
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function ScanAndPayPanel({
  onResolved,
}: {
  onResolved: (receiver: ResolvedQrReceiver) => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [scanning, setScanning] = useState(false);
  const [resolving, setResolving] = useState(false);

  function stopCamera() {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setScanning(false);
  }

  useEffect(() => () => stopCamera(), []);

  async function handleDecoded(rawPayload: string, fromGallery: boolean) {
    stopCamera();
    setResolving(true);
    try {
      const resolved = await qrApi.resolve(rawPayload, fromGallery);
      toast.success(`Verified: ${resolved.full_name} (${resolved.masked_account_number})`);
      onResolved(resolved);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Invalid or unsupported QR code");
    } finally {
      setResolving(false);
    }
  }

  async function startCamera() {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      toast.error(
        "Camera scanner requires HTTPS or localhost. On this connection, please use 'Scan from Gallery' or open via https://unitycredit.in.",
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      streamRef.current = stream;
      setScanning(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
          tickScan();
        }
      });
    } catch (err: unknown) {
      const name = err && typeof err === "object" && "name" in err ? String((err as { name?: string }).name) : "";
      if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        toast.error("No camera found on this device. Please use 'Scan from Gallery' instead.");
      } else if (name === "NotReadableError" || name === "TrackStartError") {
        toast.error("Camera is busy in another app. Close the other app or use 'Scan from Gallery'.");
      } else {
        toast.error("Camera permission is required to scan QR codes. You can also choose a QR image from your gallery.");
      }
    }
  }

  function tickScan() {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !streamRef.current) return;
    if (video.readyState === video.HAVE_ENOUGH_DATA) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(img.data, img.width, img.height);
        if (code?.data) {
          void handleDecoded(code.data, false);
          return;
        }
      }
    }
    rafRef.current = requestAnimationFrame(tickScan);
  }

  function handleGalleryFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.drawImage(img, 0, 0);
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(data.data, data.width, data.height);
        if (!code?.data) {
          toast.error("No QR code detected in the selected image");
          return;
        }
        void handleDecoded(code.data, true);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      toast.error("Could not read selected image");
    };
    img.src = url;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Camera className="size-4 text-primary" /> Scan &amp; Pay
        </CardTitle>
        <CardDescription>
          Scan a Unity Credit member&apos;s QR code using your camera or select a QR image from your gallery.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {!scanning ? (
            <Button type="button" loading={resolving} onClick={() => void startCamera()}>
              <Camera className="mr-1.5 size-4" /> Open Camera Scanner
            </Button>
          ) : (
            <Button type="button" variant="destructive" onClick={stopCamera}>
              <StopCircle className="mr-1.5 size-4" /> Stop Camera
            </Button>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleGalleryFile}
          />
          <Button
            type="button"
            variant="outline"
            loading={resolving}
            onClick={() => fileInputRef.current?.click()}
          >
            <ImageIcon className="mr-1.5 size-4" /> Scan from Gallery
          </Button>
        </div>

        {scanning && (
          <div className="relative overflow-hidden rounded-xl border bg-black">
            <video ref={videoRef} playsInline muted className="aspect-square max-h-80 w-full object-cover" />
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="size-48 rounded-xl border-2 border-primary/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
            </div>
          </div>
        )}
        <canvas ref={canvasRef} className="hidden" />
      </CardContent>
    </Card>
  );
}
