import { memberFetch } from "./member-session";
import { API_BASE_URL, api, getStoredToken, isJwtExpired } from "@/lib/api";
import { getMemberToken } from "@/lib/member-api";
import { Capacitor, registerPlugin } from "@capacitor/core";
import { isAndroidNative } from "./android-app-lock";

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

export type CardSides = "front" | "back" | "both";

const cardPdf = registerPlugin<{ output(options: { pdf: string; print: boolean }): Promise<void> }>(
  "UnityCardPdf",
);

export async function outputMemberCard(blob: Blob, filename?: string) {
  if (!isAndroidNative()) {
    if (filename) downloadBlobFile(blob, filename);
    else printPdfBlob(blob, "card");
    return;
  }
  if (!Capacitor.isPluginAvailable("UnityCardPdf")) {
    throw new Error("Update the Unity app or open the member portal in your browser to save or print your card.");
  }
  const pdf = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read ID card PDF"));
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.readAsDataURL(blob);
  });
  await cardPdf.output({ pdf, print: !filename });
}
export type SheetOptions = {
  ids: string[];
  layout: "paired" | "separate";
  perPage: number;
  sides: CardSides;
  flip: "long" | "short";
  guides: boolean;
  mode: "preview" | "download" | "print";
};

async function fetchAuthPdfBlob(path: string, token: string | null, body?: SheetOptions): Promise<Blob> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      msg = body?.error || body?.message || msg;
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

export function printPdfBlob(blob: Blob, paper?: "card" | "a4") {
  const url = URL.createObjectURL(blob);
  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  // Print the PDF document itself. Printing the surrounding HTML introduces
  // browser margins and can paginate a single physical card.
  if (paper) iframe.className = "id-print-" + paper;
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
  fetchPdfBlob: (
    memberId: string,
    mode: "preview" | "download" | "print" = "download",
    sides: CardSides = "both",
  ) => fetchAuthPdfBlob(`/members/${memberId}/id-card/pdf?mode=${mode}&sides=${sides}`, getStoredToken()),
  sheets: (body: SheetOptions) => fetchAuthPdfBlob("/members/id-cards/pdf", getStoredToken(), body),
};

export const memberIdCardApi = {
  get: () => api.get<IdCardPayload>("/member/id-card", getMemberToken()),
  fetchPdfBlob: async (mode: "preview" | "download" | "print" = "download", sides: CardSides = "both") => {
    const response = await memberFetch(`/member/id-card/pdf?mode=${mode}&sides=${sides}`);
    if (!response.ok) throw new Error("Could not load your ID card.");
    return response.blob();
  },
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
