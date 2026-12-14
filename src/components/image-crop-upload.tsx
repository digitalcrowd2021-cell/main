import { useEffect, useRef, useState } from "react";
import { Crop, Trash2, Upload, ZoomIn } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";

const MAX_BYTES = 2 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/jpg", "image/png"]);

export function ImageCropUpload({
  label,
  description,
  value,
  onChange,
  aspectRatio,
  outputWidth = 420,
  preservePng = false,
  disabled = false,
  variant = "photo",
}: {
  label: string;
  description: string;
  value: string | null | undefined;
  onChange: (dataUrl: string | null) => void | Promise<void>;
  aspectRatio: number;
  outputWidth?: number;
  preservePng?: boolean;
  disabled?: boolean;
  variant?: "photo" | "signature";
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const [cropOpen, setCropOpen] = useState(false);
  const [rawImg, setRawImg] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);

  const outputHeight = Math.round(outputWidth / aspectRatio);

  const handleFile = (file: File) => {
    if (!ALLOWED_TYPES.has(file.type.toLowerCase())) {
      toast.error("Only JPG, JPEG, or PNG images are supported");
      return;
    }
    if (file.size > MAX_BYTES) {
      toast.error("Image must be 2 MB or smaller");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        setRawImg(img);
        setZoom(1);
        setOffsetX(0);
        setOffsetY(0);
        setCropOpen(true);
      };
      img.onerror = () => toast.error("Could not decode the selected image");
      img.src = String(reader.result);
    };
    reader.onerror = () => toast.error("Could not read the selected file");
    reader.readAsDataURL(file);
  };

  useEffect(() => {
    if (!cropOpen || !rawImg || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    canvas.width = outputWidth;
    canvas.height = outputHeight;
    ctx.clearRect(0, 0, outputWidth, outputHeight);
    if (!preservePng) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, outputWidth, outputHeight);
    }

    const baseScale = (preservePng ? Math.min : Math.max)(
      outputWidth / rawImg.width,
      outputHeight / rawImg.height,
    );
    const scale = baseScale * zoom;
    const drawW = rawImg.width * scale;
    const drawH = rawImg.height * scale;
    const maxPanX = Math.max(0, (drawW - outputWidth) / 2);
    const maxPanY = Math.max(0, (drawH - outputHeight) / 2);
    const dx = (outputWidth - drawW) / 2 + (offsetX / 100) * maxPanX;
    const dy = (outputHeight - drawH) / 2 + (offsetY / 100) * maxPanY;
    ctx.drawImage(rawImg, dx, dy, drawW, drawH);
  }, [canvas, cropOpen, rawImg, zoom, offsetX, offsetY, outputWidth, outputHeight, preservePng]);

  const applyCrop = async () => {
    if (!canvas || canvas.width !== outputWidth) return;
    const mime = preservePng ? "image/png" : "image/jpeg";
    const dataUrl = canvas.toDataURL(mime, 0.92);
    setCropOpen(false);
    setRawImg(null);
    await onChange(dataUrl);
  };

  return (
    <div className="rounded-lg border bg-card p-4">
      <div className="mb-3">
        <p className="text-sm font-semibold">{label}</p>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div
          className={`flex shrink-0 items-center justify-center overflow-hidden rounded-md border bg-white ${
            variant === "photo" ? "h-28 w-24" : "h-24 w-60 max-w-full"
          }`}
        >
          {value ? (
            <img src={value} alt={label} className="h-full w-full object-contain" />
          ) : (
            <span className="px-2 text-center text-[11px] text-muted-foreground">
              {variant === "photo" ? "No Photo" : "No Signature"}
            </span>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <input
            ref={inputRef}
            type="file"
            accept=".jpg,.jpeg,.png,image/jpeg,image/png"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFile(f);
              if (inputRef.current) inputRef.current.value = "";
            }}
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
          >
            <Upload className="mr-1.5 size-3.5" />
            {value ? "Replace" : "Upload"}
          </Button>
          {value && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={disabled}
              onClick={() => void onChange(null)}
            >
              <Trash2 className="mr-1.5 size-3.5" /> Remove
            </Button>
          )}
        </div>
      </div>

      <Dialog
        open={cropOpen}
        onOpenChange={(open) => {
          setCropOpen(open);
          if (!open) setRawImg(null);
        }}
      >
        <DialogContent className="max-w-lg max-h-[92dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Crop className="size-4 text-primary" /> Crop {label}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex justify-center rounded-md border bg-muted/40 p-3">
              <canvas ref={setCanvas} className="max-h-64 w-auto max-w-full rounded border bg-white shadow-sm" />
            </div>
            <div className="space-y-2.5 text-xs">
              <div className="flex items-center gap-3">
                <Label className="flex w-20 items-center gap-1">
                  <ZoomIn className="size-3.5" /> Zoom
                </Label>
                <input
                  type="range"
                  min={1}
                  max={3}
                  step={0.05}
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  className="w-full"
                />
              </div>
              <div className="flex items-center gap-3">
                <Label className="w-20">Horizontal</Label>
                <input
                  type="range"
                  min={-100}
                  max={100}
                  step={2}
                  value={offsetX}
                  onChange={(e) => setOffsetX(Number(e.target.value))}
                  className="w-full"
                />
              </div>
              <div className="flex items-center gap-3">
                <Label className="w-20">Vertical</Label>
                <input
                  type="range"
                  min={-100}
                  max={100}
                  step={2}
                  value={offsetY}
                  onChange={(e) => setOffsetY(Number(e.target.value))}
                  className="w-full"
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setCropOpen(false)}>
              Cancel
            </Button>
            <Button type="button" onClick={applyCrop}>
              Save Cropped Image
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
