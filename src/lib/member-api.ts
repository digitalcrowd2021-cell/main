import { apiRequest } from "./api";
import { getMemberToken } from "./member-session";
export { getMemberToken, memberLogin, memberLogout } from "./member-session";

export type PortalMember = {
  id: string;
  member_number: string;
  full_name: string;
  mobile: string;
  email: string | null;
  status: string;
  must_change_password: boolean;
};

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
