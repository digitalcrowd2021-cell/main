import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useSession } from "./use-session";
import {
  getStaffEmiConfig,
  getStaffEmiSummary,
  listStaffNotifications,
} from "@/lib/staff-emi-notifications.functions";

export function useStaffEmiPollingConfig() {
  const { session, can } = useSession();
  const fetchConfig = useServerFn(getStaffEmiConfig);
  const enabled = Boolean(session?.profile?.id) && can("loans", "view");

  return useQuery({
    queryKey: ["staff-emi-config"],
    queryFn: () => fetchConfig({}),
    enabled,
    staleTime: 60_000,
  });
}

export function useStaffEmiSummary() {
  const { session, can } = useSession();
  const fetchSummary = useServerFn(getStaffEmiSummary);
  const configQuery = useStaffEmiPollingConfig();
  const enabled = Boolean(session?.profile?.id) && can("loans", "view");
  const intervalMs = Math.max(15, configQuery.data?.auto_refresh_seconds ?? 60) * 1000;

  return useQuery({
    queryKey: ["staff-emi-summary"],
    queryFn: () => fetchSummary({}),
    enabled,
    refetchInterval: enabled ? intervalMs : false,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });
}

export function useStaffEmiNotifications(limit = 25) {
  const { session, can } = useSession();
  const fetchNotifs = useServerFn(listStaffNotifications);
  const configQuery = useStaffEmiPollingConfig();
  const enabled = Boolean(session?.profile?.id) && can("loans", "view");
  const intervalMs = Math.max(15, configQuery.data?.auto_refresh_seconds ?? 60) * 1000;

  return useQuery({
    queryKey: ["staff-emi-notifications", limit],
    queryFn: () => fetchNotifs({ data: { limit } }),
    enabled,
    refetchInterval: enabled ? intervalMs : false,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });
}

export function useInvalidateStaffEmiQueries() {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["staff-emi-summary"] }),
      qc.invalidateQueries({ queryKey: ["staff-emi-notifications"] }),
      qc.invalidateQueries({ queryKey: ["staff-emi-list"] }),
      qc.invalidateQueries({ queryKey: ["staff-emi-popup"] }),
    ]);
}
