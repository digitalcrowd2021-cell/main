import { useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertCircle, Download, Eye, FileText, MoreHorizontal, Printer, Plus, QrCode, RefreshCw } from "lucide-react";
import { IdCardPrinting } from "@/components/id-card/id-card-printing";
import { toast } from "sonner";
import { QrScannerDialog } from "@/components/id-card/qr-scanner-dialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  MembershipApplicationDialog,
  downloadMembershipApplicationPdf,
  printMembershipApplicationPdf,
} from "@/components/membership-application-dialog";
import { listMembers } from "@/lib/members.functions";
import { api } from "@/lib/api";
import { useSession } from "@/hooks/use-session";
import { PageHeader, PermissionGate } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { KYC_STATUSES, MEMBER_STATUSES } from "@/lib/constants";
import { formatDate, formatNumber } from "@/lib/format";
import { exportToCsv, exportToPdf, type ExportColumn } from "@/lib/export";

export const Route = createFileRoute("/_authenticated/members/")({
  head: () => ({
    meta: [
      { title: "Member Directory | Co-operative Society Management System" },
      { name: "description", content: "Search, filter and export the society's member register." },
      { property: "og:title", content: "Member Directory" },
      { property: "og:description", content: "Search, filter and export the society's member register." },
    ],
  }),
  component: () => (
    <PermissionGate module="members" action="view">
      <MembersPage />
    </PermissionGate>
  ),
});

type Row = {
  id: string;
  member_number: string;
  full_name: string;
  guardian_name: string | null;
  mobile: string;
  city: string | null;
  has_photo?: boolean;
  photo_data_url?: string | null;
  status: string;
  joined_date: string;
  kyc_status: string;
  nominee_count: number;
};

const statusTone: Record<string, string> = {
  active: "bg-success/10 text-success border-success/30",
  inactive: "bg-muted text-muted-foreground",
  suspended: "bg-warning/10 text-warning border-warning/30",
  closed: "bg-muted text-muted-foreground",
  deceased: "bg-destructive/10 text-destructive border-destructive/30",
};

const kycTone: Record<string, string> = {
  verified: "bg-success/10 text-success border-success/30",
  pending: "bg-warning/10 text-warning border-warning/30",
  submitted: "bg-accent/10 text-accent border-accent/30",
  rejected: "bg-destructive/10 text-destructive border-destructive/30",
};

function MembersPage() {
  const { session, can } = useSession();
  const navigate = useNavigate();
  const [previewMember, setPreviewMember] = useState<{ id: string; number: string; name: string } | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [kyc, setKyc] = useState("all");
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const fetchMembers = useServerFn(listMembers);
  const { data, isLoading } = useQuery({
    queryKey: ["members", search, status, kyc, page],
    placeholderData: (prev) => prev,
    queryFn: () => {
      const payload = { search, status, kycStatus: kyc, page, pageSize, sortBy: "member_number", sortDir: "asc" };
      if (typeof window !== "undefined") {
        return api.post("/members/list", payload);
      }
      return fetchMembers({ data: payload });
    },
  });

  const rows = (data?.items ?? []) as unknown as Row[];
  const columns: ExportColumn<Row>[] = [
    { header: "Member No.", value: (r) => r.member_number },
    { header: "Name", value: (r) => r.full_name },
    { header: "Guardian", value: (r) => r.guardian_name },
    { header: "Mobile", value: (r) => r.mobile },
    { header: "City", value: (r) => r.city },
    { header: "Status", value: (r) => r.status },
    { header: "KYC", value: (r) => r.kyc_status },
    { header: "Joined", value: (r) => formatDate(r.joined_date) },
  ];

  const [selectedPhotoMember, setSelectedPhotoMember] = useState<{
    id: string;
    name: string;
    memberNumber: string;
    thumbSrc: string;
  } | null>(null);
  const [brokenPhotoIds, setBrokenPhotoIds] = useState<Record<string, boolean>>({});

  const photoMemberIds = useMemo(
    () => rows.filter((r) => r.has_photo).map((r) => r.id),
    [rows],
  );

  const thumbQuery = useQuery({
    queryKey: ["member-photo-thumbnails", photoMemberIds],
    enabled: typeof window !== "undefined" && photoMemberIds.length > 0,
    staleTime: 5 * 60_000,
    retry: 1,
    queryFn: () => api.post<{ thumbnails: Record<string, string | null> }>("/members/photos/thumbnails", { ids: photoMemberIds }),
  });

  const fullPhotoQuery = useQuery({
    queryKey: ["member-photo-full", selectedPhotoMember?.id],
    enabled: typeof window !== "undefined" && Boolean(selectedPhotoMember?.id),
    staleTime: 5 * 60_000,
    retry: 1,
    queryFn: () => api.post<{ data_url: string | null; registered: boolean }>("/members/photo/get", { id: selectedPhotoMember!.id }),
  });

  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / pageSize));

  return (
    <>
      <PageHeader
        title="Members"
        description={`${formatNumber(data?.total ?? 0)} members in the register`}
        actions={
          <>
            <Button variant="outline" onClick={() => exportToCsv("members", columns, rows)}>
              <Download className="mr-1.5 size-4" /> Excel/CSV
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                exportToPdf(
                  {
                    societyName: session?.society?.name ?? "Co-operative Society",
                    reportTitle: "Member Register",
                    generatedBy: session?.profile?.full_name ?? undefined,
                  },
                  columns,
                  rows,
                )
              }
            >
              <Printer className="mr-1.5 size-4" /> Print / PDF
            </Button>
            {can("members", "view") && <IdCardPrinting />}
            <Button variant="outline" onClick={() => setScannerOpen(true)}>
              <QrCode className="mr-1.5 size-4" /> Scan Member QR
            </Button>
            <Button asChild>
              <Link to="/members/new">
                <Plus className="mr-1.5 size-4" /> Register member
              </Link>
            </Button>
          </>
        }
      />

      <Card className="mb-4">
        <CardContent className="grid gap-3 p-4 md:grid-cols-4">
          <Input
            placeholder="Search name, number or mobile"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
          />
          <select
            className="h-9 rounded-md border bg-background px-3 text-sm"
            value={status}
            onChange={(e) => {
              setPage(1);
              setStatus(e.target.value);
            }}
          >
            <option value="all">All statuses</option>
            {MEMBER_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>
          <select
            className="h-9 rounded-md border bg-background px-3 text-sm"
            value={kyc}
            onChange={(e) => {
              setPage(1);
              setKyc(e.target.value);
            }}
          >
            <option value="all">All KYC states</option>
            {KYC_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>
          <Button
            variant="ghost"
            onClick={() => {
              setSearch("");
              setStatus("all");
              setKyc("all");
              setPage(1);
            }}
          >
            Reset filters
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Member No.</th>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Mobile</th>
                  <th className="px-4 py-3">City</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">KYC</th>
                  <th className="px-4 py-3">Photo</th>
                  <th className="px-4 py-3">Joined</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {isLoading &&
                  Array.from({ length: 6 }).map((_, i) => (
                    <tr key={i} className="border-t">
                      <td colSpan={9} className="px-4 py-3">
                        <Skeleton className="h-5 w-full" />
                      </td>
                    </tr>
                  ))}
                {!isLoading && rows.length === 0 && (
                  <tr>
                    <td colSpan={9} className="px-4 py-10 text-center text-muted-foreground">
                      No members match these filters.
                    </td>
                  </tr>
                )}
                {rows.map((m) => (
                  <tr key={m.id} className="border-t hover:bg-muted/40">
                    <td className="tabular px-4 py-3 font-medium">
                      <Link to="/members/$id" params={{ id: m.id }} className="text-accent hover:underline">
                        {m.member_number}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <div>{m.full_name}</div>
                      {m.guardian_name && (
                        <div className="text-xs text-muted-foreground">C/o {m.guardian_name}</div>
                      )}
                    </td>
                    <td className="tabular px-4 py-3">{m.mobile}</td>
                    <td className="px-4 py-3">{m.city ?? "—"}</td>
                    <td className="px-4 py-3">
                      <Badge variant="outline" className={`capitalize ${statusTone[m.status] ?? ""}`}>
                        {m.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant="outline" className={`capitalize ${kycTone[m.kyc_status] ?? ""}`}>
                        {m.kyc_status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      {!m.has_photo ? (
                        <span className="text-xs text-muted-foreground">No photo</span>
                      ) : thumbQuery.isLoading ? (
                        <Skeleton className="h-10 w-10 rounded-md" />
                      ) : (() => {
                        const thumbSrc = thumbQuery.data?.thumbnails?.[m.id] ?? m.photo_data_url ?? null;
                        if (thumbQuery.isError || !thumbSrc || brokenPhotoIds[m.id]) {
                          return (
                            <button
                              type="button"
                              onClick={() => {
                                setBrokenPhotoIds((prev) => {
                                  const next = { ...prev };
                                  delete next[m.id];
                                  return next;
                                });
                                void thumbQuery.refetch();
                              }}
                              title="Failed to load photo. Click to retry."
                              className="inline-flex h-10 items-center gap-1 rounded-md border border-destructive/30 bg-destructive/10 px-2 text-xs font-medium text-destructive hover:bg-destructive/15"
                            >
                              <AlertCircle className="size-3.5 shrink-0" />
                              <span>Photo error</span>
                              <RefreshCw className="size-3 shrink-0" />
                            </button>
                          );
                        }
                        return (
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedPhotoMember({
                                id: m.id,
                                name: m.full_name,
                                memberNumber: m.member_number,
                                thumbSrc,
                              })
                            }
                            title={`View ${m.full_name}'s photograph`}
                            className="group relative flex h-10 w-10 items-center justify-center overflow-hidden rounded-md border bg-muted/30 transition hover:ring-2 hover:ring-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                          >
                            <img
                              src={thumbSrc}
                              alt={m.full_name}
                              loading="lazy"
                              decoding="async"
                              className="h-full w-full object-contain"
                              onError={() =>
                                setBrokenPhotoIds((prev) => ({ ...prev, [m.id]: true }))
                              }
                            />
                          </button>
                        );
                      })()}
                    </td>
                    <td className="px-4 py-3">{formatDate(m.joined_date)}</td>
                    <td className="px-4 py-3 text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="sm" className="h-8 w-8 p-0" aria-label={`Actions for ${m.full_name}`}>
                            <MoreHorizontal className="size-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => navigate({ to: "/members/$id", params: { id: m.id } })}>
                            <Eye className="mr-2 size-4" /> View Profile
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => setPreviewMember({ id: m.id, number: m.member_number, name: m.full_name })}>
                            <FileText className="mr-2 size-4" /> Preview Membership Application
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={async () => {
                              try {
                                await printMembershipApplicationPdf(m.id);
                              } catch (err) {
                                toast.error(err instanceof Error ? err.message : "Failed to print Membership Application");
                              }
                            }}
                          >
                            <Printer className="mr-2 size-4" /> Print Membership Application Form
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={async () => {
                              try {
                                await downloadMembershipApplicationPdf(m.id, m.member_number);
                                toast.success("Membership Application PDF downloaded");
                              } catch (err) {
                                toast.error(err instanceof Error ? err.message : "Failed to download Membership Application PDF");
                              }
                            }}
                          >
                            <Download className="mr-2 size-4" /> Download Membership Application PDF
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <div className="mt-4 flex items-center justify-between text-sm">
        <span className="text-muted-foreground">
          Page {page} of {totalPages}
        </span>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            Previous
          </Button>
          <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
            Next
          </Button>
        </div>
      </div>

      <MembershipApplicationDialog
        open={!!previewMember}
        onOpenChange={(open) => {
          if (!open) setPreviewMember(null);
        }}
        memberId={previewMember?.id ?? null}
        {...(previewMember && { memberNumber: previewMember.number, memberName: previewMember.name })}
        canEdit={can("members", "edit")}
        onEditMember={(memberId) => navigate({ to: "/members/$id", params: { id: memberId } })}
      />
      <QrScannerDialog open={scannerOpen} onOpenChange={setScannerOpen} />
      <Dialog
        open={!!selectedPhotoMember}
        onOpenChange={(open) => {
          if (!open) setSelectedPhotoMember(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {selectedPhotoMember?.name}
              {selectedPhotoMember?.memberNumber ? (
                <span className="ml-2 text-sm font-normal text-muted-foreground">
                  ({selectedPhotoMember.memberNumber})
                </span>
              ) : null}
            </DialogTitle>
          </DialogHeader>
          {selectedPhotoMember && (
            <div className="flex flex-col items-center justify-center gap-3 py-2">
              {fullPhotoQuery.isError ? (
                <div className="flex flex-col items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-6 text-center text-sm text-destructive">
                  <AlertCircle className="size-6" />
                  <p>Unable to load full-resolution photograph.</p>
                  <Button variant="outline" size="sm" onClick={() => void fullPhotoQuery.refetch()}>
                    <RefreshCw className="mr-1.5 size-3.5" /> Retry
                  </Button>
                </div>
              ) : (
                <div className="relative flex max-h-[70vh] w-full items-center justify-center overflow-hidden rounded-lg border bg-muted/20 p-2">
                  <img
                    src={fullPhotoQuery.data?.data_url ?? selectedPhotoMember.thumbSrc}
                    alt={selectedPhotoMember.name}
                    className="max-h-[65vh] w-auto max-w-full rounded-md object-contain"
                  />
                </div>
              )}
              {fullPhotoQuery.isFetching && !fullPhotoQuery.data?.data_url && (
                <p className="text-xs text-muted-foreground">Loading full-resolution image…</p>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
