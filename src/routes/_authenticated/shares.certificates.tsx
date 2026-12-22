import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { api } from "@/lib/api";
import { ArrowLeft, Download, Eye, Printer } from "lucide-react";
import { toast } from "sonner";
import { listShareCertificates } from "@/lib/shares.functions";
import { useSession } from "@/hooks/use-session";
import { PageHeader, PermissionGate } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatCurrency, formatDate, formatNumber } from "@/lib/format";
import { exportToCsv, type ExportColumn } from "@/lib/export";
import {
  buildBulkShareCertificatesHtml,
  downloadBulkShareCertificatesPdf,
  printShareCertificate,
} from "@/lib/print";
import { EditDateButton } from "@/components/edit-date-dialog";

export const Route = createFileRoute("/_authenticated/shares/certificates")({
  head: () => ({
    meta: [
      { title: "Share Certificates | Co-operative Society Management System" },
      { name: "description", content: "Issue and print share certificates with distinctive share numbers." },
      { property: "og:title", content: "Share Certificates" },
      { property: "og:description", content: "Printable share certificates for society members." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <PermissionGate module="share_capital" action="view">
      <CertificatesPage />
    </PermissionGate>
  ),
});

type CertRow = {
  id: string;
  certificate_number: string;
  issued_date: string;
  shares_count: number;
  shares_from: number;
  shares_to: number;
  face_value: number;
  total_value: number;
  status: string;
  members: { member_number: string; full_name: string; guardian_name: string | null; address: string | null; city: string | null };
};

function CertificatesPage() {
  const { session } = useSession();
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [previewCert, setPreviewCert] = useState<CertRow | null>(null);
  const [busyPdfId, setBusyPdfId] = useState<string | null>(null);
  const fetchCerts = useServerFn(listShareCertificates);

  const handleDownloadCertPdf = async (c: CertRow) => {
    setBusyPdfId(c.id);
    try {
      await downloadBulkShareCertificatesPdf(
        [{ cert: c, member: c.members }],
        `${c.certificate_number}.pdf`,
      );
      toast.success(`Downloaded ${c.certificate_number}.pdf`);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Failed to generate Share Certificate PDF");
    } finally {
      setBusyPdfId(null);
    }
  };

  const { data } = useQuery({
    queryKey: ["share-certificates", status],
    queryFn: () =>
      typeof window !== "undefined" ? api.post("/shares/certificates", { status }) : fetchCerts({ data: { status } }),
  });

  const term = search.trim().toLowerCase();
  const rows = ((data ?? []) as unknown as CertRow[]).filter(
    (c) =>
      !term ||
      c.certificate_number.toLowerCase().includes(term) ||
      c.members.full_name.toLowerCase().includes(term) ||
      c.members.member_number.toLowerCase().includes(term),
  );

  const columns: ExportColumn<CertRow>[] = [
    { header: "Certificate", value: (r) => r.certificate_number },
    { header: "Member No.", value: (r) => r.members.member_number },
    { header: "Member", value: (r) => r.members.full_name },
    { header: "Shares", value: (r) => r.shares_count },
    { header: "From", value: (r) => r.shares_from },
    { header: "To", value: (r) => r.shares_to },
    { header: "Value", value: (r) => r.total_value },
    { header: "Issued", value: (r) => formatDate(r.issued_date) },
    { header: "Status", value: (r) => r.status },
  ];

  return (
    <>
      <PageHeader
        title="Share Certificates"
        description={`${formatNumber(rows.length)} certificates issued`}
        actions={
          <>
            <Button variant="outline" asChild>
              <Link to="/shares">
                <ArrowLeft className="mr-1.5 size-4" /> Share capital
              </Link>
            </Button>
            <Button variant="outline" onClick={() => exportToCsv("share-certificates", columns, rows)}>
              <Download className="mr-1.5 size-4" /> Excel/CSV
            </Button>
          </>
        }
      />

      <Card>
        <CardHeader className="flex flex-row flex-wrap gap-3 pb-3">
          <Input
            placeholder="Search certificate or member"
            className="max-w-xs"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="cancelled">Cancelled</SelectItem>
              <SelectItem value="transferred">Transferred</SelectItem>
            </SelectContent>
          </Select>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="p-3 text-left">Certificate</th>
                  <th className="p-3 text-left">Member</th>
                  <th className="p-3 text-right">Shares</th>
                  <th className="p-3 text-left">Distinctive nos.</th>
                  <th className="p-3 text-right">Value</th>
                  <th className="p-3 text-left">Issued</th>
                  <th className="p-3 text-left">Status</th>
                  <th className="p-3" />
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id} className="border-t hover:bg-muted/40">
                    <td className="p-3 font-medium">{c.certificate_number}</td>
                    <td className="p-3">
                      {c.members.full_name}
                      <div className="text-xs text-muted-foreground">{c.members.member_number}</div>
                    </td>
                    <td className="p-3 text-right tabular-nums">{formatNumber(c.shares_count)}</td>
                    <td className="p-3 tabular-nums">
                      {c.shares_from} – {c.shares_to}
                    </td>
                    <td className="p-3 text-right tabular-nums">{formatCurrency(c.total_value)}</td>
                    <td className="p-3">{formatDate(c.issued_date)}</td>
                    <td className="p-3">
                      <Badge variant="outline" className="capitalize">
                        {c.status}
                      </Badge>
                    </td>
                    <td className="p-3 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setPreviewCert(c)}
                        >
                          <Eye className="mr-1.5 size-4" /> Preview
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => printShareCertificate(session?.society ?? null, c, c.members)}
                        >
                          <Printer className="mr-1.5 size-4" /> Print
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busyPdfId === c.id}
                          onClick={() => void handleDownloadCertPdf(c)}
                        >
                          <Download className="mr-1.5 size-4" /> {busyPdfId === c.id ? "PDF…" : "PDF"}
                        </Button>
                        <EditDateButton
                          size="icon"
                          target={{
                            recordType: "share_certificate",
                            recordId: c.id,
                            recordLabel: "Share Certificate Issue",
                            reference: c.certificate_number,
                            memberName: c.members.full_name,
                            accountNumber: c.members.member_number,
                            currentDate: c.issued_date,
                            invalidateKeys: [["share-certificates"]],
                          }}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={8} className="p-10 text-center text-muted-foreground">
                      No certificates issued yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={Boolean(previewCert)} onOpenChange={(o) => !o && setPreviewCert(null)}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>
              Share Certificate Preview — {previewCert?.certificate_number}
            </DialogTitle>
          </DialogHeader>
          {previewCert && (
            <div className="h-[70vh] overflow-hidden rounded-md border bg-muted/30">
              <iframe
                title={`Preview ${previewCert.certificate_number}`}
                srcDoc={buildBulkShareCertificatesHtml([{ cert: previewCert, member: previewCert.members }])}
                className="h-full w-full border-0"
              />
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPreviewCert(null)}>
              Close
            </Button>
            {previewCert && (
              <>
                <Button
                  variant="outline"
                  onClick={() => printShareCertificate(session?.society ?? null, previewCert, previewCert.members)}
                >
                  <Printer className="mr-1.5 size-4" /> Print
                </Button>
                <Button
                  disabled={busyPdfId === previewCert.id}
                  onClick={() => void handleDownloadCertPdf(previewCert)}
                >
                  <Download className="mr-1.5 size-4" /> {busyPdfId === previewCert.id ? "Generating…" : "Download PDF"}
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
