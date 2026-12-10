/**
 * Member-portal API client.
 *
 * Authentication is strictly registered mobile number + password.
 * There is no OTP, SMS or WhatsApp verification anywhere in this flow.
 */
import {
  API_BASE_URL,
  apiRequest,
  getStoredRefreshToken,
  isJwtExpired,
  resetSessionExpiryLock,
  setStoredRefreshToken,
} from "./api";
import { isAndroidNative, UnityAppLock } from "./android-app-lock";

const MEMBER_TOKEN_KEY = "cs.member.token";

export type PortalMember = {
  id: string;
  member_number: string;
  full_name: string;
  mobile: string;
  email: string | null;
  status: string;
  must_change_password: boolean;
};

type MemberListener = (token: string | null) => void;
const listeners = new Set<MemberListener>();

export function onMemberTokenChange(listener: MemberListener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getMemberToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(MEMBER_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setMemberToken(token: string | null) {
  if (typeof window === "undefined") return;
  try {
    if (token) window.localStorage.setItem(MEMBER_TOKEN_KEY, token);
    else window.localStorage.removeItem(MEMBER_TOKEN_KEY);
  } catch {
    /* storage unavailable */
  }
  listeners.forEach((l) => l(token));
}

export const isMemberSignedIn = () => {
  const token = getMemberToken();
  return !!token && !isJwtExpired(token);
};

export async function memberLogin(mobile: string, password: string) {
  const res = await apiRequest<{ token: string; refreshToken?: string; member: PortalMember }>("/member-auth/login", {
    method: "POST",
    body: { mobile, password },
    token: null,
  });
  resetSessionExpiryLock("member");
  if (res.refreshToken) setStoredRefreshToken("member", res.refreshToken);
  setMemberToken(res.token);
  if (isAndroidNative() && res.member?.id) {
    await UnityAppLock.setActiveAccount({ userId: res.member.id }).catch(() => {});
  }
  return res;
}

/** Clears the member session and every cached portal value in the browser. */
export function memberLogout() {
  const rt = getStoredRefreshToken("member");
  setStoredRefreshToken("member", null);
  setMemberToken(null);
  if (typeof window !== "undefined") {
    void fetch(`${API_BASE_URL}/member-auth/logout`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(rt ? { refreshToken: rt } : {}),
    }).catch(() => {});
    try {
      Object.keys(window.localStorage)
        .filter((k) => k.startsWith("cs.member."))
        .forEach((k) => window.localStorage.removeItem(k));
      Object.keys(window.sessionStorage)
        .filter((k) => k.startsWith("cs.member."))
        .forEach((k) => window.sessionStorage.removeItem(k));
    } catch {
      /* storage unavailable */
    }
  }
}

export const memberForgotPassword = (mobile: string, memberNumber: string) =>
  apiRequest<{ ok: boolean; message: string }>("/member-auth/forgot-password", {
    method: "POST",
    body: { mobile, member_number: memberNumber },
    token: null,
  });

export const memberChangePassword = (currentPassword: string, newPassword: string) =>
  apiRequest<{ ok: boolean }>("/member-auth/change-password", {
    method: "POST",
    body: { current_password: currentPassword, new_password: newPassword },
    token: getMemberToken(),
  });

/* eslint-disable @typescript-eslint/no-explicit-any */
export const memberApi = {
  me: () => apiRequest<any>("/member/me", { token: getMemberToken() }),
  savings: () => apiRequest<any>("/member/savings", { token: getMemberToken() }),
  deposits: () => apiRequest<any>("/member/deposits", { token: getMemberToken() }),
  loans: () => apiRequest<any>("/member/loans", { token: getMemberToken() }),
  loanPayments: (params: { page?: number; pageSize?: number; from?: string; to?: string } = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
    });
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return apiRequest<any>(`/member/loan-payments${suffix}`, { token: getMemberToken() });
  },
};
