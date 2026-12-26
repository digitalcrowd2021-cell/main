import { assertDatabaseReachable, query } from '../db.js';
import { migrateNotificationsAndQr } from './migrate-notifications-qr.js';
import { migrateExpenses } from './migrate-expenses.js';
import { migrateLoanDisbursements } from './migrate-loan-disbursements.js';
import { migrateMembershipFees } from './migrate-membership-fees.js';
import { migrateFundTransfers } from './migrate-fund-transfers.js';
import { migrateProductionModules } from './migrate-production-modules.js';
import { migrateCaUpgrade } from './migrate-ca-upgrade.js';
import { migrateSavingsVerification } from './migrate-savings-verification.js';
import { migrateIdCards } from './migrate-id-cards.js';
import { migrateIntroducer } from './migrate-introducer.js';
import { migrateWalletTransfers } from './migrate-wallet-transfers.js';
import { migrateCorrectionCentre } from './migrate-correction-centre.js';
import { migrateAppVersion } from './migrate-app-version.js';
import { migratePerformanceIndexes } from './migrate-performance-indexes.js';
import { migrateStaffEmiNotifications } from './migrate-staff-emi-notifications.js';
import { migrateEmiRounding } from './migrate-emi-rounding.js';
import { migrateExpensesUpgrade } from './migrate-expenses-upgrade.js';
import { migrateUcs } from './migrate-ucs.js';
import { migrateSavingsMonthlyReports } from './migrate-savings-monthly-reports.js';
import { migrateAdvertisements } from './migrate-advertisements.js';

const migrations = [
  migrateExpenses,
  migrateLoanDisbursements,
  migrateMembershipFees,
  migrateFundTransfers,
  migrateProductionModules,
  migrateCaUpgrade,
  migrateSavingsVerification,
  migrateIntroducer,
  migrateIdCards,
  migrateWalletTransfers,
  migrateNotificationsAndQr,
  migrateCorrectionCentre,
  migrateAppVersion,
  migratePerformanceIndexes,
  migrateStaffEmiNotifications,
  migrateEmiRounding,
  migrateExpensesUpgrade,
  migrateUcs,
  migrateSavingsMonthlyReports,
  migrateAdvertisements,
];

// The expense and CA migrations insert grants referencing these existing roles.
export async function prepareDatabase(steps = migrations) {
  await assertDatabaseReachable();
  const roles = await query('SELECT code FROM roles');
  const seeded = new Set(roles.map(role => role.code));
  const missing = ['super_admin', 'society_admin', 'manager', 'accountant'].filter(code => !seeded.has(code));
  if (missing.length) throw new Error(`Missing base roles: ${missing.join(', ')}. Apply the role seed before startup.`);
  for (const migrate of steps) {
    try {
      await migrate();
    } catch (error) {
      throw new Error(`${migrate.name} failed (${error.code || 'migration error'})`, { cause: error });
    }
  }
}
