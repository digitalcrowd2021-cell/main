import { applyPendingMigrations, getMigrationStatus, rollbackMigration } from '../src/services/migration-runner.js';

const args = process.argv.slice(2);
const cmd = args[0] || '--status';
const jsonOut = (obj) => console.log(JSON.stringify(obj, null, 2));

try {
  if (cmd === '--status') {
    jsonOut(await getMigrationStatus());
  } else if (cmd === '--check-pending') {
    const status = await getMigrationStatus({ readOnlyCheck: true });
    jsonOut(status);
    if (status.checksumMismatches > 0) process.exit(3);
    if (status.pendingCount > 0) process.exit(2);
  } else if (cmd === '--dry-run') {
    jsonOut(await applyPendingMigrations({ dryRun: true }));
  } else if (cmd === '--apply') {
    jsonOut(await applyPendingMigrations({ dryRun: false }));
  } else if (cmd === '--rollback') {
    const id = args[1];
    if (!id) throw new Error('Usage: node scripts/migrate.mjs --rollback <migration_id>');
    jsonOut(await rollbackMigration(id));
  } else {
    throw new Error(`Unknown command: ${cmd}. Use --status | --check-pending | --dry-run | --apply | --rollback <id>`);
  }
} catch (err) {
  console.error(JSON.stringify({ ok: false, error: err.message }));
  process.exit(1);
}
