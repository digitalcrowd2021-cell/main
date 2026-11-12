import { createServerFn } from "@tanstack/react-start";

import { requireApiAuth } from "./api-middleware";

export type SessionContext = {
  userId: string;
  profile: {
    id: string;
    society_id: string | null;
    branch_id: string | null;
    full_name: string;
    email: string;
    phone: string | null;
    is_active: boolean;
    must_change_password: boolean;
    last_login_at: string | null;
  } | null;
  roles: string[];
  permissions: string[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  society: any | null;
};

export const getSessionContext = createServerFn({ method: "GET" })
  .middleware([requireApiAuth])
  .handler(({ context }) => context.api.get<SessionContext>("/auth/session"));

export const touchLastLogin = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .handler(({ context }) => context.api.post<{ ok: boolean }>("/auth/touch-login"));
