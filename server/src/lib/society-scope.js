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
