import { query, queryOne, execute, transaction } from '../db.js';
import { newId, money } from '../lib/util.js';
import { nextSeriesNumber } from './core.js';

export async function migrateLoanDisbursements() {
  console.log('[migrate] checking loan disbursements schema & historical data...');

  await execute(`
    CREATE TABLE IF NOT EXISTS loan_disbursements (
      id                  CHAR(36)      NOT NULL,
      society_id          CHAR(36)      NOT NULL,
      application_id      CHAR(36)      NOT NULL,
      member_id           CHAR(36)      NOT NULL,
      disbursement_number VARCHAR(50)   NOT NULL,
      amount              DECIMAL(18,2) NOT NULL,
      payment_mode        VARCHAR(20)   NOT NULL DEFAULT 'cash',
      txn_date            DATE          NOT NULL,
      status              VARCHAR(20)   NOT NULL DEFAULT 'completed',
      idempotency_key     VARCHAR(120)  DEFAULT NULL,
      reference_no        VARCHAR(100)  DEFAULT NULL,
      failure_reason      TEXT          DEFAULT NULL,
      journal_entry_id    CHAR(36)      DEFAULT NULL,
      remarks             TEXT          DEFAULT NULL,
      disbursed_by        CHAR(36)      DEFAULT NULL,
      created_at          DATETIME(6)   NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      updated_at          DATETIME(6)   NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
      PRIMARY KEY (id),
      UNIQUE KEY uq_loan_disb_number (society_id, disbursement_number),
      UNIQUE KEY uq_loan_disb_idempotency (idempotency_key),
      KEY ix_loan_disb_app (application_id),
      KEY ix_loan_disb_member (member_id),
      KEY ix_loan_disb_status (status),
      KEY ix_loan_disb_date (txn_date),
      CONSTRAINT fk_loan_disb_society FOREIGN KEY (society_id) REFERENCES societies (id) ON DELETE CASCADE,
      CONSTRAINT fk_loan_disb_app FOREIGN KEY (application_id) REFERENCES loan_applications (id) ON DELETE CASCADE,
      CONSTRAINT fk_loan_disb_member FOREIGN KEY (member_id) REFERENCES members (id) ON DELETE CASCADE,
      CONSTRAINT fk_loan_disb_journal FOREIGN KEY (journal_entry_id) REFERENCES journal_entries (id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  const remCol = await queryOne(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'loan_applications' AND COLUMN_NAME = 'remaining_disbursement_amount'`,
  );
  if (!remCol) {
    await execute(
      `ALTER TABLE loan_applications ADD COLUMN remaining_disbursement_amount DECIMAL(18,2) DEFAULT NULL AFTER disbursed_amount`,
    );
  }

  await execute(`
    INSERT INTO numbering_series (id, society_id, series_key, label, prefix, next_number, padding, created_at, updated_at)
    SELECT UUID(), s.id, 'loan_disbursement', 'Loan Disbursements', 'LDB-', 1, 6, NOW(6), NOW(6)
      FROM societies s
     WHERE NOT EXISTS (
       SELECT 1 FROM numbering_series ns WHERE ns.society_id = s.id AND ns.series_key = 'loan_disbursement'
     )
  `);

  await transaction(async (tx) => {
    const apps = await tx.query(`SELECT * FROM loan_applications FOR UPDATE`);

    for (const app of apps) {
      const existingDisbs = await tx.query(
        `SELECT id, amount, status FROM loan_disbursements WHERE application_id = ?`,
        [app.id],
      );

      if (existingDisbs.length === 0) {
        const legacyDisb = app.disbursed_amount != null ? money(app.disbursed_amount) : 0;
        const approved = app.approved_amount != null ? money(app.approved_amount) : null;

        if (['disbursed', 'active', 'closed', 'partially_disbursed'].includes(app.status) && legacyDisb > 0) {
          if (approved == null || approved <= 0) {
            console.warn(
              `[migrate] anomaly: loan ${app.application_number} (${app.id}) has disbursed_amount=${legacyDisb} without approved_amount; skipping backfill`,
            );
            continue;
          }
          if (legacyDisb > approved) {
            console.warn(
              `[migrate] anomaly: loan ${app.application_number} (${app.id}) has disbursed_amount=${legacyDisb} > approved_amount=${approved}; skipping backfill`,
            );
            continue;
          }

          const disbNum = await nextSeriesNumber(tx, app.society_id, 'loan_disbursement');
          const txnDate =
            app.disbursed_date instanceof Date
              ? app.disbursed_date.toISOString().slice(0, 10)
              : app.disbursed_date ||
                (app.applied_date instanceof Date ? app.applied_date.toISOString().slice(0, 10) : app.applied_date);

          await tx.execute(
            `INSERT INTO loan_disbursements
              (id, society_id, application_id, member_id, disbursement_number, amount, payment_mode, txn_date, status, journal_entry_id, remarks, disbursed_by, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'completed', ?, ?, ?, NOW(6), NOW(6))`,
            [
              newId(),
              app.society_id,
              app.id,
              app.member_id,
              disbNum,
              legacyDisb,
              app.disbursement_mode || 'cash',
              txnDate,
              app.disbursement_journal_id || null,
              app.disbursement_remarks || 'Historical disbursement migrated safely',
              app.disbursed_by || null,
            ],
          );

          const remaining = money(Math.max(0, approved - legacyDisb));
          const nextStatus =
            app.status === 'closed'
              ? 'closed'
              : legacyDisb < approved
                ? 'partially_disbursed'
                : 'disbursed';

          await tx.execute(
            `UPDATE loan_applications SET remaining_disbursement_amount = ?, status = ? WHERE id = ?`,
            [remaining, nextStatus, app.id],
          );
          continue;
        }

        if (['approved', 'disbursed', 'partially_disbursed'].includes(app.status) && approved != null && legacyDisb <= 0) {
          await tx.execute(
            `UPDATE loan_applications SET status = 'approved', disbursed_amount = 0.00, remaining_disbursement_amount = ? WHERE id = ?`,
            [approved, app.id],
          );
        } else if (['submitted', 'pending', 'under_review', 'rejected'].includes(app.status)) {
          if (app.disbursed_amount == null || app.remaining_disbursement_amount != null) {
            await tx.execute(
              `UPDATE loan_applications SET disbursed_amount = COALESCE(disbursed_amount, 0.00), remaining_disbursement_amount = NULL WHERE id = ?`,
              [app.id],
            );
          }
        }
      } else {
        const completedTotal = money(
          existingDisbs.reduce((sum, d) => (d.status === 'completed' ? sum + Number(d.amount) : sum), 0),
        );
        const approved = app.approved_amount != null ? money(app.approved_amount) : null;
        const remaining = approved != null ? money(Math.max(0, approved - completedTotal)) : null;
        if (
          money(app.disbursed_amount ?? 0) !== completedTotal ||
          (remaining != null && money(app.remaining_disbursement_amount ?? -1) !== remaining)
        ) {
          await tx.execute(
            `UPDATE loan_applications SET disbursed_amount = ?, remaining_disbursement_amount = ? WHERE id = ?`,
            [completedTotal, remaining, app.id],
          );
        }
      }
    }
  });
}
