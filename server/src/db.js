import mysql from 'mysql2/promise';
import { config } from './config.js';

export const pool = mysql.createPool({
  ...config.db,
  waitForConnections: true,
  connectionLimit: 20,
  enableKeepAlive: true,
  keepAliveInitialDelay: 10000,
  connectTimeout: 10000,
  namedPlaceholders: false,
  dateStrings: ['DATE'],
  timezone: '+05:30',
  decimalNumbers: true,
  multipleStatements: false,
});

/** Run a SELECT and return rows. */
export async function query(sql, params = []) {
  const [rows] = await pool.query(sql, params);
  return rows;
}

/** Run a SELECT and return the first row (or null). */
export async function queryOne(sql, params = []) {
  const rows = await query(sql, params);
  return rows[0] ?? null;
}

/** Run an INSERT/UPDATE/DELETE. */
export async function execute(sql, params = []) {
  const [result] = await pool.execute(sql, params);
  return result;
}

/**
 * Run `fn` inside a single transaction. Replaces the transactional guarantees
 * the PostgreSQL SECURITY DEFINER functions used to provide.
 * `fn` receives a connection wrapper with query/queryOne/execute helpers.
 */
export async function transaction(fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const tx = {
      raw: conn,
      async query(sql, params = []) {
        const [rows] = await conn.query(sql, params);
        return rows;
      },
      async queryOne(sql, params = []) {
        const [rows] = await conn.query(sql, params);
        return rows[0] ?? null;
      },
      async execute(sql, params = []) {
        const [result] = await conn.query(sql, params);
        return result;
      },
    };
    const result = await fn(tx);
    await conn.commit();
    return result;
  } catch (error) {
    try {
      await conn.rollback();
    } catch {
      /* ignore */
    }
    throw error;
  } finally {
    conn.release();
  }
}

export async function assertDatabaseReachable() {
  const conn = await pool.getConnection();
  try {
    await conn.query('SELECT 1');
  } finally {
    conn.release();
  }
}
