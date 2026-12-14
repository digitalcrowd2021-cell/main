import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";

export type BiometricAvailability = {
  strongBiometricAvailable: boolean;
  fingerprintHardware: boolean;
  faceHardware: boolean;
  status: "available" | "none_enrolled" | "no_hardware" | "hw_unavailable" | "unavailable";
  statusMessage: string;
};

export type AppLockStatus = {
  hasDevice?: boolean;
  sessionVersion?: number;
  configured: boolean;
  isSetupComplete?: boolean;
  enabled: boolean;
  hasPin: boolean;
  isPinEnabled?: boolean;
  fingerprintEnabled: boolean;
  faceEnabled: boolean;
  isBiometricEnabled?: boolean;
  lockOnBackground: boolean;
  inactivityTimeoutSeconds: number;
  setupDismissed: boolean;
  boundUserId: string;
  configurationVersion?: number;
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
  keyInvalidated?: boolean;
  message?: string;
  status?: AppLockStatus;
};

interface UnityAppLockPlugin {
  prepareDevice(): Promise<{ deviceKey: string }>;
  signChallenge(options: { message: string }): Promise<{ signature: string }>;
  persistCookies(): Promise<void>;
  checkBiometricAvailability(): Promise<BiometricAvailability>;
  setActiveAccount(options: { userId: string }): Promise<AppLockStatus>;
  getStatus(options?: { userId?: string }): Promise<AppLockStatus>;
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
  notifyScreenReady(): Promise<void>;
  dismissSetup(options?: { userId?: string }): Promise<AppLockStatus>;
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
