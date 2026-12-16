package com.unitycredit.member;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.provider.Settings;

import androidx.lifecycle.Lifecycle;

import com.getcapacitor.Bridge;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "UnityCamera")
public final class UnityCameraPlugin extends Plugin {
    private static final String PREFS = "unity_camera";
    private static final String BLOCKED = "blocked";

    static boolean trusted(Uri uri) {
        if (uri == null || !"https".equalsIgnoreCase(uri.getScheme())) return false;
        String authority = uri.getEncodedAuthority();
        return "unitycredit.in".equalsIgnoreCase(authority) || "unitycredit.in:443".equalsIgnoreCase(authority);
    }

    static boolean activePortal(Bridge bridge) {
        String url = bridge.getWebView().getUrl();
        return url != null && trusted(Uri.parse(url)) && !UnityAppLockPlugin.isCurrentlyLocked()
            && bridge.getActivity().getLifecycle().getCurrentState().isAtLeast(Lifecycle.State.STARTED);
    }

    static boolean hasCameraPermission(Activity activity) {
        return activity.checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED;
    }

    static void recordDecision(Activity activity, boolean granted) {
        // A first-time request and a permanent denial both have no rationale. Only
        // remember the latter after an actual denial, never after a previous grant.
        boolean blocked = !granted && !activity.shouldShowRequestPermissionRationale(Manifest.permission.CAMERA);
        activity.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean(BLOCKED, blocked).apply();
    }

    static String status(Activity activity) {
        boolean blocked = activity.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean(BLOCKED, false);
        if (hasCameraPermission(activity)) {
            if (blocked) recordDecision(activity, true);
            return "granted";
        }
        if (activity.shouldShowRequestPermissionRationale(Manifest.permission.CAMERA)) return "denied";
        return blocked ? "blocked" : "prompt";
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (!activePortal(getBridge())) {
                call.reject("Camera unavailable outside the unlocked Unity portal");
                return;
            }
            JSObject result = new JSObject();
            result.put("status", status(getActivity()));
            call.resolve(result);
        });
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (!activePortal(getBridge())) {
                call.reject("Open settings from the unlocked Unity portal");
                return;
            }
            try {
                Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.fromParts("package", getContext().getPackageName(), null));
                getActivity().startActivity(intent);
                call.resolve();
            } catch (ActivityNotFoundException | SecurityException error) {
                call.reject("Could not open Android app settings");
            }
        });
    }

    @Override
    protected void handleOnStop() {
        notifyListeners("background", new JSObject());
    }

    @Override
    protected void handleOnResume() {
        notifyListeners("foreground", new JSObject());
    }
}
