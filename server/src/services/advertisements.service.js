import { execute, query, queryOne, transaction } from '../db.js';
import { badRequest, notFound } from '../lib/http.js';
import { newId, orNull } from '../lib/util.js';
import { defaultSocietyId, writeAudit } from './core.js';
import { dispatchMemberEventNotification } from './notifications.js';
import { deleteAdvertisementImageFiles, saveAdvertisementImage, saveAdvertisementImageBuffer } from '../lib/ad-images.js';

/** Returns current Asia/Kolkata timestamp formatted as 'YYYY-MM-DD HH:mm:ss'. */
export function nowIstSql(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const hour = map.hour === '24' ? '00' : map.hour;
  return `${map.year}-${map.month}-${map.day} ${hour}:${map.minute}:${map.second}`;
}

export function normalizeIstDatetime(input, fallbackNow = false) {
  const raw = String(input || '').trim();
  if (!raw) return fallbackNow ? nowIstSql() : null;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(raw)) {
    const clean = raw.replace('T', ' ');
    return clean.length === 16 ? `${clean}:00` : clean;
  }
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/.test(raw)) {
    return raw.length === 16 ? `${raw}:00` : raw;
  }
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) {
    throw badRequest('Invalid date/time format');
  }
  return nowIstSql(d);
}

function normalizeOptionalAmount(val) {
  if (val === undefined || val === null || val === '') return null;
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n * 100) / 100;
}

const APPROVED_INTERNAL_ROUTES = new Set([
  '/member/dashboard',
  '/member/savings',
  '/member/deposits',
  '/member/loans',
  '/member/scan-pay',
  '/member/transfers',
  '/member/id-card',
  '/member/notifications',
  '/member/profile',
  '/member/settings',
  '/savings-account',
  '/fixed-deposit',
  '/recurring-deposit',
  '/daily-deposit',
  '/loan-services',
  '/membership',
  '/about-us',
  '/contact-us',
]);

export function validateAdRedirectUrl(rawUrl) {
  const trimmed = String(rawUrl ?? '').trim();
  if (!trimmed) return null;
  if (trimmed.length > 500) {
    throw badRequest('Redirect URL must be 500 characters or fewer');
  }
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) {
    throw badRequest('Redirect URL contains invalid control characters');
  }

  // Approved internal Unity routes (must start with single '/')
  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//') || trimmed.includes('..') || trimmed.includes('\\')) {
      throw badRequest('Invalid internal redirect path');
    }
    const basePath = trimmed.split(/[?#]/)[0];
    if (!APPROVED_INTERNAL_ROUTES.has(basePath)) {
      throw badRequest('Internal redirect route is not in the approved Unity routes list');
    }
    return trimmed;
  }

  // External links: strictly HTTPS only
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw badRequest('Redirect URL must be a valid https:// URL or approved internal Unity route');
  }
  if (parsed.protocol !== 'https:') {
    throw badRequest('Only secure https:// external URLs or approved internal Unity routes are allowed');
  }
  if (parsed.username || parsed.password || !parsed.hostname || !parsed.hostname.includes('.')) {
    throw badRequest('Redirect URL must have a valid public hostname');
  }
  return parsed.toString();
}

export function formatAdRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    society_id: row.society_id,
    title: row.title,
    description: row.description,
    redirect_url: row.redirect_url || null,
    offer_label: row.offer_label || null,
    price_amount: row.price_amount !== null && row.price_amount !== undefined ? Number(row.price_amount) : null,
    emi_amount: row.emi_amount !== null && row.emi_amount !== undefined ? Number(row.emi_amount) : null,
    emi_frequency: row.emi_frequency || null,
    placement: row.placement,
    display_priority: Number(row.display_priority ?? 1),
    start_at: row.start_at,
    expiry_at: row.expiry_at,
    status: row.status,
    published_at: row.published_at,
    published_by: row.published_by,
    published_by_name: row.published_by_name || null,
    notification_status: row.notification_status,
    notification_dispatched_at: row.notification_dispatched_at,
    notification_job_id: row.notification_job_id,
    notification_total_members: Number(row.notification_total_members ?? 0),
    notification_push_queued: Number(row.notification_push_queued ?? 0),
    notification_push_sent: Number(row.notification_push_sent ?? 0),
    notification_push_failed: Number(row.notification_push_failed ?? 0),
    notification_last_error: row.notification_last_error || null,
    created_by: row.created_by,
    created_by_name: row.created_by_name || null,
    updated_by: row.updated_by,
    created_at: row.created_at,
    updated_at: row.updated_at,
    archived_at: row.archived_at,
    thumb_url: `/api/admin/advertisements/image/${row.id}?size=thumb&v=${encodeURIComponent(String(row.updated_at || ''))}`,
    image_url: `/api/admin/advertisements/image/${row.id}?v=${encodeURIComponent(String(row.updated_at || ''))}`,
    public_image_url: `/api/public/ad-image/${row.id}?v=${encodeURIComponent(String(row.updated_at || ''))}`,
  };
}

function buildAdNotificationCopy(ad) {
  const title = String(ad.title || '').trim().slice(0, 180) || 'New Offer from Unity Society';
  const rawDesc = String(ad.description || '').trim().replace(/\s+/g, ' ');
  const message = rawDesc
    ? rawDesc.length > 140
      ? `${rawDesc.slice(0, 137)}…`
      : rawDesc
    : 'Explore our latest offers and services. Tap to view.';
  return { title, message };
}

const inFlightJobs = new Set();

export async function processAdvertisementNotificationJob(adId) {
  if (!adId || inFlightJobs.has(adId)) return { ok: false, reason: 'already_in_flight' };
  inFlightJobs.add(adId);
  try {
    const claimed = await transaction(async (tx) => {
      const ad = await tx.queryOne('SELECT * FROM advertisements WHERE id = ? FOR UPDATE', [adId]);
      if (!ad) return null;
      if (!['pending', 'processing'].includes(ad.notification_status)) return null;
      if (ad.status !== 'active') return null;

      await tx.execute(
        `UPDATE advertisements SET notification_status = 'processing' WHERE id = ?`,
        [adId],
      );
      return ad;
    });

    if (!claimed) return { ok: true, skipped: true };

    const members = await query(
      `SELECT id FROM members WHERE society_id = ? AND status = 'active' AND deleted_at IS NULL`,
      [claimed.society_id],
    );

    const { title, message } = buildAdNotificationCopy(claimed);
    const deepLink = `/member/dashboard?ad=${claimed.id}`;
    let queuedCount = 0;

    for (const m of members) {
      const res = await dispatchMemberEventNotification({
        memberId: m.id,
        transferId: claimed.id,
        eventType: 'advertisement',
        category: 'ADVERTISEMENT',
        channelId: 'general_announcements',
        deepLink,
        title,
        message,
        idempotencyBase: `ad:${claimed.id}:member:${m.id}`,
      });
      if (res?.queued) queuedCount += Number(res.queued);
    }

    const pushStats = await queryOne(
      `SELECT
         COUNT(*) AS total_push,
         SUM(CASE WHEN status = 'sent' THEN 1 ELSE 0 END) AS sent_push,
         SUM(CASE WHEN status IN ('failed', 'dead_letter') THEN 1 ELSE 0 END) AS failed_push,
         MAX(error_message) AS sample_err
       FROM transaction_notifications
       WHERE transfer_id = ? AND event_type = 'advertisement' AND channel = 'push'`,
      [claimed.id],
    );

    const totalPush = Number(pushStats?.total_push ?? queuedCount);
    const sentPush = Number(pushStats?.sent_push ?? 0);
    const failedPush = Number(pushStats?.failed_push ?? 0);

    let finalStatus = 'sent_to_push_service';
    if (totalPush > 0 && sentPush === 0 && failedPush > 0) {
      finalStatus = 'failed';
    } else if (failedPush > 0 && sentPush > 0) {
      finalStatus = 'partially_failed';
    }

    await execute(
      `UPDATE advertisements
          SET notification_status = ?,
              notification_dispatched_at = ?,
              notification_total_members = ?,
              notification_push_queued = ?,
              notification_push_sent = ?,
              notification_push_failed = ?,
              notification_last_error = ?
        WHERE id = ?`,
      [
        finalStatus,
        nowIstSql(),
        members.length,
        totalPush,
        sentPush,
        failedPush,
        failedPush > 0 ? orNull(pushStats?.sample_err) : null,
        claimed.id,
      ],
    );

    await writeAudit(
      { execute },
      { id: claimed.published_by || claimed.created_by || null, society_id: claimed.society_id },
      {
        action: 'advertisement_notification_result',
        module: 'advertisements',
        recordId: claimed.id,
        description: `Advertisement notification job finished: ${finalStatus} (${members.length} members, ${sentPush}/${totalPush} push accepted)`,
        newValue: { finalStatus, totalMembers: members.length, totalPush, sentPush, failedPush },
      },
    );

    return { ok: true, finalStatus, totalMembers: members.length, totalPush, sentPush, failedPush };
  } catch (err) {
    await execute(
      `UPDATE advertisements SET notification_status = 'failed', notification_last_error = ? WHERE id = ?`,
      [String(err?.message || 'Notification processing error').slice(0, 500), adId],
    ).catch(() => {});
    return { ok: false, error: err?.message };
  } finally {
    inFlightJobs.delete(adId);
  }
}

export async function createAdvertisement(actor, payload, ip) {
  const societyId = actor.society_id || (await defaultSocietyId({ queryOne }));
  const nowIst = nowIstSql();
  const startAt = normalizeIstDatetime(payload.start_at, true);
  const expiryAt = normalizeIstDatetime(payload.expiry_at, false);
  if (expiryAt && expiryAt <= startAt) {
    throw badRequest('Expiry date and time must be after start date and time');
  }

  let status = payload.status || 'draft';
  if (status === 'active' && startAt > nowIst) {
    status = 'scheduled';
  }
  if (status === 'scheduled' && startAt <= nowIst) {
    status = 'active';
  }

  const { imageFile, thumbFile } = payload.image_buffer
    ? await saveAdvertisementImageBuffer(payload.image_buffer)
    : await saveAdvertisementImage(payload.image_data_url);
  const id = newId();
  const shouldNotifyNow = status === 'active';
  const jobId = shouldNotifyNow ? newId() : null;

  const validatedRedirectUrl = validateAdRedirectUrl(payload.redirect_url);

  try {
    await transaction(async (tx) => {
      await tx.execute(
        `INSERT INTO advertisements
          (id, society_id, title, description, redirect_url, offer_label, price_amount, emi_amount, emi_frequency,
           image_file, thumb_file, placement, display_priority,
           start_at, expiry_at, status, published_at, published_by,
           notification_status, notification_job_id, created_by, updated_by, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [
          id,
          societyId,
          payload.title.trim(),
          orNull(payload.description?.trim()),
          validatedRedirectUrl,
          orNull(payload.offer_label?.trim()),
          normalizeOptionalAmount(payload.price_amount),
          normalizeOptionalAmount(payload.emi_amount),
          orNull(payload.emi_frequency),
          imageFile,
          thumbFile,
          payload.placement,
          Number(payload.display_priority ?? 1),
          startAt,
          expiryAt,
          status,
          shouldNotifyNow ? nowIst : null,
          shouldNotifyNow ? actor.id : null,
          shouldNotifyNow ? 'pending' : 'not_sent',
          jobId,
          actor.id,
          actor.id,
          nowIst,
          nowIst,
        ],
      );

      await writeAudit(tx, actor, {
        action:
          status === 'draft'
            ? 'advertisement_created'
            : status === 'scheduled'
              ? 'advertisement_scheduled'
              : 'advertisement_published',
        module: 'advertisements',
        recordId: id,
        description: `Advertisement "${payload.title.trim()}" (${status})`,
        newValue: { id, title: payload.title.trim(), placement: payload.placement, status, startAt, expiryAt },
        ip,
      });

      if (shouldNotifyNow) {
        await writeAudit(tx, actor, {
          action: 'advertisement_notification_job_created',
          module: 'advertisements',
          recordId: id,
          description: `Automatic push notification job queued for "${payload.title.trim()}"`,
          newValue: { jobId },
          ip,
        });
      }
    });
  } catch (err) {
    await deleteAdvertisementImageFiles(imageFile, thumbFile);
    throw err;
  }

  if (shouldNotifyNow) {
    setImmediate(() => {
      void processAdvertisementNotificationJob(id);
    });
  }

  const created = await queryOne(
    `SELECT a.*, u1.full_name AS created_by_name, u2.full_name AS published_by_name
       FROM advertisements a
       LEFT JOIN users u1 ON u1.id = a.created_by
       LEFT JOIN users u2 ON u2.id = a.published_by
      WHERE a.id = ?`,
    [id],
  );
  return formatAdRow(created);
}

export async function updateAdvertisement(actor, id, payload, ip) {
  const societyId = actor.society_id || (await defaultSocietyId({ queryOne }));
  const existing = await queryOne('SELECT * FROM advertisements WHERE id = ? AND society_id = ?', [id, societyId]);
  if (!existing) throw notFound('Advertisement not found');

  const nowIst = nowIstSql();
  const startAt = payload.start_at !== undefined ? normalizeIstDatetime(payload.start_at, true) : existing.start_at;
  const expiryAt =
    payload.expiry_at !== undefined ? normalizeIstDatetime(payload.expiry_at, false) : existing.expiry_at;
  if (expiryAt && expiryAt <= startAt) {
    throw badRequest('Expiry date and time must be after start date and time');
  }

  let newFiles = null;
  if (payload.image_buffer) {
    newFiles = await saveAdvertisementImageBuffer(payload.image_buffer);
  } else if (payload.image_data_url) {
    newFiles = await saveAdvertisementImage(payload.image_data_url);
  }

  let nextStatus = payload.status || existing.status;
  if (nextStatus === 'active' && startAt > nowIst) nextStatus = 'scheduled';
  if (nextStatus === 'scheduled' && startAt <= nowIst) nextStatus = 'active';
  if (expiryAt && expiryAt <= nowIst && ['active', 'scheduled'].includes(nextStatus)) {
    nextStatus = 'expired';
  }

  const nextRedirectUrl =
    payload.redirect_url !== undefined
      ? validateAdRedirectUrl(payload.redirect_url)
      : existing.redirect_url;

  // Editing an existing advertisement NEVER triggers a duplicate notification.
  try {
    await transaction(async (tx) => {
      await tx.execute(
        `UPDATE advertisements
            SET title = ?,
                description = ?,
                redirect_url = ?,
                offer_label = ?,
                price_amount = ?,
                emi_amount = ?,
                emi_frequency = ?,
                image_file = ?,
                thumb_file = ?,
                placement = ?,
                display_priority = ?,
                start_at = ?,
                expiry_at = ?,
                status = ?,
                updated_by = ?,
                updated_at = ?
          WHERE id = ?`,
        [
          payload.title?.trim() || existing.title,
          payload.description !== undefined ? orNull(payload.description?.trim()) : existing.description,
          nextRedirectUrl,
          payload.offer_label !== undefined ? orNull(payload.offer_label?.trim()) : existing.offer_label,
          payload.price_amount !== undefined ? normalizeOptionalAmount(payload.price_amount) : existing.price_amount,
          payload.emi_amount !== undefined ? normalizeOptionalAmount(payload.emi_amount) : existing.emi_amount,
          payload.emi_frequency !== undefined ? orNull(payload.emi_frequency) : existing.emi_frequency,
          newFiles ? newFiles.imageFile : existing.image_file,
          newFiles ? newFiles.thumbFile : existing.thumb_file,
          payload.placement || existing.placement,
          payload.display_priority !== undefined ? Number(payload.display_priority) : existing.display_priority,
          startAt,
          expiryAt,
          nextStatus,
          actor.id,
          nowIst,
          id,
        ],
      );

      await writeAudit(tx, actor, {
        action: 'advertisement_edited',
        module: 'advertisements',
        recordId: id,
        description: `Edited advertisement "${payload.title?.trim() || existing.title}"`,
        oldValue: { title: existing.title, placement: existing.placement, status: existing.status },
        newValue: { title: payload.title?.trim() || existing.title, placement: payload.placement || existing.placement, status: nextStatus },
        ip,
      });
    });
  } catch (err) {
    if (newFiles) await deleteAdvertisementImageFiles(newFiles.imageFile, newFiles.thumbFile);
    throw err;
  }

  if (newFiles) {
    await deleteAdvertisementImageFiles(existing.image_file, existing.thumb_file);
  }

  const updated = await queryOne(
    `SELECT a.*, u1.full_name AS created_by_name, u2.full_name AS published_by_name
       FROM advertisements a
       LEFT JOIN users u1 ON u1.id = a.created_by
       LEFT JOIN users u2 ON u2.id = a.published_by
      WHERE a.id = ?`,
    [id],
  );
  return formatAdRow(updated);
}

export async function changeAdvertisementStatus(actor, id, action, ip) {
  const societyId = actor.society_id || (await defaultSocietyId({ queryOne }));
  const nowIst = nowIstSql();
  let triggerJob = false;

  await transaction(async (tx) => {
    const ad = await tx.queryOne('SELECT * FROM advertisements WHERE id = ? AND society_id = ? FOR UPDATE', [
      id,
      societyId,
    ]);
    if (!ad) throw notFound('Advertisement not found');

    if (action === 'deactivate') {
      await tx.execute(
        `UPDATE advertisements SET status = 'inactive', updated_by = ?, updated_at = ? WHERE id = ?`,
        [actor.id, nowIst, id],
      );
      await writeAudit(tx, actor, {
        action: 'advertisement_deactivated',
        module: 'advertisements',
        recordId: id,
        description: `Deactivated advertisement "${ad.title}"`,
        ip,
      });
      return;
    }

    if (action === 'archive') {
      await tx.execute(
        `UPDATE advertisements SET status = 'archived', archived_at = ?, updated_by = ?, updated_at = ? WHERE id = ?`,
        [nowIst, actor.id, nowIst, id],
      );
      await writeAudit(tx, actor, {
        action: 'advertisement_archived',
        module: 'advertisements',
        recordId: id,
        description: `Archived advertisement "${ad.title}"`,
        ip,
      });
      return;
    }

    if (action === 'activate' || action === 'publish') {
      const effectiveStart = ad.start_at > nowIst && action === 'publish' ? nowIst : ad.start_at;
      if (ad.expiry_at && ad.expiry_at <= nowIst) {
        throw badRequest('Cannot activate an expired advertisement. Update its expiry date first.');
      }
      const nextStatus = effectiveStart > nowIst ? 'scheduled' : 'active';
      const firstPublish = nextStatus === 'active' && ad.notification_status === 'not_sent' && !ad.notification_job_id;
      const jobId = firstPublish ? newId() : ad.notification_job_id;

      await tx.execute(
        `UPDATE advertisements
            SET status = ?,
                start_at = ?,
                published_at = COALESCE(published_at, ?),
                published_by = COALESCE(published_by, ?),
                notification_status = ?,
                notification_job_id = ?,
                archived_at = NULL,
                updated_by = ?,
                updated_at = ?
          WHERE id = ?`,
        [
          nextStatus,
          effectiveStart,
          nextStatus === 'active' ? nowIst : null,
          nextStatus === 'active' ? actor.id : null,
          firstPublish ? 'pending' : ad.notification_status,
          jobId,
          actor.id,
          nowIst,
          id,
        ],
      );

      await writeAudit(tx, actor, {
        action: firstPublish ? 'advertisement_published' : nextStatus === 'scheduled' ? 'advertisement_scheduled' : 'advertisement_activated',
        module: 'advertisements',
        recordId: id,
        description: `${firstPublish ? 'Published' : 'Activated'} advertisement "${ad.title}"`,
        ip,
      });

      if (firstPublish) {
        triggerJob = true;
        await writeAudit(tx, actor, {
          action: 'advertisement_notification_job_created',
          module: 'advertisements',
          recordId: id,
          description: `Automatic push notification job queued for "${ad.title}"`,
          newValue: { jobId },
          ip,
        });
      }
    }
  });

  if (triggerJob) {
    setImmediate(() => {
      void processAdvertisementNotificationJob(id);
    });
  }

  const updated = await queryOne(
    `SELECT a.*, u1.full_name AS created_by_name, u2.full_name AS published_by_name
       FROM advertisements a
       LEFT JOIN users u1 ON u1.id = a.created_by
       LEFT JOIN users u2 ON u2.id = a.published_by
      WHERE a.id = ?`,
    [id],
  );
  return formatAdRow(updated);
}

export async function runAdvertisementSchedulerTick() {
  const nowIst = nowIstSql();

  // 1. Expire active or scheduled ads whose expiry_at has passed
  const toExpire = await query(
    `SELECT id, society_id, title FROM advertisements
      WHERE status IN ('active', 'scheduled') AND expiry_at IS NOT NULL AND expiry_at <= ?`,
    [nowIst],
  );
  for (const ad of toExpire) {
    const res = await execute(
      `UPDATE advertisements SET status = 'expired', updated_at = ? WHERE id = ? AND status IN ('active', 'scheduled')`,
      [nowIst, ad.id],
    );
    if (res.affectedRows > 0) {
      await writeAudit(
        { execute },
        { id: null, society_id: ad.society_id },
        {
          action: 'advertisement_expired',
          module: 'advertisements',
          recordId: ad.id,
          description: `Advertisement "${ad.title}" expired automatically`,
        },
      );
    }
  }

  // 2. Activate scheduled ads whose start_at has arrived
  const toActivate = await query(
    `SELECT id FROM advertisements
      WHERE status = 'scheduled' AND start_at <= ? AND (expiry_at IS NULL OR expiry_at > ?)`,
    [nowIst, nowIst],
  );
  for (const row of toActivate) {
    let shouldDispatch = false;
    await transaction(async (tx) => {
      const ad = await tx.queryOne('SELECT * FROM advertisements WHERE id = ? FOR UPDATE', [row.id]);
      if (!ad || ad.status !== 'scheduled' || ad.start_at > nowIst) return;
      const firstPublish = ad.notification_status === 'not_sent' && !ad.notification_job_id;
      const jobId = firstPublish ? newId() : ad.notification_job_id;

      await tx.execute(
        `UPDATE advertisements
            SET status = 'active',
                published_at = COALESCE(published_at, start_at),
                notification_status = ?,
                notification_job_id = ?,
                updated_at = ?
          WHERE id = ?`,
        [firstPublish ? 'pending' : ad.notification_status, jobId, nowIst, ad.id],
      );

      await writeAudit(tx, { id: ad.created_by || null, society_id: ad.society_id }, {
        action: 'advertisement_activated',
        module: 'advertisements',
        recordId: ad.id,
        description: `Scheduled advertisement "${ad.title}" became active`,
      });

      if (firstPublish) {
        shouldDispatch = true;
        await writeAudit(tx, { id: ad.created_by || null, society_id: ad.society_id }, {
          action: 'advertisement_notification_job_created',
          module: 'advertisements',
          recordId: ad.id,
          description: `Automatic push notification job queued for scheduled ad "${ad.title}"`,
          newValue: { jobId },
        });
      }
    });

    if (shouldDispatch) {
      await processAdvertisementNotificationJob(row.id);
    }
  }

  // 3. Recover any pending notification jobs (e.g. after server restart)
  const pendingJobs = await query(
    `SELECT id FROM advertisements WHERE status = 'active' AND notification_status = 'pending' LIMIT 10`,
  );
  for (const p of pendingJobs) {
    await processAdvertisementNotificationJob(p.id);
  }
}

let adSchedulerTimer = null;

export function startAdvertisementScheduler() {
  if (adSchedulerTimer) clearInterval(adSchedulerTimer);
  runAdvertisementSchedulerTick().catch((err) => {
    console.error('[advertisements] Initial scheduler tick failed:', err.message);
  });
  adSchedulerTimer = setInterval(() => {
    runAdvertisementSchedulerTick().catch((err) => {
      console.error('[advertisements] Scheduler tick failed:', err.message);
    });
  }, 30_000);
}
