package com.unitycredit.member;

import android.Manifest;
import android.util.Log;
import android.webkit.PermissionRequest;

import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.lifecycle.DefaultLifecycleObserver;
import androidx.lifecycle.LifecycleOwner;

import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeWebChromeClient;

// Preserve Capacitor's file picker, dialogs and other WebChromeClient behavior.
final class UnityCameraChromeClient extends BridgeWebChromeClient implements DefaultLifecycleObserver {
    private final Bridge bridge;
    private final ActivityResultLauncher<String> cameraPermission;
    private PermissionRequest pending;
    private boolean requesting;

    UnityCameraChromeClient(Bridge bridge) {
        super(bridge);
        this.bridge = bridge;
        bridge.getActivity().getLifecycle().addObserver(this);
        cameraPermission = bridge.registerForActivityResult(
            new ActivityResultContracts.RequestPermission(), granted -> {
                requesting = false;
                UnityCameraPlugin.recordDecision(bridge.getActivity(), granted);
                PermissionRequest request = pending;
                pending = null;
                if (request != null) finishRequest(request);
            }
        );
    }

    private boolean allowed(PermissionRequest request) {
        String[] resources = request.getResources();
        return resources.length == 1 && PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resources[0])
            && UnityCameraPlugin.trusted(request.getOrigin())
            && UnityCameraPlugin.activePortal(bridge);
    }

    private void finishRequest(PermissionRequest request) {
        if (allowed(request) && UnityCameraPlugin.hasCameraPermission(bridge.getActivity())) {
            request.grant(new String[] { PermissionRequest.RESOURCE_VIDEO_CAPTURE });
            Log.i("UnityCamera", "Granted video capture to the Unity portal");
        } else {
            request.deny();
        }
    }

    @Override
    public void onPermissionRequest(PermissionRequest request) {
        if (requesting || !allowed(request)) {
            request.deny();
            return;
        }
        String status = UnityCameraPlugin.status(bridge.getActivity());
        if ("granted".equals(status) || "blocked".equals(status)) {
            finishRequest(request);
            return;
        }
        requesting = true;
        pending = request;
        try {
            cameraPermission.launch(Manifest.permission.CAMERA);
        } catch (IllegalStateException | SecurityException error) {
            requesting = false;
            pending = null;
            request.deny();
            Log.w("UnityCamera", "Camera permission request unavailable", error);
        }
    }

    @Override
    public void onPermissionRequestCanceled(PermissionRequest request) {
        // The OS dialog may still be open. Its result must never grant a newer request.
        if (pending == request) pending = null;
    }

    @Override
    public void onStop(LifecycleOwner owner) {
        PermissionRequest request = pending;
        pending = null;
        if (request != null) request.deny();
    }
}
