import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Eye,
  EyeOff,
  ImagePlus,
  Images,
  Loader2,
  Pencil,
  ShieldAlert,
  Star,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { api, API_BASE_URL, getStoredToken } from "@/lib/api";
import { useSession } from "@/hooks/use-session";
import { PageHeader } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

export const Route = createFileRoute("/_authenticated/settings/gallery")({
  head: () => ({
    meta: [{ title: "Website Photo Gallery | Super Admin" }],
  }),
  component: SuperAdminGalleryGuard,
});

type GalleryItem = {
  id: string;
  title: string;
  description: string | null;
  category: string;
  event_date: string | null;
  display_order: number;
  is_featured: boolean;
  is_published: boolean;
  thumb_url: string;
  image_url: string;
};

type GalleryResponse = {
  categories: string[];
  summary: { total: number; published: number; unpublished: number };
  items: GalleryItem[];
};

const DEFAULT_CATEGORIES = [
  "Grand Opening Ceremony",
  "Society Office",
  "Board Meetings",
  "Member Meetings",
  "Community Activities",
  "Society Events",
  "Staff & Team",
  "Special Occasions",
];

function AuthGalleryImage({
  apiPath,
  alt,
  className,
}: {
  apiPath: string;
  alt: string;
  className?: string;
}) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let objUrl: string | null = null;
    const token = getStoredToken();
    const cleanPath = apiPath.replace(/^\/api/, "");
    fetch(`${API_BASE_URL}${cleanPath}`, {
      credentials: "include",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((res) => (res.ok ? res.blob() : Promise.reject(new Error("Image load failed"))))
      .then((blob) => {
        if (!active) return;
        objUrl = URL.createObjectURL(blob);
        setSrc(objUrl);
      })
      .catch(() => {
        if (active) setSrc(null);
      });

    return () => {
      active = false;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [apiPath]);

  if (!src) {
    return (
      <div className={`flex items-center justify-center bg-muted text-xs text-muted-foreground ${className ?? ""}`}>
        Loading…
      </div>
    );
  }
  return <img src={src} alt={alt} loading="lazy" className={className} />;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

function SuperAdminGalleryGuard() {
  const { session } = useSession();
  const isSuperAdmin = (session?.roles ?? []).includes("super_admin");
  if (!isSuperAdmin) {
    return (
      <div className="mx-auto max-w-lg rounded-xl border bg-card p-8 text-center">
        <ShieldAlert className="mx-auto mb-3 size-8 text-destructive" />
        <p className="font-semibold">Super Admin Access Required</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Only Super Admin accounts can manage website photo gallery items.
        </p>
      </div>
    );
  }
  return <GalleryManagementPage />;
}

function GalleryManagementPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadFiles, setUploadFiles] = useState<{ name: string; dataUrl: string; title: string }[]>([]);
  const [uploadTitle, setUploadTitle] = useState("");
  const [uploadDesc, setUploadDesc] = useState("");
  const [uploadCategory, setUploadCategory] = useState<string>("Grand Opening Ceremony");
  const [uploadDate, setUploadDate] = useState("");
  const [uploadOrder, setUploadOrder] = useState("0");
  const [uploadFeatured, setUploadFeatured] = useState(false);
  const [uploadPublished, setUploadPublished] = useState(true);

  const [editing, setEditing] = useState<GalleryItem | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editCategory, setEditCategory] = useState<string>("Grand Opening Ceremony");
  const [editDate, setEditDate] = useState("");
  const [editOrder, setEditOrder] = useState("0");
  const [editFeatured, setEditFeatured] = useState(false);
  const [editPublished, setEditPublished] = useState(true);
  const [editReplacementUrl, setEditReplacementUrl] = useState<string | null>(null);

  const [previewItem, setPreviewItem] = useState<GalleryItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<GalleryItem | null>(null);

  const query = useQuery<GalleryResponse>({
    queryKey: ["admin-gallery", search, categoryFilter, statusFilter],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set("search", search.trim());
      if (categoryFilter !== "all") qs.set("category", categoryFilter);
      if (statusFilter !== "all") qs.set("status", statusFilter);
      return api.get(`/admin/gallery?${qs.toString()}`);
    },
  });

  const categories = query.data?.categories ?? DEFAULT_CATEGORIES;
  const items = query.data?.items ?? [];
  const summary = query.data?.summary ?? { total: 0, published: 0, unpublished: 0 };

  const uploadMutation = useMutation({
    mutationFn: async () => {
      if (uploadFiles.length === 0) throw new Error("Select at least one image");
      const baseOrder = Number(uploadOrder) || 0;
      const photos = uploadFiles.map((f, idx) => ({
        title:
          uploadFiles.length === 1
            ? uploadTitle.trim() || f.title
            : uploadTitle.trim()
              ? `${uploadTitle.trim()} (${idx + 1})`
              : f.title,
        description: uploadDesc.trim() || null,
        category: uploadCategory,
        event_date: uploadDate || null,
        display_order: baseOrder + idx,
        is_featured: uploadFeatured,
        is_published: uploadPublished,
        data_url: f.dataUrl,
      }));
      return api.post("/admin/gallery/upload", { photos });
    },
    onSuccess: () => {
      toast.success("Photograph(s) uploaded");
      setUploadOpen(false);
      setUploadFiles([]);
      setUploadTitle("");
      setUploadDesc("");
      setUploadDate("");
      setUploadOrder("0");
      void qc.invalidateQueries({ queryKey: ["admin-gallery"] });
      void qc.invalidateQueries({ queryKey: ["public-gallery"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Upload failed"),
  });

  const patchMutation = useMutation({
    mutationFn: ({ id, body }: { id: string; body: Record<string, unknown> }) =>
      api.patch(`/admin/gallery/${id}`, body),
    onSuccess: () => {
      toast.success("Gallery item updated");
      setEditing(null);
      setEditReplacementUrl(null);
      void qc.invalidateQueries({ queryKey: ["admin-gallery"] });
      void qc.invalidateQueries({ queryKey: ["public-gallery"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Update failed"),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.del(`/admin/gallery/${id}`),
    onSuccess: () => {
      toast.success("Photograph deleted");
      setDeleteTarget(null);
      void qc.invalidateQueries({ queryKey: ["admin-gallery"] });
      void qc.invalidateQueries({ queryKey: ["public-gallery"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Delete failed"),
  });

  async function handleSelectUploadFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    const list = Array.from(files).slice(0, 20);
    const loaded: { name: string; dataUrl: string; title: string }[] = [];
    for (const file of list) {
      if (!["image/jpeg", "image/jpg", "image/png", "image/webp"].includes(file.type)) {
        toast.error(`${file.name}: Only JPEG, PNG, and WebP images are supported.`);
        continue;
      }
      if (file.size > 8 * 1024 * 1024) {
        toast.error(`${file.name}: Exceeds 8 MB limit.`);
        continue;
      }
      const dataUrl = await readFileAsDataUrl(file);
      const cleanTitle = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim() || "Unity Event Photo";
      loaded.push({ name: file.name, dataUrl, title: cleanTitle });
    }
    setUploadFiles(loaded);
    if (loaded.length === 1 && !uploadTitle && loaded[0]) {
      setUploadTitle(loaded[0].title);
    }
  }

  function openEdit(item: GalleryItem) {
    setEditing(item);
    setEditTitle(item.title);
    setEditDesc(item.description ?? "");
    setEditCategory(item.category);
    setEditDate(item.event_date ?? "");
    setEditOrder(String(item.display_order ?? 0));
    setEditFeatured(item.is_featured);
    setEditPublished(item.is_published);
    setEditReplacementUrl(null);
  }

  return (
    <>
      <PageHeader
        title="Website Photo Gallery"
        description="Manage public photographs shown on the About Us page ('Our Journey in Pictures')."
        actions={
          <Button onClick={() => setUploadOpen(true)}>
            <ImagePlus className="mr-1.5 size-4" /> Upload Photos
          </Button>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Total Photographs
            </CardTitle>
          </CardHeader>
          <CardContent className="flex items-center justify-between">
            <span className="text-2xl font-bold tabular-nums">{summary.total}</span>
            <Images className="size-5 text-muted-foreground" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Published Photographs
            </CardTitle>
          </CardHeader>
          <CardContent className="flex items-center justify-between">
            <span className="text-2xl font-bold tabular-nums text-emerald-600">{summary.published}</span>
            <CheckCircle2 className="size-5 text-emerald-600" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Unpublished Photographs
            </CardTitle>
          </CardHeader>
          <CardContent className="flex items-center justify-between">
            <span className="text-2xl font-bold tabular-nums text-amber-600">{summary.unpublished}</span>
            <EyeOff className="size-5 text-amber-600" />
          </CardContent>
        </Card>
      </div>

      <Card className="mb-6">
        <CardContent className="grid gap-3 p-4 md:grid-cols-3">
          <Input
            placeholder="Search by title or description..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger>
              <SelectValue placeholder="All categories" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All categories</SelectItem>
              {categories.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger>
              <SelectValue placeholder="All statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="published">Published only</SelectItem>
              <SelectItem value="unpublished">Unpublished only</SelectItem>
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {query.isLoading ? (
        <div className="py-12 text-center text-sm text-muted-foreground">Loading gallery…</div>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            <Images className="mx-auto mb-2 size-8 opacity-60" />
            <p className="font-medium">No gallery photographs found</p>
            <p className="mt-1 text-xs">Click “Upload Photos” to add society milestone photographs.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {items.map((item) => (
            <Card key={item.id} className="flex flex-col overflow-hidden">
              <button
                type="button"
                onClick={() => setPreviewItem(item)}
                className="group relative aspect-[4/3] w-full overflow-hidden bg-muted text-left"
              >
                <AuthGalleryImage
                  apiPath={item.thumb_url}
                  alt={item.title}
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
                <div className="absolute left-2 top-2 flex flex-wrap gap-1.5">
                  <Badge variant={item.is_published ? "default" : "secondary"}>
                    {item.is_published ? "Published" : "Unpublished"}
                  </Badge>
                  {item.is_featured && (
                    <Badge className="bg-amber-500 text-white">
                      <Star className="mr-1 size-3" /> Featured
                    </Badge>
                  )}
                </div>
              </button>
              <CardContent className="flex flex-1 flex-col justify-between gap-3 p-4">
                <div>
                  <p className="text-xs font-medium text-primary">{item.category}</p>
                  <h3 className="mt-0.5 line-clamp-1 font-semibold">{item.title}</h3>
                  {item.description && (
                    <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{item.description}</p>
                  )}
                  <p className="mt-1.5 text-[11px] text-muted-foreground">
                    Order: {item.display_order}
                    {item.event_date ? ` • ${item.event_date}` : ""}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 border-t pt-2.5">
                  <Button size="sm" variant="outline" onClick={() => setPreviewItem(item)} title="Preview">
                    <Eye className="size-3.5" />
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => openEdit(item)} title="Edit">
                    <Pencil className="size-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={patchMutation.isPending}
                    onClick={() =>
                      patchMutation.mutate({
                        id: item.id,
                        body: { is_published: !item.is_published },
                      })
                    }
                    title={item.is_published ? "Unpublish" : "Publish"}
                  >
                    {item.is_published ? <EyeOff className="size-3.5" /> : <CheckCircle2 className="size-3.5" />}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={patchMutation.isPending || item.display_order <= 0}
                    onClick={() =>
                      patchMutation.mutate({
                        id: item.id,
                        body: { display_order: Math.max(0, item.display_order - 1) },
                      })
                    }
                    title="Move earlier"
                  >
                    <ArrowUp className="size-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={patchMutation.isPending}
                    onClick={() =>
                      patchMutation.mutate({
                        id: item.id,
                        body: { display_order: item.display_order + 1 },
                      })
                    }
                    title="Move later"
                  >
                    <ArrowDown className="size-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    className="ml-auto"
                    onClick={() => setDeleteTarget(item)}
                    title="Delete"
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Upload Dialog */}
      <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Upload Gallery Photographs</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="grid gap-1.5">
              <Label>Select Image(s) (JPEG, PNG, WebP — max 8 MB each)</Label>
              <Input
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => void handleSelectUploadFiles(e.target.files)}
              />
              {uploadFiles.length > 0 && (
                <p className="text-xs text-emerald-700">{uploadFiles.length} image(s) ready to upload</p>
              )}
            </div>
            <div className="grid gap-1.5">
              <Label>Title {uploadFiles.length > 1 ? "(Optional prefix for batch)" : "*"}</Label>
              <Input
                value={uploadTitle}
                onChange={(e) => setUploadTitle(e.target.value)}
                placeholder="e.g. Grand Opening Ceremony in Adilabad"
              />
            </div>
            <div className="grid gap-1.5">
              <Label>Description (Optional)</Label>
              <Textarea
                rows={2}
                value={uploadDesc}
                onChange={(e) => setUploadDesc(e.target.value)}
                placeholder="Brief caption shown on the public gallery"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label>Category</Label>
                <Select value={uploadCategory} onValueChange={setUploadCategory}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5">
                <Label>Event Date (Optional)</Label>
                <Input type="date" value={uploadDate} onChange={(e) => setUploadDate(e.target.value)} />
              </div>
            </div>
            <div className="grid grid-cols-3 items-end gap-3">
              <div className="grid gap-1.5">
                <Label>Display Order</Label>
                <Input
                  type="number"
                  min={0}
                  value={uploadOrder}
                  onChange={(e) => setUploadOrder(e.target.value)}
                />
              </div>
              <label className="flex h-9 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={uploadFeatured}
                  onChange={(e) => setUploadFeatured(e.target.checked)}
                />
                Featured
              </label>
              <label className="flex h-9 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={uploadPublished}
                  onChange={(e) => setUploadPublished(e.target.checked)}
                />
                Published
              </label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setUploadOpen(false)}>
              Cancel
            </Button>
            <Button disabled={uploadMutation.isPending || uploadFiles.length === 0} onClick={() => uploadMutation.mutate()}>
              {uploadMutation.isPending ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : <Upload className="mr-1.5 size-4" />}
              Upload
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Dialog */}
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit Photograph</DialogTitle>
          </DialogHeader>
          {editing && (
            <div className="grid gap-4 py-2">
              <div className="grid gap-1.5">
                <Label>Title</Label>
                <Input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
              </div>
              <div className="grid gap-1.5">
                <Label>Description</Label>
                <Textarea rows={2} value={editDesc} onChange={(e) => setEditDesc(e.target.value)} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-1.5">
                  <Label>Category</Label>
                  <Select value={editCategory} onValueChange={setEditCategory}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {categories.map((c) => (
                        <SelectItem key={c} value={c}>
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-1.5">
                  <Label>Event Date</Label>
                  <Input type="date" value={editDate} onChange={(e) => setEditDate(e.target.value)} />
                </div>
              </div>
              <div className="grid grid-cols-3 items-end gap-3">
                <div className="grid gap-1.5">
                  <Label>Display Order</Label>
                  <Input type="number" min={0} value={editOrder} onChange={(e) => setEditOrder(e.target.value)} />
                </div>
                <label className="flex h-9 items-center gap-2 text-sm">
                  <input type="checkbox" checked={editFeatured} onChange={(e) => setEditFeatured(e.target.checked)} />
                  Featured
                </label>
                <label className="flex h-9 items-center gap-2 text-sm">
                  <input type="checkbox" checked={editPublished} onChange={(e) => setEditPublished(e.target.checked)} />
                  Published
                </label>
              </div>
              <div className="grid gap-1.5">
                <Label>Replace Photograph (Optional)</Label>
                <Input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    setEditReplacementUrl(await readFileAsDataUrl(file));
                  }}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button
              disabled={patchMutation.isPending || !editTitle.trim()}
              onClick={() =>
                editing &&
                patchMutation.mutate({
                  id: editing.id,
                  body: {
                    title: editTitle.trim(),
                    description: editDesc.trim() || null,
                    category: editCategory,
                    event_date: editDate || null,
                    display_order: Number(editOrder) || 0,
                    is_featured: editFeatured,
                    is_published: editPublished,
                    ...(editReplacementUrl ? { data_url: editReplacementUrl } : {}),
                  },
                })
              }
            >
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Preview Dialog */}
      <Dialog open={!!previewItem} onOpenChange={(o) => !o && setPreviewItem(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{previewItem?.title}</DialogTitle>
          </DialogHeader>
          {previewItem && (
            <div className="flex flex-col gap-3">
              <div className="overflow-hidden rounded-lg border bg-muted">
                <AuthGalleryImage
                  apiPath={previewItem.image_url}
                  alt={previewItem.title}
                  className="max-h-[65vh] w-full object-contain"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <Badge variant="outline">{previewItem.category}</Badge>
                {previewItem.event_date && <span>Date: {previewItem.event_date}</span>}
              </div>
              {previewItem.description && <p className="text-sm">{previewItem.description}</p>}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <Dialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete Photograph?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Are you sure you want to permanently delete “{deleteTarget?.title}”? This cannot be undone.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={deleteMutation.isPending}
              onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
