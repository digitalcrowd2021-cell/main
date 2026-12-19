import { useEffect, useRef, useState } from "react";
import { Download, Eye, Printer, X } from "lucide-react";
import { toast } from "sonner";
import { MemberPicker, type MemberRow } from "@/components/member-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  downloadBlobFile,
  printPdfBlob,
  staffIdCardApi,
  type CardSides,
  type SheetOptions,
} from "@/lib/id-cards.functions";
import { CardSideSelect } from "./membership-id-card-view";

// Render the actual output, including partial sheets. Only keep one page
// on the canvas so that previewing many members also works on small devices.
function SheetPreview({ blob, total }: { blob: Blob; total: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [document, setDocument] = useState<import("pdfjs-dist").PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(1);
  const [error, setError] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let disposed = false;
    let dispose = () => {};
    async function load() {
      setError(false);
      setDocument(null);
      setReady(false);
      const [pdfjs, worker, data] = await Promise.all([
        import("pdfjs-dist"),
        import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
        blob.arrayBuffer(),
      ]);
      if (disposed) return;
      pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
      const task = pdfjs.getDocument({ data, useSystemFonts: true });
      dispose = () => {
        void task.destroy();
      };
      const doc = await task.promise;
      if (!disposed) setDocument(doc);
    }
    void load().catch(() => {
      if (!disposed) setError(true);
    });
    return () => {
      disposed = true;
      dispose();
    };
  }, [blob]);

  useEffect(() => {
    if (!document) return;
    let disposed = false;
    let render: import("pdfjs-dist").RenderTask | undefined;
    setReady(false);
    async function draw(doc: import("pdfjs-dist").PDFDocumentProxy) {
      const sheet = await doc.getPage(page);
      if (disposed || !canvas.current) return;
      const viewport = sheet.getViewport({ scale: 1.6 });
      canvas.current.width = Math.ceil(viewport.width);
      canvas.current.height = Math.ceil(viewport.height);
      render = sheet.render({ canvas: canvas.current, viewport });
      await render.promise;
      if (!disposed) setReady(true);
    }
    void draw(document).catch(() => {
      if (!disposed) setError(true);
    });
    return () => {
      disposed = true;
      render?.cancel();
    };
  }, [document, page]);

  if (error) return <p role="alert">Could not display the preview. Download the PDF to review it.</p>;
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
          Previous
        </Button>
        <span className="text-xs">
          Page {page} of {total}
        </span>
        <Button variant="outline" size="sm" disabled={page >= total} onClick={() => setPage(page + 1)}>
          Next
        </Button>
      </div>
      <div className="relative aspect-[210/297] bg-white shadow-sm">
        {!ready && <p className="absolute inset-0 grid place-items-center text-sm text-slate-600">Rendering…</p>}
        <canvas ref={canvas} aria-label="A4 print preview" className="w-full" hidden={!ready} />
      </div>
    </div>
  );
}

function PrintConfiguration({ cancel }: { cancel: () => void }) {
  const [layout, setLayout] = useState<SheetOptions["layout"]>("paired");
  const [quantity, setQuantity] = useState("4");
  const [custom, setCustom] = useState("5");
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [sides, setSides] = useState<CardSides>("both");
  const [flip, setFlip] = useState<SheetOptions["flip"]>("long");
  const [guides, setGuides] = useState(true);
  const [busy, setBusy] = useState<SheetOptions["mode"] | null>(null);
  const [preview, setPreview] = useState<{ key: string; blob: Blob } | null>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const paired = layout === "paired";
  const perPage = paired ? 4 : Number(quantity === "custom" ? custom : quantity);
  const valid = Number.isInteger(perPage) && perPage >= 1 && perPage <= 10;
  const ids = members.map((member) => member.id);
  const options: Omit<SheetOptions, "mode"> = {
    ids,
    layout,
    perPage,
    sides: paired ? "both" : sides,
    flip,
    guides,
  };
  const key = JSON.stringify(options);
  const sheets = valid ? Math.ceil(ids.length / perPage) : 0;
  const pages = sheets * (!paired && sides === "both" ? 2 : 1);
  const disabled = !valid || !ids.length || !!busy;

  async function output(mode: SheetOptions["mode"]) {
    if (disabled) return;
    setBusy(mode);
    try {
      const blob = await staffIdCardApi.sheets({ ...options, mode });
      if (!mounted.current) return;
      if (mode === "preview") setPreview({ key, blob });
      if (mode === "download") downloadBlobFile(blob, "Unity_ID_Cards_A4.pdf");
      if (mode === "print") printPdfBlob(blob, "a4");
    } catch (e) {
      setPreview(null);
      toast.error(e instanceof Error ? e.message : "Unable to prepare ID cards");
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <div className="grid min-h-0 gap-5 overflow-y-auto px-1 pb-2 md:grid-cols-2">
        <fieldset disabled={!!busy} className="min-w-0 space-y-5">
          <div className="space-y-2">
            <h3 className="text-sm font-semibold">1. A4 layout</h3>
            <div className="flex flex-wrap gap-1.5">
              <Button
                size="sm"
                variant={paired ? "default" : "outline"}
                aria-pressed={paired}
                onClick={() => setLayout("paired")}
              >
                4 members per page
              </Button>
              <Button
                size="sm"
                variant={paired ? "outline" : "default"}
                aria-pressed={!paired}
                onClick={() => setLayout("separate")}
              >
                Other layouts
              </Button>
            </div>
            {paired ? (
              <p className="text-sm text-muted-foreground">
                Each row shows one member’s front on the left and matching back on the right.
              </p>
            ) : (
              <>
                <p className="text-sm">Cards per A4 page</p>
                <div className="flex flex-wrap gap-1.5">
                  {["1", "2", "3", "4", "6", "8", "10", "custom"].map((n) => (
                    <Button
                      key={n}
                      size="sm"
                      variant={quantity === n ? "default" : "outline"}
                      aria-pressed={quantity === n}
                      onClick={() => setQuantity(n)}
                    >
                      {n === "custom" ? "Custom" : n === "1" ? "1 card" : n + " cards"}
                    </Button>
                  ))}
                </div>
                {quantity === "custom" && (
                  <Input
                    aria-label="Custom cards per page"
                    type="number"
                    min={1}
                    max={10}
                    step={1}
                    value={custom}
                    onChange={(e) => setCustom(e.target.value)}
                  />
                )}
                {!valid && (
                  <p role="alert" className="text-xs text-destructive">
                    Choose a whole number from 1 to 10 to fit A4.
                  </p>
                )}
              </>
            )}
          </div>
          <div className="space-y-2">
            <h3 className="text-sm font-semibold">2. Select members</h3>
            {ids.length < 100 ? (
              <MemberPicker
                multiple
                excludeIds={ids}
                onChange={(_, row) => {
                  if (row) setMembers((list) => (list.some((m) => m.id === row.id) ? list : [...list, row]));
                }}
              />
            ) : (
              <p className="text-sm">100 members selected. Start a new batch for additional cards.</p>
            )}
            <ul className="max-h-36 divide-y overflow-auto">
              {members.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-2 py-1 text-sm">
                  <span className="min-w-0 break-words">
                    {m.full_name} · {m.member_number}
                  </span>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={"Remove " + m.member_number}
                    onClick={() => setMembers(members.filter((member) => member.id !== m.id))}
                  >
                    <X className="size-4" />
                  </Button>
                </li>
              ))}
            </ul>
          </div>
          <div className="space-y-3 text-sm">
            <h3 className="font-semibold">3. Print configuration</h3>
            {!paired && <CardSideSelect sides={sides} onChange={setSides} bulk />}
            {!paired && sides !== "front" && (
              <label className="flex flex-wrap items-center gap-2">
                Flip on
                <select
                  className="h-9 rounded-md border bg-background px-2"
                  value={flip}
                  onChange={(e) => setFlip(e.target.value as SheetOptions["flip"])}
                >
                  <option value="long">Long edge</option>
                  <option value="short">Short edge</option>
                </select>
              </label>
            )}
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={guides} onChange={(e) => setGuides(e.target.checked)} />
              Show cutting guidelines
            </label>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Use A4 portrait at Actual Size (100%).{" "}
              {paired
                ? "Print single-sided with one PDF page per sheet. Turn off Fit to Page."
                : sides !== "front" && "Match the printer flip setting to the selected edge."}
            </p>
          </div>
        </fieldset>
        <section className="min-w-0 space-y-3 rounded-lg bg-muted/50 p-3">
          <h3 className="text-sm font-semibold">4. A4 print preview</h3>
          <p className="text-sm" aria-live="polite">
            {ids.length} selected · {pages} {pages === 1 ? "page" : "pages"} · {sheets}{" "}
            {sheets === 1 ? "sheet" : "sheets"}
          </p>
          <Button variant="outline" size="sm" disabled={disabled} onClick={() => void output("preview")}>
            <Eye className="mr-2 size-4" /> {busy === "preview" ? "Preparing…" : "Preview PDF"}
          </Button>
          {preview?.key === key ? (
            <SheetPreview blob={preview.blob} total={pages} />
          ) : (
            <p className="rounded border border-dashed p-6 text-center text-sm text-muted-foreground">
              {ids.length
                ? "Preview the selected cards before printing."
                : "Select members with active ID cards to preview the sheets."}
            </p>
          )}
        </section>
      </div>
      <div className="flex flex-wrap justify-end gap-2 border-t pt-3">
        <Button variant="ghost" onClick={cancel}>
          Cancel
        </Button>
        <Button variant="outline" disabled={disabled} onClick={() => void output("download")}>
          <Download className="mr-2 size-4" /> Download PDF
        </Button>
        <Button disabled={disabled} onClick={() => void output("print")}>
          <Printer className="mr-2 size-4" /> Print ID Cards
        </Button>
      </div>
    </>
  );
}

export function IdCardPrinting() {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <Printer className="mr-1.5 size-4" /> Print ID Cards
      </Button>
      <DialogContent
        onEscapeKeyDown={(event) => {
          if (document.activeElement?.matches('input[role="combobox"][aria-expanded="true"]'))
            event.preventDefault();
        }}
        className="max-h-[94dvh] w-[96vw] max-w-4xl grid-rows-[auto_minmax(0,1fr)_auto] gap-3 overflow-hidden p-4 sm:p-6"
      >
        <DialogHeader>
          <DialogTitle>ID Card Printing</DialogTitle>
          <DialogDescription>A4 · 210 × 297 mm · Each card is 85.35 × 53.98 mm</DialogDescription>
        </DialogHeader>
        <PrintConfiguration cancel={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}
