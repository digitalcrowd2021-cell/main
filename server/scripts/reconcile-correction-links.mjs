import { correctionLinks } from '../src/services/correction-links.js';
// Aggregate only. Exit 2 means finance review is needed, 1 means the check failed.
import mysql from 'mysql2/promise';
import { config } from '../src/config.js';

let db;
try {
  db = await mysql.createConnection({ ...config.db, multipleStatements: false });
  await db.query('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY');
  const rows = await correctionLinks(db);
  console.log(JSON.stringify(rows, null, 2));
  if (rows.some(row => Number(row.review_count)>0)) process.exitCode = 2;
} catch (error) {
  console.error('Correction reconciliation failed', error.code || 'unknown error');
  process.exitCode = 1;
} finally {
  await db?.end();
}
