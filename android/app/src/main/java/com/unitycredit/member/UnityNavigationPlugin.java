package com.unitycredit.member;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "UnityNavigation")
public class UnityNavigationPlugin extends Plugin {
    private static volatile UnityNavigationPlugin activeInstance;

    @Override
    public void load() {
        super.load();
        activeInstance = this;
    }

    @Override
    protected void handleOnDestroy() {
        if (activeInstance == this) {
            activeInstance = null;
        }
        super.handleOnDestroy();
    }

    public static boolean dispatchBackToWeb() {
        UnityNavigationPlugin inst = activeInstance;
        if (inst == null || !inst.hasListeners("backPressed")) {
            return false;
        }
        inst.notifyListeners("backPressed", new JSObject());
        return true;
    }

    @PluginMethod
    public void exitApp(PluginCall call) {
        if (getActivity() != null) {
            getActivity().runOnUiThread(() -> {
                getActivity().finishAffinity();
            });
        }
        call.resolve();
    }
}
