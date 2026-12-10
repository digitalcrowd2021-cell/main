import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { memberApi, memberLogout } from "@/lib/member-api";
import { isAndroidNative, UnityAppLock } from "@/lib/android-app-lock";

/** Profile of the signed-in member (photo, KYC, nominees, society). */
export function useMemberProfile() {
  return useQuery({ queryKey: ["member-me"], queryFn: memberApi.me, staleTime: 60_000 });
}

export function useMemberSavings() {
  return useQuery({ queryKey: ["member-savings"], queryFn: memberApi.savings });
}

export function useMemberDeposits() {
  return useQuery({ queryKey: ["member-deposits"], queryFn: memberApi.deposits });
}

export function useMemberLoans() {
  return useQuery({ queryKey: ["member-loans"], queryFn: memberApi.loans });
}

/**
 * Sign out: stop in-flight requests, drop every cached record, clear the
 * session and hard-reload on the main login page so nothing survives Back.
 */
export function useMemberSignOut() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  return async function signOutMember() {
    await queryClient.cancelQueries();
    queryClient.clear();
    if (isAndroidNative()) {
      await UnityAppLock.clearOnLogout().catch(() => {});
    }
    memberLogout();
    if (typeof window !== "undefined") {
      window.location.replace("/member/login");
      return;
    }
    navigate({ to: "/member/login", replace: true });
  };
}
