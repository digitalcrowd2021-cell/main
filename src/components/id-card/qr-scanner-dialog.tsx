import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import jsQR from "jsqr";
import { Camera, CameraOff, ImageUp, Keyboard, Loader2, QrCode } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { extractQrTokenFromScan } from "@/lib/id-cards.functions";

export function QrScannerDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const navigate = useNavigate();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const handledRef = useRef(false);

  const [cameraState, setCameraState] = useState<"idle" | "starting" | "active" | "error">("idle");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualInput, setManualInput] = useState("");
  const [manualError, setManualError] = useState<string | null>(null);

  function stopCamera() {
    if (rafRef.current != null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }

  function handleDetectedValue(raw: string) {
    if (handledRef.current) return;
    const token = extractQrTokenFromScan(raw);
    if (!token) {
      toast.error("Invalid QR code. Please scan an official Unity Credit Member ID QR.");
      return;
    }
    handledRef.current = true;
    stopCamera();
    onOpenChange(false);
    void navigate({ to: "/verify/member/$token", params: { token } });
  }

  async function startCamera() {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setCameraState("error");
      setCameraError("Camera API is unavailable in this browser. Use QR image upload or external scanner below.");
      return;
    }
    setCameraState("starting");
    setCameraError(null);
    handledRef.current = false;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) return;
      video.srcObject = stream;
      await video.play();
      setCameraState("active");

      const tick = () => {
        if (!videoRef.current || !canvasRef.current || handledRef.current) return;
        const v = videoRef.current;
        if (v.readyState >= 2 && v.videoWidth > 0 && v.videoHeight > 0) {
          const canvas = canvasRef.current;
          canvas.width = v.videoWidth;
          canvas.height = v.videoHeight;
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const code = jsQR(imgData.data, imgData.width, imgData.height, {
              inversionAttempts: "dontInvert",
            });
            if (code?.data) {
              handleDetectedValue(code.data);
              return;
            }
          }
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch (err) {
      setCameraState("error");
      const msg = err instanceof Error ? err.message : "Camera permission denied or no camera detected.";
      setCameraError(msg);
    }
  }

  useEffect(() => {
    if (open) {
      handledRef.current = false;
      setManualInput("");
      setManualError(null);
      void startCamera();
    } else {
      stopCamera();
      setCameraState("idle");
    }
    return () => stopCamera();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  async function handleImageUpload(file: File | undefined) {
    if (!file) return;
    try {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas unavailable");
      ctx.drawImage(bitmap, 0, 0);
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(imgData.data, imgData.width, imgData.height, {
        inversionAttempts: "attemptBoth",
      });
      if (!code?.data) {
        toast.error("No QR code could be detected in that image. Try a clearer photo.");
        return;
      }
      handleDetectedValue(code.data);
    } catch {
      toast.error("Could not read QR code from the uploaded image.");
    }
  }

  function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    const token = extractQrTokenFromScan(manualInput);
    if (!token) {
      setManualError("Enter a valid Unity Member QR URL or verification token.");
      return;
    }
    setManualError(null);
    handleDetectedValue(token);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <QrCode className="size-5 text-[#0039A8]" />
            Scan Member Verification QR
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {/* Live Camera Viewport */}
          <div className="relative aspect-video w-full overflow-hidden rounded-xl border bg-[#0F1E4A] text-white">
            <video
              ref={videoRef}
              playsInline
              muted
              className={`h-full w-full object-cover ${cameraState === "active" ? "opacity-100" : "opacity-0"}`}
            />
            <canvas ref={canvasRef} className="hidden" />

            {cameraState === "active" && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="h-44 w-44 rounded-2xl border-2 border-emerald-400/90 shadow-[0_0_0_9999px_rgba(15,30,74,0.45)]" />
              </div>
            )}

            {cameraState === "starting" && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-xs text-blue-100">
                <Loader2 className="size-6 animate-spin" />
                <span>Starting camera…</span>
              </div>
            )}

            {cameraState === "error" && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center">
                <CameraOff className="size-7 text-amber-300" />
                <p className="text-xs text-blue-100">{cameraError}</p>
                <Button type="button" size="sm" variant="secondary" onClick={() => void startCamera()}>
                  <Camera className="mr-1.5 size-3.5" /> Retry Camera
                </Button>
              </div>
            )}
          </div>

          {/* QR Image Upload Fallback */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-muted/30 p-3">
            <div className="text-xs text-muted-foreground">
              <p className="font-semibold text-foreground">Upload QR Image</p>
              <p>Use a screenshot or photo if no camera is attached.</p>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border bg-white px-3 py-1.5 text-xs font-semibold text-[#0F1E4A] shadow-2xs hover:bg-slate-50">
              <ImageUp className="size-3.5 text-[#0039A8]" />
              <span>Choose Image</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  void handleImageUpload(f);
                }}
              />
            </label>
          </div>

          {/* External Scanner / Manual Token */}
          <form onSubmit={handleManualSubmit} className="space-y-1.5">
            <label className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <Keyboard className="size-3.5" />
              External QR Scanner or Verification Link
            </label>
            <div className="flex gap-2">
              <Input
                value={manualInput}
                onChange={(e) => {
                  setManualInput(e.target.value);
                  if (manualError) setManualError(null);
                }}
                placeholder="Scan with USB scanner or paste /verify/member/..."
              />
              <Button type="submit" size="sm">
                Verify
              </Button>
            </div>
            {manualError && <p className="text-xs text-destructive">{manualError}</p>}
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
