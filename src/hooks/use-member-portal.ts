import { useQuery, useQueryClient } from "@tanstack/react-query";
import { memberApi, memberLogout } from "@/lib/member-api";
import { unregisterDevicePushToken } from "@/lib/push-notifications";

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
 * session before the gate returns to login.
 */
export function useMemberSignOut() {
  const queryClient = useQueryClient();


  return async function signOutMember() {
    await unregisterDevicePushToken();
    await queryClient.cancelQueries();
    queryClient.clear();
    await memberLogout();
  };
}
