# 05 — Exact Production Deployment Commands (`DESKTOP-MO77NK8`)

> **DO NOT EXECUTE UNTIL EXPLICITLY APPROVED.**

## Step 1 — Push Approved Release (From `DESKTOP-HKMJFS4`, After Approval)
```powershell
cd D:\Usama\main
git push -u origin release/phase3c-automated-deploy
```
*(Or merge `release/phase3c-automated-deploy` into `main` first via PR / fast-forward.)*

## Step 2 — Prepare Config on `DESKTOP-MO77NK8`
```powershell
cd "C:\Users\UNITY SERVER PC\Desktop\UNITY SERVER DATA\Cooperative Harmony (2)"
git status
git fetch origin
```
Copy `scripts\deploy\deploy-config.example.json` (from the staged release) to `scripts\deploy\deploy-config.json` and confirm:
- `expectedHostname`: `"DESKTOP-MO77NK8"`
- `expectedProjectPath`: `"C:\\Users\\UNITY SERVER PC\\Desktop\\UNITY SERVER DATA\\Cooperative Harmony (2)"`
- `expectedDbName`: `"cooperative_society"`
- `expectedMariaDbMajorMinor`: `"10.4"`
- `recoveryMode`: `"manual_attestation"`
- `encryptedRecoveryHost`: `"DESKTOP-79S87OI"`
- `encryptedRecoveryPath`: `"F:\\UnityRecovery_OffHost"`

## Step 3 — First-Time Bootstrap (From `d2ddb42`, Using Staged Script)
Extract `scripts\deploy\bootstrap-first-update.ps1` from `origin/release/phase3c-automated-deploy` to a temp path (never overwriting the running directory!), then run:
```powershell
git show origin/release/phase3c-automated-deploy:scripts/deploy/bootstrap-first-update.ps1 > "$env:TEMP\bootstrap-first-update.ps1"
powershell -NoProfile -ExecutionPolicy Bypass -File "$env:TEMP\bootstrap-first-update.ps1" -LiveProjectRoot "C:\Users\UNITY SERVER PC\Desktop\UNITY SERVER DATA\Cooperative Harmony (2)" -TargetCommit <FINAL_RELEASE_COMMIT> -DryRun
```
After verifying the dry-run passes and scheduling a low-traffic window, re-run without `-DryRun` (type `BOOTSTRAP`, `YES`, and `OFFHOST-VERIFIED` after copying the encrypted backup to `DESKTOP-79S87OI\F:\UnityRecovery_OffHost`).

## Step 4 — All Future Deployments & Restarts
- Normal restart: `START-UNITY-CREDIT-PROD.bat`
- Future update: `UPDATE-UNITY-CREDIT-PROD.bat -TargetCommit <APPROVED_COMMIT>`
- Emergency rollback: `ROLLBACK-UNITY-CREDIT-PROD.bat`
