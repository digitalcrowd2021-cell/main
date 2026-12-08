import { createServerFn } from "@tanstack/react-start";
import { requireApiAuth } from "./api-middleware";
import { z } from "zod";

export type BackupItem = {
  filename: string;
  size: number;
  createdAt: string;
  createdByName: string;
  sha256?: string | null;
  offsiteCopied?: boolean;
  offsiteEncrypted?: boolean;
};

export type BackupStatus = {
  autoBackupEnabled: boolean;
  intervalMinutes: number;
  keepCount: number;
  isBackupRunning: boolean;
  nextBackupAt: string | null;
};

export type BackupListResponse = {
  ok: boolean;
  items: BackupItem[];
  status?: BackupStatus;
};

/** List all existing database backups and status */
export const listBackups = createServerFn({ method: "GET" })
  .middleware([requireApiAuth])
  .handler(async ({ context }) => {
    return context.api.get<BackupListResponse>("/backup/list");
  });

/** Toggle or configure automatic backup settings */
export const toggleAutoBackup = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) =>
    z
      .object({
        enabled: z.boolean().optional(),
        intervalMinutes: z.number().min(1).optional(),
        keepCount: z.number().min(1).optional(),
      })
      .parse(input ?? {}),
  )
  .handler(async ({ data, context }) => {
    return context.api.post<{ ok: boolean; message: string; status: BackupStatus }>("/backup/toggle", data);
  });

/** Create a new full database backup */
export const createBackup = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .handler(async ({ context }) => {
    return context.api.post<{ ok: boolean; message: string; backup: BackupItem }>("/backup/create");
  });

/** Delete a saved database backup */
export const deleteBackup = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) =>
    z.object({ filename: z.string().min(1) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    return context.api.del<{ ok: boolean; message: string }>(`/backup/${encodeURIComponent(data.filename)}`);
  });

/** Restore database from a backup file or SQL content (Super Admin only, confirm="RESTORE") */
export const restoreBackup = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) =>
    z
      .object({
        filename: z.string().optional(),
        sql: z.string().optional(),
        confirm: z.string(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    return context.api.post<{
      ok: boolean;
      message: string;
      result: { success: boolean; safetyBackup: string; restoredFrom: string };
    }>("/backup/restore", data);
  });

export const getDrStatus = createServerFn({ method: "GET" })
  .middleware([requireApiAuth])
  .handler(async ({ context }) => {
    return context.api.get<{
      ok: boolean;
      pitr: {
        binlogEnabled: boolean;
        binlogFormat: string;
        currentFile: string | null;
        position: number | null;
        pitrReady: boolean;
        recommendation: string;
      };
      offsiteConfigured: boolean;
      encryptionConfigured: boolean;
      notifyConfigured: boolean;
      recentVerifications: any[];
    }>("/backup/dr-status");
  });

export const verifyBackup = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) => z.object({ filename: z.string().min(1) }).parse(input))
  .handler(async ({ data, context }) => {
    return context.api.post<{ ok: boolean; result: any }>(`/backup/verify/${encodeURIComponent(data.filename)}`, {});
  });

export const testStagingRestore = createServerFn({ method: "POST" })
  .middleware([requireApiAuth])
  .validator((input: unknown) => z.object({ filename: z.string().min(1) }).parse(input))
  .handler(async ({ data, context }) => {
    return context.api.post<{ ok: boolean; result: any }>(`/backup/test-restore/${encodeURIComponent(data.filename)}`, {});
  });
