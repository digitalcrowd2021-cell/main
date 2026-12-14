import { useEffect, useRef, useState } from "react";
import { Bluetooth, Check, Printer, Usb } from "lucide-react";
import { toast } from "sonner";
import type { PrintSociety } from "@/lib/print";
import { formatDate } from "@/lib/format";
import {
  getAndroidPairedPrinters,
  getReceiptHeading,
  isAndroidNativePrinterAvailable,
  isWebSerialSupported,
  printThermalReceiptBluetooth,
  printThermalReceiptUsb,
  printThermalReceiptUsbSerial,
  saveDefaultAndroidPrinter,
  type PairedBluetoothPrinter,
  type ThermalReceiptData,
} from "../lib/thermal-print";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function ThermalReceiptDialog({
  open,
  onOpenChange,
  society,
  receipt,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  society: PrintSociety | null | undefined;
  receipt: ThermalReceiptData | null;
}) {
  const paper = useRef<HTMLDivElement>(null);
  const [copyLabel, setCopyLabel] = useState<"MEMBER COPY" | "OFFICE COPY">("MEMBER COPY");
  const [btPrinters, setBtPrinters] = useState<PairedBluetoothPrinter[]>([]);
  const [selectedMac, setSelectedMac] = useState<string>("");
  const [busyMode, setBusyMode] = useState<"usb" | "bt" | "serial" | null>(null);

  useEffect(() => {
    if (!open) return;
    if (isAndroidNativePrinterAvailable()) {
      const info = getAndroidPairedPrinters();
      if (info.ok) {
        setBtPrinters(info.printers);
        const preferred =
          info.saved?.address ||
          info.printers.find((p) => /ld0801|seznik|printer|pos|mpt|rp/i.test(p.name))?.address ||
          info.printers[0]?.address ||
          "";
        setSelectedMac(preferred);
      }
    }
  }, [open]);

  if (!receipt) return null;

  const heading = getReceiptHeading(receipt.txnType);
  const societyName = society?.name?.trim() || "Unity Mutually Aided Thrift & Credit Co-operative Society Ltd.";
  const regNo = society?.registration_number?.trim() || "TG/ADB/MACS/2026-10/CRDT";
  const phone = society?.contact_number?.trim() || "+91 94407 77484";
  const activeReceipt: ThermalReceiptData = { ...receipt, copyLabel };

  const formatAmt = (n: number) =>
    `₹${Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  async function downloadReceipt() {
    if (!paper.current) return;
    try {
      const [{ jsPDF }, { default: capture }] = await Promise.all([import("jspdf"), import("html2canvas")]);
      const image = await capture(paper.current, {
        scale: 3,
        onclone(doc, element) {
          // The canvas renderer cannot parse Tailwind's OKLCH palette.
          const css = doc.createElement("style");
          css.textContent = "*{color:#111!important;background-color:white!important;border-color:#333!important;box-shadow:none!important}";
          doc.head.appendChild(css);
          element.style.width = "244px";
        },
      });
      const height = (image.height * 58) / image.width;
      const pdf = new jsPDF({ unit: "mm", format: [58, height] });
      pdf.addImage(image, "PNG", 0, 0, 58, height);
      pdf.save("Receipt-" + activeReceipt.receiptNumber.replace(/[^a-z0-9_-]/gi, "-") + ".pdf");
    } catch {
      toast.error("Could not prepare receipt PDF");
    }
  }

  const handleUsbPrint = () => {
    setBusyMode("usb");
    try {
      printThermalReceiptUsb(society, activeReceipt);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to open USB print dialog");
    } finally {
      setBusyMode(null);
    }
  };

  const handleBluetoothPrint = async () => {
    setBusyMode("bt");
    try {
      if (isAndroidNativePrinterAvailable() && selectedMac) {
        const chosen = btPrinters.find((p) => p.address === selectedMac);
        if (chosen) saveDefaultAndroidPrinter(chosen);
      }
      const res = await printThermalReceiptBluetooth(society, activeReceipt, selectedMac || undefined);
      if (res.ok) {
        toast.success(res.message);
      } else {
        toast.error(res.message);
        if (isAndroidNativePrinterAvailable()) {
          const refreshed = getAndroidPairedPrinters();
          if (refreshed.ok) setBtPrinters(refreshed.printers);
        }
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Bluetooth printing failed");
    } finally {
      setBusyMode(null);
    }
  };

  const handleSerialPrint = async () => {
    setBusyMode("serial");
    try {
      const res = await printThermalReceiptUsbSerial(society, activeReceipt);
      if (res.ok) toast.success(res.message);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "USB Serial printing failed");
    } finally {
      setBusyMode(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center justify-between gap-2 text-base">
            <span className="flex items-center gap-2">
              <Printer className="size-4 text-primary" /> LD0801 58mm Receipt
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setCopyLabel((prev) => (prev === "MEMBER COPY" ? "OFFICE COPY" : "MEMBER COPY"))}
            >
              <Check className="mr-1 size-3.5" /> {copyLabel}
            </Button>
          </DialogTitle>
        </DialogHeader>

        {/* Live 58mm Thermal Paper Visual Preview */}
        <div className="flex justify-center rounded-lg bg-muted/50 p-4 border">
          <div
            className="w-[244px] bg-[#fffefb] text-slate-900 px-3 py-3.5 shadow-md border border-slate-200 font-mono text-[11px] leading-snug"
            ref={paper}
            aria-label="58mm Thermal Receipt Preview"
          >
            <div className="flex justify-center mb-1.5">
              <img
                src="/Cslogo.webp"
                onError={(e) => {
                  e.currentTarget.src = "/pasbooklogo.jpeg";
                }}
                alt="Society Logo"
                className="size-11 object-contain grayscale contrast-150"
              />
            </div>
            <div className="text-center">
              <div className="text-[11.5px] font-extrabold uppercase leading-tight">{societyName}</div>
              <div className="text-[10px] mt-0.5">Reg: {regNo}</div>
              <div className="text-[10px]">Tel: {phone}</div>
            </div>

            <div className="my-1.5 border-t-2 border-b border-slate-900 h-1" />
            <div className="text-center font-extrabold text-[11.5px]">{heading.title}</div>
            <div className="text-center text-[10px] font-bold">[ {copyLabel} ]</div>
            <div className="my-1.5 border-t border-dashed border-slate-500" />

            <div className="flex justify-between gap-2">
              <span className="text-slate-600">Receipt No:</span>
              <span className="font-bold text-right">{receipt.receiptNumber}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-600">Date:</span>
              <span className="font-bold text-right">{formatDate(receipt.txnDate)}</span>
            </div>
            {receipt.txnNumber && (
              <div className="flex justify-between gap-2">
                <span className="text-slate-600">Txn ID:</span>
                <span className="font-bold text-right">{receipt.txnNumber}</span>
              </div>
            )}

            <div className="my-1.5 border-t border-dashed border-slate-500" />
            <div className="flex justify-between gap-2">
              <span className="text-slate-600">Member No:</span>
              <span className="font-bold text-right">{receipt.memberNumber}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-600">Name:</span>
              <span className="font-bold text-right">{receipt.memberName}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-600">A/c No:</span>
              <span className="font-bold text-right">{receipt.accountNumber}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-600">Mode:</span>
              <span className="font-bold text-right uppercase">{receipt.paymentMode || "cash"}</span>
            </div>

            <div className="my-1.5 border-t border-dashed border-slate-500" />
            {receipt.previousBalance != null && (
              <div className="flex justify-between gap-2">
                <span className="text-slate-600">Prev. Bal:</span>
                <span className="font-bold text-right">{formatAmt(receipt.previousBalance)}</span>
              </div>
            )}
            <div className="flex justify-between gap-2 text-[12.5px] font-extrabold my-0.5">
              <span>{heading.amountLabel}</span>
              <span>{formatAmt(receipt.amount)}</span>
            </div>
            <div className="flex justify-between gap-2 text-[11.5px] font-extrabold">
              <span>NEW BAL:</span>
              <span>{formatAmt(receipt.newBalance)}</span>
            </div>

            {receipt.narration && (
              <>
                <div className="my-1.5 border-t border-dashed border-slate-500" />
                <div className="text-[10px]">
                  <span className="font-semibold">Note:</span> {receipt.narration}
                </div>
              </>
            )}

            <div className="my-1.5 border-t border-dashed border-slate-500" />
            <div className="flex justify-between mt-4 text-[10px]">
              <span className="border-t border-slate-700 pt-0.5 px-1">{heading.signLabel}</span>
              <span className="border-t border-slate-700 pt-0.5 px-1">Cashier Sign</span>
            </div>
            <div className="my-1.5 border-t border-dashed border-slate-500" />
            <div className="text-center text-[10px] text-slate-700">
              {receipt.txnType.toLowerCase() === "withdrawal"
                ? "Please count cash before leaving"
                : "Thank you for banking with us!"}
              <div>* Computer Generated Receipt *</div>
            </div>
          </div>
        </div>

        {/* Paired Android Bluetooth Printer Picker when paired printers exist */}
        {isAndroidNativePrinterAvailable() && btPrinters.length > 0 && (
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">Paired Bluetooth Printer (LD0801)</label>
            <Select value={selectedMac} onValueChange={setSelectedMac}>
              <SelectTrigger>
                <SelectValue placeholder="Choose Bluetooth printer" />
              </SelectTrigger>
              <SelectContent>
                {btPrinters.map((p) => (
                  <SelectItem key={p.address} value={p.address}>
                    {p.name} ({p.address})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        <Button variant="outline" onClick={downloadReceipt}>Download Receipt PDF</Button>
        <details className="text-sm">
          <summary className="cursor-pointer font-medium">View Transaction Details</summary>
          <div className="mt-2 break-words rounded-md border p-3">
            <p>{receipt.txnNumber} ? {formatDate(receipt.txnDate)} ? {receipt.paymentMode}</p>
            <p>{receipt.memberName} ? {receipt.memberNumber} ? {receipt.accountNumber}</p>
            <p>{heading.title} ? {formatAmt(receipt.amount)}</p>
            <p>Closing balance {formatAmt(receipt.newBalance)}</p>
            <p>{receipt.narration}</p>
          </div>
        </details>
        {/* Print Transport Actions (USB + Bluetooth) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
          <Button type="button" onClick={handleUsbPrint} disabled={busyMode !== null}>
            <Usb className="mr-1.5 size-4" />
            {busyMode === "usb" ? "Preparing USB…" : "USB Print (58mm)"}
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={handleBluetoothPrint}
            disabled={busyMode !== null}
          >
            <Bluetooth className="mr-1.5 size-4" />
            {busyMode === "bt" ? "Sending ESC/POS…" : "Bluetooth Print (LD0801)"}
          </Button>
        </div>

        {isWebSerialSupported() && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full"
            onClick={handleSerialPrint}
            disabled={busyMode !== null}
          >
            <Usb className="mr-1.5 size-3.5" />
            {busyMode === "serial" ? "Sending ESC/POS over USB…" : "Direct USB Serial ESC/POS (No Print Dialog)"}
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}
