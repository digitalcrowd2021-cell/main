import { Router } from 'express';
import { z } from 'zod';
import { execute, query, queryOne, transaction } from '../db.js';
import { requirePermission } from '../lib/auth.js';
import { badRequest, notFound, parse, wrap } from '../lib/http.js';
import { requireMemberAuth } from '../lib/member-auth.js';
import { clientIp, newId } from '../lib/util.js';
import { writeAudit } from '../services/core.js';
import { CURRENT_TERMS_VERSION } from '../services/fund-transfers.js';

const router = Router();

router.get(
  '/',
  requirePermission('compliance', 'view'),
  wrap(async (_req, res) => {
    const docs = await query(`SELECT * FROM compliance_documents ORDER BY category ASC, title ASC`);
    const nowDate = new Date().toISOString().slice(0, 10);

    const enriched = docs.map((d) => {
      const isExpired = !!(d.status === 'approved' && d.expires_at && String(d.expires_at).slice(0, 10) < nowDate);
      return { ...d, effective_status: isExpired ? 'expired_approval' : d.status };
    });

    const counts = {
      pending_review: 0,
      documents_submitted: 0,
      under_legal_review: 0,
      approved: 0,
      rejected: 0,
      expired_approval: 0,
    };
    for (const d of enriched) {
      if (counts[d.effective_status] !== undefined) counts[d.effective_status] += 1;
    }

    const isLegallyCleared = enriched.length > 0 && counts.approved === enriched.length;

    res.json({
      documents: enriched,
      counts,
      is_legally_cleared: isLegallyCleared,
    });
  }),
);

router.post(
  '/:docKey/submit',
  requirePermission('compliance', 'submit'),
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        version: z.string().trim().min(1).max(30).default('1.0'),
        summary: z.string().trim().max(1000).optional(),
        document_path: z.string().trim().max(255).optional(),
      }),
      req.body ?? {},
    );

    const doc = await queryOne(`SELECT * FROM compliance_documents WHERE doc_key = ? LIMIT 1`, [req.params.docKey]);
    if (!doc) throw notFound('Compliance deliverable not found');

    await transaction(async (tx) => {
      await tx.execute(
        `UPDATE compliance_documents
            SET status = 'documents_submitted',
                version = ?,
                summary = COALESCE(?, summary),
                document_path = COALESCE(?, document_path),
                submitted_by = ?,
                submitted_at = NOW(6)
          WHERE id = ?`,
        [data.version, data.summary || null, data.document_path || null, req.user.id, doc.id],
      );
      await writeAudit(tx, req.user, {
        action: 'update',
        module: 'compliance',
        recordId: doc.id,
        description: `Submitted compliance document ${doc.doc_key} (v${data.version})`,
        ip: clientIp(req),
      });
    });

    res.json({ ok: true });
  }),
);

router.post(
  '/:docKey/review',
  requirePermission('compliance', 'approve'),
  wrap(async (req, res) => {
    const data = parse(
      z.object({
        status: z.enum([
          'pending_review',
          'documents_submitted',
          'under_legal_review',
          'approved',
          'rejected',
          'expired_approval',
        ]),
        approved_by_name: z.string().trim().max(190).optional(),
        approval_reference: z.string().trim().max(120).optional(),
        expires_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
        review_notes: z.string().trim().max(1000).optional(),
      }),
      req.body,
    );

    if (data.status === 'approved' && (!data.approval_reference || !data.approved_by_name)) {
      throw badRequest('Documentary approval_reference and approved_by_name are strictly required to mark a compliance item Approved');
    }

    const doc = await queryOne(`SELECT * FROM compliance_documents WHERE doc_key = ? LIMIT 1`, [req.params.docKey]);
    if (!doc) throw notFound('Compliance deliverable not found');

    await transaction(async (tx) => {
      await tx.execute(
        `UPDATE compliance_documents
            SET status = ?,
                reviewed_by = ?,
                reviewed_at = NOW(6),
                approved_by_name = ?,
                approval_reference = ?,
                expires_at = ?,
                review_notes = ?
          WHERE id = ?`,
        [
          data.status,
          req.user.id,
          data.approved_by_name || null,
          data.approval_reference || null,
          data.expires_at || null,
          data.review_notes || null,
          doc.id,
        ],
      );
      await writeAudit(tx, req.user, {
        action: 'approve',
        module: 'compliance',
        recordId: doc.id,
        description: `Compliance deliverable ${doc.doc_key} updated to ${data.status}${data.approval_reference ? ` (Ref: ${data.approval_reference})` : ''}`,
        newValue: data,
        ip: clientIp(req),
      });
    });

    res.json({ ok: true });
  }),
);

router.get(
  '/consents',
  requirePermission('compliance', 'view'),
  wrap(async (_req, res) => {
    const rows = await query(`
      SELECT mc.*, m.member_number, m.full_name
        FROM member_consents mc
        JOIN members m ON m.id = mc.member_id
       ORDER BY mc.accepted_at DESC
       LIMIT 200
    `);
    res.json(rows);
  }),
);

/* --------------------------------------------------- Member Consent Routes */

export const memberConsentRouter = Router();
memberConsentRouter.use(requireMemberAuth);

memberConsentRouter.get(
  '/transfer/consent',
  wrap(async (req, res) => {
    const row = await queryOne(
      `SELECT id, version, accepted_at FROM member_consents
        WHERE member_id = ? AND consent_type = 'internal_fund_transfer_terms' AND version = ?
        LIMIT 1`,
      [req.member.id, CURRENT_TERMS_VERSION],
    );
    res.json({
      accepted: !!row,
      version: CURRENT_TERMS_VERSION,
      accepted_at: row?.accepted_at ?? null,
    });
  }),
);

memberConsentRouter.post(
  '/transfer/consent',
  wrap(async (req, res) => {
    const data = parse(z.object({ accepted: z.literal(true) }), req.body);
    if (!data.accepted) throw badRequest('Consent must be accepted');

    await execute(
      `INSERT IGNORE INTO member_consents (id, member_id, consent_type, version, ip_address, user_agent)
       VALUES (?, ?, 'internal_fund_transfer_terms', ?, ?, ?),
              (?, ?, 'privacy_disclosure', ?, ?, ?)`,
      [
        newId(),
        req.member.id,
        CURRENT_TERMS_VERSION,
        clientIp(req),
        String(req.headers['user-agent'] || '').slice(0, 250),
        newId(),
        req.member.id,
        CURRENT_TERMS_VERSION,
        clientIp(req),
        String(req.headers['user-agent'] || '').slice(0, 250),
      ],
    );

    res.json({ ok: true, accepted: true, version: CURRENT_TERMS_VERSION });
  }),
);

export default router;
