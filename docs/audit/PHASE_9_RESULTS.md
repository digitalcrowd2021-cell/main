# Phase 9 — Cleanup and restore safeguards

19 December 2026. Local changes tested on a disposable MariaDB instance. No configured application database or historical SQL file was opened for restoration or modified.

## Findings

The cleanup command deleted members, accounts, audit logs and journals with foreign key checks disabled while leaving correction history behind. This can produce the pattern seen in Phase 8. The two snapshots do not establish which operation ran. The restore route previously accepted SQL directly, and the staging check accepted offsetting voucher errors if total debits and credits matched.

## Changes

- Confirmed cleanup now stops when correction history exists. Cleanup uses a transaction and discards the connection after use. Dry runs remain available.
- New backups read from one consistent snapshot. Verification requires the completion marker and the SHA-256 value from server metadata. Uploaded SQL must match the server file and filename exactly.
- Each rehearsal creates its own staging schema. Checks cover matching InnoDB tables and columns, society identity, declared foreign keys, individual vouchers, member accounts and transactions, savings and share totals by member, and the correction types covered in Phase 8.
- A failed rehearsal blocks replacement. A successful rehearsal precedes a safety backup and transactional row replacement. The destination schema is preserved. Refresh tokens and push device registrations are cleared.

## Test evidence

On an isolated test instance, server/test-support/restore-integration.mjs passed with NODE_ENV=test. Tests covered invalid file content, truncation, verification records, missing correction targets, a missing foreign key parent, blocked cleanup, rollback after a deliberate insert failure and successful restoration. All 26 Node tests passed and TypeScript reported zero errors.

## Release conditions

Keep the historical discrepancies open. Do not use cleanup to repair them. Obtain the original reset or restore logs and authorized source records. Rehearse with an approved, representative copy before production use, including full-volume performance and recovery from interrupted service. Stop application writers and scheduled jobs for the restore window. Verify backups independently and protect both files and metadata. A matching checksum alone does not authenticate the source. Staging uses a separate schema on the configured server and requires database creation and removal privileges.

Backups lacking matching server metadata, a server copy or a compatible schema require a separately supervised recovery process. This change does not provide an offline recovery importer. The safety backup captures the pre-restore state, including any existing inconsistencies, so it may itself fail reconciliation. Preserve an independently verified recovery copy.
