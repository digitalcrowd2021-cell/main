import mysql from 'mysql2/promise';
import express from 'express';
import crypto from 'node:crypto';
import http from 'node:http';
import { config } from '../src/config.js';

// Run in a dedicated Node process. Copy table definitions only. Never seed,
// migrate, or write to the configured database.
export async function createFixture(port = 0, { schemaOnly = false, memberFeatures = false } = {}) {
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
      'financial_period_locks',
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
    if (schemaOnly || memberFeatures) tables.push('journal_entries', 'journal_lines', 'numbering_series', 'account_heads', 'loan_schedules', 'deposit_transactions');
    if (memberFeatures) tables.push('branches', 'member_documents', 'transfer_security_logs', 'mpin_transfer_authorizations');
    if (memberFeatures) tables.push('collection_batches', 'share_transactions', 'share_accounts', 'share_certificates', 'correction_history', 'transfer_disputes', 'loan_disbursements', 'loan_guarantors', 'loan_documents', 'expenses', 'wallet_bank_transfers');
    for (const table of tables) await admin.query('CREATE TABLE ??.?? LIKE ??.??', [name, table, source, table]);
    config.db.database = name;
    config.jwt.memberSecret = crypto.randomBytes(32).toString('hex');
    config.jwt.secret = crypto.randomBytes(32).toString('hex');
    db = await import('../src/db.js');
    if ((await db.queryOne('SELECT DATABASE() AS db')).db !== name) throw Error('Unexpected database');
    const { migrateMemberSessions } = await import('../src/services/migrate-production-modules.js');
    const { migrateIntroducer } = await import('../src/services/migrate-introducer.js');
    if (!memberFeatures) await migrateIntroducer();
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
    app.use('/api', express.json());
    if (memberFeatures) {
      const { migrateIdCards } = await import('../src/services/migrate-id-cards.js');
      const { migrateMembershipFees } = await import('../src/services/migrate-membership-fees.js');
      await db.execute("INSERT INTO societies (id,name,registration_number,working_days,holidays,interest_config) VALUES (?,'Unity Test','TEST','[]','[]','{}')", [society]);
      await migrateIntroducer();
      await migrateIntroducer();
      await migrateIdCards();
      await migrateMembershipFees();
      await db.execute("INSERT INTO account_heads (id,society_id,code,name,account_type) VALUES (UUID(),?,'2000','Savings','liability'),(UUID(),?,'4100','Fees','income')", [society, society]);
      await db.execute("INSERT INTO fund_transfer_settings (id,society_id,charge_type,charge_value,require_mpin) VALUES (UUID(),?,'flat',2,0)", [society]);
      await db.execute("UPDATE savings_accounts SET balance=2000 WHERE member_id=?", [accounts[0].id]);
      app.use('/api/verify', (await import('../src/routes/verify.routes.js')).default);
      app.use('/api/accounting', requireAuth, (await import('../src/routes/accounting.routes.js')).default);
      app.use('/api/wallet', requireAuth, (await import('../src/routes/wallet.routes.js')).default);
      app.use('/api/expenses', requireAuth, (await import('../src/routes/expenses.routes.js')).default);
      app.use('/api/ca-audit', requireAuth, (await import('../src/routes/ca-audit.routes.js')).default);
      app.use('/api/admin/notifications', requireAuth, (await import('../src/routes/admin-notifications.routes.js')).default);
      app.use('/api/deposits', requireAuth, (await import('../src/routes/deposits.routes.js')).default);
      app.use('/api/dashboard', requireAuth, (await import('../src/routes/dashboard.routes.js')).default);
      app.use('/api/society', requireAuth, (await import('../src/routes/society.routes.js')).default);
      app.use('/api/loans', requireAuth, (await import('../src/routes/loans.routes.js')).default);
      app.use('/api/collections', requireAuth, (await import('../src/routes/collections.routes.js')).default);
      app.use('/api/savings', requireAuth, (await import('../src/routes/savings.routes.js')).default);
      app.use('/api/reports', requireAuth, (await import('../src/routes/reports.routes.js')).default);
      app.use('/api/audit', requireAuth, (await import('../src/routes/audit.routes.js')).default);
      app.use('/api/rbac', requireAuth, (await import('../src/routes/rbac.routes.js')).default);
      app.use('/api/ledger', requireAuth, (await import('../src/routes/ledger.routes.js')).default);
      app.use('/api/shares', requireAuth, (await import('../src/routes/shares.routes.js')).default);
      app.use('/api/date-edit', requireAuth, (await import('../src/routes/date-edit.routes.js')).default);
      app.use('/api/correction-centre', requireAuth, (await import('../src/routes/correction-centre.routes.js')).default);
      app.use('/api/admin', requireAuth, (await import('../src/routes/admin-transfers.routes.js')).default);
      app.use('/api/membership-fees', requireAuth, (await import('../src/routes/membership-fees.routes.js')).default);
    }
    app.use('/api/member-auth', (await import('../src/routes/member-auth.routes.js')).default);
    app.use('/api/member', (await import('../src/routes/member-portal.routes.js')).default);
    app.use('/api/member', (await import('../src/routes/compliance.routes.js')).memberConsentRouter);
    app.use('/api/member', (await import('../src/routes/member-transfer.routes.js')).default);
    app.use('/api/auth', (await import('../src/routes/auth.routes.js')).default);
    app.use('/api/members', requireAuth, (await import('../src/routes/members.routes.js')).default);
    app.use(errorHandler);
    if (port)
      app.use((req, res) => {
        const proxy = http.request('http://127.0.0.1:5189' + req.originalUrl, { method: req.method, headers: req.headers }, (upstream) => {
          res.writeHead(upstream.statusCode, upstream.headers);
          upstream.pipe(res);
        });
        proxy.on('error', () => res.sendStatus(503));
        req.pipe(proxy);
      });
    server = app.listen(port, '127.0.0.1');
    await new Promise((resolve, reject) => server.once('listening', resolve).once('error', reject));
    return { db, accounts, password, email, base: 'http://127.0.0.1:' + server.address().port + '/api', close };
  } catch (error) {
    await close();
    throw error;
  }
}
