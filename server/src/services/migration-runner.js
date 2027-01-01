import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import { config } from '../config.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const MIGRATIONS_DIR = path.resolve(__dirname, '../../migrations');
const LOCK_NAME = 'unity_credit_schema_migration';

function parseVersion(v) {
  const m = String(v || '').match(/(\d+)\.(\d+)\.(\d+)/);
  return m ? m.slice(1).map(Number) : [0, 0, 0];
}

function versionGte(actual, min) {
  const a = parseVersion(actual);
  const b = parseVersion(min);
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] > b[i];
  }
  return true;
}

function validateIdentifier(name) {
  if (!/^[a-zA-Z0-9_]+$/.test(String(name || ''))) {
    throw new Error(`Unsafe SQL identifier: ${name}`);
  }
  return `\`${name}\``;
}

export function loadMigrations(dir = MIGRATIONS_DIR) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((file) => {
      const fullPath = path.join(dir, file);
      const raw = fs.readFileSync(fullPath, 'utf8');
      const normalized = raw.replace(/\r\n/g, '\n');
      const checksum = crypto.createHash('sha256').update(normalized).digest('hex');
      const def = JSON.parse(raw);
      return { file, fullPath, checksum, ...def };
    });
}

async function openConnection(dbOverrides = {}) {
  return mysql.createConnection({
    host: dbOverrides.host ?? config.db.host,
    port: dbOverrides.port ?? config.db.port,
    user: dbOverrides.user ?? config.db.user,
    password: dbOverrides.password ?? config.db.password,
    database: dbOverrides.database ?? config.db.database,
    dateStrings: ['DATE'],
    multipleStatements: false,
  });
}

async function ensureTrackingTable(conn) {
  await conn.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id              VARCHAR(120) NOT NULL,
      version         VARCHAR(32)  NOT NULL,
      description     VARCHAR(500) NOT NULL,
      checksum_sha256 CHAR(64)     NOT NULL,
      status          ENUM('pending','running','completed','failed','rolled_back') NOT NULL DEFAULT 'pending',
      mariadb_version VARCHAR(64)  DEFAULT NULL,
      operations_json LONGTEXT     DEFAULT NULL,
      error_message   TEXT         DEFAULT NULL,
      started_at      DATETIME(6)  DEFAULT NULL,
      completed_at    DATETIME(6)  DEFAULT NULL,
      rolled_back_at  DATETIME(6)  DEFAULT NULL,
      duration_ms     INT          DEFAULT NULL,
      PRIMARY KEY (id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
}

async function getIndexColumns(conn, table, index) {
  const [rows] = await conn.query(
    `SELECT COLUMN_NAME, NON_UNIQUE, INDEX_TYPE
       FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?
      ORDER BY SEQ_IN_INDEX`,
    [table, index],
  );
  return rows;
}

async function tableExists(conn, table) {
  const [rows] = await conn.query(
    `SELECT 1 AS ok FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? LIMIT 1`,
    [table],
  );
  return rows.length > 0;
}

async function findIndexByExactColumns(conn, table, cols) {
  const [rows] = await conn.query(
    `SELECT INDEX_NAME, GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX SEPARATOR ',') AS cols
       FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?
      GROUP BY INDEX_NAME`,
    [table],
  );
  const target = cols.join(',');
  return rows.filter((r) => r.cols === target).map((r) => r.INDEX_NAME);
}

async function withAdvisoryLock(conn, timeoutSec, fn) {
  const [[lockRow]] = await conn.query('SELECT GET_LOCK(?, ?) AS got', [LOCK_NAME, timeoutSec]);
  if (Number(lockRow?.got) !== 1) {
    throw new Error(`Could not acquire migration lock '${LOCK_NAME}' within ${timeoutSec}s (another migration may be running).`);
  }
  try {
    return await fn();
  } finally {
    try {
      await conn.query('SELECT RELEASE_LOCK(?)', [LOCK_NAME]);
    } catch {
      /* ignore */
    }
  }
}

export async function getMigrationStatus({ migrationsDir = MIGRATIONS_DIR, dbOverrides = {}, readOnlyCheck = false } = {}) {
  const migrations = loadMigrations(migrationsDir);
  const conn = await openConnection(dbOverrides);
  try {
    const [[meta]] = await conn.query('SELECT DATABASE() AS db, @@version AS version');
    const trackingExists = await tableExists(conn, 'schema_migrations');
    let trackedRows = [];
    if (trackingExists) {
      const [rows] = await conn.query('SELECT * FROM schema_migrations ORDER BY id');
      trackedRows = rows;
    } else if (!readOnlyCheck) {
      await ensureTrackingTable(conn);
    }
    const byId = new Map(trackedRows.map((r) => [r.id, r]));

    const items = [];
    for (const m of migrations) {
      const row = byId.get(m.id) ?? null;
      const checksumMismatch = row && row.checksum_sha256 !== m.checksum;
      // For --check-pending read-only checks, inspect schema state if not yet tracked
      let status = row?.status ?? 'pending';
      items.push({
        id: m.id,
        version: m.version,
        description: m.description,
        checksum: m.checksum,
        recordedChecksum: row?.checksum_sha256 ?? null,
        checksumMismatch: Boolean(checksumMismatch),
        status,
        completedAt: row?.completed_at ?? null,
        durationMs: row?.duration_ms ?? null,
        errorMessage: row?.error_message ?? null,
      });
    }
    const pending = items.filter((i) => ['pending', 'failed', 'rolled_back'].includes(i.status));
    const mismatches = items.filter((i) => i.checksumMismatch && i.status === 'completed');
    return {
      database: meta.db,
      mariadbVersion: meta.version,
      trackingTableExists: trackingExists,
      pendingCount: pending.length,
      checksumMismatches: mismatches.length,
      items,
    };
  } finally {
    await conn.end();
  }
}

export async function applyPendingMigrations({ migrationsDir = MIGRATIONS_DIR, dbOverrides = {}, dryRun = false, lockTimeoutSec = 30 } = {}) {
  const migrations = loadMigrations(migrationsDir);
  const conn = await openConnection(dbOverrides);
  try {
    return await withAdvisoryLock(conn, lockTimeoutSec, async () => {
      const [[meta]] = await conn.query('SELECT DATABASE() AS db, @@version AS version');
      if (!dryRun) await ensureTrackingTable(conn);
      const trackingExists = dryRun ? await tableExists(conn, 'schema_migrations') : true;
      const tracked = trackingExists
        ? new Map(((await conn.query('SELECT * FROM schema_migrations'))[0]).map((r) => [r.id, r]))
        : new Map();

      const results = [];
      for (const m of migrations) {
        const existing = tracked.get(m.id);
        if (existing?.status === 'completed') {
          if (existing.checksum_sha256 !== m.checksum) {
            throw new Error(`Checksum mismatch on completed migration '${m.id}'. Expected ${existing.checksum_sha256}, found ${m.checksum}.`);
          }
          results.push({ id: m.id, status: 'SKIPPED_COMPLETED', ops: [] });
          continue;
        }
        if (m.minMariaDb && !versionGte(meta.version, m.minMariaDb)) {
          throw new Error(`Migration '${m.id}' requires MariaDB >= ${m.minMariaDb}, detected ${meta.version}.`);
        }

        // Preconditions check before touching anything
        for (const pre of m.preconditions || []) {
          if (pre.type === 'index_exists') {
            if (!(await tableExists(conn, pre.table))) {
              throw new Error(`Precondition failed for '${m.id}': table '${pre.table}' does not exist.`);
            }
            const cols = await getIndexColumns(conn, pre.table, pre.index);
            if (!cols.length) {
              throw new Error(`Precondition failed for '${m.id}': required index '${pre.table}.${pre.index}' is missing.`);
            }
          }
        }

        // Resume prior partial ops cleanly if retrying a failed migration
        const priorOps = existing?.status === 'failed' && existing.operations_json
          ? JSON.parse(existing.operations_json)
          : [];
        const opsLog = [...priorOps];
        const started = Date.now();

        if (!dryRun) {
          await conn.query(`SET SESSION lock_wait_timeout = ?`, [Number(m.lockWaitTimeoutSeconds || 15)]);
          await conn.query(
            `INSERT INTO schema_migrations (id, version, description, checksum_sha256, status, mariadb_version, operations_json, error_message, started_at, completed_at, duration_ms)
             VALUES (?, ?, ?, ?, 'running', ?, ?, NULL, NOW(6), NULL, NULL)
             ON DUPLICATE KEY UPDATE status='running', checksum_sha256=VALUES(checksum_sha256), mariadb_version=VALUES(mariadb_version), error_message=NULL, started_at=NOW(6)`,
            [m.id, m.version, m.description, m.checksum, meta.version, JSON.stringify(opsLog)],
          );
        }

        try {
          for (const op of m.operations) {
            const tbl = validateIdentifier(op.table);
            const idx = validateIdentifier(op.index);
            const algo = op.algorithm ? `, ALGORITHM=${validateIdentifier(op.algorithm).replace(/`/g, '')}` : '';
            const lock = op.lock ? `, LOCK=${validateIdentifier(op.lock).replace(/`/g, '')}` : '';

            if (!(await tableExists(conn, op.table))) {
              throw new Error(`Table '${op.table}' does not exist.`);
            }

            if (op.type === 'add_index') {
              const existingCols = await getIndexColumns(conn, op.table, op.index);
              if (existingCols.length) {
                const actualNames = existingCols.map((r) => r.COLUMN_NAME);
                if (actualNames.join(',') !== op.columns.join(',')) {
                  throw new Error(`Index '${op.table}.${op.index}' exists with unexpected columns (${actualNames.join(',')}) != (${op.columns.join(',')}).`);
                }
                if (!opsLog.some((x) => x.table === op.table && x.index === op.index && x.action === 'ADDED')) {
                  opsLog.push({ type: 'add_index', table: op.table, index: op.index, columns: op.columns, action: 'SKIPPED_ALREADY_EXISTS' });
                }
                continue;
              }
              const sameCols = await findIndexByExactColumns(conn, op.table, op.columns);
              if (sameCols.length > 0) {
                opsLog.push({ type: 'add_index', table: op.table, index: op.index, columns: op.columns, action: 'SKIPPED_EQUIVALENT_EXISTS', equivalent: sameCols });
                continue;
              }
              const colSql = op.columns.map(validateIdentifier).join(', ');
              const sql = `ALTER TABLE ${tbl} ADD INDEX ${idx} (${colSql})${algo}${lock}`;
              if (!dryRun) {
                const t0 = Date.now();
                await conn.query(sql);
                opsLog.push({ type: 'add_index', table: op.table, index: op.index, columns: op.columns, action: 'ADDED', ms: Date.now() - t0 });
                await conn.query(`UPDATE schema_migrations SET operations_json=? WHERE id=?`, [JSON.stringify(opsLog), m.id]);
              } else {
                opsLog.push({ type: 'add_index', table: op.table, index: op.index, columns: op.columns, action: 'WOULD_ADD', sql });
              }
            } else if (op.type === 'drop_index') {
              if (op.requiresIndex) {
                const repCols = await getIndexColumns(conn, op.table, op.requiresIndex);
                if (!repCols.length) {
                  throw new Error(`Cannot drop '${op.table}.${op.index}': required replacement index '${op.requiresIndex}' is missing.`);
                }
              }
              const existingCols = await getIndexColumns(conn, op.table, op.index);
              if (!existingCols.length) {
                if (!opsLog.some((x) => x.table === op.table && x.index === op.index && x.action === 'DROPPED')) {
                  opsLog.push({ type: 'drop_index', table: op.table, index: op.index, columns: op.columns, action: 'SKIPPED_ALREADY_ABSENT' });
                }
                continue;
              }
              const sql = `ALTER TABLE ${tbl} DROP INDEX ${idx}${algo}${lock}`;
              if (!dryRun) {
                const t0 = Date.now();
                await conn.query(sql);
                opsLog.push({ type: 'drop_index', table: op.table, index: op.index, columns: op.columns, action: 'DROPPED', ms: Date.now() - t0 });
                await conn.query(`UPDATE schema_migrations SET operations_json=? WHERE id=?`, [JSON.stringify(opsLog), m.id]);
              } else {
                opsLog.push({ type: 'drop_index', table: op.table, index: op.index, columns: op.columns, action: 'WOULD_DROP', sql });
              }
            }
          }

          if (!dryRun && (m.analyzeTables || []).length > 0) {
            const tblList = m.analyzeTables.map(validateIdentifier).join(', ');
            await conn.query(`ANALYZE TABLE ${tblList}`);
          }

          const durationMs = Date.now() - started;
          if (!dryRun) {
            await conn.query(
              `UPDATE schema_migrations SET status='completed', operations_json=?, error_message=NULL, completed_at=NOW(6), duration_ms=? WHERE id=?`,
              [JSON.stringify(opsLog), durationMs, m.id],
            );
          }
          results.push({ id: m.id, status: dryRun ? 'DRY_RUN' : 'COMPLETED', durationMs, ops: opsLog });
        } catch (err) {
          if (!dryRun) {
            await conn.query(
              `UPDATE schema_migrations SET status='failed', operations_json=?, error_message=?, duration_ms=? WHERE id=?`,
              [JSON.stringify(opsLog), String(err.message || err), Date.now() - started, m.id],
            );
          }
          throw err;
        }
      }
      return { database: meta.db, mariadbVersion: meta.version, dryRun, results };
    });
  } finally {
    await conn.end();
  }
}

export async function rollbackMigration(migrationId, { dbOverrides = {}, lockTimeoutSec = 30 } = {}) {
  const conn = await openConnection(dbOverrides);
  try {
    return await withAdvisoryLock(conn, lockTimeoutSec, async () => {
      if (!(await tableExists(conn, 'schema_migrations'))) {
        throw new Error('schema_migrations table does not exist — nothing to roll back.');
      }
      const [[row]] = await conn.query('SELECT * FROM schema_migrations WHERE id=? LIMIT 1', [migrationId]);
      if (!row) throw new Error(`Migration '${migrationId}' not found in schema_migrations.`);
      if (!['completed', 'failed'].includes(row.status)) {
        throw new Error(`Migration '${migrationId}' has status '${row.status}' — only 'completed' or 'failed' can be rolled back.`);
      }

      const recordedOps = row.operations_json ? JSON.parse(row.operations_json) : [];
      const reversed = [...recordedOps].reverse();
      const rollbackLog = [];

      await conn.query(`SET SESSION lock_wait_timeout = 15`);
      for (const op of reversed) {
        const tbl = validateIdentifier(op.table);
        const idx = validateIdentifier(op.index);
        if (op.action === 'ADDED') {
          const exists = await getIndexColumns(conn, op.table, op.index);
          if (exists.length) {
            await conn.query(`ALTER TABLE ${tbl} DROP INDEX ${idx}, ALGORITHM=INPLACE, LOCK=NONE`);
            rollbackLog.push({ table: op.table, index: op.index, action: 'ROLLBACK_DROPPED' });
          } else {
            rollbackLog.push({ table: op.table, index: op.index, action: 'ROLLBACK_ALREADY_ABSENT' });
          }
        } else if (op.action === 'DROPPED') {
          const exists = await getIndexColumns(conn, op.table, op.index);
          if (!exists.length) {
            const colSql = op.columns.map(validateIdentifier).join(', ');
            await conn.query(`ALTER TABLE ${tbl} ADD INDEX ${idx} (${colSql}), ALGORITHM=INPLACE, LOCK=NONE`);
            rollbackLog.push({ table: op.table, index: op.index, action: 'ROLLBACK_RESTORED' });
          } else {
            rollbackLog.push({ table: op.table, index: op.index, action: 'ROLLBACK_ALREADY_PRESENT' });
          }
        } else {
          // NEVER touch indexes that were SKIPPED_ALREADY_EXISTS / SKIPPED_ALREADY_ABSENT
          rollbackLog.push({ table: op.table, index: op.index, action: 'ROLLBACK_SKIPPED_PREEXISTING' });
        }
      }

      await conn.query(
        `UPDATE schema_migrations SET status='rolled_back', rolled_back_at=NOW(6) WHERE id=?`,
        [migrationId],
      );
      return { id: migrationId, status: 'ROLLED_BACK', rollbackLog };
    });
  } finally {
    await conn.end();
  }
}
