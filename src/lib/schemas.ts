import { z } from "zod";

export const nomineeSchema = z.object({
  full_name: z.string().min(2, "Nominee name is required"),
  relationship: z.string().min(1, "Relationship is required"),
  date_of_birth: z.string().optional().or(z.literal("")),
  address: z.string().optional().or(z.literal("")),
  mobile: z
    .string()
    .regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit mobile")
    .optional()
    .or(z.literal("")),
  share_percent: z.coerce.number().min(0.01).max(100),
});

export const memberSchema = z.object({
  introducer_id: z.string().uuid().nullish(),
  full_name: z.string().min(3, "Full name is required"),
  guardian_name: z.string().optional().or(z.literal("")),
  date_of_birth: z.string().optional().or(z.literal("")),
  gender: z.enum(["male", "female", "other"]),
  mobile: z.string().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit mobile"),
  email: z.string().email("Enter a valid email").optional().or(z.literal("")),
  address: z.string().optional().or(z.literal("")),
  city: z.string().optional().or(z.literal("")),
  district: z.string().optional().or(z.literal("")),
  state: z.string().optional().or(z.literal("")),
  pincode: z
    .string()
    .regex(/^\d{6}$/, "PIN code must be 6 digits")
    .optional()
    .or(z.literal("")),
  occupation: z.string().optional().or(z.literal("")),
  status: z.enum(["active", "inactive", "blocked", "suspended", "closed", "deceased"]).default("active"),
  password: z
    .string()
    .min(8, "Portal password must be at least 8 characters")
    .optional()
    .or(z.literal("")),
  joined_date: z.string().optional().or(z.literal("")),
  remarks: z.string().optional().or(z.literal("")),
  kyc: z
    .object({
      aadhaar_number: z
        .string()
        .regex(/^\d{12}$/, "Aadhaar is mandatory and must be 12 digits")
        .or(z.literal(""))
        .default(""),
      pan_number: z
        .string()
        .regex(/^[A-Z]{5}\d{4}[A-Z]$/, "Enter a valid PAN (ABCDE1234F)")
        .optional()
        .or(z.literal("")),
      voter_id: z.string().optional().or(z.literal("")),
      other_id_type: z.string().optional().or(z.literal("")),
      other_id_number: z.string().optional().or(z.literal("")),
      kyc_status: z.enum(["pending", "submitted", "verified", "rejected"]).default("pending"),
      remarks: z.string().optional().or(z.literal("")),
    })
    .default({ kyc_status: "pending", aadhaar_number: "" }),
  nominees: z.array(nomineeSchema).default([]),
  photo_data_url: z.string().optional().nullable(),
  signature_data_url: z.string().optional().nullable(),
});

export type MemberFormValues = z.input<typeof memberSchema>;

export const societySchema = z.object({
  name: z.string().min(3, "Society name is required"),
  registration_number: z.string().optional().or(z.literal("")),
  registration_date: z.string().optional().or(z.literal("")),
  address: z.string().optional().or(z.literal("")),
  city: z.string().optional().or(z.literal("")),
  district: z.string().optional().or(z.literal("")),
  state: z.string().optional().or(z.literal("")),
  pincode: z.string().optional().or(z.literal("")),
  contact_number: z.string().optional().or(z.literal("")),
  email: z.string().email().optional().or(z.literal("")),
  pan: z.string().optional().or(z.literal("")),
  gstin: z.string().optional().or(z.literal("")),
  logo_url: z.string().optional().or(z.literal("")),
  financial_year_start: z.string().optional().or(z.literal("")),
  financial_year_end: z.string().optional().or(z.literal("")),
  working_days: z.array(z.string()).default([]),
});

export type SocietyFormValues = z.input<typeof societySchema>;

export const memberFilterSchema = z.object({
  search: z.string().optional(),
  status: z.string().optional(),
  kycStatus: z.string().optional(),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(5).max(200).default(20),
  sortBy: z.string().default("created_at"),
  sortDir: z.enum(["asc", "desc"]).default("desc"),
  compact: z.boolean().optional(),
  include_photos: z.boolean().optional(),
});
