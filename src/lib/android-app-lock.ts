import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";

export type BiometricAvailability = {
  strongBiometricAvailable: boolean;
  fingerprintHardware: boolean;
  faceHardware: boolean;
  status: "available" | "none_enrolled" | "no_hardware" | "hw_unavailable" | "unavailable";
  statusMessage: string;
};

export type AppLockStatus = {
  configured: boolean;
  enabled: boolean;
  hasPin: boolean;
  fingerprintEnabled: boolean;
  faceEnabled: boolean;
  lockOnBackground: boolean;
  inactivityTimeoutSeconds: number;
  setupDismissed: boolean;
  boundUserId: string;
  isLocked: boolean;
  failedAttempts: number;
  lockoutRemainingSeconds: number;
  reason?: string;
};

export type PinVerifyResult = {
  authenticated: boolean;
  lockedOut?: boolean;
  failedAttempts?: number;
  remainingAttempts?: number;
  lockoutRemainingSeconds?: number;
  message?: string;
  status?: AppLockStatus;
};

export type BiometricAuthResult = {
  authenticated: boolean;
  code?: string;
  cancelled?: boolean;
  message?: string;
  status?: AppLockStatus;
};

interface UnityAppLockPlugin {
  checkBiometricAvailability(): Promise<BiometricAvailability>;
  getStatus(): Promise<AppLockStatus>;
  configureLock(options: {
    enabled: boolean;
    pin?: string;
    fingerprintEnabled?: boolean;
    faceEnabled?: boolean;
    lockOnBackground?: boolean;
    inactivityTimeoutSeconds?: number;
    userId?: string;
  }): Promise<AppLockStatus>;
  verifyPin(options: { pin: string }): Promise<PinVerifyResult>;
  authenticateBiometric(options?: {
    title?: string;
    subtitle?: string;
    negativeButtonText?: string;
  }): Promise<BiometricAuthResult>;
  lockNow(): Promise<AppLockStatus>;
  dismissSetup(): Promise<AppLockStatus>;
  disableAppLock(): Promise<AppLockStatus>;
  clearOnLogout(): Promise<AppLockStatus>;
  addListener(
    eventName: "lockStateChanged",
    listenerFunc: (state: AppLockStatus) => void,
  ): Promise<PluginListenerHandle>;
}

const NativeUnityAppLock = registerPlugin<UnityAppLockPlugin>("UnityAppLock");

export function isAndroidNative(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";
  } catch {
    return false;
  }
}

export const UnityAppLock = NativeUnityAppLock;
