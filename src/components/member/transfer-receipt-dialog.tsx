import { useState } from "react";
import { Download, Printer, Receipt } from "lucide-react";
import { toast } from "sonner";
import type { TransferReceiptPayload } from "@/lib/fund-transfers.functions";
import { formatCurrency, formatDateTime } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

function esc(value: unknown): string {
  return String(value ?? "").replace(/[&<>"]/g, (c) =>
    c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : "&quot;",
  );
}

function formatAddress(s: TransferReceiptPayload["society"]): string {
  if (!s) return "Head Office: # 2-3-99, Bokkalguda, Adilabad 504-001, Telangana";
  return [s.address, s.city, s.district, s.state, s.pincode].filter(Boolean).join(", ");
}

function buildTransferReceiptHtml(receipt: TransferReceiptPayload, autoPrint = false): string {
  const societyName = receipt.society?.name?.trim() || "Unity Mutually Aided Thrift & Credit Co-operative Society Ltd.";
  const regNo = receipt.society?.registration_number?.trim() || "TG/ADB/MACS/2026-10/CRDT";
  const address = formatAddress(receipt.society);
  const phone = receipt.society?.contact_number?.trim() || "+91 94407 77484";
  const logoSrc = receipt.society?.logo_url || "/Cslogo.webp";

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Fund Transfer Receipt - ${esc(receipt.reference_number)}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body { font-family: ui-sans-serif, system-ui, -apple-system, sans-serif; color: #1c2333; margin: 0; padding: 24px; background: #fff; font-size: 12px; }
    .box { max-width: 720px; margin: 0 auto; border: 2px solid #2c3a63; border-radius: 8px; padding: 24px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #2c3a63; padding-bottom: 14px; margin-bottom: 16px; gap: 16px; }
    .brand { display: flex; align-items: center; gap: 12px; }
    .logo { width: 52px; height: 52px; object-fit: contain; border-radius: 6px; }
    .society-name { font-size: 15px; font-weight: 700; }
    .society-meta { font-size: 10.5px; color: #5b6479; margin-top: 3px; line-height: 1.4; }
    .title { font-size: 13px; font-weight: 700; letter-spacing: .08em; color: #2c3a63; text-transform: uppercase; text-align: right; }
    .ref { font-size: 12px; font-weight: 600; margin-top: 4px; text-align: right; }
    .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px 24px; margin-bottom: 16px; }
    .field { display: flex; justify-content: space-between; border-bottom: 1px dashed #d3d9e6; padding: 5px 0; }
    .label { color: #5b6479; }
    .val { font-weight: 600; text-align: right; }
    table { width: 100%; border-collapse: collapse; margin: 14px 0; }
    th { background: #eef1f7; text-align: left; font-size: 10px; text-transform: uppercase; color: #2c3a63; }
    th, td { border: 1px solid #d3d9e6; padding: 8px 12px; }
    td.num, th.num { text-align: right; }
    .footer { margin-top: 22px; padding-top: 8px; border-top: 1px solid #d3d9e6; font-size: 10px; color: #6b7488; display: flex; justify-content: space-between; }
  </style>
</head>
<body>
  <div class="box">
    <div class="header">
      <div class="brand">
        <img src="${esc(logoSrc)}" alt="Society Logo" class="logo" />
        <div>
          <div class="society-name">${esc(societyName)}</div>
          <div class="society-meta">Reg. No: ${esc(regNo)} | Ph: ${esc(phone)}<br/>${esc(address)}</div>
        </div>
      </div>
      <div>
        <div class="title">INTERNAL FUND TRANSFER RECEIPT</div>
        <div class="ref">Ref: ${esc(receipt.reference_number)}</div>
      </div>
    </div>

    <div class="grid">
      <div class="field"><span class="label">Date &amp; Time</span><span class="val">${esc(formatDateTime(receipt.transaction_at))}</span></div>
      <div class="field"><span class="label">Status</span><span class="val">${esc(receipt.status)}</span></div>
      <div class="field"><span class="label">Sender Name</span><span class="val">${esc(receipt.sender_name)}</span></div>
      <div class="field"><span class="label">Sender Account</span><span class="val">${esc(receipt.sender_masked_account)}</span></div>
      <div class="field"><span class="label">Recipient Name</span><span class="val">${esc(receipt.receiver_name)}</span></div>
      <div class="field"><span class="label">Recipient Account</span><span class="val">${esc(receipt.receiver_masked_account)}</span></div>
      <div class="field"><span class="label">Voucher No.</span><span class="val">${esc(receipt.voucher_number || "—")}</span></div>
      <div class="field"><span class="label">Description</span><span class="val">${esc(receipt.description || "Internal Fund Transfer")}</span></div>
    </div>

    <table>
      <thead>
        <tr>
          <th>Particulars</th>
          <th class="num">Amount (₹)</th>
        </tr>
      </thead>
      <tbody>
        <tr><td>Transfer Amount</td><td class="num">${esc(formatCurrency(receipt.amount))}</td></tr>
        <tr><td>Transaction Fee</td><td class="num">${esc(formatCurrency(receipt.fee_amount))}</td></tr>
        <tr><td><strong>Total Debit</strong></td><td class="num"><strong>${esc(formatCurrency(receipt.total_debit))}</strong></td></tr>
      </tbody>
    </table>

    <div class="footer">
      <span>Authorized via 6-Digit MPIN</span>
      <span>Computer generated receipt · UnityCredit</span>
    </div>
  </div>
  ${autoPrint ? "<script>window.onload=()=>window.print();</script>" : ""}
</body>
</html>`;
}

export function TransferReceiptDialog({
  open,
  onOpenChange,
  receipt,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  receipt: TransferReceiptPayload | null;
}) {
  const [downloading, setDownloading] = useState(false);

  if (!receipt) return null;

  function handlePrint() {
    if (!receipt) return;
    const w = window.open("", "_blank", "width=960,height=740");
    if (!w) {
      toast.error("Pop-up blocked. Please allow pop-ups to print.");
      return;
    }
    w.document.write(buildTransferReceiptHtml(receipt, true));
    w.document.close();
  }

  async function handleDownloadPdf() {
    if (!receipt) return;
    setDownloading(true);
    try {
      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas"), import("jspdf")]);
      const iframe = document.createElement("iframe");
      iframe.style.position = "fixed";
      iframe.style.left = "-10000px";
      iframe.style.width = "794px";
      iframe.style.height = "1123px";
      document.body.appendChild(iframe);
      try {
        const doc = iframe.contentDocument!;
        doc.open();
        doc.write(buildTransferReceiptHtml(receipt, false));
        doc.close();
        await new Promise((r) => setTimeout(r, 150));
        const canvas = await html2canvas(doc.body, { scale: 2, backgroundColor: "#ffffff", useCORS: true });
        const pdf = new jsPDF("p", "mm", "a4");
        const w = pdf.internal.pageSize.getWidth();
        pdf.addImage(canvas.toDataURL("image/png"), "PNG", 0, 0, w, (canvas.height * w) / canvas.width);
        pdf.save(`transfer-receipt-${receipt.reference_number}.pdf`);
      } finally {
        document.body.removeChild(iframe);
      }
      toast.success("Receipt PDF downloaded");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to generate PDF");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Receipt className="size-4 text-primary" /> Transaction Receipt
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 rounded-lg border bg-card p-4 text-sm">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-3">
            <div>
              <p className="font-semibold">{receipt.society?.name || "Unity Credit Society"}</p>
              <p className="font-mono text-xs text-muted-foreground">Ref: {receipt.reference_number}</p>
            </div>
            <Badge variant="outline">{receipt.status}</Badge>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <div className="flex justify-between border-b border-dashed py-1">
              <span className="text-muted-foreground">Date</span>
              <span className="font-medium">{formatDateTime(receipt.transaction_at)}</span>
            </div>
            <div className="flex justify-between border-b border-dashed py-1">
              <span className="text-muted-foreground">Voucher</span>
              <span className="font-mono font-medium">{receipt.voucher_number || "—"}</span>
            </div>
            <div className="flex justify-between border-b border-dashed py-1">
              <span className="text-muted-foreground">Sender</span>
              <span className="font-medium">{receipt.sender_name} ({receipt.sender_masked_account})</span>
            </div>
            <div className="flex justify-between border-b border-dashed py-1">
              <span className="text-muted-foreground">Recipient</span>
              <span className="font-medium">{receipt.receiver_name} ({receipt.receiver_masked_account})</span>
            </div>
          </div>

          <div className="rounded-md border bg-muted/40 p-3 space-y-1">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Transfer Amount</span>
              <span className="tabular font-medium">{formatCurrency(receipt.amount)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Transaction Fee</span>
              <span className="tabular font-medium">{formatCurrency(receipt.fee_amount)}</span>
            </div>
            <div className="flex justify-between border-t pt-1 font-semibold">
              <span>Total Debit</span>
              <span className="tabular">{formatCurrency(receipt.total_debit)}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={handleDownloadPdf} disabled={downloading}>
            <Download className="mr-1.5 size-4" /> {downloading ? "Generating..." : "Download PDF"}
          </Button>
          <Button onClick={handlePrint}>
            <Printer className="mr-1.5 size-4" /> Print Receipt
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
