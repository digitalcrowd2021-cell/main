import { useState, useRef } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Database,
  Download,
  Trash2,
  RotateCcw,
  UploadCloud,
  ShieldAlert,
  CheckCircle2,
  RefreshCw,
  FileCode,
  HardDrive,
  Search,
  AlertTriangle,
  Loader2,
  Clock,
  Settings,
} from "lucide-react";
import { toast } from "sonner";
import {
  listBackups,
  createBackup,
  deleteBackup,
  restoreBackup,
  toggleAutoBackup,
  getDrStatus,
  verifyBackup,
  testStagingRestore,
  type BackupItem,
  type BackupStatus,
} from "@/lib/backup.functions";
import { API_BASE_URL, getStoredToken } from "@/lib/api";
import { useSession } from "@/hooks/use-session";
import { PageHeader, PermissionGate } from "@/components/app-shell";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { formatDateTime } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/backup")({
  head: () => ({
    meta: [
      { title: "Database Backup & Restore | Co-operative Society Management System" },
      {
        name: "description",
        content: "Create full database backups, download SQL dumps, and restore database state.",
      },
      { property: "og:title", content: "Database Backup & Restore" },
      { property: "og:description", content: "Create full copies of the MySQL database and restore state." },
    ],
  }),
  component: () => (
    <PermissionGate module="backup" action="view">
      <BackupPage />
    </PermissionGate>
  ),
});

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function BackupPage() {
  const { session, can } = useSession();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isSuperAdmin =
    Array.isArray(session?.roles) &&
    (session.roles.includes("super_admin") || session.roles.includes("society_admin"));
  const canManage = can("backup", "manage") || isSuperAdmin;

  const [search, setSearch] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);

  // Restore Dialog States
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [restoreSourceType, setRestoreSourceType] = useState<"existing" | "upload">("existing");
  const [selectedBackupFilename, setSelectedBackupFilename] = useState<string>("");
  const [uploadedSqlContent, setUploadedSqlContent] = useState<string>("");
  const [uploadedFileName, setUploadedFileName] = useState<string>("");
  const [confirmText, setConfirmText] = useState("");

  const fetchBackups = useServerFn(listBackups);
  const submitCreate = useServerFn(createBackup);
  const submitDelete = useServerFn(deleteBackup);
  const submitRestore = useServerFn(restoreBackup);
  const submitToggleAuto = useServerFn(toggleAutoBackup);
  const fetchDrStatus = useServerFn(getDrStatus);
  const submitVerify = useServerFn(verifyBackup);
  const submitTestRestore = useServerFn(testStagingRestore);

  const drQuery = useQuery({
    queryKey: ["backup-dr-status"],
    queryFn: () => fetchDrStatus(),
  });

  const verifyMutation = useMutation({
    mutationFn: (filename: string) => submitVerify({ data: { filename } }),
    onSuccess: (res) => {
      const r = res.result;
      if (r?.ok) {
        toast.success(`SHA-256 verified for ${r.filename}`);
      } else {
        toast.error(`Integrity check failed for ${r?.filename}`);
      }
      queryClient.invalidateQueries({ queryKey: ["backup-dr-status"] });
    },
    onError: (err: any) => toast.error(err.message || "Integrity verification failed"),
  });

  const testRestoreMutation = useMutation({
    mutationFn: (filename: string) => submitTestRestore({ data: { filename } }),
    onSuccess: (res) => {
      const r = res.result;
      if (r?.ok) {
        toast.success(
          `Staging restore passed (${r.durationMs}ms): Debit ${r.reconciliation?.totalDebit} = Credit ${r.reconciliation?.totalCredit}`,
        );
      } else {
        toast.error(`Staging restore reconciliation failed for ${r?.filename}`);
      }
      queryClient.invalidateQueries({ queryKey: ["backup-dr-status"] });
    },
    onError: (err: any) => toast.error(err.message || "Staging restore failed"),
  });

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["backups"],
    queryFn: () => fetchBackups(),
    refetchInterval: 30000, // Poll every 30s to keep next backup time fresh
  });

  const backups = data?.items ?? [];
  const status = data?.status;

  // Toggle Auto Backup Mutation
  const autoBackupMutation = useMutation({
    mutationFn: (enabled: boolean) => submitToggleAuto({ data: { enabled } }),
    onSuccess: (res) => {
      toast.success(res.message);
      queryClient.invalidateQueries({ queryKey: ["backups"] });
    },
    onError: (err: any) => {
      toast.error(err.message || "Failed to update auto backup setting");
    },
  });

  // Create Backup Mutation
  const createMutation = useMutation({
    mutationFn: () => submitCreate(),
    onSuccess: (res) => {
      toast.success(res.message || "Backup created successfully!");
      queryClient.invalidateQueries({ queryKey: ["backups"] });
    },
    onError: (err: any) => {
      toast.error(err.message || "Failed to create backup");
    },
  });

  // Delete Backup Mutation
  const deleteMutation = useMutation({
    mutationFn: (filename: string) => submitDelete({ data: { filename } }),
    onSuccess: () => {
      toast.success("Backup deleted successfully");
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ["backups"] });
    },
    onError: (err: any) => {
      toast.error(err.message || "Failed to delete backup");
    },
  });

  // Restore Mutation
  const restoreMutation = useMutation({
    mutationFn: async () => {
      if (confirmText.trim() !== "RESTORE") {
        throw new Error('Please type "RESTORE" to confirm.');
      }
      if (restoreSourceType === "existing") {
        if (!selectedBackupFilename) {
          throw new Error("Please select a backup file to restore.");
        }
      } else {
        if (!uploadedSqlContent) {
          throw new Error("Please upload a .sql file.");
        }
      }

      const payload =
        restoreSourceType === "existing"
          ? { filename: selectedBackupFilename, confirm: "RESTORE" }
          : { sql: uploadedSqlContent, filename: uploadedFileName, confirm: "RESTORE" };

      // A lost response does not tell us whether the restore already ran.
      return submitRestore({ data: payload });
    },
    onSuccess: (res) => {
      toast.success(res.message || "Database restored successfully!");
      setRestoreOpen(false);
      setConfirmText("");
      setUploadedSqlContent("");
      setUploadedFileName("");
      queryClient.invalidateQueries();
    },
    onError: (err: any) => {
      toast.error(err.message || "Restoration failed");
    },
  });

  // Download directly via browser with stored token
  async function handleDownload(filename: string) {
    try {
      const token = getStoredToken();
      const res = await fetch(`${API_BASE_URL}/backup/download/${encodeURIComponent(filename)}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to download backup");
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      toast.success(`Downloaded ${filename}`);
    } catch (err: any) {
      toast.error(err.message || "Download failed");
    }
  }

  // Handle uploaded file selection
  function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.endsWith(".sql")) {
      toast.error("Please select a valid .sql backup file");
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      setUploadedSqlContent(text);
      setUploadedFileName(file.name);
      toast.success(`Loaded ${file.name} (${formatFileSize(file.size)})`);
    };
    reader.onerror = () => {
      toast.error("Failed to read the selected file");
    };
    reader.readAsText(file);
  }

  const filtered = backups.filter((b) =>
    search ? b.filename.toLowerCase().includes(search.toLowerCase()) || b.createdByName.toLowerCase().includes(search.toLowerCase()) : true,
  );

  const totalBytes = backups.reduce((acc, b) => acc + (b.size || 0), 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Database Backup & Restore"
        description="Create complete copies of the MySQL database, download SQL files for offsite safety, and restore database snapshots."
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              disabled={isFetching}
            >
              <RefreshCw className={`mr-1.5 size-4 ${isFetching ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            {canManage && (
              <Button
                onClick={() => createMutation.mutate()}
                disabled={createMutation.isPending}
                className="bg-primary text-primary-foreground shadow"
              >
                {createMutation.isPending ? (
                  <>
                    <Loader2 className="mr-2 size-4 animate-spin" />
                    Creating Backup...
                  </>
                ) : (
                  <>
                    <Database className="mr-2 size-4" />
                    Create Backup Now
                  </>
                )}
              </Button>
            )}
          </div>
        }
      />

      {/* Auto Backup Status Card */}
      <Card className="border-primary/20 bg-primary/5">
        <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3.5">
            <div className="rounded-lg bg-primary/10 p-2 text-primary">
              <Clock className="size-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-semibold text-foreground">Automatic Scheduled Backups</h3>
                <Badge variant={status?.autoBackupEnabled ? "default" : "secondary"} className="text-xs">
                  {status?.autoBackupEnabled
                    ? `ACTIVE (${
                        (status?.intervalMinutes ?? 1440) % 1440 === 0
                          ? `Every ${(status?.intervalMinutes ?? 1440) / 60} hrs`
                          : (status?.intervalMinutes ?? 1440) % 60 === 0
                            ? `Every ${(status?.intervalMinutes ?? 1440) / 60} hrs`
                            : `Every ${status?.intervalMinutes ?? 1440} mins`
                      })`
                    : "DISABLED"}
                </Badge>
                {status?.isBackupRunning && (
                  <Badge variant="outline" className="border-amber-500 text-amber-600 animate-pulse text-xs">
                    <Loader2 className="mr-1 size-3 animate-spin" /> In Progress
                  </Badge>
                )}
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                Automatically creates a full database backup{" "}
                {(status?.intervalMinutes ?? 1440) >= 60
                  ? `every ${(status?.intervalMinutes ?? 1440) / 60} hours`
                  : `every ${status?.intervalMinutes ?? 1440} minutes`}{" "}
                and retains only the latest {status?.keepCount ?? 30} backups (older backups are pruned automatically).
              </p>
              {status?.autoBackupEnabled && status?.nextBackupAt && (
                <div className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">Next scheduled backup:</span>
                  <span>{formatDateTime(status.nextBackupAt)}</span>
                </div>
              )}
            </div>
          </div>
          {canManage && (
            <div className="flex items-center gap-3 self-end sm:self-center">
              <Label htmlFor="auto-backup-switch" className="text-sm font-medium cursor-pointer">
                Auto Backup
              </Label>
              <Switch
                id="auto-backup-switch"
                checked={Boolean(status?.autoBackupEnabled)}
                disabled={autoBackupMutation.isPending}
                onCheckedChange={(checked) => autoBackupMutation.mutate(checked)}
              />
            </div>
          )}
        </CardContent>
      </Card>

      {/* Summary Cards */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Saved Backups</CardTitle>
            <Database className="size-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{backups.length} <span className="text-xs font-normal text-muted-foreground">(Max {status?.keepCount ?? 30})</span></div>
            <p className="text-xs text-muted-foreground">Stored on server PC (`server/backups/`)</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Storage Used</CardTitle>
            <HardDrive className="size-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatFileSize(totalBytes)}</div>
            <p className="text-xs text-muted-foreground">Cumulative size of all database dumps</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Database Restoration</CardTitle>
            <RotateCcw className="size-4 text-warning" />
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div>
                <span className="text-sm font-semibold">
                  {isSuperAdmin ? "Authorized" : "Restricted"}
                </span>
                <p className="text-xs text-muted-foreground">
                  {isSuperAdmin ? "Super Admin permissions enabled" : "Super Admin only"}
                </p>
              </div>
              {isSuperAdmin && (
                <Button
                  size="sm"
                  variant="outline"
                  className="border-warning/50 text-warning hover:bg-warning/10"
                  onClick={() => {
                    setRestoreSourceType("existing");
                    if (backups.length > 0 && backups[0]) setSelectedBackupFilename(backups[0].filename);
                    setRestoreOpen(true);
                  }}
                >
                  <RotateCcw className="mr-1.5 size-3.5" />
                  Restore
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Backups List Table */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>Backup Archives</CardTitle>
              <CardDescription>
                Full SQL dumps created without mysqldump dependencies. All tables, structures, and data included.
              </CardDescription>
            </div>
            <div className="relative w-64">
              <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
              <Input
                placeholder="Search backup filename or staff..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8 text-sm"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center py-12 text-muted-foreground">
              <Loader2 className="mr-2 size-5 animate-spin" />
              Loading database backups...
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center text-muted-foreground">
              <Database className="mb-3 size-10 stroke-1 opacity-50" />
              <p className="text-base font-medium">No database backups found</p>
              <p className="max-w-md text-xs mt-1">
                {search ? "No backups match your search filter." : "Click 'Create Backup Now' to take a complete snapshot of all society data."}
              </p>
              {!search && canManage && (
                <Button
                  size="sm"
                  onClick={() => createMutation.mutate()}
                  disabled={createMutation.isPending}
                  className="mt-4"
                >
                  <Database className="mr-2 size-4" /> Create First Backup
                </Button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              {drQuery.data && (
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted/20 px-3 py-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className={drQuery.data.pitr.pitrReady ? "border-success/40 text-success" : "border-warning/40 text-warning"}>
                      MySQL PITR (log_bin): {drQuery.data.pitr.pitrReady ? "ON" : "OFF"}
                    </Badge>
                    <Badge variant="outline">
                      Offsite Copy: {drQuery.data.offsiteConfigured ? (drQuery.data.encryptionConfigured ? "AES-256-GCM" : "Plain") : "Not Configured"}
                    </Badge>
                  </div>
                  <span className="text-muted-foreground">{drQuery.data.pitr.recommendation}</span>
                </div>
              )}
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b bg-muted/40 text-xs font-semibold uppercase text-muted-foreground">
                    <th className="p-3">File Name</th>
                    <th className="p-3">Date & Time</th>
                    <th className="p-3">File Size</th>
                    <th className="p-3">Created By</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filtered.map((item) => (
                    <tr key={item.filename} className="hover:bg-muted/30 transition-colors">
                      <td className="p-3 font-medium">
                        <div className="flex items-center gap-2">
                          <FileCode className="size-4 text-primary shrink-0" />
                          <span className="font-mono text-xs">{item.filename}</span>
                          {item.filename.startsWith("pre_restore_safety") && (
                            <Badge variant="outline" className="border-warning/40 bg-warning/10 text-warning text-[10px]">
                              Safety Snapshot
                            </Badge>
                          )}
                        </div>
                      </td>
                      <td className="p-3 whitespace-nowrap text-muted-foreground text-xs">
                        {formatDateTime(item.createdAt)}
                      </td>
                      <td className="p-3 whitespace-nowrap font-mono text-xs">
                        {formatFileSize(item.size)}
                      </td>
                      <td className="p-3 whitespace-nowrap text-xs">
                        {item.createdByName || "System"}
                      </td>
                      <td className="p-3 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 px-2.5 text-xs"
                            onClick={() => handleDownload(item.filename)}
                            title="Download SQL file to PC"
                          >
                            <Download className="mr-1 size-3.5 text-primary" />
                            Download
                          </Button>

                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 px-2.5 text-xs"
                            disabled={verifyMutation.isPending}
                            onClick={() => verifyMutation.mutate(item.filename)}
                            title="Verify SHA-256 checksum and SQL archive integrity"
                          >
                            <CheckCircle2 className="mr-1 size-3.5 text-success" />
                            Verify
                          </Button>

                          {canManage && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 px-2.5 text-xs"
                              disabled={testRestoreMutation.isPending}
                              onClick={() => testRestoreMutation.mutate(item.filename)}
                              title="Restore into isolated staging DB and reconcile double-entry ledger"
                            >
                              <RefreshCw className="mr-1 size-3.5 text-primary" />
                              Test Restore
                            </Button>
                          )}

                          {isSuperAdmin && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 px-2.5 text-xs text-warning border-warning/30 hover:bg-warning/10"
                              onClick={() => {
                                setRestoreSourceType("existing");
                                setSelectedBackupFilename(item.filename);
                                setRestoreOpen(true);
                              }}
                              title="Restore database from this backup"
                            >
                              <RotateCcw className="mr-1 size-3.5" />
                              Restore
                            </Button>
                          )}

                          {canManage && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-8 px-2 text-destructive hover:bg-destructive/10 hover:text-destructive"
                              onClick={() => setDeleteTarget(item.filename)}
                              title="Delete this backup"
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Database Backup?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete <strong className="font-mono">{deleteTarget}</strong>? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (deleteTarget) deleteMutation.mutate(deleteTarget);
              }}
              disabled={deleteMutation.isPending}
            >
              {deleteMutation.isPending ? "Deleting..." : "Delete Backup"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Restore Confirmation & Execution Modal */}
      <Dialog open={restoreOpen} onOpenChange={setRestoreOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="size-5" />
              Restore Database (Super Admin Only)
            </DialogTitle>
            <DialogDescription>
              Restore replaces current data with a matching, verified server backup. Users must sign in again and register for push notifications.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 pt-2">
            <div className="rounded-md border border-warning/40 bg-warning/10 p-3 text-xs text-warning-foreground space-y-1">
              <div className="flex items-center gap-1.5 font-semibold text-warning">
                <ShieldAlert className="size-4" />
                Automatic Safety Backup Included
              </div>
              <p className="text-[11px] text-muted-foreground">
                After staging checks pass, the system saves a safety backup of the current database before replacing any rows.
              </p>
            </div>

            <div className="space-y-2">
              <Label className="text-xs font-semibold">Select Restore Source</Label>
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={restoreSourceType === "existing" ? "default" : "outline"}
                  onClick={() => setRestoreSourceType("existing")}
                  className="flex-1 text-xs"
                >
                  <Database className="mr-1.5 size-3.5" /> From Existing Backup
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={restoreSourceType === "upload" ? "default" : "outline"}
                  onClick={() => setRestoreSourceType("upload")}
                  className="flex-1 text-xs"
                >
                  <UploadCloud className="mr-1.5 size-3.5" /> Upload .sql File
                </Button>
              </div>
            </div>

            {restoreSourceType === "existing" ? (
              <div className="space-y-1.5">
                <Label htmlFor="backup-file" className="text-xs font-medium">Select Backup File</Label>
                <select
                  id="backup-file"
                  value={selectedBackupFilename}
                  onChange={(e) => setSelectedBackupFilename(e.target.value)}
                  className="w-full rounded-md border bg-background px-3 py-2 text-xs font-mono"
                >
                  {backups.map((b) => (
                    <option key={b.filename} value={b.filename}>
                      {b.filename} ({formatFileSize(b.size)} • {formatDateTime(b.createdAt)})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Upload .sql Backup File</Label>
                <input
                  type="file"
                  accept=".sql"
                  ref={fileInputRef}
                  onChange={handleFileSelected}
                  className="hidden"
                />
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="flex cursor-pointer flex-col items-center justify-center rounded-md border border-dashed p-4 text-center hover:bg-muted/30 transition-colors"
                >
                  <UploadCloud className="mb-2 size-6 text-muted-foreground" />
                  <p className="text-xs font-medium">
                    {uploadedFileName ? uploadedFileName : "Click to select a .sql file from your PC"}
                  </p>
                  <p className="text-[10px] text-muted-foreground mt-0.5">
                    {uploadedSqlContent ? `${(uploadedSqlContent.length / 1024).toFixed(1)} KB loaded` : "Must match a verified backup on this server, including its filename"}
                  </p>
                </div>
              </div>
            )}

            <div className="space-y-1.5 pt-2 border-t">
              <Label htmlFor="confirm-restore" className="text-xs font-semibold text-destructive">
                Type <span className="font-mono font-bold">RESTORE</span> in all caps to confirm:
              </Label>
              <Input
                id="confirm-restore"
                placeholder="Type RESTORE to confirm"
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                className="font-mono text-sm uppercase"
              />
            </div>
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setRestoreOpen(false);
                setConfirmText("");
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={confirmText.trim() !== "RESTORE" || restoreMutation.isPending}
              onClick={() => restoreMutation.mutate()}
            >
              {restoreMutation.isPending ? (
                <>
                  <Loader2 className="mr-2 size-4 animate-spin" />
                  Restoring Database...
                </>
              ) : (
                <>
                  <RotateCcw className="mr-2 size-4" />
                  Execute Restore
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}