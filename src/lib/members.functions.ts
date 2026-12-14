import { createServerFn } from "@tanstack/react-start";
import { requireApiAuth } from "./api-middleware";
import { memberSchema, memberFilterSchema } from "./schemas";
import { z } from "zod";

export const listMembers = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) => memberFilterSchema.parse(input ?? {}))
  .handler(async ({ data, context }) => {
    return context.api.post("/members/list", data);
  });

export const getMember = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    return context.api.post("/members/get", data);
  });

export const createMember = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) => memberSchema.parse(input))
  .handler(async ({ data, context }) => {
    return context.api.post<{ id: string; member_number: string }>("/members/create", data);
  });

export const updateMember = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) =>
    z.object({ id: z.string().uuid(), values: memberSchema }).parse(input),
  )
  .handler(async ({ data, context }) => {
    return context.api.post("/members/update", data);
  });

export const setMemberStatus = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        status: z.enum(["active", "inactive", "blocked", "suspended", "closed", "deceased"]),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    return context.api.post("/members/set-status", data);
  });

export const setKycStatus = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) =>
    z
      .object({
        memberId: z.string().uuid(),
        kyc_status: z.enum(["pending", "submitted", "verified", "rejected"]),
        remarks: z.string().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    return context.api.post("/members/set-kyc-status", data);
  });

export const searchEverything = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) => z.object({ term: z.string().min(1) }).parse(input))
  .handler(async ({ data, context }) => {
    return context.api.post("/members/search", data);
  });

export const setMemberPortalPassword = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        password: z.string().min(8),
        must_change_password: z.boolean().default(true),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    return context.api.post("/members/set-password", data);
  });

export const listPasswordRequests = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .handler(async ({ context }) => {
    return context.api.post("/members/password-requests");
  });

export const rejectPasswordRequest = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) =>
    z.object({ id: z.string().min(1), note: z.string().optional() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    return context.api.post("/members/password-requests/reject", data);
  });

export const getMemberPhoto = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) => z.object({ id: z.string().min(1) }).parse(input))
  .handler(async ({ data, context }) => {
    return context.api.post<{ data_url: string | null; registered: boolean }>("/members/photo/get", data);
  });

export const uploadMemberPhoto = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) =>
    z.object({ id: z.string().min(1), data_url: z.string().min(20), reason: z.string().max(300).optional() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    return context.api.post<{ ok: boolean; data_url: string | null }>("/members/photo/upload", data);
  });

export const removeMemberPhoto = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) => z.object({ id: z.string().min(1), reason: z.string().max(300).optional() }).parse(input))
  .handler(async ({ data, context }) => {
    return context.api.post<{ ok: boolean }>("/members/photo/remove", data);
  });

export const getMemberSignature = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) => z.object({ id: z.string().min(1) }).parse(input))
  .handler(async ({ data, context }) => {
    return context.api.post<{
      data_url: string | null;
      registered: boolean;
    }>("/members/signature/get", data);
  });

export const uploadMemberSignature = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) =>
    z.object({ id: z.string().min(1), data_url: z.string().min(20), reason: z.string().max(300).optional() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    return context.api.post<{ ok: boolean; data_url: string | null }>("/members/signature/upload", data);
  });

export const removeMemberSignature = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) => z.object({ id: z.string().min(1), reason: z.string().max(300).optional() }).parse(input))
  .handler(async ({ data, context }) => {
    return context.api.post<{ ok: boolean }>("/members/signature/remove", data);
  });
