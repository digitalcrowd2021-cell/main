package com.unitycredit.member;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintDocumentInfo;
import android.print.PrintManager;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;

@CapacitorPlugin(name = "UnityReceipt")
public final class UnityReceiptPlugin extends Plugin {
    private byte[] pendingSaveBytes;

    private static String sanitizeFilename(String raw) {
        String base = raw == null ? "Unity_Receipt.pdf" : raw.replaceAll("[^a-zA-Z0-9._-]", "_");
        if (!base.toLowerCase().endsWith(".pdf")) {
            base = base + ".pdf";
        }
        return base;
    }

    private static byte[] decodePdf(PluginCall call) {
        String encoded = call.getString("pdf", "");
        if (encoded == null || encoded.length() > 8_000_000 || !encoded.startsWith("JVBERi0")) {
            call.reject("Invalid receipt PDF document");
            return null;
        }
        try {
            byte[] pdf = Base64.decode(encoded, Base64.NO_WRAP);
            call.getData().remove("pdf");
            return pdf;
        } catch (IllegalArgumentException error) {
            call.reject("Invalid receipt PDF encoding");
            return null;
        }
    }

    @PluginMethod
    public void sharePdf(PluginCall call) {
        byte[] pdf = decodePdf(call);
        if (pdf == null) return;

        String filename = sanitizeFilename(call.getString("filename", "Unity_Receipt.pdf"));
        String title = call.getString("title", "Share Receipt");
        String text = call.getString("text", "Unity Co-operative Society Receipt");

        getBridge().execute(() -> {
            try {
                File dir = new File(getContext().getCacheDir(), "receipts");
                if (!dir.exists() && !dir.mkdirs()) {
                    call.reject("Could not prepare receipt cache directory");
                    return;
                }
                File outFile = new File(dir, filename);
                try (FileOutputStream out = new FileOutputStream(outFile, false)) {
                    out.write(pdf);
                }
                Uri contentUri = FileProvider.getUriForFile(
                    getContext(),
                    getContext().getPackageName() + ".fileprovider",
                    outFile
                );

                Intent sendIntent = new Intent(Intent.ACTION_SEND);
                sendIntent.setType("application/pdf");
                sendIntent.putExtra(Intent.EXTRA_STREAM, contentUri);
                sendIntent.putExtra(Intent.EXTRA_SUBJECT, title);
                sendIntent.putExtra(Intent.EXTRA_TEXT, text);
                sendIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

                Intent chooser = Intent.createChooser(sendIntent, title);
                chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

                getActivity().runOnUiThread(() -> {
                    try {
                        getActivity().startActivity(chooser);
                        call.resolve();
                    } catch (RuntimeException err) {
                        call.reject("Could not open Android share sheet");
                    }
                });
            } catch (IOException | RuntimeException err) {
                call.reject("Failed to share receipt PDF");
            }
        });
    }

    @PluginMethod
    public void savePdf(PluginCall call) {
        byte[] pdf = decodePdf(call);
        if (pdf == null) return;
        String filename = sanitizeFilename(call.getString("filename", "Unity_Receipt.pdf"));

        getActivity().runOnUiThread(() -> {
            if (pendingSaveBytes != null) {
                call.reject("Another receipt save is already in progress");
                return;
            }
            try {
                pendingSaveBytes = pdf;
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("application/pdf")
                    .putExtra(Intent.EXTRA_TITLE, filename);
                startActivityForResult(call, intent, "onSavePdfResult");
            } catch (RuntimeException err) {
                pendingSaveBytes = null;
                call.reject("Could not open Android document saver");
            }
        });
    }

    @ActivityCallback
    private void onSavePdfResult(PluginCall call, ActivityResult result) {
        byte[] bytes = pendingSaveBytes;
        pendingSaveBytes = null;
        if (call == null) return;
        Uri uri = result.getData() == null ? null : result.getData().getData();
        if (bytes == null || result.getResultCode() != Activity.RESULT_OK || uri == null || !"content".equals(uri.getScheme())) {
            call.reject("Receipt save cancelled");
            return;
        }
        getBridge().execute(() -> {
            try (OutputStream out = getContext().getContentResolver().openOutputStream(uri, "w")) {
                if (out == null) throw new IOException();
                out.write(bytes);
            } catch (IOException | RuntimeException err) {
                call.reject("Could not write receipt PDF");
                return;
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void printPdf(PluginCall call) {
        byte[] pdf = decodePdf(call);
        if (pdf == null) return;
        String filename = sanitizeFilename(call.getString("filename", "Unity_Receipt.pdf"));
        String paperSize = call.getString("paperSize", "A4");

        getActivity().runOnUiThread(() -> {
            try {
                PrintManager manager = getActivity().getSystemService(PrintManager.class);
                if (manager == null) {
                    call.reject("Android print service unavailable");
                    return;
                }
                PrintAttributes.MediaSize media = "A5".equalsIgnoreCase(paperSize)
                    ? PrintAttributes.MediaSize.ISO_A5
                    : PrintAttributes.MediaSize.ISO_A4;
                PrintAttributes attrs = new PrintAttributes.Builder()
                    .setMediaSize(media)
                    .build();
                manager.print(filename, new ReceiptAdapter(filename, pdf), attrs);
                call.resolve();
            } catch (RuntimeException err) {
                call.reject("Android could not open print service");
            }
        });
    }

    private static final class ReceiptAdapter extends PrintDocumentAdapter {
        private final String fileName;
        private final byte[] pdf;

        ReceiptAdapter(String fileName, byte[] pdf) {
            this.fileName = fileName;
            this.pdf = pdf;
        }

        @Override
        public void onLayout(PrintAttributes oldAttrs, PrintAttributes newAttrs, CancellationSignal signal,
                             LayoutResultCallback callback, Bundle extras) {
            if (signal.isCanceled()) {
                callback.onLayoutCancelled();
            } else {
                callback.onLayoutFinished(
                    new PrintDocumentInfo.Builder(fileName)
                        .setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT)
                        .setPageCount(PrintDocumentInfo.PAGE_COUNT_UNKNOWN)
                        .build(),
                    false
                );
            }
        }

        @Override
        public void onWrite(PageRange[] pages, ParcelFileDescriptor dest, CancellationSignal signal,
                            WriteResultCallback callback) {
            try (OutputStream out = new ParcelFileDescriptor.AutoCloseOutputStream(dest)) {
                if (!signal.isCanceled()) out.write(pdf);
            } catch (IOException error) {
                callback.onWriteFailed("Could not send receipt to printer");
                return;
            }
            if (signal.isCanceled()) callback.onWriteCancelled();
            else callback.onWriteFinished(new PageRange[]{PageRange.ALL_PAGES});
        }
    }
}
