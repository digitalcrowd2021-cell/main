import { correctionLinks } from './correction-links.js';
import { compatibleTables, restoreStagedRows, checkStagedLedger } from './restore-checks.js';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import mysql from 'mysql2/promise';
import { config } from '../config.js';
import { execute, query } from '../db.js';
import { newId, toJson } from '../lib/util.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Guarantees path is always inside server/backups regardless of CWD
export const BACKUP_DIR = process.env.NODE_ENV === 'test' && process.env.UNITY_TEST_BACKUP_DIR
  ? path.resolve(process.env.UNITY_TEST_BACKUP_DIR)
  : path.resolve(__dirname, '../../backups');

export function ensureBackupDir() {
  if (!fs.existsSync(BACKUP_DIR)) {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
  }
}

export function isValidBackupFilename(filename) {
  if (typeof filename !== 'string') return false;
  // Strictly alphanumeric, underscores, hyphens, and ending with .sql
  return /^[a-zA-Z0-9_\-]+\.sql$/.test(filename);
}

export function getBackupPath(filename) {
  if (!isValidBackupFilename(filename)) {
    throw new Error('Invalid backup filename. Only alphanumeric characters, dashes, and underscores are allowed.');
  }
  const resolved = path.resolve(BACKUP_DIR, filename);
  if (!resolved.startsWith(BACKUP_DIR)) {
    throw new Error('Path traversal attempt detected');
  }
  return resolved;
}

export async function logBackupAudit(actor, entry) {
  try {
    await execute(
      `INSERT INTO audit_logs (id, user_id, user_name, action, module, record_id, description, old_value, new_value, ip_address)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        newId(),
        actor?.id ?? null,
        actor?.full_name ?? null,
        entry.action,
        'backup',
        entry.recordId ?? null,
        entry.description ?? null,
        toJson(entry.oldValue),
        toJson(entry.newValue),
        entry.ip ?? null,
      ],
    );
  } catch (err) {
    console.error('[backup audit log error]', err.message);
  }
}

// In-memory runtime state for automatic backups
let isBackupRunning = false;
let backupTimer = null;
let autoBackupEnabled = config.backup?.autoEnabled ?? true;
let backupIntervalMinutes = config.backup?.intervalMinutes ?? 1440;
let backupKeepCount = config.backup?.keepCount ?? 30;
let nextBackupAt = null;

export function getBackupStatus() {
  return {
    autoBackupEnabled,
    intervalMinutes: backupIntervalMinutes,
    keepCount: backupKeepCount,
    isBackupRunning,
    nextBackupAt: nextBackupAt ? nextBackupAt.toISOString() : null,
  };
}

export async function setAutoBackupConfig({ enabled, intervalMinutes, keepCount }) {
  if (typeof enabled === 'boolean') {
    autoBackupEnabled = enabled;
  }
  if (typeof intervalMinutes === 'number' && intervalMinutes >= 1) {
    backupIntervalMinutes = intervalMinutes;
  }
  if (typeof keepCount === 'number' && keepCount >= 1) {
    backupKeepCount = keepCount;
  }

  // Persist to system_settings so it survives restarts
  try {
    const existing = await query(`SELECT id FROM system_settings WHERE setting_key = 'backup_config' LIMIT 1`);
    const valJson = JSON.stringify({
      autoBackupEnabled,
      backupIntervalMinutes,
      backupKeepCount,
    });
    if (existing && existing.length > 0) {
      await execute(`UPDATE system_settings SET setting_value = ?, updated_at = NOW(6) WHERE id = ?`, [valJson, existing[0].id]);
    } else {
      const society = await query('SELECT id FROM societies ORDER BY created_at LIMIT 1');
      const societyId = society[0]?.id || '11111111-1111-1111-1111-111111111111';
      await execute(
        `INSERT INTO system_settings (id, society_id, setting_key, setting_value, created_at, updated_at) VALUES (?, ?, 'backup_config', ?, NOW(6), NOW(6))`,
        [newId(), societyId, valJson]
      );
    }
  } catch (err) {
    console.error('[backup settings persist error]', err.message);
  }

  restartBackupScheduler();
  return getBackupStatus();
}

/**
 * Prunes backups so only the newest `keepCount` backups remain.
 * When a 4th backup is generated, the oldest is deleted.
 */
export async function pruneOldBackups(keepCount = backupKeepCount, actor = null) {
  try {
    const allBackups = listDatabaseBackups();
    if (allBackups.length > keepCount) {
      const toDelete = allBackups.slice(keepCount);
      for (const item of toDelete) {
        deleteDatabaseBackup(item.filename);
        await logBackupAudit(actor || { id: null, full_name: 'Auto Backup System' }, {
          action: 'delete',
          recordId: item.filename,
          description: `Auto-pruned oldest backup ${item.filename} (keeping latest ${keepCount})`,
          oldValue: item,
        });
        console.log(`[backup] Pruned oldest backup: ${item.filename}`);
      }
    }
  } catch (err) {
    console.error('[backup prune error]', err.message);
  }
}

/**
 * Creates a full copy of the entire database in Node using mysql2
 * (SHOW FULL TABLES + SHOW CREATE TABLE + batched INSERTs, SET FOREIGN_KEY_CHECKS=0)
 */
export async function createDatabaseBackup(creator = null, isSafety = false) {
  if (isBackupRunning) {
    throw new Error('A backup is currently in progress. Please wait.');
  }

  isBackupRunning = true;
  ensureBackupDir();

  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const timestamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const prefix = isSafety ? 'safety' : 'backup';
  const filename = `${prefix}-${timestamp}.sql`;
  const filePath = path.join(BACKUP_DIR, filename);

  if (fs.existsSync(filePath)) {
    isBackupRunning = false;
    throw new Error('Backup filename already in use. Retry in a moment.');
  }
  let snapshot;
  const writer = fs.createWriteStream(filePath, { encoding: 'utf8' });

  try {
    snapshot = await mysql.createConnection({ ...config.db, dateStrings: true, decimalNumbers: false });
    await snapshot.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
    await snapshot.query('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY');
    const read = async sql => (await snapshot.query(sql))[0];
    writer.write(`-- ========================================================\n`);
    writer.write(`-- Cooperative Harmony Database Backup\n`);
    writer.write(`-- Timestamp: ${now.toISOString()}\n`);
    writer.write(`-- Created By: ${creator ? 'Staff' : 'Auto Backup System'}\n`);
    writer.write(`-- Creator ID: ${creator?.id || 'system'}\n`);
    writer.write(`-- ========================================================\n\n`);
    writer.write(`SET NAMES utf8mb4;\n`);
    writer.write(`SET FOREIGN_KEY_CHECKS = 0;\n\n`);

    const tables = await read(`SHOW FULL TABLES WHERE Table_type = 'BASE TABLE'`);
    const dbName = config.db.database;
    const tableKey = `Tables_in_${dbName}`;

    for (const row of tables) {
      const tableName = row[tableKey] || Object.values(row)[0];
      if (!tableName) continue;

      writer.write(`-- --------------------------------------------------------\n`);
      writer.write(`-- Structure & Data for table: \`${tableName}\`\n`);
      writer.write(`-- --------------------------------------------------------\n`);
      writer.write(`DROP TABLE IF EXISTS \`${tableName}\`;\n`);

      const createRows = await read(`SHOW CREATE TABLE \`${tableName}\``);
      const createSql = createRows[0]?.['Create Table'];
      if (createSql) {
        writer.write(`${createSql};\n\n`);
      }

      // Batch insert rows
      const batchSize = 100;
      let offset = 0;

      while (true) {
        const rows = await read(`SELECT * FROM \`${tableName}\` LIMIT ${batchSize} OFFSET ${offset}`);
        if (!rows || rows.length === 0) break;

        const columns = Object.keys(rows[0]);
        const colList = columns.map((c) => `\`${c}\``).join(', ');

        const valueTuples = rows.map((r) => {
          const vals = columns.map((c) => {
            const val = r[c];
            if (val === null || val === undefined) return 'NULL';
            if (typeof val === 'number') return val;
            if (typeof val === 'boolean') return val ? 1 : 0;
            if (val instanceof Date) {
              const dt = val.toISOString().replace('T', ' ').replace('Z', '');
              return mysql.escape(dt);
            }
            if (Buffer.isBuffer(val)) {
              return `X'${val.toString('hex')}'`;
            }
            if (typeof val === 'object') {
              return mysql.escape(JSON.stringify(val));
            }
            return mysql.escape(String(val));
          });
          return `(${vals.join(', ')})`;
        });

        let chunk = [];
        let chunkBytes = 0;
        const header = `INSERT INTO \`${tableName}\` (${colList}) VALUES\n  `;
        for (const tuple of valueTuples) {
          const tupleBytes = Buffer.byteLength(tuple, 'utf8') + 4;
          if (chunk.length > 0 && header.length + chunkBytes + tupleBytes > 400_000) {
            writer.write(`${header}${chunk.join(',\n  ')};\n\n`);
            chunk = [];
            chunkBytes = 0;
          }
          chunk.push(tuple);
          chunkBytes += tupleBytes;
        }
        if (chunk.length > 0) {
          writer.write(`${header}${chunk.join(',\n  ')};\n\n`);
        }

        offset += rows.length;
        if (rows.length < batchSize) break;
      }
    }

    writer.write(`SET FOREIGN_KEY_CHECKS = 1;\n`);
    writer.write(`-- End of Backup\n`);

    await new Promise((resolve, reject) => {
      writer.end(() => resolve());
      writer.on('error', reject);
    });

    await snapshot.rollback();
    const stats = await fs.promises.stat(filePath);
    const sha256 = computeFileSha256(filePath);
    await fs.promises.writeFile(path.join(BACKUP_DIR, `${filename}.sha256`), `${sha256}  ${filename}\n`, 'utf8');

    const offsite = await copyToOffsiteBackup(filePath, filename);

    // Save companion metadata JSON
    const metaPath = path.join(BACKUP_DIR, `${filename}.meta.json`);
    const meta = {
      filename,
      size: stats.size,
      sha256,
      offsiteCopied: offsite.copied,
      offsiteEncrypted: offsite.encrypted,
      offsitePath: offsite.path || null,
      createdAt: now.toISOString(),
      createdById: creator?.id || null,
      createdByName: creator?.full_name || (creator ? 'Authorized Staff' : 'Auto Backup System'),
      isSafety,
    };
    await fs.promises.writeFile(metaPath, JSON.stringify(meta, null, 2), 'utf8');

    // Auto-prune older backups if this is a standard backup
    if (!isSafety) {
      await pruneOldBackups(backupKeepCount, creator);
    }

    await notifyBackupCompletion(meta);

    return meta;
  } catch (err) {
    writer.destroy();
    if (fs.existsSync(filePath)) {
      try { fs.unlinkSync(filePath); } catch {}
    }
    throw err;
  } finally {
    isBackupRunning = false;
    await snapshot?.end();
  }
}

/**
 * Lists all database backups saved on disk
 */
export function listDatabaseBackups() {
  ensureBackupDir();

  const files = fs.readdirSync(BACKUP_DIR).filter((f) => f.endsWith('.sql'));

  const items = files.map((filename) => {
    const fullPath = path.join(BACKUP_DIR, filename);
    const stats = fs.statSync(fullPath);
    const metaPath = path.join(BACKUP_DIR, `${filename}.meta.json`);

    let createdByName = 'Auto Backup System';
    let createdAt = stats.birthtime.toISOString();
    let sha256 = null;
    let offsiteCopied = false;
    let offsiteEncrypted = false;

    if (fs.existsSync(metaPath)) {
      try {
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
        if (meta.createdByName) createdByName = meta.createdByName;
        if (meta.createdAt) createdAt = meta.createdAt;
        if (meta.sha256) sha256 = meta.sha256;
        if (typeof meta.offsiteCopied === 'boolean') offsiteCopied = meta.offsiteCopied;
        if (typeof meta.offsiteEncrypted === 'boolean') offsiteEncrypted = meta.offsiteEncrypted;
      } catch {}
    }

    return {
      filename,
      size: stats.size,
      createdAt,
      createdByName,
      sha256,
      offsiteCopied,
      offsiteEncrypted,
    };
  });

  // Sort newest first
  return items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

/**
 * Deletes a database backup file
 */
export function deleteDatabaseBackup(filename) {
  const filePath = getBackupPath(filename);
  if (!fs.existsSync(filePath)) {
    throw new Error('Backup file not found');
  }

  fs.unlinkSync(filePath);

  const metaPath = path.join(BACKUP_DIR, `${filename}.meta.json`);
  if (fs.existsSync(metaPath)) {
    try { fs.unlinkSync(metaPath); } catch {}
  }

  return { success: true };
}

/**
 * Stage a verified server backup before replacing rows in a single transaction.
 * Uploaded copies must match the server file exactly.
 */
export async function restoreDatabaseBackup({ filename, sqlContent, user, ip }) {
  if (!isValidBackupFilename(filename)) throw new Error('A server backup filename is required.');
  let safety;
  const result = await stageBackup(filename, user, sqlContent, async (conn, stagingDb) => {
    safety = await createDatabaseBackup(user, true);
    await restoreStagedRows(conn, stagingDb, config.db.database);
  });
  if (!result.ok) throw new Error('Restore blocked by staging reconciliation. Review the backup verification report.');
  return { success: true, safetyBackup: safety.filename, restoredFrom: filename };
}

/**
 * Background Scheduler Initialization
 */
export function restartBackupScheduler() {
  if (backupTimer) {
    clearInterval(backupTimer);
    backupTimer = null;
  }

  if (!autoBackupEnabled) {
    nextBackupAt = null;
    console.log('[backup] Automatic backup scheduler is disabled.');
    return;
  }

  const intervalMs = backupIntervalMinutes * 60 * 1000;
  nextBackupAt = new Date(Date.now() + intervalMs);

  const formattedInterval =
    backupIntervalMinutes % 1440 === 0
      ? `${backupIntervalMinutes / 1440 * 24}hr`
      : backupIntervalMinutes % 60 === 0
        ? `${backupIntervalMinutes / 60}hr`
        : `${backupIntervalMinutes}m`;

  console.log(`[backup] Auto backup active: every ${formattedInterval}, keeping newest ${backupKeepCount}. Next run: ${nextBackupAt.toLocaleTimeString()}`);

  backupTimer = setInterval(async () => {
    try {
      console.log(`[backup] Running scheduled database backup (${formattedInterval})...`);
      const backup = await createDatabaseBackup(null, false);
      const sizeMb = (backup.size / (1024 * 1024)).toFixed(2);
      await logBackupAudit(null, {
        action: 'create',
        recordId: backup.filename,
        description: `Scheduled auto backup created: ${backup.filename} (${sizeMb} MB). Kept latest ${backupKeepCount}.`,
        newValue: backup,
      });
      console.log(`[backup] Auto backup complete: ${backup.filename} (${sizeMb} MB)`);
    } catch (err) {
      console.error('[backup] Scheduled backup error:', err.message);
    } finally {
      nextBackupAt = new Date(Date.now() + intervalMs);
    }
  }, intervalMs);
}

export async function initializeBackupScheduler() {
  try {
    ensureBackupDir();
    // Load persisted settings if present
    const rows = await query(`SELECT setting_value FROM system_settings WHERE setting_key = 'backup_config' LIMIT 1`);
    if (rows && rows.length > 0) {
      try {
        const val = typeof rows[0].setting_value === 'string' ? JSON.parse(rows[0].setting_value) : rows[0].setting_value;
        if (typeof val.autoBackupEnabled === 'boolean') autoBackupEnabled = val.autoBackupEnabled;
        if (typeof val.backupIntervalMinutes === 'number') backupIntervalMinutes = val.backupIntervalMinutes;
        if (typeof val.backupKeepCount === 'number') backupKeepCount = val.backupKeepCount;
      } catch {}
    }
  } catch (err) {
    console.error('[backup init error]', err.message);
  }

  restartBackupScheduler();
}

export function computeFileSha256(filePath) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

async function copyToOffsiteBackup(filePath, filename) {
  const offsiteDir = process.env.OFFSITE_BACKUP_DIR?.trim();
  if (!offsiteDir) {
    return { copied: false, encrypted: false, path: null };
  }
  try {
    await fs.promises.mkdir(offsiteDir, { recursive: true });
    const encKey = process.env.BACKUP_ENCRYPTION_KEY?.trim();
    if (encKey && encKey.length >= 16) {
      const key = crypto.createHash('sha256').update(encKey).digest();
      const iv = crypto.randomBytes(12);
      const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
      const plain = await fs.promises.readFile(filePath);
      const encrypted = Buffer.concat([cipher.update(plain), cipher.final()]);
      const tag = cipher.getAuthTag();
      const outPath = path.join(offsiteDir, `${filename}.enc`);
      await fs.promises.writeFile(outPath, Buffer.concat([iv, tag, encrypted]));
      return { copied: true, encrypted: true, path: outPath };
    }
    const outPath = path.join(offsiteDir, filename);
    await fs.promises.copyFile(filePath, outPath);
    return { copied: true, encrypted: false, path: outPath };
  } catch (err) {
    console.error('[backup offsite copy error]', err.message);
    return { copied: false, encrypted: false, path: null, error: err.message };
  }
}

async function notifyBackupCompletion(meta) {
  const notifyEmail = process.env.BACKUP_NOTIFY_EMAIL?.trim();
  if (!notifyEmail) return;
  try {
    const { enqueueNotification } = await import('./notifications.js');
    await enqueueNotification({
      channel: 'email',
      eventType: 'backup_completed',
      recipientAddress: notifyEmail,
      title: `Unity Credit Backup Completed: ${meta.filename}`,
      message: `Backup ${meta.filename} (${(meta.size / 1024).toFixed(1)} KB) created at ${meta.createdAt}. SHA-256: ${meta.sha256}. Offsite copied: ${meta.offsiteCopied ? 'Yes' : 'No'}.`,
      idempotencyKey: `backup:${meta.filename}:${notifyEmail}`,
      maxAttempts: 2,
    });
  } catch (err) {
    console.error('[backup notify error]', err.message);
  }
}

async function logVerificationResult({
  filename,
  checksumSha256,
  sizeBytes = 0,
  isVerified = true,
  reconciliationPassed = null,
  details,
  actor,
}) {
  try {
    await execute(
      `INSERT INTO backup_verification_logs
         (id, filename, sha256_checksum, size_bytes, is_verified, reconciliation_passed, reconciliation_summary, verified_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW(6))`,
      [
        newId(),
        filename,
        checksumSha256 || '',
        sizeBytes,
        isVerified ? 1 : 0,
        reconciliationPassed === null ? null : (reconciliationPassed ? 1 : 0),
        toJson(details || {}),
        actor?.id || null,
      ]
    );
  } catch (err) {
    console.error('[backup verification log error]', err.message);
  }
}

export async function verifyBackupIntegrity(filename, actor = null) {
  const filePath = getBackupPath(filename);
  if (!fs.existsSync(filePath)) {
    throw new Error('Backup file not found');
  }
  const stats = fs.statSync(filePath);
  const sha256 = computeFileSha256(filePath);
  const metaPath = path.join(BACKUP_DIR, `${filename}.meta.json`);
  let expectedSha256 = null;
  if (fs.existsSync(metaPath)) {
    try {
      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
      expectedSha256 = meta.sha256 || null;
    } catch {}
  }
  const tail = fs.readFileSync(filePath, 'utf8').slice(-200);
  const hasEndMarker = tail.trimEnd().endsWith('-- End of Backup');
  const matched = Boolean(expectedSha256 && expectedSha256 === sha256);
  const ok = stats.size > 0 && hasEndMarker && matched;

  const result = {
    ok,
    filename,
    size: stats.size,
    sha256,
    expectedSha256,
    matched,
    hasEndMarker,
    verifiedAt: new Date().toISOString(),
  };

  await logVerificationResult({
    filename,
    checksumSha256: sha256,
    sizeBytes: stats.size,
    isVerified: ok,
    details: result,
    actor,
  });

  return result;
}

export async function getPitrStatus() {
  let binlogEnabled = false;
  let binlogFormat = 'UNKNOWN';
  let currentFile = null;
  let position = null;

  try {
    const vars = await query(`SHOW VARIABLES LIKE 'log_bin'`);
    const val = vars?.[0]?.Value ?? vars?.[0]?.value ?? 'OFF';
    binlogEnabled = String(val).toUpperCase() === 'ON';
  } catch {}

  try {
    const fmt = await query(`SHOW VARIABLES LIKE 'binlog_format'`);
    binlogFormat = fmt?.[0]?.Value ?? fmt?.[0]?.value ?? 'UNKNOWN';
  } catch {}

  if (binlogEnabled) {
    try {
      const statusRows = await query(`SHOW BINARY LOG STATUS`);
      if (statusRows?.[0]) {
        currentFile = statusRows[0].File || null;
        position = statusRows[0].Position ?? null;
      }
    } catch {
      try {
        const legacyRows = await query(`SHOW MASTER STATUS`);
        if (legacyRows?.[0]) {
          currentFile = legacyRows[0].File || null;
          position = legacyRows[0].Position ?? null;
        }
      } catch {}
    }
  }

  return {
    binlogEnabled,
    binlogFormat,
    currentFile,
    position,
    pitrReady: binlogEnabled,
    recommendation: binlogEnabled
      ? 'MySQL binary logging is active for Point-in-Time Recovery (PITR).'
      : 'Enable log_bin=mysql-bin, binlog_format=ROW, and binlog_expire_logs_seconds=604800 in MySQL my.ini/my.cnf for full Point-in-Time Recovery (RPO <= 15 min).',
  };
}

export async function testIsolatedStagingRestore(filename, actor = null) {
  return stageBackup(filename, actor);
}

function splitSqlStatements(sql) {
  const statements = [];
  let start = 0;
  let inSingle = false;
  let inDouble = false;
  let inBacktick = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    const next = sql[i + 1];

    if (inLineComment) {
      if (ch === '\n') inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i++;
      }
      continue;
    }
    if (inSingle) {
      if (ch === '\\') {
        i++;
      } else if (ch === "'") {
        if (next === "'") i++;
        else inSingle = false;
      }
      continue;
    }
    if (inDouble) {
      if (ch === '\\') {
        i++;
      } else if (ch === '"') {
        if (next === '"') i++;
        else inDouble = false;
      }
      continue;
    }
    if (inBacktick) {
      if (ch === '`') {
        if (next === '`') i++;
        else inBacktick = false;
      }
      continue;
    }

    if (ch === '-' && next === '-' && (sql[i + 2] === ' ' || sql[i + 2] === '\t' || sql[i + 2] === '\r' || sql[i + 2] === '\n')) {
      inLineComment = true;
      i++;
      continue;
    }
    if (ch === '#') {
      inLineComment = true;
      continue;
    }
    if (ch === '/' && next === '*') {
      inBlockComment = true;
      i++;
      continue;
    }
    if (ch === "'") {
      inSingle = true;
      continue;
    }
    if (ch === '"') {
      inDouble = true;
      continue;
    }
    if (ch === '`') {
      inBacktick = true;
      continue;
    }
    if (ch === ';') {
      const stmt = sql.slice(start, i).trim();
      if (stmt) statements.push(stmt);
      start = i + 1;
    }
  }
  const tail = sql.slice(start).trim();
  if (tail) statements.push(tail);
  return statements;
}

async function stageBackup(filename, actor, uploaded, apply) {
  const startedAt = Date.now();
  const integrity = await verifyBackupIntegrity(filename, actor);
  if (!integrity.ok) {
    throw new Error(`Backup integrity check failed for ${filename}`);
  }

  const filePath = getBackupPath(filename);
  const sqlToRun = fs.readFileSync(filePath, 'utf8');
  if (crypto.createHash('sha256').update(sqlToRun).digest('hex') !== integrity.sha256 ||
      (uploaded !== undefined && uploaded !== sqlToRun)) {
    throw new Error('Backup differs from verified server copy.');
  }
  const stagingDb = 'unity_dr_' + crypto.randomBytes(12).toString('hex');
  let created = false;

  const adminConn = await mysql.createConnection({
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
    multipleStatements: true,
  });

  try {
    await adminConn.query(`CREATE DATABASE \`${stagingDb}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    created = true;
    await adminConn.query(`USE \`${stagingDb}\``);
    const statements = splitSqlStatements(sqlToRun);
    for (const stmt of statements) {
      await adminConn.query(stmt);
    }
    await compatibleTables(adminConn, stagingDb, config.db.database);

    const coreTables = [
      'members',
      'savings_accounts',
      'savings_transactions',
      'fund_transfers',
      'journal_entries',
      'journal_lines',
      'numbering_series',
    ];
    const counts = {};
    for (const tbl of coreTables) {
      const [rows] = await adminConn.query(`SELECT COUNT(*) AS cnt FROM \`${tbl}\``);
      counts[tbl] = Number(rows?.[0]?.cnt || 0);
    }

    const [ledgerRows] = await adminConn.query(
      `SELECT ROUND(COALESCE(SUM(debit), 0), 2) AS total_debit,
              ROUND(COALESCE(SUM(credit), 0), 2) AS total_credit
       FROM journal_lines`
    );
    const totalDebit = Number(ledgerRows?.[0]?.total_debit || 0);
    const totalCredit = Number(ledgerRows?.[0]?.total_credit || 0);
    const balanced = Math.abs(totalDebit - totalCredit) < 0.01;
    const corrections = await correctionLinks(adminConn);
    const problems = await checkStagedLedger(adminConn, config.db.database);
    const passed = balanced && !corrections.some(r => Number(r.review_count)) && !problems.length;

    const [savingsRows] = await adminConn.query(
      `SELECT ROUND(COALESCE(SUM(balance), 0), 2) AS total_savings_balance FROM savings_accounts`
    );
    const totalSavingsBalance = Number(savingsRows?.[0]?.total_savings_balance || 0);

    const [transferRows] = await adminConn.query(
      `SELECT COALESCE(SUM(CASE WHEN status = 'completed' THEN amount ELSE 0 END), 0) AS completed_volume,
              COUNT(*) AS total_transfers
       FROM fund_transfers`
    );

    const durationMs = Date.now() - startedAt;
    const result = {
      ok: passed,
      filename,
      sha256: integrity.sha256,
      stagingDb,
      tablesChecked: coreTables,
      counts,
      reconciliation: {
        totalDebit,
        totalCredit,
        balanced, corrections, problems,
        totalSavingsBalance,
        totalTransfers: Number(transferRows?.[0]?.total_transfers || 0),
        completedTransferVolume: Number(transferRows?.[0]?.completed_volume || 0),
      },
      durationMs,
      verifiedAt: new Date().toISOString(),
    };

    await logVerificationResult({
      filename,
      checksumSha256: integrity.sha256,
      sizeBytes: integrity.size,
      isVerified: true,
      reconciliationPassed: passed,
      details: result,
      actor,
    });

    await logBackupAudit(actor, {
      action: 'verify',
      recordId: filename,
      description: `Isolated staging restore & financial reconciliation ${passed ? 'PASSED' : 'FAILED'} for ${filename} (${durationMs}ms)`,
      newValue: result,
    });

    if (passed && apply) await apply(adminConn, stagingDb);
    return result;
  } finally {
    try {
      if (created) await adminConn.query(`DROP DATABASE IF EXISTS \`${stagingDb}\``);
    } catch {}
    await adminConn.end();
  }
}