import { Router } from 'express';
import { z } from 'zod';
import { query, queryOne, transaction } from '../db.js';
import { forbidden, parse, wrap } from '../lib/http.js';
import { clientIp, newId, parseJson, today, toJson } from '../lib/util.js';
import { defaultSocietyId, writeAudit } from '../services/core.js';

export const publicAppVersionRouter = Router();
export const adminAppVersionRouter = Router();

publicAppVersionRouter.get(
  '/public',
  wrap(async (_req, res) => {
    const societyId = await defaultSocietyId({ queryOne });
    const row = await queryOne(
      `SELECT platform, latest_version_name, latest_version_code, min_supported_version_code,
              update_mode, update_title, update_message, release_notes, play_store_url,
              reminder_interval_hours, activation_date, is_enabled
         FROM app_version_config
        WHERE society_id = ? AND platform = 'android'
        LIMIT 1`,
      [societyId],
    );
    res.json(row ?? { is_enabled: 0 });
  }),
);

adminAppVersionRouter.use((req, _res, next) => {
  const roles = req.access?.roles ?? [];
  if (!req.user || !Array.isArray(roles) || !roles.includes('super_admin')) {
    return next(forbidden('Only Super Admin is authorized to manage App Version configuration.'));
  }
  next();
});

adminAppVersionRouter.get(
  '/admin',
  wrap(async (req, res) => {
    const societyId = req.user.society_id || (await defaultSocietyId({ queryOne }));
    const [config, history] = await Promise.all([
      queryOne(`SELECT * FROM app_version_config WHERE society_id = ? AND platform = 'android' LIMIT 1`, [societyId]),
      query(
        `SELECT * FROM app_version_history WHERE society_id = ? ORDER BY created_at DESC LIMIT 100`,
        [societyId],
      ),
    ]);
    res.json({
      config,
      history: history.map((h) => ({
        ...h,
        previous_config: parseJson(h.previous_config),
        new_config: parseJson(h.new_config),
      })),
    });
  }),
);

const saveSchema = z.object({
  latest_version_name: z.string().min(1).max(40),
  latest_version_code: z.coerce.number().int().min(1),
  min_supported_version_code: z.coerce.number().int().min(1),
  update_mode: z.enum(['optional', 'mandatory']),
  update_title: z.string().min(2).max(190),
  update_message: z.string().min(5),
  release_notes: z.string().optional().nullable(),
  play_store_url: z.string().url().max(500),
  reminder_interval_hours: z.coerce.number().int().min(1).max(720),
  activation_date: z.string().optional().nullable(),
  is_enabled: z.boolean(),
  reason: z.string().min(3).optional().default('App version policy updated'),
});

adminAppVersionRouter.post(
  '/admin/save',
  wrap(async (req, res) => {
    const data = parse(saveSchema, req.body);
    const societyId = req.user.society_id || (await defaultSocietyId({ queryOne }));

    const result = await transaction(async (tx) => {
      const existing = await tx.queryOne(
        `SELECT * FROM app_version_config WHERE society_id = ? AND platform = 'android' FOR UPDATE`,
        [societyId],
      );
      const configId = existing?.id || newId();
      const actDate = data.activation_date ? data.activation_date.slice(0, 10) : today();

      if (existing) {
        await tx.execute(
          `UPDATE app_version_config
              SET latest_version_name = ?, latest_version_code = ?, min_supported_version_code = ?,
                  update_mode = ?, update_title = ?, update_message = ?, release_notes = ?,
                  play_store_url = ?, reminder_interval_hours = ?, activation_date = ?,
                  is_enabled = ?, updated_by = ?
            WHERE id = ?`,
          [
            data.latest_version_name,
            data.latest_version_code,
            data.min_supported_version_code,
            data.update_mode,
            data.update_title,
            data.update_message,
            data.release_notes ?? null,
            data.play_store_url,
            data.reminder_interval_hours,
            actDate,
            data.is_enabled ? 1 : 0,
            req.user.id,
            configId,
          ],
        );
      } else {
        await tx.execute(
          `INSERT INTO app_version_config (
             id, society_id, platform, latest_version_name, latest_version_code,
             min_supported_version_code, update_mode, update_title, update_message,
             release_notes, play_store_url, reminder_interval_hours, activation_date, is_enabled, updated_by
           ) VALUES (?, ?, 'android', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            configId,
            societyId,
            data.latest_version_name,
            data.latest_version_code,
            data.min_supported_version_code,
            data.update_mode,
            data.update_title,
            data.update_message,
            data.release_notes ?? null,
            data.play_store_url,
            data.reminder_interval_hours,
            actDate,
            data.is_enabled ? 1 : 0,
            req.user.id,
          ],
        );
      }

      await tx.execute(
        `INSERT INTO app_version_history (id, society_id, config_id, previous_config, new_config, reason, changed_by, changed_by_name)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          newId(),
          societyId,
          configId,
          existing ? toJson(existing) : null,
          toJson(data),
          data.reason,
          req.user.id,
          req.user.full_name || req.user.email || 'Super Admin',
        ],
      );

      await writeAudit(tx, req.user, {
        action: 'app_version.update_config',
        module: 'settings',
        recordId: configId,
        description: `Updated Android app version policy (latest=${data.latest_version_code}, min=${data.min_supported_version_code}, mode=${data.update_mode})`,
        oldValue: existing,
        newValue: data,
        ip: clientIp(req),
      });

      return tx.queryOne(`SELECT * FROM app_version_config WHERE id = ?`, [configId]);
    });

    res.json({ ok: true, config: result });
  }),
);
