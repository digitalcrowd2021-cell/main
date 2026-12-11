import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getSessionContext } from "@/lib/session.functions";
import { api, handleSessionExpired } from "@/lib/api";

export type SessionContext = Awaited<ReturnType<typeof getSessionContext>>;

export function useSession() {
  const fetchSession = useServerFn(getSessionContext);
  const query = useQuery({
    queryKey: ["session"],
    queryFn: async () => {
      if (typeof window !== "undefined") {
        return await api.get<SessionContext>("/auth/session");
      }
      return await fetchSession();
    },
    staleTime: 60_000,
  });

  const roles = query.data?.roles ?? [];
  const permissions = query.data?.permissions ?? [];
  const can = (module: string, action: string) =>
    (Array.isArray(roles) && roles.includes("super_admin")) ||
    (Array.isArray(permissions) && permissions.includes(`${module}:${action}`));

  return { ...query, session: query.data, can, roles, permissions };
}
