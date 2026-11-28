import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getSessionContext } from "@/lib/session.functions";
import { api, setStoredToken } from "@/lib/api";

export type SessionContext = Awaited<ReturnType<typeof getSessionContext>>;

export function useSession() {
  const fetchSession = useServerFn(getSessionContext);
  const query = useQuery({
    queryKey: ["session"],
    queryFn: async () => {
      try {
        return await fetchSession();
      } catch (err: unknown) {
        try {
          return await api.get<SessionContext>("/auth/session");
        } catch (innerErr: unknown) {
          const status = (innerErr as { status?: number })?.status ?? (err as { status?: number })?.status;
          if (status === 401) {
            setStoredToken(null);
            if (typeof window !== "undefined") {
              window.location.href = `/auth?redirect=${encodeURIComponent(window.location.pathname)}`;
            }
          }
          throw innerErr;
        }
      }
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
