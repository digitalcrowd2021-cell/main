package com.unitycredit.member;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.widget.Toast;

import com.google.android.play.core.install.InstallStateUpdatedListener;
import com.google.android.play.core.install.model.InstallStatus;
import android.content.pm.PackageInfo;
import android.net.Uri;

import androidx.core.content.pm.PackageInfoCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.play.core.appupdate.AppUpdateInfo;
import com.google.android.play.core.appupdate.AppUpdateManager;
import com.google.android.play.core.appupdate.AppUpdateManagerFactory;
import com.google.android.play.core.appupdate.AppUpdateOptions;
import com.google.android.play.core.install.model.AppUpdateType;
import com.google.android.play.core.install.model.UpdateAvailability;

@CapacitorPlugin(name = "UnityAppUpdate")
public class UnityAppUpdatePlugin extends Plugin {
    private static final int REQUEST_CODE_UPDATE = 9412;

    private AppUpdateManager updates;
    private AlertDialog restartPrompt;
    private final UpdatePromptState prompt = new UpdatePromptState();
    private final InstallStateUpdatedListener listener = state -> showRestartPrompt(state.installStatus());

    @Override
    public void load() {
        updates = AppUpdateManagerFactory.create(getContext());
    }

    @Override
    protected void handleOnResume() {
        if (!prompt.resume()) return;
        updates.registerListener(listener);
        // The download may have finished while the app was stopped.
        updates.getAppUpdateInfo().addOnSuccessListener(info -> {
            showRestartPrompt(info.installStatus());
        });
    }

    @Override
    protected void handleOnPause() {
        stopListening();
    }

    @Override
    protected void handleOnDestroy() {
        stopListening();
    }

    private void stopListening() {
        if (prompt.pause()) updates.unregisterListener(listener);
        if (restartPrompt != null) restartPrompt.dismiss();
        restartPrompt = null;
    }

    private void showRestartPrompt(int status) {
        Activity activity = getActivity();
        if (restartPrompt != null || activity == null
                || activity.isFinishing() || activity.isDestroyed() || !prompt.shouldShow(status)) return;
        restartPrompt = new AlertDialog.Builder(activity)
            .setTitle("Update ready")
            .setMessage("Restart Unity Credit to install the update. Finish any work you want to save first.")
            .setNegativeButton("Later", null)
            .setPositiveButton("Restart now", (dialog, which) -> {
                prompt.installing();
                updates.completeUpdate().addOnFailureListener(error -> {
                    prompt.failed();
                    Toast.makeText(getContext(), "Could not install the update. Reopen the app to retry.",
                        Toast.LENGTH_LONG).show();
                });
            })
            .create();
        restartPrompt.setOnDismissListener(dialog -> {
            if (dialog == restartPrompt) restartPrompt = null;
        });
        restartPrompt.show();
    }

    @PluginMethod
    public void getInstalledVersion(PluginCall call) {
        try {
            PackageInfo pInfo = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0);
            long versionCode = PackageInfoCompat.getLongVersionCode(pInfo);
            JSObject ret = new JSObject();
            ret.put("versionCode", versionCode);
            ret.put("versionName", pInfo.versionName != null ? pInfo.versionName : "1.0");
            ret.put("packageName", getContext().getPackageName());
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Unable to read installed app version", e);
        }
    }

    @PluginMethod
    public void checkPlayUpdate(PluginCall call) {
        try {
            updates.getAppUpdateInfo()
                .addOnSuccessListener(info -> {
                    JSObject ret = new JSObject();
                    int availability = info.updateAvailability();
                    boolean updateAvailable = availability == UpdateAvailability.UPDATE_AVAILABLE
                        || availability == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS;
                    ret.put("playStoreAvailable", true);
                    ret.put("updateAvailable", updateAvailable);
                    int status = info.installStatus();
                    ret.put("flexibleActive", status == InstallStatus.DOWNLOADED || status == InstallStatus.DOWNLOADING
                        || status == InstallStatus.PENDING || status == InstallStatus.INSTALLING);
                    ret.put("inProgress", availability == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS);
                    ret.put("availableVersionCode", info.availableVersionCode());
                    ret.put("immediateAllowed", info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE));
                    ret.put("flexibleAllowed", info.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE));
                    call.resolve(ret);
                })
                .addOnFailureListener(err -> {
                    JSObject ret = new JSObject();
                    ret.put("playStoreAvailable", false);
                    ret.put("updateAvailable", false);
                    ret.put("inProgress", false);
                    ret.put("availableVersionCode", 0);
                    ret.put("immediateAllowed", false);
                    ret.put("flexibleAllowed", false);
                    ret.put("error", err.getMessage());
                    call.resolve(ret);
                });
        } catch (Exception e) {
            JSObject ret = new JSObject();
            ret.put("playStoreAvailable", false);
            ret.put("updateAvailable", false);
            ret.put("error", e.getMessage());
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void startPlayUpdate(PluginCall call) {
        boolean mandatory = Boolean.TRUE.equals(call.getBoolean("mandatory", false));
        int updateType = mandatory ? AppUpdateType.IMMEDIATE : AppUpdateType.FLEXIBLE;
        try {
            updates.getAppUpdateInfo()
                .addOnSuccessListener(info -> {
                    int availability = info.updateAvailability();
                    boolean ready = (availability == UpdateAvailability.UPDATE_AVAILABLE
                        || availability == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS)
                        && info.isUpdateTypeAllowed(updateType);
                    if (ready && getActivity() != null) {
                        try {
                            boolean started = updates.startUpdateFlowForResult(
                                info,
                                getActivity(),
                                AppUpdateOptions.newBuilder(updateType).build(),
                                REQUEST_CODE_UPDATE
                            );
                            JSObject ret = new JSObject();
                            ret.put("started", started);
                            ret.put("fallbackToStore", !started);
                            call.resolve(ret);
                        } catch (Exception ex) {
                            JSObject ret = new JSObject();
                            ret.put("started", false);
                            ret.put("fallbackToStore", true);
                            call.resolve(ret);
                        }
                    } else {
                        JSObject ret = new JSObject();
                        ret.put("started", false);
                        ret.put("fallbackToStore", true);
                        call.resolve(ret);
                    }
                })
                .addOnFailureListener(err -> {
                    JSObject ret = new JSObject();
                    ret.put("started", false);
                    ret.put("fallbackToStore", true);
                    call.resolve(ret);
                });
        } catch (Exception e) {
            JSObject ret = new JSObject();
            ret.put("started", false);
            ret.put("fallbackToStore", true);
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void openPlayStore(PluginCall call) {
        String customUrl = call.getString("url");
        String pkg = getContext().getPackageName();
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=" + pkg));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            String webUrl = (customUrl != null && !customUrl.isEmpty())
                ? customUrl
                : "https://play.google.com/store/apps/details?id=" + pkg;
            Intent webIntent = new Intent(Intent.ACTION_VIEW, Uri.parse(webUrl));
            webIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(webIntent);
            call.resolve();
        }
    }
}
