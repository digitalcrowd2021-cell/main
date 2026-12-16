package com.unitycredit.member;

import android.Manifest;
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
