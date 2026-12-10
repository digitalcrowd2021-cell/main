package com.unitycredit.member;

import android.content.pm.PackageManager;
import android.os.Build;
import android.security.keystore.KeyPermanentlyInvalidatedException;
import android.view.WindowManager;

import androidx.annotation.NonNull;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import androidx.fragment.app.FragmentActivity;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONObject;

import java.util.concurrent.Executor;

import javax.crypto.Cipher;
import javax.crypto.SecretKey;

@CapacitorPlugin(name = "UnityAppLock")
public class UnityAppLockPlugin extends Plugin {
    private static volatile boolean sIsLocked = false;
    private static volatile boolean sIsAuthenticatingBiometric = false;

    private AppLockStore store;
    private long lastBackgroundAtMs = 0L;

    public static boolean isCurrentlyLocked() {
        return sIsLocked;
    }

    @Override
    public void load() {
        store = new AppLockStore(getContext());
        JSONObject vault = store.readVault();
        boolean enabled = vault.optBoolean("enabled", false);
        // Always start locked on cold process launch if App Lock is enabled
        sIsLocked = enabled;
        updateWindowSecureFlag(enabled);
    }

    private void updateWindowSecureFlag(boolean secure) {
        FragmentActivity activity = getActivity();
        if (activity == null) return;
        activity.runOnUiThread(() -> {
            if (secure) {
                activity.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
            } else {
                activity.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
            }
        });
    }

    private JSObject buildStatusObject() {
        JSONObject vault = store.readVault();
        boolean enabled = vault.optBoolean("enabled", false);
        long lockoutUntilMs = vault.optLong("lockoutUntilMs", 0L);
        long now = System.currentTimeMillis();
        long remainingSec = lockoutUntilMs > now ? (long) Math.ceil((lockoutUntilMs - now) / 1000.0) : 0L;

        JSObject out = new JSObject();
        out.put("configured", vault.optBoolean("configured", false));
        out.put("enabled", enabled);
        out.put("hasPin", vault.has("pinHash") && !vault.optString("pinHash", "").isEmpty());
        out.put("fingerprintEnabled", vault.optBoolean("fingerprintEnabled", false));
        out.put("faceEnabled", vault.optBoolean("faceEnabled", false));
        out.put("lockOnBackground", vault.optBoolean("lockOnBackground", true));
        out.put("inactivityTimeoutSeconds", vault.optInt("inactivityTimeoutSeconds", 60));
        out.put("setupDismissed", vault.optBoolean("setupDismissed", false));
        out.put("boundUserId", vault.optString("boundUserId", ""));
        out.put("isLocked", enabled && sIsLocked);
        out.put("failedAttempts", vault.optInt("failedAttempts", 0));
        out.put("lockoutRemainingSeconds", remainingSec);
        return out;
    }

    private void emitLockState(String reason) {
        JSObject payload = buildStatusObject();
        payload.put("reason", reason);
        notifyListeners("lockStateChanged", payload, true);
    }

    @Override
    protected void handleOnStop() {
        super.handleOnStop();
        if (store == null) return;
        JSONObject vault = store.readVault();
        if (!vault.optBoolean("enabled", false)) return;
        if (sIsAuthenticatingBiometric) return;

        lastBackgroundAtMs = System.currentTimeMillis();
        if (vault.optBoolean("lockOnBackground", true)) {
            sIsLocked = true;
            emitLockState("background");
        }
    }

    @Override
    protected void handleOnStart() {
        super.handleOnStart();
        if (store == null) return;
        JSONObject vault = store.readVault();
        if (!vault.optBoolean("enabled", false)) {
            sIsLocked = false;
            return;
        }
        if (sIsAuthenticatingBiometric) return;

        if (vault.optBoolean("lockOnBackground", true) && lastBackgroundAtMs > 0L) {
            sIsLocked = true;
            emitLockState("foreground");
            return;
        }

        int timeoutSec = vault.optInt("inactivityTimeoutSeconds", 60);
        if (timeoutSec > 0 && lastBackgroundAtMs > 0L) {
            long elapsed = System.currentTimeMillis() - lastBackgroundAtMs;
            if (elapsed >= timeoutSec * 1000L) {
                sIsLocked = true;
                emitLockState("timeout");
            }
        }
    }

    @PluginMethod
    public void checkBiometricAvailability(PluginCall call) {
        FragmentActivity activity = getActivity();
        if (activity == null) {
            call.reject("Activity unavailable");
            return;
        }
        BiometricManager bm = BiometricManager.from(activity);
        int res = bm.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG);
        PackageManager pm = activity.getPackageManager();
        boolean hasFingerprint = pm.hasSystemFeature(PackageManager.FEATURE_FINGERPRINT);
        boolean hasFace = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && pm.hasSystemFeature(PackageManager.FEATURE_FACE);

        String status;
        String msg;
        switch (res) {
            case BiometricManager.BIOMETRIC_SUCCESS:
                status = "available";
                msg = "Strong biometric authentication is ready.";
                break;
            case BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED:
                status = "none_enrolled";
                msg = "No biometrics enrolled on this device. You can use App PIN or enroll a fingerprint in Android Settings.";
                break;
            case BiometricManager.BIOMETRIC_ERROR_NO_HARDWARE:
                status = "no_hardware";
                msg = "Biometric hardware is unavailable on this device.";
                break;
            case BiometricManager.BIOMETRIC_ERROR_HW_UNAVAILABLE:
                status = "hw_unavailable";
                msg = "Biometric hardware is currently unavailable.";
                break;
            default:
                status = "unavailable";
                msg = "Biometric authentication is not supported on this device.";
                break;
        }

        JSObject out = new JSObject();
        out.put("strongBiometricAvailable", res == BiometricManager.BIOMETRIC_SUCCESS);
        out.put("fingerprintHardware", hasFingerprint);
        out.put("faceHardware", hasFace);
        out.put("status", status);
        out.put("statusMessage", msg);
        call.resolve(out);
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        call.resolve(buildStatusObject());
    }

    @PluginMethod
    public void configureLock(PluginCall call) {
        try {
            JSONObject vault = store.readVault();
            boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", true));
            String pin = call.getString("pin", null);
            Boolean fp = call.getBoolean("fingerprintEnabled");
            Boolean face = call.getBoolean("faceEnabled");
            Boolean lockBg = call.getBoolean("lockOnBackground");
            Integer timeoutSec = call.getInt("inactivityTimeoutSeconds");
            String userId = call.getString("userId", null);

            if (pin != null && !pin.isEmpty()) {
                if (!pin.matches("^(\\d{4}|\\d{6})$")) {
                    call.reject("App PIN must be 4 or 6 digits.");
                    return;
                }
                String salt = AppLockStore.generateSaltBase64();
                String hash = AppLockStore.hashPin(pin, salt);
                vault.put("pinSalt", salt);
                vault.put("pinHash", hash);
            } else if (enabled && (!vault.has("pinHash") || vault.optString("pinHash", "").isEmpty())) {
                call.reject("A 4-digit or 6-digit App PIN is required to enable App Lock.");
                return;
            }

            vault.put("configured", true);
            vault.put("enabled", enabled);
            vault.put("setupDismissed", true);
            if (fp != null) vault.put("fingerprintEnabled", fp);
            if (face != null) vault.put("faceEnabled", face);
            if (lockBg != null) vault.put("lockOnBackground", lockBg);
            if (timeoutSec != null) vault.put("inactivityTimeoutSeconds", Math.max(0, timeoutSec));
            if (userId != null) vault.put("boundUserId", userId);
            vault.put("failedAttempts", 0);
            vault.put("lockoutUntilMs", 0L);

            store.writeVault(vault);
            sIsLocked = false;
            updateWindowSecureFlag(enabled);
            emitLockState("configured");
            call.resolve(buildStatusObject());
        } catch (Exception e) {
            call.reject("Could not save App Security settings.");
        }
    }

    @PluginMethod
    public void verifyPin(PluginCall call) {
        String pin = call.getString("pin", "");
        if (pin == null || !pin.matches("^(\\d{4}|\\d{6})$")) {
            call.reject("Enter your 4-digit or 6-digit App PIN.");
            return;
        }
        try {
            JSONObject vault = store.readVault();
            long now = System.currentTimeMillis();
            long lockoutUntil = vault.optLong("lockoutUntilMs", 0L);
            if (lockoutUntil > now) {
                long rem = (long) Math.ceil((lockoutUntil - now) / 1000.0);
                JSObject out = new JSObject();
                out.put("authenticated", false);
                out.put("lockedOut", true);
                out.put("lockoutRemainingSeconds", rem);
                out.put("message", "Too many incorrect PIN attempts. Try again in " + rem + "s.");
                call.resolve(out);
                return;
            }

            String salt = vault.optString("pinSalt", "");
            String hash = vault.optString("pinHash", "");
            if (salt.isEmpty() || hash.isEmpty()) {
                call.reject("App PIN is not configured.");
                return;
            }

            boolean ok = AppLockStore.verifyPinHash(pin, salt, hash);
            if (ok) {
                vault.put("failedAttempts", 0);
                vault.put("lockoutUntilMs", 0L);
                store.writeVault(vault);
                sIsLocked = false;
                lastBackgroundAtMs = 0L;
                emitLockState("unlocked_pin");
                JSObject out = new JSObject();
                out.put("authenticated", true);
                out.put("status", buildStatusObject());
                call.resolve(out);
                return;
            }

            int attempts = vault.optInt("failedAttempts", 0) + 1;
            boolean triggerLockout = attempts >= AppLockStore.MAX_PIN_ATTEMPTS;
            long newLockoutUntil = triggerLockout ? (now + AppLockStore.LOCKOUT_DURATION_MS) : 0L;
            vault.put("failedAttempts", triggerLockout ? 0 : attempts);
            vault.put("lockoutUntilMs", newLockoutUntil);
            store.writeVault(vault);

            JSObject out = new JSObject();
            out.put("authenticated", false);
            out.put("lockedOut", triggerLockout);
            out.put("failedAttempts", triggerLockout ? AppLockStore.MAX_PIN_ATTEMPTS : attempts);
            out.put("remainingAttempts", triggerLockout ? 0 : (AppLockStore.MAX_PIN_ATTEMPTS - attempts));
            out.put("lockoutRemainingSeconds", triggerLockout ? (AppLockStore.LOCKOUT_DURATION_MS / 1000L) : 0L);
            out.put("message", triggerLockout
                    ? "Too many incorrect PIN attempts. Locked for 60 seconds."
                    : "Incorrect PIN. " + (AppLockStore.MAX_PIN_ATTEMPTS - attempts) + " attempt(s) remaining.");
            call.resolve(out);
        } catch (Exception e) {
            call.reject("PIN verification failed.");
        }
    }

    @PluginMethod
    public void authenticateBiometric(PluginCall call) {
        FragmentActivity activity = getActivity();
        if (activity == null) {
            call.reject("Activity unavailable");
            return;
        }
        if (sIsAuthenticatingBiometric) {
            JSObject busy = new JSObject();
            busy.put("authenticated", false);
            busy.put("code", "already_in_progress");
            busy.put("message", "Biometric prompt is already open.");
            call.resolve(busy);
            return;
        }

        BiometricManager bm = BiometricManager.from(activity);
        if (bm.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG) != BiometricManager.BIOMETRIC_SUCCESS) {
            JSObject unavail = new JSObject();
            unavail.put("authenticated", false);
            unavail.put("code", "unavailable");
            unavail.put("message", "Strong biometric authentication is not available or enrolled on this device.");
            call.resolve(unavail);
            return;
        }

        String title = call.getString("title", "Unity Co-operative");
        String subtitle = call.getString("subtitle", "Authenticate to access your account");
        String negative = call.getString("negativeButtonText", "Use App PIN");

        sIsAuthenticatingBiometric = true;
        activity.runOnUiThread(() -> {
            Executor executor = ContextCompat.getMainExecutor(activity);
            BiometricPrompt prompt = new BiometricPrompt(activity, executor, new BiometricPrompt.AuthenticationCallback() {
                @Override
                public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult result) {
                    super.onAuthenticationSucceeded(result);
                    sIsAuthenticatingBiometric = false;
                    sIsLocked = false;
                    lastBackgroundAtMs = 0L;
                    emitLockState("unlocked_biometric");
                    JSObject out = new JSObject();
                    out.put("authenticated", true);
                    out.put("status", buildStatusObject());
                    call.resolve(out);
                }

                @Override
                public void onAuthenticationError(int errorCode, @NonNull CharSequence errString) {
                    super.onAuthenticationError(errorCode, errString);
                    sIsAuthenticatingBiometric = false;
                    JSObject out = new JSObject();
                    out.put("authenticated", false);
                    out.put("code", String.valueOf(errorCode));
                    out.put("cancelled", errorCode == BiometricPrompt.ERROR_NEGATIVE_BUTTON || errorCode == BiometricPrompt.ERROR_USER_CANCELED);
                    out.put("message", errString.toString());
                    call.resolve(out);
                }

                @Override
                public void onAuthenticationFailed() {
                    super.onAuthenticationFailed();
                    // Prompt remains open for retry; do not resolve yet
                }
            });

            BiometricPrompt.PromptInfo promptInfo = new BiometricPrompt.PromptInfo.Builder()
                    .setTitle(title)
                    .setSubtitle(subtitle)
                    .setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG)
                    .setNegativeButtonText(negative)
                    .setConfirmationRequired(true)
                    .build();

            try {
                Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
                SecretKey key = store.getOrCreateBiometricKey(false);
                try {
                    cipher.init(Cipher.ENCRYPT_MODE, key);
                } catch (KeyPermanentlyInvalidatedException invalidated) {
                    key = store.getOrCreateBiometricKey(true);
                    cipher.init(Cipher.ENCRYPT_MODE, key);
                }
                prompt.authenticate(promptInfo, new BiometricPrompt.CryptoObject(cipher));
            } catch (Exception e) {
                // Fallback to BIOMETRIC_STRONG prompt if CryptoObject initialization is unsupported on a vendor ROM
                prompt.authenticate(promptInfo);
            }
        });
    }

    @PluginMethod
    public void lockNow(PluginCall call) {
        JSONObject vault = store.readVault();
        if (vault.optBoolean("enabled", false)) {
            sIsLocked = true;
            emitLockState("manual_or_inactivity");
        }
        call.resolve(buildStatusObject());
    }

    @PluginMethod
    public void dismissSetup(PluginCall call) {
        try {
            JSONObject vault = store.readVault();
            vault.put("setupDismissed", true);
            store.writeVault(vault);
            call.resolve(buildStatusObject());
        } catch (Exception e) {
            call.reject("Failed to save preference.");
        }
    }

    @PluginMethod
    public void disableAppLock(PluginCall call) {
        try {
            JSONObject vault = store.readVault();
            vault.put("enabled", false);
            vault.put("fingerprintEnabled", false);
            vault.put("faceEnabled", false);
            vault.put("failedAttempts", 0);
            vault.put("lockoutUntilMs", 0L);
            store.writeVault(vault);
            sIsLocked = false;
            updateWindowSecureFlag(false);
            emitLockState("disabled");
            call.resolve(buildStatusObject());
        } catch (Exception e) {
            call.reject("Could not disable App Lock.");
        }
    }

    @PluginMethod
    public void clearOnLogout(PluginCall call) {
        try {
            JSONObject vault = new JSONObject();
            store.writeVault(vault);
            sIsLocked = false;
            lastBackgroundAtMs = 0L;
            updateWindowSecureFlag(false);
            emitLockState("logout");
            call.resolve(buildStatusObject());
        } catch (Exception e) {
            call.reject("Could not clear App Lock state.");
        }
    }
}
