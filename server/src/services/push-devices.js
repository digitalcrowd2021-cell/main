import { transaction } from '../db.js';
import { forbidden } from '../lib/http.js';
import { newId } from '../lib/util.js';

export function registerPushDevice(memberId, family, data) {
  return transaction(async (tx) => {
    // Serialize against logout and token refresh. The session family is from the verified JWT.
    const session = await tx.queryOne(
      `SELECT id FROM refresh_tokens WHERE subject_type = 'member' AND subject_id = ?
         AND family_id = ? AND revoked_at IS NULL AND expires_at > NOW(6) LIMIT 1 FOR UPDATE`,
      [memberId, family],
    );
    if (!session) throw forbidden('Please sign in again to register notifications');

    await tx.execute(
      `UPDATE member_device_tokens SET is_active = 0, disabled_at = NOW(6)
         WHERE session_family_id = ? AND is_active = 1 AND fcm_token <> ?`,
      [family, data.fcm_token],
    );
    await tx.execute(
      `INSERT INTO member_device_tokens
         (id, member_id, session_family_id, fcm_token, platform, device_name, app_version)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE member_id = VALUES(member_id), session_family_id = VALUES(session_family_id),
         platform = VALUES(platform), device_name = COALESCE(VALUES(device_name), device_name),
         app_version = COALESCE(VALUES(app_version), app_version), is_active = 1,
         last_seen_at = NOW(6), disabled_at = NULL`,
      [newId(), memberId, family, data.fcm_token, data.platform, data.device_name ?? null, data.app_version ?? null],
    );
    return tx.queryOne('SELECT id FROM member_device_tokens WHERE fcm_token = ?', [data.fcm_token]);
  });
}
