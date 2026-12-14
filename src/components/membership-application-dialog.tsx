import { useEffect, useState } from "react";
import { AlertTriangle, Download, FileText, Pencil, Printer, X } from "lucide-react";
import { toast } from "sonner";
import { API_BASE_URL, api, getStoredToken } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export type MembershipApplicationMeta = {
  memberId: string;
  memberNumber: string;
  fullName: string;
  applicationNumber: string | null;
  missingFields: string[];
};

export async function fetchMembershipApplicationPdfBlob(
  memberId: string,
  mode: "preview" | "download" | "print",
): Promise<Blob> {
  const token = getStoredToken();
  const res = await fetch(`${API_BASE_URL}/members/${encodeURIComponent(memberId)}/application-pdf?mode=${mode}`, {
    method: "GET",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    credentials: "include",
  });
  if (!res.ok) {
    let msg = `Failed to generate Membership Application PDF (${res.status})`;
    try {
      const json = (await res.json()) as { error?: string; message?: string };
      if (json.error || json.message) msg = json.error || json.message || msg;
    } catch {
      // ignore non-json error body
    }
    throw new Error(msg);
  }
  return res.blob();
}

export async function downloadMembershipApplicationPdf(memberId: string, memberNumber?: string): Promise<void> {
  const blob = await fetchMembershipApplicationPdfBlob(memberId, "download");
  const url = URL.createObjectURL(blob);
  const safeNo = String(memberNumber || "MEMBER").replace(/[^a-zA-Z0-9._-]+/g, "-");
  const a = document.createElement("a");
  a.href = url;
  a.download = `Membership_Application_${safeNo}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5_000);
}

export async function printMembershipApplicationPdf(memberId: string): Promise<void> {
  const blob = await fetchMembershipApplicationPdfBlob(memberId, "print");
  const url = URL.createObjectURL(blob);
  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  iframe.src = url;
  document.body.appendChild(iframe);
  iframe.onload = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch {
      window.open(url, "_blank");
    }
    setTimeout(() => {
      iframe.remove();
      URL.revokeObjectURL(url);
    }, 60_000);
  };
}

export function MembershipApplicationDialog({
  open,
  onOpenChange,
  memberId,
  memberNumber,
  memberName,
  canEdit = false,
  onEditMember,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  memberId: string | null;
  memberNumber?: string;
  memberName?: string;
  canEdit?: boolean;
  onEditMember?: (memberId: string) => void;
}) {
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState<"print" | "download" | null>(null);
  const [meta, setMeta] = useState<MembershipApplicationMeta | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !memberId) {
      return;
    }
    let cancelled = false;
    let objectUrl: string | null = null;
    setLoading(true);
    setError(null);
    setPdfUrl(null);
    setMeta(null);

    Promise.all([
      api.get<MembershipApplicationMeta>(`/members/${encodeURIComponent(memberId)}/application-meta`),
      fetchMembershipApplicationPdfBlob(memberId, "preview"),
    ])
      .then(([metaRes, blob]) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setMeta(metaRes);
        setPdfUrl(objectUrl);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Unable to load Membership Application PDF");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [open, memberId]);

  const handlePrint = async () => {
    if (!memberId) return;
    setBusyAction("print");
    try {
      await printMembershipApplicationPdf(memberId);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to print Membership Application");
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownload = async () => {
    if (!memberId) return;
    setBusyAction("download");
    try {
      await downloadMembershipApplicationPdf(memberId, meta?.memberNumber || memberNumber);
      toast.success("Membership Application PDF downloaded");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to download Membership Application PDF");
    } finally {
      setBusyAction(null);
    }
  };

  const displayMemberNo = meta?.memberNumber || memberNumber || "—";
  const displayName = meta?.fullName || memberName || "Member";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl max-h-[94vh] flex flex-col gap-3">
        <DialogHeader>
          <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
            <div>
              <DialogTitle className="flex items-center gap-2">
                <FileText className="size-4 text-primary" />
                Membership Application Form — {displayName}
              </DialogTitle>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <Badge variant="outline" className="font-mono">
                  {displayMemberNo}
                </Badge>
                {meta?.applicationNumber && (
                  <span>
                    Application No: <strong className="text-foreground">{meta.applicationNumber}</strong>
                  </span>
                )}
                <span>2-Page A4 Master Template</span>
              </div>
            </div>
          </div>
        </DialogHeader>

        {meta && meta.missingFields.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-xs">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
              <div>
                <p className="font-semibold text-foreground">
                  Incomplete member record ({meta.missingFields.length} missing field{meta.missingFields.length > 1 ? "s" : ""})
                </p>
                <p className="text-muted-foreground">
                  Blank on form: {meta.missingFields.join(", ")}
                </p>
              </div>
            </div>
            {canEdit && memberId && onEditMember && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  onOpenChange(false);
                  onEditMember(memberId);
                }}
              >
                <Pencil className="mr-1.5 size-3.5" /> Edit Member Details
              </Button>
            )}
          </div>
        )}

        <div className="flex-1 overflow-hidden rounded-md border bg-muted/40">
          {loading && (
            <div className="flex h-[62vh] items-center justify-center text-sm text-muted-foreground">
              Generating 2-page Membership Application PDF…
            </div>
          )}
          {!loading && error && (
            <div className="flex h-[62vh] flex-col items-center justify-center gap-2 p-6 text-center text-sm text-destructive">
              <p>{error}</p>
            </div>
          )}
          {!loading && !error && pdfUrl && (
            <iframe
              src={pdfUrl}
              title={`Membership Application ${displayMemberNo}`}
              className="h-[62vh] w-full border-0"
            />
          )}
        </div>

        <DialogFooter className="flex-wrap gap-2 sm:justify-between">
          <div>
            {canEdit && memberId && onEditMember && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  onOpenChange(false);
                  onEditMember(memberId);
                }}
              >
                <Pencil className="mr-1.5 size-4" /> Edit Member Details
              </Button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              <X className="mr-1.5 size-4" /> Close
            </Button>
            <Button type="button" variant="outline" disabled={loading || !!error || busyAction !== null} onClick={handlePrint}>
              <Printer className="mr-1.5 size-4" /> {busyAction === "print" ? "Preparing…" : "Print"}
            </Button>
            <Button type="button" disabled={loading || !!error || busyAction !== null} onClick={handleDownload}>
              <Download className="mr-1.5 size-4" /> {busyAction === "download" ? "Downloading…" : "Download PDF"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
