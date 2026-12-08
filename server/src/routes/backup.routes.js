import express from 'express';
import { z } from 'zod';
import { requireAuth, requirePermission, requireAnyPermission } from '../lib/auth.js';
import { wrap, badRequest, forbidden, notFound, parse } from '../lib/http.js';
import { clientIp } from '../lib/util.js';
import {
  createDatabaseBackup,
  listDatabaseBackups,
  getBackupPath,
  deleteDatabaseBackup,
  restoreDatabaseBackup,
  logBackupAudit,
  isValidBackupFilename,
  getBackupStatus,
  setAutoBackupConfig,
  verifyBackupIntegrity,
  getPitrStatus,
  testIsolatedStagingRestore,
} from '../services/backup.service.js';
import { query } from '../db.js';

const router = express.Router();

router.use(requireAuth);

/*
|--------------------------------------------------------------------------
| GET /list & POST /list
|--------------------------------------------------------------------------
*/
router.get(
  '/list',
  requirePermission('backup', 'view'),
  wrap(async (_req, res) => {
    const items = listDatabaseBackups();
    const status = getBackupStatus();
    res.json({ ok: true, items, status });
  }),
);

router.post(
  '/list',
  requirePermission('backup', 'view'),
  wrap(async (_req, res) => {
    const items = listDatabaseBackups();
    const status = getBackupStatus();
    res.json({ ok: true, items, status });
  }),
);

// Compatibility alias for GET /
router.get(
  '/',
  requirePermission('backup', 'view'),
  wrap(async (_req, res) => {
    const items = listDatabaseBackups();
    const status = getBackupStatus();
    res.json({ ok: true, items, status });
  }),
);

/*
|--------------------------------------------------------------------------
| GET /status
|--------------------------------------------------------------------------
*/
router.get(
  '/status',
  requirePermission('backup', 'view'),
  wrap(async (_req, res) => {
    const status = getBackupStatus();
    res.json({ ok: true, status });
  }),
);

router.get(
  '/dr-status',
  requirePermission('backup', 'view'),
  wrap(async (_req, res) => {
    const pitr = await getPitrStatus();
    const recentVerifications = await query(
      `SELECT id, filename, sha256_checksum, size_bytes, is_verified, reconciliation_passed, reconciliation_summary, verified_by, created_at
       FROM backup_verification_logs
       ORDER BY created_at DESC
       LIMIT 20`
    );
    res.json({
      ok: true,
      pitr,
      offsiteConfigured: Boolean(process.env.OFFSITE_BACKUP_DIR?.trim()),
      encryptionConfigured: Boolean(process.env.BACKUP_ENCRYPTION_KEY?.trim() && process.env.BACKUP_ENCRYPTION_KEY.trim().length >= 16),
      notifyConfigured: Boolean(process.env.BACKUP_NOTIFY_EMAIL?.trim()),
      recentVerifications,
    });
  }),
);

router.post(
  '/verify/:file',
  requireAnyPermission([
    ['backup', 'view'],
    ['backup', 'manage'],
  ]),
  wrap(async (req, res) => {
    const filename = req.params.file;
    if (!isValidBackupFilename(filename)) {
      throw badRequest('Invalid backup filename');
    }
    const result = await verifyBackupIntegrity(filename, req.user);
    res.json({ ok: true, result });
  }),
);

router.post(
  '/test-restore/:file',
  requireAnyPermission([
    ['backup', 'manage'],
    ['backup', 'create'],
  ]),
  wrap(async (req, res) => {
    const filename = req.params.file;
    if (!isValidBackupFilename(filename)) {
      throw badRequest('Invalid backup filename');
    }
    const result = await testIsolatedStagingRestore(filename, req.user);
    res.json({ ok: true, result });
  }),
);

/*
|--------------------------------------------------------------------------
| POST /toggle
| Turn auto backup on/off or configure interval & keep count
|--------------------------------------------------------------------------
*/
const toggleSchema = z.object({
  enabled: z.boolean().optional(),
  intervalMinutes: z.number().min(1).optional(),
  keepCount: z.number().min(1).optional(),
});

router.post(
  '/toggle',
  requireAnyPermission([
    ['backup', 'manage'],
    ['backup', 'create'],
  ]),
  wrap(async (req, res) => {
    const data = parse(toggleSchema, req.body ?? {});
    const updatedStatus = await setAutoBackupConfig(data);

    await logBackupAudit(req.user, {
      action: 'update',
      description: `Updated auto-backup settings: auto=${updatedStatus.autoBackupEnabled}, every ${updatedStatus.intervalMinutes}m, keep ${updatedStatus.keepCount}`,
      newValue: updatedStatus,
      ip: clientIp(req),
    });

    res.json({
      ok: true,
      message: 'Auto backup configuration updated',
      status: updatedStatus,
    });
  }),
);

/*
|--------------------------------------------------------------------------
| POST /create
|--------------------------------------------------------------------------
*/
router.post(
  '/create',
  requireAnyPermission([
    ['backup', 'manage'],
    ['backup', 'create'],
  ]),
  wrap(async (req, res) => {
    const backup = await createDatabaseBackup(req.user);
    const sizeMb = (backup.size / (1024 * 1024)).toFixed(2);

    await logBackupAudit(req.user, {
      action: 'create',
      recordId: backup.filename,
      description: `Created full database backup: ${backup.filename} (${sizeMb} MB)`,
      newValue: backup,
      ip: clientIp(req),
    });

    res.status(201).json({
      ok: true,
      message: 'Database backup created successfully',
      backup,
    });
  }),
);

// Compatibility alias for POST /run
router.post(
  '/run',
  requireAnyPermission([
    ['backup', 'manage'],
    ['backup', 'create'],
  ]),
  wrap(async (req, res) => {
    const backup = await createDatabaseBackup(req.user);
    const sizeMb = (backup.size / (1024 * 1024)).toFixed(2);

    await logBackupAudit(req.user, {
      action: 'create',
      recordId: backup.filename,
      description: `Created full database backup: ${backup.filename} (${sizeMb} MB)`,
      newValue: backup,
      ip: clientIp(req),
    });

    res.status(201).json({
      ok: true,
      message: 'Database backup created successfully',
      backup,
    });
  }),
);

// Compatibility alias for POST /
router.post(
  '/',
  requireAnyPermission([
    ['backup', 'manage'],
    ['backup', 'create'],
  ]),
  wrap(async (req, res) => {
    const backup = await createDatabaseBackup(req.user);
    const sizeMb = (backup.size / (1024 * 1024)).toFixed(2);

    await logBackupAudit(req.user, {
      action: 'create',
      recordId: backup.filename,
      description: `Created full database backup: ${backup.filename} (${sizeMb} MB)`,
      newValue: backup,
      ip: clientIp(req),
    });

    res.status(201).json({
      ok: true,
      message: 'Database backup created successfully',
      backup,
    });
  }),
);

/*
|--------------------------------------------------------------------------
| GET /download/:file
|--------------------------------------------------------------------------
*/
router.get(
  '/download/:file',
  requirePermission('backup', 'view'),
  wrap(async (req, res) => {
    const filename = req.params.file;
    if (!isValidBackupFilename(filename)) {
      throw badRequest('Invalid backup filename');
    }

    const filePath = getBackupPath(filename);

    await logBackupAudit(req.user, {
      action: 'export',
      recordId: filename,
      description: `Downloaded database backup: ${filename}`,
      ip: clientIp(req),
    });

    res.download(filePath, filename);
  }),
);

// Compatibility alias for GET /:filename/download
router.get(
  '/:file/download',
  requirePermission('backup', 'view'),
  wrap(async (req, res) => {
    const filename = req.params.file;
    if (!isValidBackupFilename(filename)) {
      throw badRequest('Invalid backup filename');
    }

    const filePath = getBackupPath(filename);

    await logBackupAudit(req.user, {
      action: 'export',
      recordId: filename,
      description: `Downloaded database backup: ${filename}`,
      ip: clientIp(req),
    });

    res.download(filePath, filename);
  }),
);

/*
|--------------------------------------------------------------------------
| DELETE /:file
|--------------------------------------------------------------------------
*/
router.delete(
  '/:file',
  requireAnyPermission([
    ['backup', 'manage'],
    ['backup', 'delete'],
  ]),
  wrap(async (req, res) => {
    const filename = req.params.file;
    if (!isValidBackupFilename(filename)) {
      throw badRequest('Invalid backup filename');
    }

    deleteDatabaseBackup(filename);

    await logBackupAudit(req.user, {
      action: 'delete',
      recordId: filename,
      description: `Deleted database backup: ${filename}`,
      ip: clientIp(req),
    });

    res.json({
      ok: true,
      message: 'Backup deleted successfully',
    });
  }),
);

/*
|--------------------------------------------------------------------------
| POST /restore
| Super Admin only, with typed confirmation "RESTORE"
|--------------------------------------------------------------------------
*/
router.post(
  '/restore',
  wrap(async (req, res) => {
    const roles = req.access?.roles || req.user?.roles || [];
    const isSuperAdmin = Array.isArray(roles) && roles.includes('super_admin');
    if (!isSuperAdmin) {
      throw forbidden('Super Admin privileges are strictly required to restore the database.');
    }

    const confirm = req.body?.confirm?.trim();
    if (confirm !== 'RESTORE') {
      throw badRequest('You must type "RESTORE" in capital letters to confirm database restoration.');
    }

    const filename = req.body?.filename?.trim();
    const sqlContent = typeof req.body?.sql === 'string' && req.body.sql.trim().length > 0 ? req.body.sql : undefined;

    if (!filename && !sqlContent) {
      throw badRequest('Please select a verified server backup filename or upload a .sql file to restore.');
    }

    if (filename && !sqlContent && !isValidBackupFilename(filename)) {
      throw badRequest('Invalid backup filename');
    }

    const result = await restoreDatabaseBackup({
      filename: filename || 'uploaded_backup.sql',
      sqlContent,
      user: req.user,
      ip: clientIp(req),
    });

    // Run migrations after database restoration so any newly required schema is in place
    try {
      const { migrateExpenses } = await import('../services/migrate-expenses.js');
      await migrateExpenses();
    } catch (e) {
      console.error('[restore] post-migration expenses error:', e.message);
    }
    try {
      const { migrateLoanDisbursements } = await import('../services/migrate-loan-disbursements.js');
      await migrateLoanDisbursements();
    } catch (e) {
      console.error('[restore] post-migration loan disbursements error:', e.message);
    }

    await logBackupAudit(req.user, {
      action: 'restore',
      recordId: result.restoredFrom,
      description: `Restored database from ${result.restoredFrom}. Pre-restore safety backup created: ${result.safetyBackup}`,
      newValue: result,
      ip: clientIp(req),
    });

    res.json({
      ok: true,
      message: 'Database restored successfully',
      result,
    });
  }),
);

export default router;