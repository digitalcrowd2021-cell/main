# Unity Credit — Production Backup & Disaster Recovery (DR) Runbook

## 1. Recovery Objectives

| Metric | Target | Enforcement Mechanism |
| --- | --- | --- |
| **RPO (Recovery Point Objective)** | **15 minutes** | Scheduled automated backups + MySQL binary log (`log_bin=ROW`) PITR replay |
| **RTO (Recovery Time Objective)** | **2 hours** | Automated SQL restore (`POST /api/backup/restore` or `mysql` CLI), PM2 process manager restart, Cloudflare Tunnel verification |

---

## 2. Backup Architecture

1. **Automated & On-Demand Full Backups (`server/src/services/backup.service.js`)**:
   - Stored in `server/backups/backup-YYYYMMDD-HHMMSS.sql`.
   - Companion SHA-256 digest written to `<filename>.sha256` and `<filename>.meta.json`.
   - Pre-restore safety snapshot (`safety-YYYYMMDD-HHMMSS.sql`) is automatically created before any restore operation.
2. **Encrypted Off-Server Copy (Optional / Production Required)**:
   - Configure `OFFSITE_BACKUP_DIR` (mounted NFS/S3/rsync/off-server volume) and `BACKUP_ENCRYPTION_KEY` (>= 16 chars) in `server/.env`.
   - Backups are encrypted using **AES-256-GCM** (`<filename>.enc`, layout: `12-byte IV || 16-byte AuthTag || ciphertext`) before writing off-server.
3. **Completion Alerts**:
   - Configure `BACKUP_NOTIFY_EMAIL` and SMTP env vars in `server/.env` to receive automated backup completion emails via the Module 1 notification queue.

---

## 3. MySQL Binary Logging & Point-in-Time Recovery (PITR)

Verify current PITR readiness via Admin Backup UI (`GET /api/backup/dr-status`) or SQL:
```sql
SHOW VARIABLES LIKE 'log_bin%';
SHOW VARIABLES LIKE 'binlog_format';
```

### Enabling PITR in Production (`my.ini` / `my.cnf`)
Under `[mysqld]`:
```ini
server-id = 1
log_bin = mysql-bin
binlog_format = ROW
binlog_expire_logs_seconds = 604800
sync_binlog = 1
```
Restart MySQL after updating configuration.

### Performing Point-in-Time Recovery
1. Identify the last verified full backup prior to the incident (`POST /api/backup/verify/:file`).
2. Restore the full backup into a staging database first (`POST /api/backup/test-restore/:file`) to confirm SHA-256 and ledger balance (`SUM(debit) = SUM(credit)`).
3. Restore the full backup to production, then replay binary logs up to the target timestamp:
   ```bash
   mysqlbinlog --stop-datetime="YYYY-MM-DD HH:MM:SS" /path/to/mysql-bin.00000X | mysql -u root -p cooperative_society
   ```

---

## 4. Isolated Staging Restore & Financial Reconciliation Drill

Run before every major release and monthly in production:
1. Trigger `POST /api/backup/test-restore/:file` (or click **Test Staging Restore** in Admin -> Backup & Restore).
2. The service:
   - Verifies SHA-256 integrity of the `.sql` archive.
   - Creates temporary isolated database `cooperative_society_dr_test`.
   - Imports the full dump.
   - Verifies row counts for `members`, `savings_accounts`, `savings_transactions`, `fund_transfers`, `journal_entries`, `journal_lines`, `numbering_series`.
   - Reconciles `ROUND(SUM(debit), 2) == ROUND(SUM(credit), 2)` in `journal_lines` and reports `savings_accounts` total balance.
   - Drops `cooperative_society_dr_test` and records the outcome in `backup_verification_logs` and `audit_logs`.

---

## 5. Application & Tunnel Recovery (PM2 + Cloudflare Tunnel)

### PM2 API Recovery
```bash
# Check status
pm2 status

# Restart Unity Credit backend API
pm2 restart unity-credit-api --update-env

# View logs if startup fails
pm2 logs unity-credit-api --lines 100
```

### Cloudflare Tunnel Verification
```bash
# Check cloudflared service status
sudo systemctl status cloudflared
# Or Windows service / process check
cloudflared tunnel list

# Verify public health endpoint
curl -fsS https://unitycredit.in/api/health
```

---

## 6. Rollback & Incident Escalation

1. **Pre-Restore Safety Rollback**: If a restore introduces unexpected state, use the automatically generated `safety-*.sql` created immediately before restore.
2. **Fund Transfer Circuit Breaker**: During an incident, an authorized admin can disable live member transfers via **Fund Transfer Management -> Settings** (`fund_transfer_settings.is_enabled = false`) without affecting read-only portal access.
3. **Escalation Contacts**:
   - **System / DB Administrator**: Primary on-call for MySQL, PM2, and off-server backup vault access.
   - **Society Secretary / Compliance Officer**: Approves emergency maintenance window and member communications.
