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
    private static final int CONFIG_VERSION = 2;
    private static volatile boolean sIsLocked = false;
    private static volatile boolean sIsAuthenticatingBiometric = false;

    private AppLockStore store;
    private long lastBackgroundAtMs = 0L;

    public static boolean isCurrentlyLocked() {
        return sIsLocked;
    }

    /**
     * Migrates legacy single-account vault (v1) to per-account map (v2) if needed.
     */
    private JSONObject readMigratedVault() throws Exception {
        JSONObject vault = store.readVault();
        JSONObject accounts = vault.optJSONObject("accounts");
        if (accounts == null) {
            accounts = new JSONObject();
            String legacyUserId = vault.optString("boundUserId", "");
            if (vault.optBoolean("configured", false) && !legacyUserId.isEmpty()) {
                JSONObject acct = new JSONObject();
                acct.put("userId", legacyUserId);
                acct.put("isSetupComplete", true);
                acct.put("configured", true);
                acct.put("enabled", vault.optBoolean("enabled", false));
                acct.put("pinSalt", vault.optString("pinSalt", ""));
                acct.put("pinHash", vault.optString("pinHash", ""));
                acct.put("fingerprintEnabled", vault.optBoolean("fingerprintEnabled", false));
                acct.put("faceEnabled", vault.optBoolean("faceEnabled", false));
                acct.put("lockOnBackground", vault.optBoolean("lockOnBackground", true));
                acct.put("inactivityTimeoutSeconds", vault.optInt("inactivityTimeoutSeconds", 60));
                acct.put("setupDismissed", vault.optBoolean("setupDismissed", false));
                acct.put("failedAttempts", vault.optInt("failedAttempts", 0));
                acct.put("lockoutUntilMs", vault.optLong("lockoutUntilMs", 0L));
                acct.put("configurationVersion", CONFIG_VERSION);
                accounts.put(legacyUserId, acct);
                vault.put("activeUserId", legacyUserId);
            }
            vault.put("accounts", accounts);
            vault.put("version", CONFIG_VERSION);
            store.writeVault(vault);
        }
        return vault;
    }

    private JSONObject getActiveAccountConfig(JSONObject vault, String explicitUserId) {
        String uid = (explicitUserId != null && !explicitUserId.isEmpty())
                ? explicitUserId
                : vault.optString("activeUserId", "");
        if (uid.isEmpty()) return null;
        JSONObject accounts = vault.optJSONObject("accounts");
        if (accounts == null) return null;
        return accounts.optJSONObject(uid);
    }

    @Override
    public void load() {
        store = new AppLockStore(getContext());
        try {
            JSONObject vault = readMigratedVault();
            JSONObject acct = getActiveAccountConfig(vault, null);
            boolean enabled = acct != null && acct.optBoolean("enabled", false);
            sIsLocked = enabled;
            updateWindowSecureFlag(enabled);
        } catch (Exception e) {
            sIsLocked = false;
        }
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

    private JSObject buildStatusObject(String explicitUserId) {
        JSONObject vault;
        try {
            vault = readMigratedVault();
        } catch (Exception e) {
            vault = new JSONObject();
        }
        String activeUserId = (explicitUserId != null && !explicitUserId.isEmpty())
                ? explicitUserId
                : vault.optString("activeUserId", "");
        JSONObject acct = getActiveAccountConfig(vault, activeUserId);

        boolean configured = acct != null && acct.optBoolean("isSetupComplete", acct.optBoolean("configured", false));
        boolean enabled = acct != null && acct.optBoolean("enabled", false);
        long lockoutUntilMs = acct != null ? acct.optLong("lockoutUntilMs", 0L) : 0L;
        long now = System.currentTimeMillis();
        long remainingSec = lockoutUntilMs > now ? (long) Math.ceil((lockoutUntilMs - now) / 1000.0) : 0L;
        boolean hasPin = acct != null && !acct.optString("pinHash", "").isEmpty();

        JSObject out = new JSObject();
        out.put("configured", configured);
        out.put("isSetupComplete", configured);
        out.put("enabled", enabled);
        out.put("hasPin", hasPin);
        out.put("isPinEnabled", hasPin && enabled);
        out.put("fingerprintEnabled", acct != null && acct.optBoolean("fingerprintEnabled", false));
        out.put("faceEnabled", acct != null && acct.optBoolean("faceEnabled", false));
        out.put("isBiometricEnabled", acct != null && (acct.optBoolean("fingerprintEnabled", false) || acct.optBoolean("faceEnabled", false)));
        out.put("lockOnBackground", acct == null || acct.optBoolean("lockOnBackground", true));
        out.put("inactivityTimeoutSeconds", acct != null ? acct.optInt("inactivityTimeoutSeconds", 60) : 60);
        out.put("setupDismissed", acct != null && acct.optBoolean("setupDismissed", false));
        out.put("boundUserId", activeUserId);
        out.put("configurationVersion", acct != null ? acct.optInt("configurationVersion", CONFIG_VERSION) : CONFIG_VERSION);
        out.put("isLocked", enabled && sIsLocked);
        out.put("failedAttempts", acct != null ? acct.optInt("failedAttempts", 0) : 0);
        out.put("lockoutRemainingSeconds", remainingSec);
        return out;
    }

    private void emitLockState(String reason) {
        JSObject payload = buildStatusObject(null);
        payload.put("reason", reason);
        notifyListeners("lockStateChanged", payload, true);
    }

    @Override
    protected void handleOnStop() {
        super.handleOnStop();
        if (store == null) return;
        JSONObject vault = store.readVault();
        JSONObject acct = getActiveAccountConfig(vault, null);
        if (acct == null || !acct.optBoolean("enabled", false)) return;
        if (sIsAuthenticatingBiometric) return;

        lastBackgroundAtMs = System.currentTimeMillis();
        if (acct.optBoolean("lockOnBackground", true)) {
            sIsLocked = true;
            emitLockState("background");
        }
    }

    @Override
    protected void handleOnStart() {
        super.handleOnStart();
        if (store == null) return;
        JSONObject vault = store.readVault();
        JSONObject acct = getActiveAccountConfig(vault, null);
        if (acct == null || !acct.optBoolean("enabled", false)) {
            sIsLocked = false;
            return;
        }
        if (sIsAuthenticatingBiometric) return;

        if (acct.optBoolean("lockOnBackground", true) && lastBackgroundAtMs > 0L) {
            sIsLocked = true;
            emitLockState("foreground");
            return;
        }

        int timeoutSec = acct.optInt("inactivityTimeoutSeconds", 60);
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

    /**
     * Binds the authenticated account ID to the native App Lock vault without erasing any stored
     * per-account configurations. Called immediately after login or session bootstrap.
     */
    @PluginMethod
    public void setActiveAccount(PluginCall call) {
        String userId = call.getString("userId", "");
        if (userId == null || userId.trim().isEmpty()) {
            call.reject("userId is required.");
            return;
        }
        try {
            String cleanId = userId.trim();
            JSONObject vault = readMigratedVault();
            String previousActive = vault.optString("activeUserId", "");
            vault.put("activeUserId", cleanId);
            store.writeVault(vault);

            JSONObject acct = getActiveAccountConfig(vault, cleanId);
            boolean enabled = acct != null && acct.optBoolean("enabled", false);
            // If switching to a different account during a fresh login, do not stay locked on login
            if (!cleanId.equals(previousActive)) {
                sIsLocked = false;
            }
            updateWindowSecureFlag(enabled);
            call.resolve(buildStatusObject(cleanId));
        } catch (Exception e) {
            call.reject("Could not bind account App Lock state.");
        }
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        String userId = call.getString("userId", null);
        call.resolve(buildStatusObject(userId));
    }

    @PluginMethod
    public void configureLock(PluginCall call) {
        try {
            JSONObject vault = readMigratedVault();
            String userId = call.getString("userId", vault.optString("activeUserId", ""));
            if (userId == null || userId.trim().isEmpty()) {
                call.reject("Authenticated userId is required.");
                return;
            }
            String cleanId = userId.trim();
            JSONObject accounts = vault.optJSONObject("accounts");
            if (accounts == null) accounts = new JSONObject();
            JSONObject acct = accounts.optJSONObject(cleanId);
            if (acct == null) acct = new JSONObject();

            boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", true));
            String pin = call.getString("pin", null);
            Boolean fp = call.getBoolean("fingerprintEnabled");
            Boolean face = call.getBoolean("faceEnabled");
            Boolean lockBg = call.getBoolean("lockOnBackground");
            Integer timeoutSec = call.getInt("inactivityTimeoutSeconds");

            if (pin != null && !pin.isEmpty()) {
                if (!pin.matches("^(\\d{4}|\\d{6})$")) {
                    call.reject("App PIN must be 4 or 6 digits.");
                    return;
                }
                String salt = AppLockStore.generateSaltBase64();
                String hash = AppLockStore.hashPin(pin, salt);
                acct.put("pinSalt", salt);
                acct.put("pinHash", hash);
            } else if (enabled && acct.optString("pinHash", "").isEmpty()) {
                call.reject("A 4-digit or 6-digit App PIN is required to enable App Lock.");
                return;
            }

            if (Boolean.TRUE.equals(fp) || Boolean.TRUE.equals(face)) {
                try {
                    store.getOrCreateBiometricKey(false);
                } catch (Exception ignored) {}
            }

            acct.put("userId", cleanId);
            acct.put("isSetupComplete", true);
            acct.put("configured", true);
            acct.put("enabled", enabled);
            acct.put("setupDismissed", true);
            acct.put("configurationVersion", CONFIG_VERSION);
            if (fp != null) acct.put("fingerprintEnabled", fp);
            if (face != null) acct.put("faceEnabled", face);
            if (lockBg != null) acct.put("lockOnBackground", lockBg);
            if (timeoutSec != null) acct.put("inactivityTimeoutSeconds", Math.max(0, timeoutSec));
            acct.put("failedAttempts", 0);
            acct.put("lockoutUntilMs", 0L);

            accounts.put(cleanId, acct);
            vault.put("accounts", accounts);
            vault.put("activeUserId", cleanId);
            store.writeVault(vault);

            sIsLocked = false;
            updateWindowSecureFlag(enabled);
            emitLockState("configured");
            call.resolve(buildStatusObject(cleanId));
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
            JSONObject vault = readMigratedVault();
            String activeId = vault.optString("activeUserId", "");
            JSONObject accounts = vault.optJSONObject("accounts");
            JSONObject acct = (!activeId.isEmpty() && accounts != null) ? accounts.optJSONObject(activeId) : null;
            if (acct == null) {
                call.reject("App PIN is not configured for this account.");
                return;
            }

            long now = System.currentTimeMillis();
            long lockoutUntil = acct.optLong("lockoutUntilMs", 0L);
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

            String salt = acct.optString("pinSalt", "");
            String hash = acct.optString("pinHash", "");
            if (salt.isEmpty() || hash.isEmpty()) {
                call.reject("App PIN is not configured.");
                return;
            }

            boolean ok = AppLockStore.verifyPinHash(pin, salt, hash);
            if (ok) {
                acct.put("failedAttempts", 0);
                acct.put("lockoutUntilMs", 0L);
                accounts.put(activeId, acct);
                vault.put("accounts", accounts);
                store.writeVault(vault);
                sIsLocked = false;
                lastBackgroundAtMs = 0L;
                emitLockState("unlocked_pin");
                JSObject out = new JSObject();
                out.put("authenticated", true);
                out.put("status", buildStatusObject(activeId));
                call.resolve(out);
                return;
            }

            int attempts = acct.optInt("failedAttempts", 0) + 1;
            boolean triggerLockout = attempts >= AppLockStore.MAX_PIN_ATTEMPTS;
            long newLockoutUntil = triggerLockout ? (now + AppLockStore.LOCKOUT_DURATION_MS) : 0L;
            acct.put("failedAttempts", triggerLockout ? 0 : attempts);
            acct.put("lockoutUntilMs", newLockoutUntil);
            accounts.put(activeId, acct);
            vault.put("accounts", accounts);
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

        BiometricPrompt.PromptInfo promptInfo = new BiometricPrompt.PromptInfo.Builder()
                .setTitle(title)
                .setSubtitle(subtitle)
                .setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG)
                .setNegativeButtonText(negative)
                .setConfirmationRequired(true)
                .build();

        Cipher cipher = null;
        try {
            cipher = Cipher.getInstance("AES/GCM/NoPadding");
            SecretKey key = store.getOrCreateBiometricKey(false);
            cipher.init(Cipher.ENCRYPT_MODE, key);
        } catch (KeyPermanentlyInvalidatedException invalidated) {
            // Biometric enrollment changed on device -> require PIN / login and re-enable biometrics
            try {
                store.getOrCreateBiometricKey(true);
            } catch (Exception ignored) {}
            JSObject inv = new JSObject();
            inv.put("authenticated", false);
            inv.put("keyInvalidated", true);
            inv.put("code", "biometric_invalidated");
            inv.put("message", "Device biometrics changed. Please unlock with your App PIN and re-enable biometrics in Settings.");
            call.resolve(inv);
            return;
        } catch (Exception e) {
            cipher = null;
        }

        final Cipher finalCipher = cipher;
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
                    out.put("status", buildStatusObject(null));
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
                }
            });

            if (finalCipher != null) {
                prompt.authenticate(promptInfo, new BiometricPrompt.CryptoObject(finalCipher));
            } else {
                prompt.authenticate(promptInfo);
            }
        });
    }

    @PluginMethod
    public void notifyScreenReady(PluginCall call) {
        FragmentActivity activity = getActivity();
        if (activity instanceof MainActivity) {
            ((MainActivity) activity).hideStartupGate();
        }
        call.resolve();
    }

    @PluginMethod
    public void lockNow(PluginCall call) {
        JSONObject vault = store.readVault();
        JSONObject acct = getActiveAccountConfig(vault, null);
        if (acct != null && acct.optBoolean("enabled", false)) {
            sIsLocked = true;
            emitLockState("manual_or_inactivity");
        }
        call.resolve(buildStatusObject(null));
    }

    @PluginMethod
    public void dismissSetup(PluginCall call) {
        try {
            JSONObject vault = readMigratedVault();
            String activeId = call.getString("userId", vault.optString("activeUserId", ""));
            if (activeId != null && !activeId.isEmpty()) {
                JSONObject accounts = vault.optJSONObject("accounts");
                if (accounts == null) accounts = new JSONObject();
                JSONObject acct = accounts.optJSONObject(activeId);
                if (acct == null) acct = new JSONObject();
                acct.put("userId", activeId);
                acct.put("setupDismissed", true);
                accounts.put(activeId, acct);
                vault.put("accounts", accounts);
                store.writeVault(vault);
            }
            call.resolve(buildStatusObject(activeId));
        } catch (Exception e) {
            call.reject("Failed to save preference.");
        }
    }

    @PluginMethod
    public void disableAppLock(PluginCall call) {
        try {
            JSONObject vault = readMigratedVault();
            String activeId = vault.optString("activeUserId", "");
            JSONObject accounts = vault.optJSONObject("accounts");
            if (!activeId.isEmpty() && accounts != null && accounts.has(activeId)) {
                JSONObject acct = accounts.getJSONObject(activeId);
                acct.put("enabled", false);
                acct.put("fingerprintEnabled", false);
                acct.put("faceEnabled", false);
                acct.put("failedAttempts", 0);
                acct.put("lockoutUntilMs", 0L);
                accounts.put(activeId, acct);
                vault.put("accounts", accounts);
                store.writeVault(vault);
            }
            sIsLocked = false;
            updateWindowSecureFlag(false);
            emitLockState("disabled");
            call.resolve(buildStatusObject(activeId));
        } catch (Exception e) {
            call.reject("Could not disable App Lock.");
        }
    }

    /**
     * Clears only the active session lock state on logout.
     * Preserves all per-account App Lock configurations (PIN hash, biometric prefs, setup status)
     * so returning to the same account never resets or re-prompts for initial setup.
     */
    @PluginMethod
    public void clearOnLogout(PluginCall call) {
        try {
            JSONObject vault = readMigratedVault();
            vault.put("activeUserId", "");
            store.writeVault(vault);
            sIsLocked = false;
            lastBackgroundAtMs = 0L;
            updateWindowSecureFlag(false);
            emitLockState("logout");
            call.resolve(buildStatusObject(""));
        } catch (Exception e) {
            call.reject("Could not clear session lock state.");
        }
    }
}
