import { queryOne } from '../db.js';
import { forbidden, wrap } from './http.js';

// Legacy unassigned staff can only be resolved in a single-society installation.
export const resolveSociety = wrap(async (req, _res, next) => {
  if (!req.user.society_id) {
    const row = await queryOne('SELECT MIN(id) AS id FROM societies HAVING COUNT(*) = 1');
    if (!row?.id) throw forbidden('A society assignment is required');
    req.user.society_id = row.id;
  }
  next();
});

// Journals have no branch key. A member or creator's current branch cannot
// establish the branch of both sides of a historical posting.
export function requireSocietyBooks(req, _res, next) {
  if (!req.user?.society_id || req.user.branch_id) {
    return next(forbidden('Society-wide access is required for these books.'));
  }
  next();
}
