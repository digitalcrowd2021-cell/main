import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import mysql from 'mysql2/promise';
import { config } from './src/config.js';

test('startup rejects missing tables, missing role seeds and failed migrations before readiness', async t => {
  assert.ok(['127.0.0.1', 'localhost'].includes(config.db.host));
  const admin = await mysql.createConnection(config.db);
  const name = 'unity_startup_test_' + randomUUID().replaceAll('-', '');
  const source = config.db.database;
  await admin.query('CREATE DATABASE ??', [name]);
  config.db.database = name;
  const db = await import('./src/db.js');
  t.after(async () => {
    await db.pool.end();
    await admin.query('DROP DATABASE ??', [name]);
    await admin.end();
  });
  assert.equal((await db.queryOne('SELECT DATABASE() AS db')).db, name);
  const { prepareDatabase } = await import('./src/services/startup.js');
  await assert.rejects(prepareDatabase(), { code: 'ER_NO_SUCH_TABLE' });
  const [tables] = await admin.query(
    "SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA=? AND TABLE_TYPE='BASE TABLE'", [source]);
  for (const table of tables) await admin.query('CREATE TABLE ??.?? LIKE ??.??', [name, table.name, source, table.name]);
  await assert.rejects(prepareDatabase(), /Missing base roles/);
  for (const role of ['super_admin','society_admin','manager','accountant','cashier','loan_officer','staff']) {
    await db.execute('INSERT INTO roles (code,name) VALUES (?,?)', [role, role]);
  }
  let continued = false;
  await assert.rejects(prepareDatabase([async function requiredMigration() { throw new Error('fixture failure'); },
    async () => { continued = true; }]), /requiredMigration failed/);
  assert.equal(continued, false);
  await prepareDatabase();
  await prepareDatabase();
});
