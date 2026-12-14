import { API_BASE_URL, api, getStoredToken, isJwtExpired } from "@/lib/api";
import { getMemberToken } from "@/lib/member-api";

export interface IdCardRecord {
  id: string;
  card_number: string;
  qr_token: string;
  status: "active" | "revoked";
  card_version: number;
  generated_at: string;
  updated_at: string;
  verification_url: string;
  qr_data_url: string;
}

export interface IdCardPayload {
  generated: boolean;
  card: IdCardRecord | null;
  last_revoked: {
    id: string;
    status: string;
    revoked_at: string | null;
    revoked_reason: string | null;
  } | null;
  member: {
    id: string;
    member_number: string;
    full_name: string;
    joined_date: string | null;
    status: string;
    branch_name: string;
    branch_code: string | null;
    photo_data_url: string | null;
    signature_data_url: string | null;
  };
  society: {
    name: string;
    registration_number: string | null;
    address: string;
    contact_number: string | null;
    website: string;
  };
}

export interface QrVerificationResponse {
  valid: boolean;
  access_level?: "public" | "member" | "staff";
  status: "active" | "revoked" | "invalid" | "missing_member";
  message?: string;
  revoked_at?: string | null;
  verified_at?: string;
  society_name?: string;
  website?: string;
  masked_member_id?: string;
  membership_status?: string;
  card_status?: string;
  card_version?: number;
  society?: {
    name: string;
    registration_number: string | null;
    website: string;
  };
  card?: {
    id: string;
    card_number: string;
    status: string;
    card_version: number;
    generated_at: string;
    updated_at: string;
  };
  identity?: {
    id: string;
    member_number: string;
    full_name: string;
    guardian_name: string | null;
    date_of_birth: string | null;
    age: number | null;
    gender: string | null;
    photo_data_url: string | null;
    signature_data_url: string | null;
  };
  contact?: {
    mobile: string | null;
    email: string | null;
    residential_address: string | null;
    address: string | null;
    city: string | null;
    district: string | null;
    state: string | null;
    pincode: string | null;
  };
  kyc?: {
    occupation: string | null;
    aadhaar_number: string | null;
    pan_number: string | null;
    aadhaar_masked?: boolean;
    pan_masked?: boolean;
    can_reveal_kyc?: boolean;
    voter_id?: string | null;
    other_id_type?: string | null;
    other_id_number?: string | null;
    kyc_status: string;
    verified_at?: string | null;
  };
  membership?: {
    member_number: string;
    registration_date: string | null;
    joined_date: string | null;
    branch_name: string;
    branch_code: string | null;
    status: string;
  };
  nominees?: Array<{
    id: string;
    full_name: string;
    relationship: string;
    date_of_birth: string | null;
    address: string | null;
    mobile: string | null;
    share_percent: number | null;
  }>;
}

async function fetchAuthPdfBlob(path: string, token: string | null): Promise<Blob> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: "GET",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.message) msg = body.message;
    } catch {
      /* ignore */
    }
    throw new Error(msg);
  }
  return res.blob();
}

export function downloadBlobFile(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function printPdfBlob(blob: Blob) {
  const url = URL.createObjectURL(blob);
  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  iframe.src = url;
  iframe.onload = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch {
      window.open(url, "_blank", "noopener,noreferrer");
    }
    setTimeout(() => {
      iframe.remove();
      URL.revokeObjectURL(url);
    }, 60_000);
  };
  document.body.appendChild(iframe);
}

export const staffIdCardApi = {
  get: (memberId: string) => api.get<IdCardPayload>(`/members/${memberId}/id-card`),
  generate: (memberId: string) => api.post<IdCardPayload>(`/members/${memberId}/id-card/generate`, {}),
  regenerate: (memberId: string, body: { rotate_qr?: boolean | undefined; reason?: string | undefined } = {}) =>
    api.post<IdCardPayload>(`/members/${memberId}/id-card/regenerate`, body),
  revokeQr: (memberId: string, reason: string) =>
    api.post<IdCardPayload>(`/members/${memberId}/id-card/revoke-qr`, { reason }),
  fetchPdfBlob: (memberId: string, mode: "preview" | "download" | "print" = "download") =>
    fetchAuthPdfBlob(`/members/${memberId}/id-card/pdf?mode=${mode}`, getStoredToken()),
};

export const memberIdCardApi = {
  get: async (): Promise<IdCardPayload> => {
    const token = getMemberToken();
    const res = await fetch(`${API_BASE_URL}/member/id-card`, {
      method: "GET",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body?.message || `Request failed (${res.status})`);
    return body as IdCardPayload;
  },
  fetchPdfBlob: (mode: "preview" | "download" | "print" = "download") =>
    fetchAuthPdfBlob(`/member/id-card/pdf?mode=${mode}`, getMemberToken()),
};

export const verifyQrApi = {
  verify: async (token: string, options: { revealKyc?: boolean } = {}): Promise<QrVerificationResponse> => {
    const staffToken = getStoredToken();
    const memberToken = getMemberToken();
    const activeToken =
      staffToken && !isJwtExpired(staffToken)
        ? staffToken
        : memberToken && !isJwtExpired(memberToken)
          ? memberToken
          : null;

    const qs = options.revealKyc ? "?reveal_kyc=1" : "";
    const res = await fetch(`${API_BASE_URL}/verify/member/${encodeURIComponent(token)}${qs}`, {
      method: "GET",
      headers: activeToken ? { Authorization: `Bearer ${activeToken}` } : {},
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(body?.message || `Verification failed (${res.status})`) as Error & { status?: number };
      err.status = res.status;
      throw err;
    }
    return body as QrVerificationResponse;
  },
};

export function extractQrTokenFromScan(rawValue: string): string | null {
  const trimmed = String(rawValue || "").trim();
  if (!trimmed) return null;
  const match = trimmed.match(/\/verify\/member\/([A-Za-z0-9_-]{24,128})(?:[/?#]|$)/);
  if (match?.[1]) return match[1];
  if (/^[A-Za-z0-9_-]{24,128}$/.test(trimmed)) return trimmed;
  return null;
}
