import { useState } from "react";
import { Trash2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useSession } from "@/hooks/use-session";
import { formatDate } from "@/lib/format";
import { GENDERS, KYC_STATUSES, MEMBER_STATUSES, RELATIONSHIPS } from "@/lib/constants";
import { MemberPicker } from "@/components/member-picker";
import { AddressRegionFields } from "@/components/address-region-fields";
import { memberSchema, type MemberFormValues } from "@/lib/schemas";
import { ImageCropUpload } from "@/components/image-crop-upload";
import { toast } from "sonner";

export const emptyMember: MemberFormValues = {
  full_name: "",
  guardian_name: "",
  date_of_birth: "",
  gender: "male",
  mobile: "",
  email: "",
  address: "",
  city: "",
  district: "",
  state: "",
  pincode: "",
  occupation: "",
  status: "active",
  joined_date: new Date().toISOString().slice(0, 10),
  remarks: "",
  kyc: { kyc_status: "pending", aadhaar_number: "", pan_number: "", voter_id: "", other_id_type: "", other_id_number: "", remarks: "" },
  nominees: [],
};

type Nominee = NonNullable<MemberFormValues["nominees"]>[number];

function Field({ label, children, error }: { label: string; children: React.ReactNode; error?: string | undefined }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      {children}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

export type MembershipFeeFormMeta = {
  paymentMode: "cash" | "upi" | "bank";
  collectionDate: string;
  paymentReference: string;
  remarks: string;
};

export function MemberForm({
  initial,
  submitLabel,
  onSubmit,
  busy,
  mode = "create",
  memberId,
}: {
  memberId?: string;
  initial: MemberFormValues;
  submitLabel: string;
  onSubmit: (values: MemberFormValues, feeMeta?: MembershipFeeFormMeta) => void | Promise<void>;
  busy?: boolean;
  /** On "create" Aadhaar and a portal password are mandatory. */
  mode?: "create" | "edit";
}) {
  const { session, can } = useSession();
  const [values, setValues] = useState<MemberFormValues>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [feeMeta, setFeeMeta] = useState<MembershipFeeFormMeta>({
    paymentMode: "cash",
    collectionDate: new Date().toISOString().slice(0, 10),
    paymentReference: "",
    remarks: "",
  });

  const set = (patch: Partial<MemberFormValues>) => setValues((v) => ({ ...v, ...patch }));
  const setKyc = (patch: Partial<NonNullable<MemberFormValues["kyc"]>>) =>
    setValues((v) => ({ ...v, kyc: { ...(v.kyc ?? { kyc_status: "pending" }), ...patch } }));

  const nominees: Nominee[] = values.nominees ?? [];
  const nomineeTotal = nominees.reduce((s, n) => s + Number(n.share_percent || 0), 0);

  function setNominee(index: number, patch: Partial<Nominee>) {
    setValues((v) => ({
      ...v,
      nominees: (v.nominees ?? []).map((n, i) => (i === index ? { ...n, ...patch } : n)),
    }));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = memberSchema.safeParse(values);
    if (!parsed.success) {
      const map: Record<string, string> = {};
      for (const issue of parsed.error.issues) map[issue.path.join(".")] = issue.message;
      setErrors(map);
      toast.error("Please correct the highlighted fields");
      return;
    }
    const aadhaar = (values.kyc?.aadhaar_number ?? "").replace(/\s/g, "");
    if (mode === "create" && !/^\d{12}$/.test(aadhaar)) {
      setErrors({ "kyc.aadhaar_number": "Aadhaar is mandatory and must be 12 digits" });
      toast.error("Aadhaar number is mandatory");
      return;
    }
    if (mode === "create" && (values.password ?? "").length < 8) {
      setErrors({ password: "Set a portal password of at least 8 characters" });
      toast.error("A member portal password is required");
      return;
    }
    if (nominees.length > 0 && Math.abs(nomineeTotal - 100) > 0.01) {
      toast.error(`Nominee shares must total 100% (currently ${nomineeTotal}%)`);
      return;
    }
    if (mode === "create" && (feeMeta.paymentMode === "upi" || feeMeta.paymentMode === "bank") && !feeMeta.paymentReference.trim()) {
      setErrors({ "fee.paymentReference": "Transaction reference is required for UPI / Bank Transfer" });
      toast.error("Please enter a transaction reference for UPI / Bank Transfer");
      return;
    }
    setErrors({});
    void onSubmit(parsed.data as MemberFormValues, mode === "create" ? feeMeta : undefined);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <Card>
        <CardHeader>
          <CardTitle>Personal details</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          <Field label="Full name *" error={errors["full_name"]}>
            <Input value={values.full_name} onChange={(e) => set({ full_name: e.target.value })} />
          </Field>
          <Field label="Father / Husband name">
            <Input value={values.guardian_name ?? ""} onChange={(e) => set({ guardian_name: e.target.value })} />
          </Field>
          <Field label="Date of birth">
            <Input type="date" value={values.date_of_birth ?? ""} onChange={(e) => set({ date_of_birth: e.target.value })} />
          </Field>
          <Field label="Gender">
            <select
              className="h-9 w-full rounded-md border bg-background px-3 text-sm"
              value={values.gender}
              onChange={(e) => set({ gender: e.target.value as MemberFormValues["gender"] })}
            >
              {GENDERS.map((g) => (
                <option key={g.value} value={g.value}>{g.label}</option>
              ))}
            </select>
          </Field>
          <Field label="Mobile *" error={errors["mobile"]}>
            <Input inputMode="numeric" maxLength={10} value={values.mobile} onChange={(e) => set({ mobile: e.target.value })} />
          </Field>
          <Field label="Email" error={errors["email"]}>
            <Input type="email" value={values.email ?? ""} onChange={(e) => set({ email: e.target.value })} />
          </Field>
          <Field label="Occupation">
            <Input value={values.occupation ?? ""} onChange={(e) => set({ occupation: e.target.value })} />
          </Field>
          {can("members", "view") && (
            <Field label="Introducer" error={errors["introducer_id"]}>
              <MemberPicker
                value={values.introducer_id ?? ""}
                excludeIds={memberId ? [memberId] : []}
                placeholder="Search introducer by name, ID, mobile or savings account"
                clearLabel="No Introducer"
                onChange={(id) => set({ introducer_id: id || null })}
              />
            </Field>
          )}
          <Field label="Date of joining">
            <Input type="date" value={values.joined_date ?? ""} onChange={(e) => set({ joined_date: e.target.value })} />
          </Field>
          <Field label="Status">
            <select
              className="h-9 w-full rounded-md border bg-background px-3 text-sm"
              value={values.status}
              onChange={(e) => set({ status: e.target.value as MemberFormValues["status"] })}
            >
              {MEMBER_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Address</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          <div className="md:col-span-3">
            <Field label="Address">
              <Textarea rows={2} value={values.address ?? ""} onChange={(e) => set({ address: e.target.value })} />
            </Field>
          </div>
          <Field label="City / Village">
            <Input value={values.city ?? ""} onChange={(e) => set({ city: e.target.value })} />
          </Field>
          <AddressRegionFields state={values.state ?? ""} district={values.district ?? ""} onChange={set} />
          <Field label="PIN code" error={errors["pincode"]}>
            <Input maxLength={6} inputMode="numeric" value={values.pincode ?? ""} onChange={(e) => set({ pincode: e.target.value })} />
          </Field>
        </CardContent>
      </Card>

      {mode === "create" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Photograph &amp; Specimen Signature</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2">
            <ImageCropUpload
              label="Member Photograph"
              description="Passport-size photo (JPG, JPEG, PNG — max 2 MB)"
              value={values.photo_data_url ?? null}
              onChange={(dataUrl) => set({ photo_data_url: dataUrl })}
              aspectRatio={3.5 / 4.5}
              outputWidth={350}
              preservePng={false}
              variant="photo"
            />
            <ImageCropUpload
              label="Member Specimen Signature"
              description="Handwritten signature on white/transparent background (JPG/PNG)"
              value={values.signature_data_url ?? null}
              onChange={(dataUrl) => set({ signature_data_url: dataUrl })}
              aspectRatio={3}
              outputWidth={540}
              preservePng={true}
              variant="signature"
            />
          </CardContent>
        </Card>
      )}

      {mode === "create" && (
        <Card>
          <CardHeader>
            <CardTitle>Member portal login</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2">
            <Field label="Login ID (registered mobile)">
              <Input value={values.mobile} readOnly className="bg-muted" />
            </Field>
            <Field label="Portal password *" error={errors["password"]}>
              <Input
                type="password"
                autoComplete="new-password"
                minLength={8}
                value={values.password ?? ""}
                onChange={(e) => set({ password: e.target.value })}
              />
            </Field>
            <p className="text-xs text-muted-foreground md:col-span-2">
              The member signs in at /member/login with their registered mobile number and this password. No OTP is
              used anywhere in the system.
            </p>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>KYC</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          <Field label={mode === "create" ? "Aadhaar number *" : "Aadhaar number"} error={errors["kyc.aadhaar_number"]}>
            <Input maxLength={12} inputMode="numeric" value={values.kyc?.aadhaar_number ?? ""} onChange={(e) => setKyc({ aadhaar_number: e.target.value })} />
          </Field>
          <Field label="PAN" error={errors["kyc.pan_number"]}>
            <Input maxLength={10} value={values.kyc?.pan_number ?? ""} onChange={(e) => setKyc({ pan_number: e.target.value.toUpperCase() })} />
          </Field>
          <Field label="Voter ID">
            <Input value={values.kyc?.voter_id ?? ""} onChange={(e) => setKyc({ voter_id: e.target.value })} />
          </Field>
          <Field label="Other ID type">
            <Input value={values.kyc?.other_id_type ?? ""} onChange={(e) => setKyc({ other_id_type: e.target.value })} />
          </Field>
          <Field label="Other ID number">
            <Input value={values.kyc?.other_id_number ?? ""} onChange={(e) => setKyc({ other_id_number: e.target.value })} />
          </Field>
          <Field label="KYC status">
            <select
              className="h-9 w-full rounded-md border bg-background px-3 text-sm"
              value={values.kyc?.kyc_status ?? "pending"}
              onChange={(e) => setKyc({ kyc_status: e.target.value as "pending" })}
            >
              {KYC_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle>
            Nominees{" "}
            {nominees.length > 0 && (
              <span className={nomineeTotal === 100 ? "text-success text-sm" : "text-warning text-sm"}>
                · {nomineeTotal}% allocated
              </span>
            )}
          </CardTitle>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              setValues((v) => ({
                ...v,
                nominees: [
                  ...(v.nominees ?? []),
                  { full_name: "", relationship: "Wife", share_percent: 100 - nomineeTotal || 0, date_of_birth: "", mobile: "", address: "" },
                ],
              }))
            }
          >
            <Plus className="mr-1 size-3.5" /> Add nominee
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          {nominees.length === 0 && (
            <p className="text-sm text-muted-foreground">No nominees added. Shares must total 100% when added.</p>
          )}
          {nominees.map((n, i) => (
            <div key={i} className="grid gap-3 rounded-md border p-3 md:grid-cols-5">
              <Field label="Name">
                <Input value={n.full_name} onChange={(e) => setNominee(i, { full_name: e.target.value })} />
              </Field>
              <Field label="Relationship">
                <select
                  className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                  value={n.relationship}
                  onChange={(e) => setNominee(i, { relationship: e.target.value })}
                >
                  {RELATIONSHIPS.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </Field>
              <Field label="Mobile">
                <Input maxLength={10} value={n.mobile ?? ""} onChange={(e) => setNominee(i, { mobile: e.target.value })} />
              </Field>
              <Field label="Share %">
                <Input
                  type="number"
                  min={0.01}
                  max={100}
                  step="0.01"
                  value={String(n.share_percent ?? "")}
                  onChange={(e) => setNominee(i, { share_percent: Number(e.target.value) })}
                />
              </Field>
              <div className="flex items-end">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setValues((v) => ({ ...v, nominees: (v.nominees ?? []).filter((_, idx) => idx !== i) }))}
                >
                  <Trash2 className="size-4 text-destructive" />
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {mode === "create" && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <CardTitle className="text-base">Membership Fee (Mandatory — ₹100)</CardTitle>
            <Badge variant="outline" className="border-warning/40 bg-warning/10 text-warning">
              Pending Payment
            </Badge>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-3">
            <Field label="Membership Fee">
              <Input value="₹100.00" readOnly disabled className="font-semibold" />
            </Field>
            <Field label="Payment Mode *">
              <select
                className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                value={feeMeta.paymentMode}
                onChange={(e) =>
                  setFeeMeta((f) => ({ ...f, paymentMode: e.target.value as "cash" | "upi" | "bank" }))
                }
              >
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="bank">Bank Transfer</option>
              </select>
            </Field>
            <Field label="Payment Date *">
              <Input
                type="date"
                value={feeMeta.collectionDate}
                onChange={(e) => setFeeMeta((f) => ({ ...f, collectionDate: e.target.value }))}
              />
            </Field>
            <Field
              label={feeMeta.paymentMode === "cash" ? "Payment Reference (optional)" : "Transaction Reference *"}
              error={errors["fee.paymentReference"]}
            >
              <Input
                placeholder={feeMeta.paymentMode === "cash" ? "Optional voucher/slip ref" : "UTR / UPI Transaction ID"}
                value={feeMeta.paymentReference}
                onChange={(e) => setFeeMeta((f) => ({ ...f, paymentReference: e.target.value }))}
              />
            </Field>
            <Field label="Collected By">
              <Input value={session?.profile?.full_name || "Current Staff"} readOnly disabled />
            </Field>
            <Field label="Collection Details / Remarks">
              <Input
                placeholder="e.g. Received at counter"
                value={feeMeta.remarks}
                onChange={(e) => setFeeMeta((f) => ({ ...f, remarks: e.target.value }))}
              />
            </Field>
            <p className="text-xs text-muted-foreground md:col-span-3">
              Registration creates the member as <strong>Pending Payment</strong>. Confirm fee receipt on the next step to post the ₹100 accounting entry and generate the receipt.
            </p>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="space-y-4 pt-6">
          <Field label="Remarks">
            <Textarea rows={2} value={values.remarks ?? ""} onChange={(e) => set({ remarks: e.target.value })} />
          </Field>
          <Button type="submit" disabled={busy}>
            {busy ? "Saving…" : submitLabel}
          </Button>
        </CardContent>
      </Card>
    </form>
  );
}
