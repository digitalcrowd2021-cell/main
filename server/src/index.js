import express from 'express';
import cors from 'cors';
import compression from 'compression';
import helmet from 'helmet';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';

const __indexDir = path.dirname(fileURLToPath(import.meta.url));
const MAINTENANCE_FLAG_PATH = process.env.MAINTENANCE_FLAG_PATH
  ? path.resolve(process.env.MAINTENANCE_FLAG_PATH)
  : path.resolve(__indexDir, '../../logs/deployments/maintenance.flag');

function isMaintenanceActive() {
  try {
    return fs.existsSync(MAINTENANCE_FLAG_PATH);
  } catch {
    return false;
  }
}
import { prepareDatabase } from './services/startup.js';
import { assertDatabaseReachable, pool } from './db.js';
import { errorHandler, wrap } from './lib/http.js';
import { requireAuth } from './lib/auth.js';

import authRoutes from './routes/auth.routes.js';
import memberAuthRoutes from './routes/member-auth.routes.js';
import memberPortalRoutes from './routes/member-portal.routes.js';
import societyRoutes from './routes/society.routes.js';
import rbacRoutes from './routes/rbac.routes.js';
import membersRoutes from './routes/members.routes.js';
import sharesRoutes from './routes/shares.routes.js';
import savingsRoutes from './routes/savings.routes.js';
import depositsRoutes from './routes/deposits.routes.js';
import loansRoutes from './routes/loans.routes.js';
import collectionsRoutes from './routes/collections.routes.js';
import accountingRoutes from './routes/accounting.routes.js';
import reportsRoutes from './routes/reports.routes.js';
import auditRoutes from './routes/audit.routes.js';
import dashboardRoutes from './routes/dashboard.routes.js';
import ledgerRoutes from './routes/ledger.routes.js';
import backupRoutes from "./routes/backup.routes.js";
import expensesRoutes from './routes/expenses.routes.js';
import walletRoutes from './routes/wallet.routes.js';
import dateEditRoutes from './routes/date-edit.routes.js';
import correctionCentreRoutes from './routes/correction-centre.routes.js';
import { publicAppVersionRouter, adminAppVersionRouter } from './routes/app-version.routes.js';
import adminNotificationsRoutes from './routes/admin-notifications.routes.js';
import staffEmiNotificationsRoutes from './routes/staff-emi-notifications.routes.js';
import emiRoundingRoutes from './routes/emi-rounding.routes.js';
import { startEmiReminderScheduler } from './services/emi-reminder-scheduler.js';
import membershipFeesRoutes, { membershipsFeeAliasRouter } from './routes/membership-fees.routes.js';
import memberTransferRoutes from './routes/member-transfer.routes.js';
import adminTransfersRoutes from './routes/admin-transfers.routes.js';
import notificationsRoutes from './routes/notifications.routes.js';
import complianceRoutes, { memberConsentRouter } from './routes/compliance.routes.js';
import caAuditRoutes from './routes/ca-audit.routes.js';
import savingsReportsRoutes from './routes/savings-reports.routes.js';
import ucsRoutes from './routes/ucs.routes.js';
import verifyRoutes from './routes/verify.routes.js';
import publicRoutes from './routes/public.routes.js';
import galleryAdminRoutes from './routes/gallery-admin.routes.js';
import advertisementsRoutes from './routes/advertisements.routes.js';
// import maintenanceRoutes from './routes/maintenance.routes.js';
// import { migrateMaintenance } from './services/migrate-maintenance.js';
import { startNotificationWorker } from './services/notifications.js';
import { initializeBackupScheduler } from './services/backup.service.js';
import { startSavingsMonthlyReportScheduler } from './services/savings-ledger-reports.js';
import { startAdvertisementScheduler } from './services/advertisements.service.js';

const app = express();

app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'none'"],
        frameAncestors: ["'none'"],
      },
    },
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  }),
);
app.use(compression());
app.use(cors({ origin: config.corsOrigins, credentials: true, maxAge: 86400 }));
app.use('/api/backup/restore', express.json({ limit: '50mb' }));
app.use('/api/backups/restore', express.json({ limit: '50mb' }));
app.use('/api/backup/restore', express.text({ limit: '50mb', type: ['text/plain', 'application/sql', 'text/x-sql'] }));
app.use('/api/backups/restore', express.text({ limit: '50mb', type: ['text/plain', 'application/sql', 'text/x-sql'] }));
app.use(['/api/members/create', '/api/members/photo/upload', '/api/members/signature/upload'], express.json({ limit: '6mb' }));
app.use('/api/admin/advertisements', express.json({ limit: '4mb' }));
app.use(['/api/wallet/transfers', '/api/accounting/wallet/transfers'], express.json({ limit: '4mb' }));
app.use(express.json({ limit: '2mb' }));
app.use(express.text({ limit: '2mb', type: ['text/plain', 'application/sql', 'text/x-sql'] }));
app.use('/api', (req, res, next) => {
  if (req.path !== '/health') {
    res.setHeader('Cache-Control', 'private, no-store');
  }
  next();
});

app.get(
  '/api/health',
  wrap(async (_req, res) => {
    await assertDatabaseReachable();
    res.json({ ok: true, maintenance: isMaintenanceActive(), time: new Date().toISOString() });
  }),
);

// Real maintenance-mode gate: blocks all write requests (HTTP 503) while logs/deployments/maintenance.flag exists.
app.use('/api', (req, res, next) => {
  if (isMaintenanceActive() && req.path !== '/health' && !['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return res.status(503).json({
      error: 'System is temporarily in maintenance mode for a scheduled update. Please try again shortly.',
      maintenance: true,
    });
  }
  next();
});

app.use('/api/auth', authRoutes);

// Member portal (mobile + password, no OTP) — its own JWT audience.
app.use('/api/member-auth', memberAuthRoutes);
app.use('/api/member', memberPortalRoutes);
app.use('/api/member', memberConsentRouter);
app.use('/api/member', memberTransferRoutes);

// Public + optional-auth QR member verification (rate-limited inside router).
app.use('/api/verify', verifyRoutes);
app.use('/api/app-version', publicAppVersionRouter);
app.use('/api/public', publicRoutes);

// Server maintenance status (public) and configuration (admin)
// app.use('/api/maintenance', maintenanceRoutes);

// Everything below requires a valid JWT; per-route permission guards follow.
app.use('/api', requireAuth);
app.use('/api/society', societyRoutes);
app.use('/api/rbac', rbacRoutes);
app.use('/api/members', membersRoutes);
app.use('/api/shares', sharesRoutes);
app.use('/api/savings', savingsRoutes);
app.use('/api/deposits', depositsRoutes);
app.use('/api/loans', loansRoutes);
app.use('/api/collections', collectionsRoutes);
app.use('/api/accounting', accountingRoutes);
app.use('/api/reports', reportsRoutes);
app.use('/api/audit', auditRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/ledger', ledgerRoutes);
app.use('/api/backup', backupRoutes);
app.use('/api/backups', backupRoutes);
app.use('/api/expenses', expensesRoutes);
app.use('/api/wallet', walletRoutes);
app.use('/api/accounting/wallet', walletRoutes);
app.use('/api/date-edit', dateEditRoutes);
app.use('/api/correction-centre', correctionCentreRoutes);
app.use('/api/app-version', adminAppVersionRouter);
app.use('/api/admin/notifications', notificationsRoutes);
app.use('/api/admin/notifications', adminNotificationsRoutes);
app.use('/api/staff-emi', staffEmiNotificationsRoutes);
app.use('/api/emi-rounding', emiRoundingRoutes);
app.use('/api/membership-fees', membershipFeesRoutes);
app.use('/api/memberships', membershipsFeeAliasRouter);
app.use('/api/admin', adminTransfersRoutes);
app.use('/api/admin/compliance', complianceRoutes);
app.use('/api/admin/gallery', galleryAdminRoutes);
app.use('/api/admin/advertisements', advertisementsRoutes);
app.use('/api/ca-audit', caAuditRoutes);
app.use('/api/savings-reports', savingsReportsRoutes);
app.use('/api/ucs', ucsRoutes);

app.use((_req, res) => res.status(404).json({ error: 'Endpoint not found' }));
app.use(errorHandler);

async function start() {
  try {
    await prepareDatabase();
    console.log('[api] required database migrations completed');
    if (isMaintenanceActive()) {
      console.warn('[api] maintenance.flag active — background schedulers NOT started');
    } else {
      try { startNotificationWorker(); } catch (e) { console.error('[notifications] worker error:', e.message); }
      try { startEmiReminderScheduler(); } catch (e) { console.error('[emi-scheduler] error:', e.message); }
      try { startSavingsMonthlyReportScheduler(); } catch (e) { console.error('[savings-monthly] scheduler error:', e.message); }
      try { startAdvertisementScheduler(); } catch (e) { console.error('[advertisements] scheduler error:', e.message); }
      try { await initializeBackupScheduler(); } catch (e) { console.error('[backup] scheduler error:', e.message); }
    }
  } catch (error) {
    console.error('[api] startup stopped:', error.message);
    await pool.end();
    process.exitCode = 1;
    return;
  }
  app.listen(config.port, () => console.log(`[api] listening on http://localhost:${config.port}`));
}

start();
