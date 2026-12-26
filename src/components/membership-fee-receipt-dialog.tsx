import { useState } from "react";
import { Download, Printer, Receipt } from "lucide-react";
import { toast } from "sonner";
import type { MembershipFeeReceiptPayload } from "@/lib/membership-fees.functions";
import { amountInWords, formatCurrency, formatDate } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ThermalReceiptDialog } from "@/components/thermal-receipt-dialog";
import type { ThermalReceiptData } from "@/lib/thermal-print";

function esc(value: unknown): string {
  return String(value ?? "").replace(/[&<>"]/g, (c) =>
    c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : "&quot;",
  );
}

function formatAddress(s: MembershipFeeReceiptPayload["society"]): string {
  if (!s) return "Head Office: # 2-3-99, Bokkalguda, Adilabad 504-001, Telangana";
  const parts = [s.address, s.city, s.district, s.state, s.pincode].filter(Boolean);
  return parts.join(", ") || "Head Office: # 2-3-99, Bokkalguda, Adilabad 504-001, Telangana";
}

function buildReceiptHtml(receipt: MembershipFeeReceiptPayload, autoPrint = false): string {
  const societyName = receipt.society?.name?.trim() || "Unity Mutually Aided Thrift & Credit Co-operative Society Ltd.";
  const regNo = receipt.society?.registration_number?.trim() || "TG/ADB/MACS/2026-10/CRDT";
  const address = formatAddress(receipt.society);
  const phone = receipt.society?.contact_number?.trim() || "+91 94407 77484";
  const logoSrc = receipt.society?.logo_url || "/Cslogo.webp";

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Membership Fee Receipt - ${esc(receipt.receipt_number)}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body { font-family: ui-sans-serif, system-ui, -apple-system, sans-serif; color: #1c2333; margin: 0; padding: 24px; background: #fff; font-size: 12px; }
    .receipt-box { max-width: 720px; margin: 0 auto; border: 2px solid #2c3a63; border-radius: 8px; padding: 24px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #2c3a63; padding-bottom: 14px; margin-bottom: 16px; gap: 16px; }
    .brand { display: flex; align-items: center; gap: 12px; }
    .logo { width: 54px; height: 54px; object-fit: contain; border-radius: 6px; }
    .society-name { font-size: 16px; font-weight: 700; color: #1c2333; }
    .society-meta { font-size: 10.5px; color: #5b6479; margin-top: 3px; line-height: 1.4; }
    .heading-badge { text-align: right; }
    .heading-title { font-size: 13px; font-weight: 700; letter-spacing: .08em; color: #2c3a63; text-transform: uppercase; }
    .receipt-no { font-size: 12px; font-weight: 600; margin-top: 4px; color: #1c2333; }
    .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px 24px; margin-bottom: 18px; }
    .field { display: flex; justify-content: space-between; border-bottom: 1px dashed #d3d9e6; padding: 5px 0; }
    .field-label { color: #5b6479; font-weight: 500; }
    .field-val { font-weight: 600; text-align: right; }
    table { width: 100%; border-collapse: collapse; margin: 14px 0; }
    th { background: #eef1f7; text-align: left; font-size: 10px; text-transform: uppercase; letter-spacing: .05em; color: #2c3a63; }
    th, td { border: 1px solid #d3d9e6; padding: 9px 12px; }
    td.num, th.num { text-align: right; }
    .amount-box { background: #f4f6fb; border: 1px solid #d3d9e6; border-radius: 6px; padding: 10px 14px; margin-top: 12px; display: flex; justify-content: space-between; align-items: center; }
    .signs { margin-top: 44px; display: flex; justify-content: space-between; gap: 24px; }
    .sign-line { width: 180px; text-align: center; border-top: 1px solid #97a0b5; padding-top: 6px; font-size: 11px; color: #5b6479; }
    .footer { margin-top: 20px; padding-top: 8px; border-top: 1px solid #d3d9e6; font-size: 10px; color: #6b7488; display: flex; justify-content: space-between; }
  </style>
</head>
<body>
  <div class="receipt-box">
    <div class="header">
      <div class="brand">
        <img src="${esc(logoSrc)}" alt="Society Logo" class="logo" />
        <div>
          <div class="society-name">${esc(societyName)}</div>
          <div class="society-meta">
            Reg. No: ${esc(regNo)} &nbsp;|&nbsp; Ph: ${esc(phone)}<br/>
            ${esc(address)}
          </div>
        </div>
      </div>
      <div class="heading-badge">
        <div class="heading-title">MEMBERSHIP FEE RECEIPT</div>
        <div class="receipt-no">Receipt No: ${esc(receipt.receipt_number)}</div>
      </div>
    </div>

    <div class="grid">
      <div class="field"><span class="field-label">Payment Date</span><span class="field-val">${esc(formatDate(receipt.collection_date))}</span></div>
      <div class="field"><span class="field-label">Payment Mode</span><span class="field-val">${esc(receipt.payment_mode || "CASH")}</span></div>
      <div class="field"><span class="field-label">Member Name</span><span class="field-val">${esc(receipt.member_name)}</span></div>
      <div class="field"><span class="field-label">Membership No.</span><span class="field-val">${esc(receipt.member_number)}</span></div>
      <div class="field"><span class="field-label">Contact Number</span><span class="field-val">${esc(receipt.member_mobile || "—")}</span></div>
      <div class="field"><span class="field-label">Transaction Ref.</span><span class="field-val">${esc(receipt.payment_reference || "—")}</span></div>
      <div class="field"><span class="field-label">Collected By</span><span class="field-val">${esc(receipt.collected_by_name)}</span></div>
    </div>

    <table>
      <thead>
        <tr>
          <th>Description</th>
          <th>Payment Mode</th>
          <th>Transaction Ref.</th>
          <th class="num">Amount (₹)</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>Membership Fee Received</td>
          <td>${esc(receipt.payment_mode || "CASH")}</td>
          <td>${esc(receipt.payment_reference || "—")}</td>
          <td class="num">${esc(formatCurrency(receipt.amount))}</td>
        </tr>
      </tbody>
    </table>

    <div class="amount-box">
      <div><strong>Amount in Words:</strong> ${esc(receipt.amount_words || amountInWords(receipt.amount))}</div>
      <div style="font-size: 15px; font-weight: 700; color: #2c3a63;">Total: ${esc(formatCurrency(receipt.amount))}</div>
    </div>

    <div class="signs">
      <div class="sign-line">Member Signature</div>
      <div class="sign-line">Collected By (${esc(receipt.collected_by_name)})</div>
      <div class="sign-line">Authorized Signatory</div>
    </div>

    <div class="footer">
      <span>Voucher: ${esc(receipt.voucher_number || "—")}</span>
      <span>Computer generated receipt · UnityCredit</span>
    </div>
  </div>
  ${autoPrint ? "<script>window.onload=()=>window.print();</script>" : ""}
</body>
</html>`;
}

export function printMembershipFeeReceipt(receipt: MembershipFeeReceiptPayload) {
  const html = buildReceiptHtml(receipt, true);
  const w = window.open("", "_blank", "width=960,height=740");
  if (!w) {
    toast.error("Pop-up blocked. Please allow pop-ups to print.");
    return;
  }
  w.document.write(html);
  w.document.close();
}

export async function downloadMembershipFeeReceiptPdf(receipt: MembershipFeeReceiptPayload) {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas"), import("jspdf")]);
  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.left = "-10000px";
  iframe.style.top = "0";
  iframe.style.width = "794px";
  iframe.style.height = "1123px";
  iframe.style.border = "0";
  iframe.setAttribute("aria-hidden", "true");
  document.body.appendChild(iframe);

  try {
    const doc = iframe.contentDocument;
    if (!doc) throw new Error("Unable to initialize PDF renderer");
    doc.open();
    doc.write(buildReceiptHtml(receipt, false));
    doc.close();
    await new Promise((r) => setTimeout(r, 150));

    const canvas = await html2canvas(doc.body, {
      scale: 2,
      backgroundColor: "#ffffff",
      useCORS: true,
    });
    const imgData = canvas.toDataURL("image/png");
    const pdf = new jsPDF("p", "mm", "a4");
    const pageW = pdf.internal.pageSize.getWidth();
    const imgW = pageW;
    const imgH = (canvas.height * imgW) / canvas.width;
    pdf.addImage(imgData, "PNG", 0, 0, imgW, imgH);
    pdf.save(`membership-fee-receipt-${receipt.receipt_number}.pdf`);
  } finally {
    document.body.removeChild(iframe);
  }
}

export function MembershipFeeReceiptDialog({
  open,
  onOpenChange,
  receipt,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  receipt: MembershipFeeReceiptPayload | null;
}) {
  const [thermalOpen, setThermalOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);

  if (!receipt) return null;

  const thermalData: ThermalReceiptData = {
    receiptNumber: receipt.receipt_number,
    txnNumber: receipt.voucher_number,
    txnDate: receipt.collected_at || receipt.collection_date,
    txnType: "membership_fee",
    paymentMode: receipt.payment_mode?.toLowerCase() || "cash",
    amount: Number(receipt.amount ?? 0),
    newBalance: Number(receipt.amount ?? 0),
    accountNumber: "MEMBERSHIP",
    memberNumber: receipt.member_number,
    memberName: receipt.member_name,
    narration: "Membership Fee Received",
  };

  async function handleDownloadPdf() {
    if (!receipt) return;
    setDownloading(true);
    try {
      await downloadMembershipFeeReceiptPdf(receipt);
      toast.success("Receipt PDF downloaded");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to generate PDF");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Receipt className="size-4 text-primary" />
              MEMBERSHIP FEE RECEIPT
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 rounded-lg border bg-card p-5 text-sm">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b pb-4">
              <div className="flex items-center gap-3">
                <img
                  src={receipt.society?.logo_url || "/Cslogo.webp"}
                  alt="Society Logo"
                  className="size-12 rounded-md object-contain"
                />
                <div>
                  <p className="font-semibold text-base">
                    {receipt.society?.name || "Unity Mutually Aided Thrift & Credit Co-operative Society Ltd."}
                  </p>
                  <p className="text-xs text-muted-foreground">{formatAddress(receipt.society)}</p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                  MEMBERSHIP FEE RECEIPT
                </p>
                <p className="font-mono text-sm font-semibold">{receipt.receipt_number}</p>
              </div>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <div className="flex justify-between border-b border-dashed py-1">
                <span className="text-muted-foreground">Payment Date</span>
                <span className="font-medium">{formatDate(receipt.collection_date)}</span>
              </div>
              <div className="flex justify-between border-b border-dashed py-1">
                <span className="text-muted-foreground">Payment Mode</span>
                <span className="font-semibold">{receipt.payment_mode || "CASH"}</span>
              </div>
              <div className="flex justify-between border-b border-dashed py-1">
                <span className="text-muted-foreground">Member Name</span>
                <span className="font-medium">{receipt.member_name}</span>
              </div>
              <div className="flex justify-between border-b border-dashed py-1">
                <span className="text-muted-foreground">Membership Number</span>
                <span className="font-mono font-medium">{receipt.member_number}</span>
              </div>
              <div className="flex justify-between border-b border-dashed py-1">
                <span className="text-muted-foreground">Contact Number</span>
                <span className="font-medium">{receipt.member_mobile || "—"}</span>
              </div>
              <div className="flex justify-between border-b border-dashed py-1">
                <span className="text-muted-foreground">Transaction Reference</span>
                <span className="font-mono font-medium">{receipt.payment_reference || "—"}</span>
              </div>
              <div className="flex justify-between border-b border-dashed py-1 sm:col-span-2">
                <span className="text-muted-foreground">Collected By</span>
                <span className="font-medium">{receipt.collected_by_name}</span>
              </div>
            </div>

            <div className="rounded-md border bg-muted/40 p-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-medium">Membership Fee Received</p>
                <p className="text-xs text-muted-foreground">₹100 (Rupees One Hundred Only)</p>
              </div>
              <p className="text-lg font-bold tabular">₹100.00</p>
            </div>

            <div className="flex justify-between pt-6 text-xs text-muted-foreground">
              <span className="border-t pt-1 px-4">Member Signature</span>
              <span className="border-t pt-1 px-4">Authorized Signatory</span>
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setThermalOpen(true)}>
              <Printer className="mr-1.5 size-4" /> Thermal Print (LD0801)
            </Button>
            <Button type="button" variant="outline" onClick={handleDownloadPdf} disabled={downloading}>
              <Download className="mr-1.5 size-4" /> {downloading ? "Generating..." : "Download PDF"}
            </Button>
            <Button type="button" onClick={() => printMembershipFeeReceipt(receipt)}>
              <Printer className="mr-1.5 size-4" /> Print Receipt
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <ThermalReceiptDialog
        open={thermalOpen}
        onOpenChange={setThermalOpen}
        society={receipt.society}
        receipt={thermalData}
      />
    </>
  );
}
