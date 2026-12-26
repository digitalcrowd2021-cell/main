import { useCallback, useEffect, useState } from "react";
import { Bluetooth, Check, FileText, Printer, RefreshCw, Share2, Usb } from "lucide-react";
import { toast } from "sonner";
import type { PrintSociety } from "@/lib/print";
import { amountInWords, formatDate } from "@/lib/format";
import {
  downloadReceiptPdf,
  getAndroidPairedPrinters,
  getReceiptHeading,
  isAndroidNativePrinterAvailable,
  isWebBluetoothSupported,
  isWebSerialSupported,
  printReceiptLaser,
  printThermalReceiptBluetooth,
  printThermalReceiptUsb,
  printThermalReceiptUsbSerial,
  saveDefaultAndroidPrinter,
  shareReceiptPdf,
  type LaserPaperSize,
  type PairedBluetoothPrinter,
  type ReceiptPaperSize,
  type ThermalReceiptData,
} from "../lib/thermal-print";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function ThermalReceiptDialog({
  open,
  onOpenChange,
  society,
  receipt,
  allowShare = false,
  defaultPaperSize = "58mm",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  society: PrintSociety | null | undefined;
  receipt: ThermalReceiptData | null;
  allowShare?: boolean;
  defaultPaperSize?: ReceiptPaperSize;
}) {
  const [copyLabel, setCopyLabel] = useState<"MEMBER COPY" | "OFFICE COPY">("MEMBER COPY");
  const [paperSize, setPaperSize] = useState<ReceiptPaperSize>(defaultPaperSize);
  const [laserSize, setLaserSize] = useState<LaserPaperSize>(defaultPaperSize === "A5" ? "A5" : "A4");
  const [btPrinters, setBtPrinters] = useState<PairedBluetoothPrinter[]>([]);
  const [selectedMac, setSelectedMac] = useState<string>("");
  const [btStatus, setBtStatus] = useState<{
    kind: "ready" | "permission" | "disabled" | "none" | "web_ble" | "unsupported";
    label: string;
  }>({ kind: "none", label: "Checking Bluetooth…" });
  const [busyMode, setBusyMode] = useState<"usb" | "bt" | "serial" | "laser" | "pdf" | "share" | null>(null);

  const refreshBluetoothPrinters = useCallback(() => {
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
        const chosen = info.printers.find((p) => p.address === preferred);
        if (chosen) {
          setBtStatus({ kind: "ready", label: `Ready · ${chosen.name}` });
        } else {
          setBtStatus({ kind: "none", label: "No paired printer found" });
        }
      } else if (info.error === "permission_requested") {
        setBtPrinters([]);
        setBtStatus({ kind: "permission", label: "Bluetooth permission required" });
      } else if (info.error === "bluetooth_disabled") {
        setBtPrinters([]);
        setBtStatus({ kind: "disabled", label: "Bluetooth is turned OFF" });
      } else {
        setBtPrinters([]);
        setBtStatus({ kind: "none", label: "No paired Bluetooth printer" });
      }
      return;
    }

    if (isWebBluetoothSupported()) {
      setBtStatus({ kind: "web_ble", label: "Web Bluetooth ready (LD0801 BLE)" });
    } else {
      setBtStatus({ kind: "unsupported", label: "Use Android APK or Chrome for Bluetooth" });
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    setPaperSize(defaultPaperSize);
    if (defaultPaperSize === "A4" || defaultPaperSize === "A5") {
      setLaserSize(defaultPaperSize);
    }
    refreshBluetoothPrinters();
  }, [open, defaultPaperSize, refreshBluetoothPrinters]);

  if (!receipt) return null;

  const heading = getReceiptHeading(receipt.txnType);
  const societyName = society?.name?.trim() || "Unity Mutually Aided Thrift & Credit Co-operative Society Ltd.";
  const regNo = society?.registration_number?.trim() || "TG/ADB/MACS/2026-10/CRDT";
  const phone = society?.contact_number?.trim() || "+91 94407 77484";
  const activeReceipt: ThermalReceiptData = { ...receipt, copyLabel };

  const formatAmt = (n: number | null | undefined) =>
    `₹${Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const handleDownloadPdf = async () => {
    setBusyMode("pdf");
    try {
      const filename = await downloadReceiptPdf(society, activeReceipt, paperSize);
      toast.success(`Saved ${filename}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not prepare receipt PDF");
    } finally {
      setBusyMode(null);
    }
  };

  const handleShareReceipt = async () => {
    setBusyMode("share");
    try {
      const result = await shareReceiptPdf(society, activeReceipt, paperSize);
      if (result === "downloaded") {
        toast.info("Browser share unavailable — Receipt PDF downloaded instead.");
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      toast.error(err instanceof Error ? err.message : "Could not share receipt");
    } finally {
      setBusyMode(null);
    }
  };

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

  const handleLaserPrint = async (size: LaserPaperSize = laserSize) => {
    setBusyMode("laser");
    try {
      await printReceiptLaser(society, activeReceipt, size);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to open system print dialog");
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
        setBtStatus({ kind: "ready", label: res.message });
      } else {
        toast.error(res.message);
        refreshBluetoothPrinters();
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

  const isLaserPreview = paperSize === "A4" || paperSize === "A5";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center justify-between gap-2 text-base">
            <span className="flex items-center gap-2">
              <Printer className="size-4 text-primary" /> Print &amp; Receipt Options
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

        {/* Paper Format Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/30 p-2">
          <span className="text-xs font-medium text-muted-foreground pl-1">Receipt Format</span>
          <div className="flex gap-1">
            {(["58mm", "A4", "A5"] as const).map((fmt) => (
              <Button
                key={fmt}
                type="button"
                size="sm"
                variant={paperSize === fmt ? "default" : "ghost"}
                className="h-7 px-2.5 text-xs"
                onClick={() => {
                  setPaperSize(fmt);
                  if (fmt === "A4" || fmt === "A5") setLaserSize(fmt);
                }}
              >
                {fmt === "58mm" ? "58mm Thermal" : `${fmt} Laser`}
              </Button>
            ))}
          </div>
        </div>

        {/* Live Receipt Visual Preview (58mm Thermal OR A4/A5 Laser) */}
        <div className="flex justify-center rounded-lg bg-muted/50 p-4 border">
          {!isLaserPreview ? (
            <div
              className="w-[244px] bg-[#fffefb] text-slate-900 px-3 py-3.5 shadow-md border border-slate-200 font-mono text-[11px] leading-snug"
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
                <span className="text-slate-600">{receipt.loanAccountNumber ? "Loan A/c:" : "A/c No:"}</span>
                <span className="font-bold text-right">{receipt.accountNumber}</span>
              </div>
              {receipt.productName && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-600">Product:</span>
                  <span className="font-bold text-right">{receipt.productName}</span>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <span className="text-slate-600">Mode:</span>
                <span className="font-bold text-right uppercase">{receipt.paymentMode || "cash"}</span>
              </div>

              <div className="my-1.5 border-t border-dashed border-slate-500" />
              {!receipt.hideBalance && receipt.previousBalance != null && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-600">{receipt.loanAccountNumber ? "Prev. Outst.:" : "Prev. Bal:"}</span>
                  <span className="font-bold text-right">{formatAmt(receipt.previousBalance)}</span>
                </div>
              )}
              {receipt.principalComponent != null && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-600">Principal:</span>
                  <span className="font-bold text-right">{formatAmt(receipt.principalComponent)}</span>
                </div>
              )}
              {receipt.interestComponent != null && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-600">Interest:</span>
                  <span className="font-bold text-right">{formatAmt(receipt.interestComponent)}</span>
                </div>
              )}
              {receipt.penaltyComponent != null && Number(receipt.penaltyComponent) > 0 && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-600">Penalty:</span>
                  <span className="font-bold text-right">{formatAmt(receipt.penaltyComponent)}</span>
                </div>
              )}
              <div className="flex justify-between gap-2 text-[12.5px] font-extrabold my-0.5">
                <span>{heading.amountLabel}</span>
                <span>{formatAmt(receipt.amount)}</span>
              </div>
              {!receipt.hideBalance && (
                <div className="flex justify-between gap-2 text-[11.5px] font-extrabold">
                  <span>{receipt.loanAccountNumber ? "REM. OUTST.:" : "NEW BAL:"}</span>
                  <span>{formatAmt(receipt.newBalance)}</span>
                </div>
              )}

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
                  : "Thank you for choosing Unity Society"}
                <div>* Computer Generated Receipt *</div>
              </div>
            </div>
          ) : (
            <div
              className="w-full max-w-[380px] rounded-md border border-slate-300 bg-white p-4 text-[11px] text-slate-900 shadow-sm"
              aria-label={`${paperSize} Laser Receipt Preview`}
            >
              <div className="flex items-center gap-2.5 border-b-2 border-[#0F2357] pb-2">
                <img
                  src="/Cslogo.webp"
                  onError={(e) => {
                    e.currentTarget.src = "/pasbooklogo.jpeg";
                  }}
                  alt="Society Logo"
                  className="size-9 object-contain"
                />
                <div className="min-w-0">
                  <div className="font-bold uppercase leading-tight text-[#0F2357] text-[11px]">{societyName}</div>
                  <div className="text-[9.5px] text-slate-500">Reg: {regNo} · Tel: {phone}</div>
                </div>
              </div>
              <div className="my-2 flex items-center justify-between rounded bg-slate-100 px-2 py-1">
                <span className="font-bold text-[#0F2357]">{heading.title}</span>
                <span className="rounded-full border border-slate-300 px-2 py-0.5 text-[9px] font-semibold">
                  {paperSize} · {copyLabel}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[10.5px]">
                <div><span className="text-slate-500">Receipt:</span> <strong>{receipt.receiptNumber}</strong></div>
                <div><span className="text-slate-500">Date:</span> <strong>{formatDate(receipt.txnDate)}</strong></div>
                <div><span className="text-slate-500">Member:</span> <strong>{receipt.memberName}</strong></div>
                <div><span className="text-slate-500">ID:</span> <strong>{receipt.memberNumber}</strong></div>
                <div><span className="text-slate-500">{receipt.loanAccountNumber ? "Loan A/c:" : "A/c:"}</span> <strong>{receipt.accountNumber}</strong></div>
                <div><span className="text-slate-500">Mode:</span> <strong className="uppercase">{receipt.paymentMode || "cash"}</strong></div>
              </div>
              <div className="mt-2 rounded border bg-slate-50 p-2 space-y-1 text-[10.5px]">
                {receipt.principalComponent != null && (
                  <div className="flex justify-between"><span>Principal</span><strong>{formatAmt(receipt.principalComponent)}</strong></div>
                )}
                {receipt.interestComponent != null && (
                  <div className="flex justify-between"><span>Interest</span><strong>{formatAmt(receipt.interestComponent)}</strong></div>
                )}
                <div className="flex justify-between font-bold text-[#0F2357] border-t pt-1">
                  <span>{heading.amountLabel.replace(/:$/, "")}</span>
                  <span>{formatAmt(receipt.amount)}</span>
                </div>
                {!receipt.hideBalance && (
                  <div className="flex justify-between"><span>{receipt.loanAccountNumber ? "Rem. Outst." : "New Balance"}</span><strong>{formatAmt(receipt.newBalance)}</strong></div>
                )}
              </div>
              <p className="mt-1.5 text-[9.5px] text-slate-600">
                <strong>In Words:</strong> {amountInWords(receipt.amount)}
              </p>
            </div>
          )}
        </div>

        {/* Bluetooth Thermal Printer (LD0801) Connection & Selection */}
        <div className="space-y-2 rounded-lg border p-3 bg-muted/20">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-semibold">
              <Bluetooth className="size-3.5 text-primary" /> Bluetooth Thermal Printer (LD0801)
            </span>
            <div className="flex items-center gap-1.5">
              <Badge
                variant={btStatus.kind === "ready" || btStatus.kind === "web_ble" ? "secondary" : "outline"}
                className="text-[10px]"
              >
                {btStatus.label}
              </Badge>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="size-6"
                title="Refresh paired Bluetooth printers"
                onClick={refreshBluetoothPrinters}
              >
                <RefreshCw className="size-3" />
              </Button>
            </div>
          </div>

          {isAndroidNativePrinterAvailable() && btPrinters.length > 0 && (
            <Select
              value={selectedMac}
              onValueChange={(mac) => {
                setSelectedMac(mac);
                const chosen = btPrinters.find((p) => p.address === mac);
                if (chosen) {
                  saveDefaultAndroidPrinter(chosen);
                  setBtStatus({ kind: "ready", label: `Ready · ${chosen.name}` });
                }
              }}
            >
              <SelectTrigger className="h-8 text-xs">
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
          )}
        </div>

        {/* PDF & Share Row */}
        <div className={allowShare ? "grid grid-cols-1 sm:grid-cols-2 gap-2" : "grid grid-cols-1 gap-2"}>
          <Button variant="outline" onClick={handleDownloadPdf} disabled={busyMode !== null}>
            <FileText className="mr-1.5 size-4" />
            {busyMode === "pdf" ? "Generating PDF…" : "Download Receipt PDF"}
          </Button>
          {allowShare && (
            <Button variant="outline" onClick={handleShareReceipt} disabled={busyMode !== null}>
              <Share2 className="mr-1.5 size-4" />
              {busyMode === "share" ? "Preparing Share…" : "Share Receipt"}
            </Button>
          )}
        </div>

        <details className="text-sm">
          <summary className="cursor-pointer font-medium">View Transaction Details</summary>
          <div className="mt-2 break-words rounded-md border p-3 text-xs space-y-1">
            <p>{receipt.txnNumber || receipt.receiptNumber} · {formatDate(receipt.txnDate)} · {receipt.paymentMode || "cash"}</p>
            <p>{receipt.memberName} · {receipt.memberNumber} · {receipt.accountNumber}</p>
            <p>{heading.title} · {formatAmt(receipt.amount)}</p>
            {!receipt.hideBalance && (
              <p>{receipt.loanAccountNumber ? "Remaining outstanding" : "Closing balance"} {formatAmt(receipt.newBalance)}</p>
            )}
            {receipt.narration && <p>{receipt.narration}</p>}
          </div>
        </details>

        {/* Print Transport Actions (USB 58mm + Bluetooth LD0801 + Laser/Normal A4/A5) */}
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

        {/* Laser / Normal Printer (A4 / A5 & System Bluetooth Print Service) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => handleLaserPrint("A4")}
            disabled={busyMode !== null}
          >
            <Printer className="mr-1.5 size-3.5" />
            {busyMode === "laser" && laserSize === "A4" ? "Opening Print…" : "Laser / Normal Print (A4)"}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => handleLaserPrint("A5")}
            disabled={busyMode !== null}
          >
            <Printer className="mr-1.5 size-3.5" />
            {busyMode === "laser" && laserSize === "A5" ? "Opening Print…" : "Laser / Normal Print (A5)"}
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
