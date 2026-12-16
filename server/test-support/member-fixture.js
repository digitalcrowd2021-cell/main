import mysql from 'mysql2/promise';
import express from 'express';
import crypto from 'node:crypto';
import http from 'node:http';
import { config } from '../src/config.js';

// Run in a dedicated Node process. Copy table definitions only. Never seed,
// migrate, or write to the configured database.
export async function createFixture(port = 0, { schemaOnly = false } = {}) {
  if (!['localhost', '127.0.0.1'].includes(config.db.host)) throw Error('Local MySQL required');
  const source = config.db.database;
  const name = 'unity_auth_test_' + crypto.randomBytes(8).toString('hex');
  const admin = await mysql.createConnection(config.db);
  await admin.query('CREATE DATABASE ??', [name]);
  let db;
  let server;
  async function close() {
    if (server) await new Promise((resolve) => server.close(resolve));
    if (db) await db.pool.end();
    await admin.query('DROP DATABASE ??', [name]);
    await admin.end();
  }
  try {
    const tables = [
      'users',
      'user_roles',
      'roles',
      'permissions',
      'role_permissions',
      'system_settings',
      'audit_logs',
      'members',
      'societies',
      'member_kyc',
      'member_nominees',
      'member_password_resets',
      'savings_accounts',
      'savings_transactions',
      'fund_transfer_settings',
      'member_transfer_limits',
      'member_mpin',
      'fund_transfers',
      'transaction_notifications',
      'member_device_tokens',
      'member_qr_codes',
      'notification_settings',
      'notification_templates',
      'scheduled_reminders',
      'loan_applications',
      'loan_products',
      'member_beneficiaries',
      'member_consents',
      'loan_repayments',
      'deposit_accounts',
      'deposit_products',
    ];
    if (schemaOnly) tables.push('journal_entries', 'journal_lines', 'numbering_series', 'account_heads', 'loan_schedules', 'deposit_transactions');
    for (const table of tables) await admin.query('CREATE TABLE ??.?? LIKE ??.??', [name, table, source, table]);
    config.db.database = name;
    config.jwt.memberSecret = crypto.randomBytes(32).toString('hex');
    config.jwt.secret = crypto.randomBytes(32).toString('hex');
    db = await import('../src/db.js');
    if ((await db.queryOne('SELECT DATABASE() AS db')).db !== name) throw Error('Unexpected database');
    const { migrateMemberSessions } = await import('../src/services/migrate-production-modules.js');
    await migrateMemberSessions();
    await migrateMemberSessions();
    const { migrateNotificationsAndQr } = await import('../src/services/migrate-notifications-qr.js');
    await migrateNotificationsAndQr();
    if (schemaOnly) return { db, close };
    const { hashPassword, requireAuth } = await import('../src/lib/auth.js');
    const { errorHandler } = await import('../src/lib/http.js');
    const society = crypto.randomUUID();
    const password = crypto.randomBytes(16).toString('hex');
    const hash = await hashPassword(password);
    const accounts = [];
    for (let i = 0; i < 2; i++) {
      const id = crypto.randomUUID();
      const mobile = String(crypto.randomInt(6000000000, 9999999999));
      const savings = crypto.randomUUID();
      await db.execute(
        `INSERT INTO members
        (id,society_id,member_number,full_name,mobile,password_hash,joined_date,status,must_change_password)
        VALUES (?,?,?,?,?,?,CURDATE(),'active',0)`,
        [id, society, 'TEST-' + i, 'Test Member ' + i, mobile, hash],
      );
      await db.execute(
        `INSERT INTO savings_accounts (id,member_id,account_number,opened_date,status)
        VALUES (?,?,?,CURDATE(),'active')`,
        [savings, id, 'TEST-' + i],
      );
      accounts.push({ id, mobile, savings });
    }
    const staff = crypto.randomUUID();
    const email = staff + '@example.invalid';
    await db.execute(
      'INSERT INTO users (id,society_id,email,full_name,password_hash,is_active) VALUES (?,?,?,?,?,1)',
      [staff, society, email, 'Test Admin', hash],
    );
    await db.execute("INSERT INTO user_roles (id,user_id,role_code) VALUES (?,?,'super_admin')", [
      crypto.randomUUID(),
      staff,
    ]);
    const app = express();
    app.use(express.json());
    app.use('/api/member-auth', (await import('../src/routes/member-auth.routes.js')).default);
    app.use('/api/member', (await import('../src/routes/member-portal.routes.js')).default);
    app.use('/api/member', (await import('../src/routes/compliance.routes.js')).memberConsentRouter);
    app.use('/api/member', (await import('../src/routes/member-transfer.routes.js')).default);
    app.use('/api/auth', (await import('../src/routes/auth.routes.js')).default);
    app.use('/api/members', requireAuth, (await import('../src/routes/members.routes.js')).default);
    app.use(errorHandler);
    if (port)
      app.use((req, res) => {
        const proxy = http.get('http://127.0.0.1:5189' + req.originalUrl, { headers: req.headers }, (upstream) => {
          res.writeHead(upstream.statusCode, upstream.headers);
          upstream.pipe(res);
        });
        proxy.on('error', () => res.sendStatus(503));
      });
    server = app.listen(port, '127.0.0.1');
    await new Promise((resolve, reject) => server.once('listening', resolve).once('error', reject));
    return { db, accounts, password, email, base: 'http://127.0.0.1:' + server.address().port + '/api', close };
  } catch (error) {
    await close();
    throw error;
  }
}
