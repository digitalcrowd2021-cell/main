import { useEffect, useRef, useState } from "react";
import { ChevronDown, Download, Eye, FileText, Loader2, Printer } from "lucide-react";
import { toast } from "sonner";
import { API_BASE_URL, getStoredToken } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type DocMode = "prefilled" | "blank";
type DocAction = "preview" | "print" | "download";

export function LoanDocumentsMenu({
  loanId,
  loanNumber,
}: {
  loanId: string;
  loanNumber: string;
}) {
  const [busy, setBusy] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState<DocMode>("prefilled");
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  async function fetchPdfBlob(mode: DocMode, action: DocAction): Promise<Blob> {
    const token = getStoredToken();
    const disposition = action === "download" ? "attachment" : "inline";
    const path =
      mode === "blank"
        ? `/loans/documents/blank/pdf?disposition=${disposition}&action=${action}`
        : `/loans/${loanId}/documents/pdf?mode=prefilled&disposition=${disposition}&action=${action}`;

    const res = await fetch(`${API_BASE_URL}${path}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: "include",
    });
    if (!res.ok) {
      let msg = `Failed to generate Loan Documents (${res.status})`;
      try {
        const j = await res.json();
        if (j?.error) msg = j.error;
      } catch {
        /* ignore */
      }
      throw new Error(msg);
    }
    return await res.blob();
  }

  async function handleAction(mode: DocMode, action: DocAction) {
    if (busy) return;
    setBusy(true);
    try {
      const blob = await fetchPdfBlob(mode, action);
      const url = URL.createObjectURL(blob);
      const fileName =
        mode === "blank" ? "Unity_Loan_Documents_Blank.pdf" : `Unity_Loan_Documents_${loanNumber}.pdf`;

      if (action === "download") {
        const a = document.createElement("a");
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
        toast.success(`Downloaded ${fileName}`);
      } else if (action === "print") {
        const win = window.open(url, "_blank");
        if (win) {
          win.addEventListener("load", () => {
            try {
              win.focus();
              win.print();
            } catch {
              /* ignore */
            }
          });
        } else {
          // Fallback to preview dialog if popup blocked
          if (previewUrl) URL.revokeObjectURL(previewUrl);
          setPreviewUrl(url);
          setPreviewMode(mode);
          setPreviewOpen(true);
        }
      } else {
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        setPreviewUrl(url);
        setPreviewMode(mode);
        setPreviewOpen(true);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to generate Loan Documents");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" disabled={busy}>
            {busy ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : <FileText className="mr-1.5 size-4" />}
            Loan Documents
            <ChevronDown className="ml-1.5 size-3.5" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuLabel>Pre-filled ({loanNumber})</DropdownMenuLabel>
          <DropdownMenuItem onClick={() => void handleAction("prefilled", "preview")}>
            <Eye className="mr-2 size-4" /> Preview Pre-filled Documents
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => void handleAction("prefilled", "print")}>
            <Printer className="mr-2 size-4" /> Print Pre-filled Documents
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => void handleAction("prefilled", "download")}>
            <Download className="mr-2 size-4" /> Download Pre-filled PDF
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuLabel>Blank Official Forms</DropdownMenuLabel>
          <DropdownMenuItem onClick={() => void handleAction("blank", "preview")}>
            <Eye className="mr-2 size-4" /> Preview Blank Documents
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => void handleAction("blank", "print")}>
            <Printer className="mr-2 size-4" /> Print Blank Documents
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => void handleAction("blank", "download")}>
            <Download className="mr-2 size-4" /> Download Blank PDF
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>
              Loan Documentation — {previewMode === "blank" ? "Blank Forms (3 Pages)" : `${loanNumber} (3 Pages)`}
            </DialogTitle>
          </DialogHeader>
          {previewUrl && (
            <iframe
              ref={iframeRef}
              src={previewUrl}
              title="Loan Documentation PDF Preview"
              className="h-[70vh] w-full rounded-md border"
            />
          )}
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                try {
                  iframeRef.current?.contentWindow?.focus();
                  iframeRef.current?.contentWindow?.print();
                } catch {
                  if (previewUrl) window.open(previewUrl, "_blank");
                }
              }}
            >
              <Printer className="mr-1.5 size-4" /> Print
            </Button>
            <Button
              onClick={() => {
                if (!previewUrl) return;
                const a = document.createElement("a");
                a.href = previewUrl;
                a.download =
                  previewMode === "blank"
                    ? "Unity_Loan_Documents_Blank.pdf"
                    : `Unity_Loan_Documents_${loanNumber}.pdf`;
                document.body.appendChild(a);
                a.click();
                a.remove();
              }}
            >
              <Download className="mr-1.5 size-4" /> Download PDF
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
