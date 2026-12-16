package com.unitycredit.member;

import android.content.Context;
import android.app.NotificationManager;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.util.Log;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.firebase.FirebaseApp;
import com.google.firebase.messaging.FirebaseMessaging;

@CapacitorPlugin(name = "UnityPushGuard")
public class UnityPushGuardPlugin extends Plugin {
    private static final String TAG = "UnityPushGuard";

    public static boolean ensureFirebaseInitialized(Context context) {
        try {
            FirebaseApp app = FirebaseApp.initializeApp(context.getApplicationContext());
            if (app == null || app.getOptions().getProjectId() == null
                    || app.getOptions().getApiKey() == null
                    || !app.getOptions().getApiKey().matches("A[\\w-]{38}")
                    || !app.getOptions().getApplicationId().contains(":android:")) {
                Log.w(TAG, "Push disabled: check android/app/google-services.json");
                return false;
            }
            FirebaseMessaging.getInstance();
            Log.i(TAG, "Default Firebase app and Messaging ready");
            return true;
        } catch (RuntimeException | LinkageError t) {
            Log.w(TAG, "Firebase is not initialized: " + t.getMessage());
            return false;
        }
    }

    @PluginMethod
    public void isFirebaseReady(PluginCall call) {
        JSObject ret = new JSObject();
        try {
            boolean ready = ensureFirebaseInitialized(getContext());
            ret.put("ready", ready);
            if (!ready) {
                ret.put("reason", "FirebaseApp is not initialized. Check android/app/google-services.json.");
            }
        } catch (Throwable t) {
            ret.put("ready", false);
            ret.put("reason", t.getMessage() != null ? t.getMessage() : "Firebase check failed");
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void dismissRead(PluginCall call) {
        String id = call.getString("id", "");
        boolean all = Boolean.TRUE.equals(call.getBoolean("all", false));
        NotificationManager manager = getContext().getSystemService(NotificationManager.class);
        for (android.service.notification.StatusBarNotification item : manager.getActiveNotifications()) {
            String tag = item.getTag();
            if (tag != null && tag.startsWith("unity-") && (all || tag.equals("unity-" + id))) {
                manager.cancel(tag, item.getId());
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void openNotificationSettings(PluginCall call) {
        try {
            Context ctx = getContext();
            Intent intent = new Intent();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                intent.setAction(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                intent.putExtra(Settings.EXTRA_APP_PACKAGE, ctx.getPackageName());
            } else {
                intent.setAction(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                intent.setData(Uri.fromParts("package", ctx.getPackageName(), null));
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
            call.resolve();
        } catch (Throwable t) {
            call.reject("Unable to open notification settings: " + t.getMessage());
        }
    }
}
