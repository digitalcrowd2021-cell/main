// Only run from a disposable server copy. Never create or prune real backups.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFixture } from './member-fixture.js';
import { config } from '../src/config.js';

process.env.OFFSITE_BACKUP_DIR = '';
process.env.BACKUP_NOTIFY_EMAIL = '';
process.env.UNITY_TEST_BACKUP_DIR = mkdtempSync(join(tmpdir(),'unity-restore-'));
const source = config.db.database;
const f = await createFixture(0,{memberFeatures:true});
try {
  assert.match(config.db.database,/^unity_auth_test_[a-f0-9]+$/);
  const svc = await import('../src/services/backup.service.js');
  assert.equal(svc.BACKUP_DIR,process.env.UNITY_TEST_BACKUP_DIR);
  const { execute, queryOne } = f.db;
  await f.db.query('CREATE TABLE backup_verification_logs LIKE ??.backup_verification_logs',[source]);
  await execute('UPDATE savings_accounts SET balance=0');
  await execute('CREATE TABLE test_parent (id INT PRIMARY KEY) ENGINE=InnoDB');
  await execute('CREATE TABLE test_child (id INT PRIMARY KEY, FOREIGN KEY(id) REFERENCES test_parent(id)) ENGINE=InnoDB');
  const clean = await svc.createDatabaseBackup();
  const file = svc.getBackupPath(clean.filename);
  const sql = readFileSync(file,'utf8');
  writeFileSync(file,sql.slice(0,-30));
  assert.equal((await svc.verifyBackupIntegrity(clean.filename)).ok,false);
  writeFileSync(file,sql);
  await assert.rejects(svc.restoreDatabaseBackup({filename:clean.filename,sqlContent:sql+' '}),/differs/);
  const valid = await svc.testIsolatedStagingRestore(clean.filename);
  assert.equal(valid.ok,true);
  assert.equal((await queryOne('SELECT COUNT(*) n FROM backup_verification_logs WHERE reconciliation_passed=1')).n,1);
  assert.equal((await queryOne('SELECT COUNT(*) n FROM backup_verification_logs WHERE is_verified=0')).n,1);
  console.log('PASS valid staging, truncated and changed input');
  await execute(`INSERT INTO correction_history
    (id,society_id,correction_number,module,action_type,record_id,member_id,reason,super_admin_id)
    SELECT UUID(),society_id,'TEST','share_capital','share_allocation_adjust',UUID(),UUID(),'Test',id FROM users LIMIT 1`);
  const blocked = spawnSync(process.execPath,['scripts/clean-database.js','--confirm'], {
    env:{...process.env,DB_NAME:config.db.database}, encoding:'utf8'
  });
  assert.match(blocked.stderr,/Cleanup blocked/);
  const session = await f.db.pool.getConnection();
  try {
    await session.query('SET FOREIGN_KEY_CHECKS=0');
    await session.query('INSERT INTO test_child VALUES (1)');
  } finally { session.destroy(); }
  const bad = await svc.createDatabaseBackup(null,true);
  const failed = await svc.testIsolatedStagingRestore(bad.filename);
  assert.equal(failed.ok,false);
  assert.ok(failed.reconciliation.problems.some(issue => issue.startsWith('Missing parent for test_child')));
  await execute('DELETE FROM test_child');
  assert.equal(Number(failed.reconciliation.corrections[0].review_count),1);
  await assert.rejects(svc.restoreDatabaseBackup({filename:bad.filename}),/staging reconciliation/);
  assert.equal((await queryOne('SELECT COUNT(*) n FROM correction_history')).n,1);
  console.log('PASS orphaned correction blocks reset and restore');
  await execute('DELETE FROM correction_history');
  await execute("UPDATE societies SET name='Before restore'");
  await execute(`CREATE TRIGGER fail_test BEFORE INSERT ON users FOR EACH ROW
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Test copy failure'`);
  await new Promise(resolve=>setTimeout(resolve,1100));
  await assert.rejects(svc.restoreDatabaseBackup({filename:clean.filename}),/Test copy failure/);
  assert.equal((await queryOne('SELECT name FROM societies')).name,'Before restore');
  await execute('DROP TRIGGER fail_test');
  await new Promise(resolve=>setTimeout(resolve,1100));
  await svc.restoreDatabaseBackup({filename:clean.filename});
  assert.equal((await queryOne('SELECT name FROM societies')).name,'Unity Test');
  console.log('PASS rollback on failed copy and successful restore');
} finally {
  await f.close();
}
