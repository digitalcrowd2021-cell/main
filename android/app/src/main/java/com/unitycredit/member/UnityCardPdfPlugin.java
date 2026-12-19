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
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.io.OutputStream;

/** WebView cannot hand a blob URL to Android's download or print service. */
@CapacitorPlugin(name = "UnityCardPdf")
public final class UnityCardPdfPlugin extends Plugin {
    private static final String FILE = "Unity_ID_Card.pdf";
    private byte[] pending;

    @PluginMethod
    public void output(PluginCall call) {
        String encoded = call.getString("pdf", "");
        if (encoded.length() > 8_000_000 || !encoded.startsWith("JVBERi0")) {
            call.reject("Invalid ID card document");
            return;
        }
        final byte[] pdf;
        try {
            pdf = Base64.decode(encoded, Base64.NO_WRAP);
        } catch (IllegalArgumentException error) {
            call.reject("Invalid ID card encoding");
            return;
        }
        // Keep the document out of saved activity state.
        call.getData().remove("pdf");
        getActivity().runOnUiThread(() -> {
            if (!UnityCameraPlugin.activePortal(getBridge()) || pending != null) {
                call.reject("Return to your unlocked member portal and try again");
                return;
            }
            try {
                if (call.getBoolean("print", false)) {
                    PrintManager manager = getActivity().getSystemService(PrintManager.class);
                    PrintAttributes.MediaSize stock = new PrintAttributes.MediaSize("UNITY_ID", "Unity ID Card",
                        Math.round(85.35f * 1000 / 25.4f), Math.round(53.98f * 1000 / 25.4f));
                    PrintAttributes attrs = new PrintAttributes.Builder().setMediaSize(stock)
                        .setMinMargins(PrintAttributes.Margins.NO_MARGINS).build();
                    manager.print(FILE, new CardAdapter(pdf), attrs);
                    call.resolve();
                } else {
                    pending = pdf;
                    Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("application/pdf").putExtra(Intent.EXTRA_TITLE, FILE);
                    startActivityForResult(call, intent, "saveCard");
                }
            } catch (RuntimeException error) {
                pending = null;
                call.reject("Android could not open the document service");
            }
        });
    }

    @ActivityCallback
    private void saveCard(PluginCall call, ActivityResult result) {
        byte[] bytes = pending;
        pending = null;
        if (call == null) return;
        Uri uri = result.getData() == null ? null : result.getData().getData();
        if (bytes == null || result.getResultCode() != Activity.RESULT_OK || uri == null ||
                !"content".equals(uri.getScheme())) {
            call.reject("ID card save cancelled");
            return;
        }
        getBridge().execute(() -> {
            try (OutputStream out = getContext().getContentResolver().openOutputStream(uri, "w")) {
                if (out == null) throw new IOException();
                out.write(bytes);
            } catch (IOException | RuntimeException error) {
                call.reject("Could not save ID card");
                return;
            }
            call.resolve();
        });
    }

    // Send the exact PDF. Do not lay out HTML or rasterize it at screen resolution.
    private static final class CardAdapter extends PrintDocumentAdapter {
        private final byte[] pdf;
        CardAdapter(byte[] pdf) { this.pdf = pdf; }

        @Override
        public void onLayout(PrintAttributes oldAttrs, PrintAttributes newAttrs, CancellationSignal signal,
                             LayoutResultCallback callback, Bundle extras) {
            if (signal.isCanceled()) callback.onLayoutCancelled();
            else callback.onLayoutFinished(new PrintDocumentInfo.Builder(FILE)
                .setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT)
                .setPageCount(PrintDocumentInfo.PAGE_COUNT_UNKNOWN).build(), false);
        }

        @Override
        public void onWrite(PageRange[] pages, ParcelFileDescriptor dest, CancellationSignal signal,
                            WriteResultCallback callback) {
            try (OutputStream out = new ParcelFileDescriptor.AutoCloseOutputStream(dest)) {
                if (!signal.isCanceled()) out.write(pdf);
            } catch (IOException error) {
                callback.onWriteFailed("Could not send ID card to printer");
                return;
            }
            if (signal.isCanceled()) callback.onWriteCancelled();
            else callback.onWriteFinished(new PageRange[]{ PageRange.ALL_PAGES });
        }
    }
}
