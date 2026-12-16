package com.unitycredit.member;

import android.Manifest;
import android.content.Intent;
import android.util.Log;
import com.capacitorjs.plugins.pushnotifications.PushNotificationsPlugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;

// Keep the public bridge name so older hosted clients also use the guard.
@CapacitorPlugin(
    name = "PushNotifications",
    permissions = @Permission(strings = { Manifest.permission.POST_NOTIFICATIONS }, alias = "receive")
)
public final class GuardedPushNotificationsPlugin extends PushNotificationsPlugin {
    @Override
    public void sendToken(String token) {
        Log.i("UnityPush", "FCM registration token available");
        super.sendToken(token);
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        // FCM may strip its reserved message ID. Capacitor expects it to dispatch the tap.
        String id = intent.getStringExtra("notification_id");
        if (id != null && id.matches("[0-9a-fA-F-]{36}") && !intent.hasExtra("google.message_id")) {
            intent.putExtra("google.message_id", id);
        }
        super.handleOnNewIntent(intent);
    }

    @Override
    @PluginMethod
    public void register(PluginCall call) {
        if (!UnityPushGuardPlugin.ensureFirebaseInitialized(getContext())) {
            call.reject("Push unavailable: check android/app/google-services.json");
            return;
        }
        try {
            super.register(call);
        } catch (RuntimeException | LinkageError error) {
            call.reject("Firebase Messaging registration unavailable");
        }
    }

    @Override
    @PluginMethod
    public void unregister(PluginCall call) {
        if (!UnityPushGuardPlugin.ensureFirebaseInitialized(getContext())) {
            call.resolve();
            return;
        }
        try {
            super.unregister(call);
        } catch (RuntimeException | LinkageError error) {
            call.reject("Firebase Messaging unavailable");
        }
    }
}
