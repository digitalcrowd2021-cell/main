# 02 — First-Time Production Bootstrap Guide (`d2ddb42` → Automated Deploy)

Because live production commit **`d2ddb42`** does **not** yet contain `UPDATE-UNITY-CREDIT-PROD.bat` or `scripts/deploy/`, use `scripts/deploy/bootstrap-first-update.ps1` for the very first upgrade.

## Tested Locally Against Isolated `d2ddb42` Clone
- Clone started at `d2ddb42` (`UPDATE-UNITY-CREDIT-PROD.bat` absent: `False`).
- `bootstrap-first-update.ps1 -DryRun` created an isolated staging worktree at the target commit, validated all 7 release launcher & migration files, exited `0`, and left the live `d2ddb42` directory **completely untouched**.

## How It Protects the Running Application
1. Checks that live project working tree is clean and target commit exists locally.
2. Uses `git worktree add --detach <StagingRoot> <TargetCommit>` — **never** overwrites the running `d2ddb42` directory during preparation or validation.
3. Validates all required launchers, scripts, and migration definitions inside `<StagingRoot>`.
4. Requires explicit operator confirmation (`BOOTSTRAP`).
5. Hands off to the staged `update-prod.ps1`, which runs Stages A–G (including fresh backup, off-host encrypted recovery attestation, isolated restore verification, online migration, activation, and dynamic financial reconciliation).
6. Cleans up the temporary staging worktree in `finally`.
