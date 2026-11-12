export const PERMISSION_MODULES = [
  { key: "dashboard", label: "Dashboard" },
  { key: "society", label: "Society" },
  { key: "members", label: "Members" },
  { key: "kyc", label: "KYC" },
  { key: "nominees", label: "Nominees" },
  { key: "share_capital", label: "Share Capital" },
  { key: "savings", label: "Savings" },
  { key: "deposits", label: "Deposits" },
  { key: "loans", label: "Loans" },
  { key: "collections", label: "Collections" },
  { key: "accounting", label: "Accounting" },
  { key: "reports", label: "Reports" },
  { key: "audit", label: "Audit" },
  { key: "users", label: "Users" },
  { key: "roles", label: "Roles" },
  { key: "permissions", label: "Permissions" },
  { key: "backup", label: "Backup" },
  { key: "settings", label: "Settings" },
] as const;

export const PERMISSION_ACTIONS = [
  "view",
  "create",
  "edit",
  "delete",
  "approve",
  "reject",
  "print",
  "export",
  "manage",
  "disburse",
  "reset_password",
] as const;

export type PermissionAction = (typeof PERMISSION_ACTIONS)[number];

export const MEMBER_STATUSES = [
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
  { value: "blocked", label: "Blocked" },
  { value: "suspended", label: "Suspended" },
  { value: "closed", label: "Closed" },
  { value: "deceased", label: "Deceased" },
] as const;

export const KYC_STATUSES = [
  { value: "pending", label: "Pending" },
  { value: "submitted", label: "Submitted" },
  { value: "verified", label: "Verified" },
  { value: "rejected", label: "Rejected" },
] as const;

export const GENDERS = [
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
  { value: "other", label: "Other" },
] as const;

export const RELATIONSHIPS = [
  "Wife",
  "Husband",
  "Son",
  "Daughter",
  "Father",
  "Mother",
  "Brother",
  "Sister",
  "Other",
] as const;

export const INDIAN_STATES = [
  "Andhra Pradesh",
  "Assam",
  "Bihar",
  "Chhattisgarh",
  "Delhi",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Madhya Pradesh",
  "Maharashtra",
  "Odisha",
  "Punjab",
  "Rajasthan",
  "Tamil Nadu",
  "Telangana",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
] as const;
