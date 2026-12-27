import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Archive,
  Bell,
  Edit,
  ExternalLink,
  Eye,
  History,
  ImageIcon,
  Megaphone,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import {
  advertisementsAdminApi,
  validateAdRedirectUrl,
  type AdNotificationStatus,
  type AdPlacement,
  type AdStatus,
  type AdvertisementRow,
} from "@/lib/advertisements.functions";
import { getStoredToken, resolveApiAssetUrl } from "@/lib/api";
import { useSession } from "@/hooks/use-session";
import { PageHeader } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateTime, formatNumber } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/advertisements")({
  head: () => ({
    meta: [
      { title: "Advertisements | Co-operative Society Management System" },
      { name: "description", content: "Manage promotional banners and automatic member push notifications." },
    ],
  }),
  component: AdvertisementsPage,
});

const ALLOWED_TYPES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);
const MAX_BYTES = 2 * 1024 * 1024;

function nowIstLocalInput(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const hour = map["hour"] === "24" ? "00" : map["hour"];
  return `${map["year"]}-${map["month"]}-${map["day"]}T${hour}:${map["minute"]}`;
}

function toDatetimeLocalValue(sqlOrIso: string | null | undefined): string {
  if (!sqlOrIso) return "";
  const s = String(sqlOrIso).trim();
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(s)) {
    return s.slice(0, 16).replace(" ", "T");
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s)) {
    return s.slice(0, 16);
  }
  return "";
}

const NOTIF_STATUS_LABELS: Record<AdNotificationStatus, { label: string; cls: string }> = {
  not_sent: { label: "Not Sent", cls: "bg-slate-100 text-slate-700" },
  pending: { label: "Pending", cls: "bg-amber-100 text-amber-800" },
  processing: { label: "Processing", cls: "bg-blue-100 text-blue-800" },
  sent_to_push_service: { label: "Sent to Push Service", cls: "bg-emerald-50 text-emerald-700" },
  partially_failed: { label: "Partially Failed", cls: "bg-orange-100 text-orange-800" },
  failed: { label: "Failed", cls: "bg-rose-100 text-rose-700" },
};

const AD_STATUS_CLS: Record<AdStatus, string> = {
  draft: "bg-slate-100 text-slate-700",
  scheduled: "bg-indigo-100 text-indigo-800",
  active: "bg-emerald-50 text-emerald-700",
  inactive: "bg-amber-100 text-amber-800",
  expired: "bg-rose-100 text-rose-700",
  archived: "bg-slate-200 text-slate-600",
};

function AuthenticatedAdImage({
  src,
  alt,
  className,
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    setFailed(false);
    const resolvedSrc = resolveApiAssetUrl(src);
    if (!resolvedSrc) {
      setFailed(true);
      return;
    }
    const token = getStoredToken();
    fetch(resolvedSrc, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (!active) return;
        if (!blob) {
          setFailed(true);
          return;
        }
        objectUrl = URL.createObjectURL(blob);
        setBlobUrl(objectUrl);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [src]);

  if (!blobUrl || failed) {
    return (
      <div className={`grid place-items-center bg-muted text-muted-foreground ${className ?? ""}`}>
        <ImageIcon className="size-4" />
      </div>
    );
  }
  return <img src={blobUrl} alt={alt} className={className} onError={() => setFailed(true)} />;
}

function AdvertisementsPage() {
  const { roles } = useSession();
  const queryClient = useQueryClient();
  const isSuperAdmin = roles.includes("super_admin");

  const [statusFilter, setStatusFilter] = useState("all");
  const [placementFilter, setPlacementFilter] = useState("all");
  const [search, setSearch] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [editingAd, setEditingAd] = useState<AdvertisementRow | null>(null);
  const [previewAd, setPreviewAd] = useState<AdvertisementRow | null>(null);
  const [historyAd, setHistoryAd] = useState<AdvertisementRow | null>(null);

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["admin-advertisements", statusFilter, placementFilter, search],
    queryFn: () =>
      advertisementsAdminApi.list({
        status: statusFilter,
        placement: placementFilter,
        search,
      }),
    enabled: isSuperAdmin,
  });

  const auditQuery = useQuery({
    queryKey: ["admin-advertisement-audit", historyAd?.id],
    queryFn: () => advertisementsAdminApi.audit(historyAd!.id),
    enabled: Boolean(historyAd?.id),
  });

  const statusMut = useMutation({
    mutationFn: ({ id, action }: { id: string; action: "publish" | "activate" | "deactivate" | "archive" }) =>
      advertisementsAdminApi.changeStatus(id, action),
    onSuccess: (_, vars) => {
      toast.success(`Advertisement ${vars.action}d successfully`);
      void queryClient.invalidateQueries({ queryKey: ["admin-advertisements"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  if (!isSuperAdmin) {
    return (
      <Card className="mx-auto max-w-lg mt-8">
        <CardContent className="py-10 text-center text-sm text-muted-foreground">
          Only the Super Admin is authorized to manage Advertisements.
        </CardContent>
      </Card>
    );
  }

  const counts = data?.counts ?? { total: 0, active: 0, scheduled: 0, inactive: 0, expired: 0, draft: 0, archived: 0 };
  const items = data?.items ?? [];

  return (
    <>
      <PageHeader
        title="Advertisements"
        description="Upload promotional banners for the Member Dashboard with automatic one-time push notifications."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={isFetching}>
              <RefreshCw className={`mr-1.5 size-4 ${isFetching ? "animate-spin" : ""}`} /> Refresh
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setEditingAd(null);
                setFormOpen(true);
              }}
            >
              <Plus className="mr-1.5 size-4" /> Add Advertisement
            </Button>
          </div>
        }
      />

      {/* Summary Cards */}
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard label="Total Advertisements" value={formatNumber(counts.total)} />
        <StatCard label="Active Advertisements" value={formatNumber(counts.active)} tone="emerald" />
        <StatCard label="Scheduled Advertisements" value={formatNumber(counts.scheduled)} tone="indigo" />
        <StatCard label="Inactive Advertisements" value={formatNumber(counts.inactive)} tone="amber" />
        <StatCard label="Expired Advertisements" value={formatNumber(counts.expired)} tone="rose" />
      </div>

      {/* Filters & Table */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Megaphone className="size-4 text-primary" /> Advertisement Register
              </CardTitle>
              <CardDescription className="text-xs">
                History is preserved — archive instead of deleting. Notifications trigger once per advertisement.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Input
                placeholder="Search ID, title, description…"
                className="w-56"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <Select value={placementFilter} onValueChange={setPlacementFilter}>
                <SelectTrigger className="w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Placements</SelectItem>
                  <SelectItem value="top_banner">Top Banner</SelectItem>
                  <SelectItem value="featured_offers">Featured Offers</SelectItem>
                </SelectContent>
              </Select>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All (Non-Archived)</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="scheduled">Scheduled</SelectItem>
                  <SelectItem value="draft">Draft</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                  <SelectItem value="expired">Expired</SelectItem>
                  <SelectItem value="archived">Archived</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="space-y-2 p-4">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              No advertisements found. Click <strong>Add Advertisement</strong> to create one.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[74rem] text-xs sm:text-sm">
                <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="p-2.5 text-left">Ad ID</th>
                    <th className="p-2.5 text-left">Thumbnail</th>
                    <th className="p-2.5 text-left">Title</th>
                    <th className="p-2.5 text-left">Placement</th>
                    <th className="p-2.5 text-left">Start Date</th>
                    <th className="p-2.5 text-left">Expiry Date</th>
                    <th className="p-2.5 text-right">Priority</th>
                    <th className="p-2.5 text-left">Status</th>
                    <th className="p-2.5 text-left">Notification Status</th>
                    <th className="p-2.5 text-left">Published By</th>
                    <th className="p-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((ad) => {
                    const notifMeta = NOTIF_STATUS_LABELS[ad.notification_status] ?? NOTIF_STATUS_LABELS.not_sent;
                    return (
                      <tr key={ad.id} className="border-t hover:bg-muted/40">
                        <td className="p-2.5 font-mono text-[11px] text-muted-foreground">{ad.id.slice(0, 8)}</td>
                        <td className="p-2.5">
                          <AuthenticatedAdImage
                            src={ad.thumb_url}
                            alt={ad.title}
                            className="h-10 w-20 rounded border object-cover"
                          />
                        </td>
                        <td className="p-2.5 max-w-[200px]">
                          <p className="truncate font-semibold">{ad.title}</p>
                          {ad.description && (
                            <p className="truncate text-[11px] text-muted-foreground">{ad.description}</p>
                          )}
                        </td>
                        <td className="p-2.5">
                          <Badge variant="outline">
                            {ad.placement === "top_banner" ? "Top Banner" : "Featured Offers"}
                          </Badge>
                        </td>
                        <td className="p-2.5 whitespace-nowrap text-xs">{formatDateTime(ad.start_at)}</td>
                        <td className="p-2.5 whitespace-nowrap text-xs">
                          {ad.expiry_at ? formatDateTime(ad.expiry_at) : "No Expiry"}
                        </td>
                        <td className="p-2.5 text-right tabular-nums">{ad.display_priority}</td>
                        <td className="p-2.5">
                          <Badge className={`capitalize ${AD_STATUS_CLS[ad.status] ?? ""}`}>{ad.status}</Badge>
                        </td>
                        <td className="p-2.5">
                          <Badge className={notifMeta.cls}>{notifMeta.label}</Badge>
                          {ad.notification_total_members > 0 && (
                            <div className="mt-0.5 text-[10px] text-muted-foreground">
                              {ad.notification_push_sent}/{ad.notification_push_queued} push ·{" "}
                              {ad.notification_total_members} members
                            </div>
                          )}
                        </td>
                        <td className="p-2.5 text-xs">{ad.published_by_name || ad.created_by_name || "—"}</td>
                        <td className="p-2.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            <Button
                              size="icon"
                              variant="ghost"
                              className="size-7"
                              title="View / Preview"
                              onClick={() => setPreviewAd(ad)}
                            >
                              <Eye className="size-3.5" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="size-7"
                              title="Edit"
                              onClick={() => {
                                setEditingAd(ad);
                                setFormOpen(true);
                              }}
                            >
                              <Edit className="size-3.5" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="size-7"
                              title="Audit History"
                              onClick={() => setHistoryAd(ad)}
                            >
                              <History className="size-3.5" />
                            </Button>
                            {ad.status === "active" ? (
                              <Button
                                size="icon"
                                variant="ghost"
                                className="size-7 text-amber-700"
                                title="Deactivate"
                                disabled={statusMut.isPending}
                                onClick={() => statusMut.mutate({ id: ad.id, action: "deactivate" })}
                              >
                                <PauseCircle className="size-3.5" />
                              </Button>
                            ) : ad.status !== "archived" && ad.status !== "expired" ? (
                              <Button
                                size="icon"
                                variant="ghost"
                                className="size-7 text-emerald-700"
                                title={ad.notification_status === "not_sent" ? "Publish & Notify" : "Activate"}
                                disabled={statusMut.isPending}
                                onClick={() =>
                                  statusMut.mutate({
                                    id: ad.id,
                                    action: ad.notification_status === "not_sent" ? "publish" : "activate",
                                  })
                                }
                              >
                                <PlayCircle className="size-3.5" />
                              </Button>
                            ) : null}
                            {ad.status !== "archived" && (
                              <Button
                                size="icon"
                                variant="ghost"
                                className="size-7 text-slate-600"
                                title="Archive"
                                disabled={statusMut.isPending}
                                onClick={() => statusMut.mutate({ id: ad.id, action: "archive" })}
                              >
                                <Archive className="size-3.5" />
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Add / Edit Advertisement Dialog */}
      <AdFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        editingAd={editingAd}
        onSaved={() => {
          setFormOpen(false);
          setEditingAd(null);
          void queryClient.invalidateQueries({ queryKey: ["admin-advertisements"] });
        }}
      />

      {/* View / Preview Advertisement Dialog */}
      <Dialog open={previewAd !== null} onOpenChange={(o) => !o && setPreviewAd(null)}>
        <DialogContent className="max-w-lg">
          {previewAd && (
            <>
              <DialogHeader>
                <DialogTitle>{previewAd.title}</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <div className="aspect-[5/2] w-full overflow-hidden rounded-[16px] border bg-slate-50">
                  <AuthenticatedAdImage
                    src={previewAd.image_url}
                    alt={previewAd.title}
                    className="h-full w-full object-contain"
                  />
                </div>
                {previewAd.redirect_url && (
                  <div className="flex items-center justify-between gap-2 rounded-lg border bg-muted/20 px-3 py-2 text-xs">
                    <span className="truncate text-muted-foreground">
                      Redirect: <strong className="text-foreground">{previewAd.redirect_url}</strong>
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 shrink-0 gap-1 text-xs"
                      onClick={() => window.open(previewAd.redirect_url!, "_blank", "noopener,noreferrer")}
                    >
                      <ExternalLink className="size-3" />
                      Test Link
                    </Button>
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2 rounded-lg border bg-muted/20 p-3 text-xs">
                  <div>
                    <span className="text-muted-foreground">Placement:</span>{" "}
                    <strong>{previewAd.placement === "top_banner" ? "Top Banner" : "Featured Offers"}</strong>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Priority:</span> <strong>{previewAd.display_priority}</strong>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Start:</span> <strong>{formatDateTime(previewAd.start_at)}</strong>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Expiry:</span>{" "}
                    <strong>{previewAd.expiry_at ? formatDateTime(previewAd.expiry_at) : "No Expiry"}</strong>
                  </div>
                </div>
                <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50/60 p-2.5 text-xs text-blue-900">
                  <Bell className="size-4 shrink-0 text-blue-700" />
                  <span>
                    Notification Status: <strong>{NOTIF_STATUS_LABELS[previewAd.notification_status].label}</strong>
                    {previewAd.notification_last_error ? ` (${previewAd.notification_last_error})` : ""}
                  </span>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Audit History Dialog */}
      <Dialog open={historyAd !== null} onOpenChange={(o) => !o && setHistoryAd(null)}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Advertisement Audit History — {historyAd?.title}</DialogTitle>
          </DialogHeader>
          {auditQuery.isLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : (
            <div className="space-y-2 text-xs">
              {(auditQuery.data?.logs ?? []).map((log) => (
                <div key={log.id} className="rounded-md border p-2.5">
                  <div className="flex justify-between gap-2 font-semibold">
                    <span className="capitalize">{log.action.replace(/_/g, " ")}</span>
                    <span className="text-muted-foreground">{formatDateTime(log.created_at)}</span>
                  </div>
                  <p className="mt-1 text-muted-foreground">{log.description}</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">By: {log.actor_name}</p>
                </div>
              ))}
              {(auditQuery.data?.logs ?? []).length === 0 && (
                <p className="py-6 text-center text-muted-foreground">No audit entries found.</p>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

function AdFormDialog({
  open,
  onOpenChange,
  editingAd,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  editingAd: AdvertisementRow | null;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState("");
  const [redirectUrl, setRedirectUrl] = useState("");
  const [placement, setPlacement] = useState<AdPlacement>("featured_offers");
  const [startAt, setStartAt] = useState(nowIstLocalInput());
  const [expiryAt, setExpiryAt] = useState("");
  const [priority, setPriority] = useState("1");
  const [status, setStatus] = useState<"draft" | "active" | "scheduled" | "inactive">("active");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string>("");
  const [imageMetaInfo, setImageMetaInfo] = useState<string>("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    return () => {
      if (imagePreviewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(imagePreviewUrl);
      }
    };
  }, [imagePreviewUrl]);

  useEffect(() => {
    if (!open) return;
    if (editingAd) {
      setTitle(editingAd.title);
      setRedirectUrl(editingAd.redirect_url || "");
      setPlacement(editingAd.placement);
      setStartAt(toDatetimeLocalValue(editingAd.start_at) || nowIstLocalInput());
      setExpiryAt(toDatetimeLocalValue(editingAd.expiry_at));
      setPriority(String(editingAd.display_priority ?? 1));
      setStatus(
        editingAd.status === "scheduled"
          ? "scheduled"
          : editingAd.status === "inactive"
            ? "inactive"
            : editingAd.status === "draft"
              ? "draft"
              : "active",
      );
      setImageFile(null);
      setImagePreviewUrl("");
      setImageMetaInfo("");
    } else {
      setTitle("");
      setRedirectUrl("");
      setPlacement("featured_offers");
      setStartAt(nowIstLocalInput());
      setExpiryAt("");
      setPriority("1");
      setStatus("active");
      setImageFile(null);
      setImagePreviewUrl("");
      setImageMetaInfo("");
    }
  }, [open, editingAd]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!ALLOWED_TYPES.has(file.type.toLowerCase())) {
      toast.error("Unsupported format. Only JPG, JPEG, PNG, and WebP images are supported.");
      e.target.value = "";
      return;
    }
    if (file.size === 0) {
      toast.error("Selected image file is empty.");
      e.target.value = "";
      return;
    }
    if (file.size > MAX_BYTES) {
      toast.error(`Image is ${(file.size / (1024 * 1024)).toFixed(2)} MB. Maximum allowed size is 2 MB.`);
      e.target.value = "";
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    const probe = new Image();
    probe.onload = () => {
      setImageFile(file);
      setImagePreviewUrl(objectUrl);
      const sizeKb = file.size >= 1024 * 1024 ? `${(file.size / (1024 * 1024)).toFixed(2)} MB` : `${Math.round(file.size / 1024)} KB`;
      setImageMetaInfo(`${probe.naturalWidth} × ${probe.naturalHeight} px · ${sizeKb}`);
    };
    probe.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      toast.error("The selected file could not be read as a valid image.");
      e.target.value = "";
    };
    probe.src = objectUrl;
  };

  const urlValidation = validateAdRedirectUrl(redirectUrl);

  const handleTestLink = () => {
    if (!redirectUrl.trim()) {
      toast.info("Enter a Redirect URL to test.");
      return;
    }
    if (!urlValidation.valid) {
      toast.error(urlValidation.error);
      return;
    }
    if (urlValidation.normalized) {
      window.open(urlValidation.normalized, "_blank", "noopener,noreferrer");
    }
  };

  const submit = async (targetStatus: "draft" | "active" | "scheduled" | "inactive") => {
    if (!title.trim()) {
      toast.error("Advertisement Title is required.");
      return;
    }
    if (!editingAd && !imageFile) {
      toast.error("Advertisement Banner Image is required.");
      return;
    }
    if (!urlValidation.valid) {
      toast.error(urlValidation.error);
      return;
    }
    setBusy(true);
    try {
      const formData = new FormData();
      formData.append("title", title.trim());
      formData.append("redirect_url", urlValidation.normalized ?? "");
      formData.append("placement", placement);
      formData.append("display_priority", String(Number(priority) || 1));
      formData.append("start_at", startAt);
      if (expiryAt) {
        formData.append("expiry_at", expiryAt);
      } else if (editingAd) {
        formData.append("expiry_at", "");
      }
      formData.append("status", targetStatus);
      if (imageFile) {
        formData.append("image", imageFile);
      }

      if (editingAd) {
        await advertisementsAdminApi.update(editingAd.id, formData);
        toast.success("Advertisement updated (no duplicate notification sent)");
      } else {
        await advertisementsAdminApi.create(formData);
        toast.success(
          targetStatus === "draft"
            ? "Saved as Draft"
            : targetStatus === "inactive"
              ? "Saved as Inactive"
              : targetStatus === "scheduled"
                ? "Advertisement scheduled"
                : "Advertisement published & member notification queued",
        );
      }
      onSaved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save advertisement");
    } finally {
      setBusy(false);
    }
  };

  const recommendedHint = "Recommended: 1200 × 480 px (5:2 aspect ratio · JPG, JPEG, PNG, WebP · Max 2 MB)";

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent className="max-w-xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editingAd ? "Edit Advertisement" : "Add Advertisement"}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4 text-sm">
          <div className="space-y-1.5">
            <Label>Advertisement Title *</Label>
            <Input
              placeholder="e.g. Zero-Interest Member Loan Festival"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Placement</Label>
              <Select value={placement} onValueChange={(v) => setPlacement(v as AdPlacement)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="featured_offers">Featured Offers (1200 × 480 px)</SelectItem>
                  <SelectItem value="top_banner">Top Banner (1200 × 480 px)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Display Priority</Label>
              <Input type="number" min={1} max={999} value={priority} onChange={(e) => setPriority(e.target.value)} />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Advertisement Banner Image {editingAd ? "(optional replacement)" : "*"}</Label>
            <p className="text-xs text-muted-foreground">{recommendedHint}</p>
            <Input type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" onChange={handleFileChange} />
            {(imagePreviewUrl || editingAd) && (
              <div className="mt-2 space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span className="font-medium">Banner Preview (5:2)</span>
                  {imageMetaInfo && <span>{imageMetaInfo}</span>}
                </div>
                <div className="aspect-[5/2] w-full overflow-hidden rounded-[16px] border bg-slate-50">
                  {imagePreviewUrl ? (
                    <img src={imagePreviewUrl} alt="Banner preview" className="h-full w-full object-contain" />
                  ) : editingAd ? (
                    <AuthenticatedAdImage
                      src={editingAd.image_url}
                      alt={editingAd.title}
                      className="h-full w-full object-contain"
                    />
                  ) : null}
                </div>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <Label>Redirect URL (optional)</Label>
            <div className="flex gap-2">
              <Input
                placeholder="https://example.com or /member/loans"
                value={redirectUrl}
                onChange={(e) => setRedirectUrl(e.target.value)}
              />
              <Button
                type="button"
                variant="outline"
                className="shrink-0 gap-1.5"
                onClick={handleTestLink}
              >
                <ExternalLink className="size-3.5" />
                Test Link
              </Button>
            </div>
            {redirectUrl.trim() && !urlValidation.valid ? (
              <p className="text-xs text-rose-600">{urlValidation.error}</p>
            ) : (
              <p className="text-xs text-muted-foreground">
                Supports secure https:// websites, WhatsApp, Google Forms, Google Maps, or approved Unity routes. Leave empty to open the full-screen image viewer.
              </p>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Start Date &amp; Time (IST)</Label>
              <Input type="datetime-local" value={startAt} onChange={(e) => setStartAt(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Expiry Date &amp; Time</Label>
              <Input type="datetime-local" value={expiryAt} onChange={(e) => setExpiryAt(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select
                value={status}
                onValueChange={(v) => setStatus(v as "draft" | "active" | "scheduled" | "inactive")}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                  <SelectItem value="scheduled">Scheduled</SelectItem>
                  <SelectItem value="draft">Draft</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        <DialogFooter className="flex-wrap gap-2 pt-2">
          <Button type="button" variant="ghost" disabled={busy} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="button" variant="outline" disabled={busy} onClick={() => void submit("draft")}>
            Save as Draft
          </Button>
          <Button type="button" disabled={busy} onClick={() => void submit(status)}>
            {busy
              ? "Saving…"
              : editingAd
                ? "Save Changes"
                : status === "scheduled"
                  ? "Schedule Advertisement"
                  : status === "inactive"
                    ? "Save as Inactive"
                    : status === "draft"
                      ? "Save as Draft"
                      : "Publish Advertisement"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function StatCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: "emerald" | "indigo" | "amber" | "rose";
}) {
  const cls =
    tone === "emerald"
      ? "text-emerald-700"
      : tone === "indigo"
        ? "text-indigo-700"
        : tone === "amber"
          ? "text-amber-700"
          : tone === "rose"
            ? "text-rose-700"
            : "text-foreground";
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <p className={`mt-1 text-2xl font-bold tabular-nums ${cls}`}>{value}</p>
      </CardContent>
    </Card>
  );
}
