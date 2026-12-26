import { Capacitor, registerPlugin } from "@capacitor/core";

export interface UnityReceiptNativePlugin {
  sharePdf(options: { pdf: string; filename: string; title?: string | undefined; text?: string | undefined }): Promise<void>;
  savePdf(options: { pdf: string; filename: string }): Promise<void>;
  printPdf(options: { pdf: string; filename: string; paperSize?: "A4" | "A5" }): Promise<void>;
}

const UnityReceipt = registerPlugin<UnityReceiptNativePlugin>("UnityReceipt");

export function isUnityReceiptNativeAvailable(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("UnityReceipt");
}

export async function shareReceiptPdfNative(options: {
  base64: string;
  filename: string;
  title?: string;
  text?: string;
}): Promise<void> {
  await UnityReceipt.sharePdf({
    pdf: options.base64,
    filename: options.filename,
    title: options.title,
    text: options.text,
  });
}

export async function saveReceiptPdfNative(options: { base64: string; filename: string }): Promise<void> {
  await UnityReceipt.savePdf({
    pdf: options.base64,
    filename: options.filename,
  });
}

export async function printReceiptPdfNative(options: {
  base64: string;
  filename: string;
  paperSize: "A4" | "A5";
}): Promise<void> {
  await UnityReceipt.printPdf({
    pdf: options.base64,
    filename: options.filename,
    paperSize: options.paperSize,
  });
}
