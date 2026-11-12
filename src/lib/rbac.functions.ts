import { createServerFn } from "@tanstack/react-start";
import { requireApiAuth } from "./api-middleware";
import { z } from "zod";

export const listRolesAndPermissions = createServerFn({ method: "GET" })
  .middleware([requireApiAuth])
  .handler(async ({ context }) => {
    return context.api.get("/rbac/roles-permissions");
  });

export const toggleRolePermission = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        roleCode: z.string().min(1),
        permissionId: z.string().uuid(),
        allowed: z.boolean(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    return context.api.post("/rbac/toggle-permission", data);
  });

export const listUsers = createServerFn({ method: "GET" })
  .middleware([requireApiAuth])
  .handler(async ({ context }) => {
    return context.api.get("/rbac/users");
  });

export const createStaffUser = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        full_name: z.string().min(2),
        email: z.string().email(),
        phone: z.string().optional(),
        password: z.string().min(8),
        role_code: z.string().min(1),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    return context.api.post<{ ok: boolean; id: string }>("/rbac/create-user", data);
  });

export const resetStaffPassword = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .inputValidator((input: unknown) =>
    z.object({ userId: z.string().min(1), password: z.string().min(8) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    return context.api.post<{ ok: boolean }>("/rbac/reset-user-password", data);
  });

export const setUserRole = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .inputValidator((input: unknown) =>
    z
      .object({ userId: z.string().uuid(), roleCode: z.string().min(1), assigned: z.boolean() })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    return context.api.post("/rbac/set-user-role", data);
  });

export const setUserActive = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .inputValidator((input: unknown) =>
    z.object({ userId: z.string().uuid(), isActive: z.boolean() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    return context.api.post("/rbac/set-user-active", data);
  });
