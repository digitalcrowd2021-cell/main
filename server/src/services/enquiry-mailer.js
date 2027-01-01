import nodemailer from 'nodemailer';
import { ApiError } from '../lib/http.js';

const ENQUIRY_TYPE_LABELS = {
  membership: 'Membership Enquiry',
  savings: 'Savings Account Enquiry',
  fixed_deposit: 'Fixed Deposit Enquiry',
  recurring_deposit: 'Recurring Deposit Enquiry',
  daily_deposit: 'Daily Deposit Enquiry',
  contact: 'General Contact Enquiry',
};

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) =>
    ch === '&' ? '&amp;' : ch === '<' ? '&lt;' : ch === '>' ? '&gt;' : ch === '"' ? '&quot;' : '&#39;',
  );
}

function sanitizeHeaderValue(value) {
  return String(value ?? '').replace(/[\r\n]+/g, ' ').trim();
}

export function formatIstTimestamp(date = new Date()) {
  const formatted = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(date);
  return `${formatted} IST`;
}

export function buildEnquiryReference(id, date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const suffix = String(id || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase() || '000000';
  return `ENQ-${map.year}${map.month}${map.day}-${suffix}`;
}

export function getSmtpConfig(env = process.env) {
  const host = String(env.SMTP_HOST || '').trim();
  const port = Number(env.SMTP_PORT || 587);
  const secure = String(env.SMTP_SECURE || '').toLowerCase() === 'true' || port === 465;
  const user = String(env.SMTP_USER || '').trim();
  const pass = String(env.SMTP_PASS || '').trim();
  const to = String(env.ENQUIRY_TO_EMAIL || 'support@unitycredit.in').trim() || 'support@unitycredit.in';
  const from = String(env.SMTP_FROM || user || to).trim();
  const requireAuth = String(env.SMTP_AUTH ?? 'true').toLowerCase() !== 'false';
  const rejectUnauthorized = String(env.SMTP_TLS_REJECT_UNAUTHORIZED ?? 'true').toLowerCase() !== 'false';

  return {
    host,
    port: Number.isFinite(port) && port > 0 ? port : 587,
    secure,
    user,
    pass,
    to,
    from,
    requireAuth,
    rejectUnauthorized,
  };
}

export async function sendEnquiryEmail(enquiry, { env = process.env, transporter = null } = {}) {
  const cfg = getSmtpConfig(env);
  if (!cfg.host || (cfg.requireAuth && (!cfg.user || !cfg.pass))) {
    throw new ApiError(
      503,
      'Website enquiry email service is not configured on the server. Please contact us at +91 94407 77484 or support@unitycredit.in.',
    );
  }

  const activeTransporter =
    transporter ||
    nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      auth: cfg.requireAuth ? { user: cfg.user, pass: cfg.pass } : undefined,
      tls: { rejectUnauthorized: cfg.rejectUnauthorized },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    });

  const typeLabel = ENQUIRY_TYPE_LABELS[enquiry.enquiry_type] || enquiry.enquiry_type;
  const submittedAt = enquiry.submitted_at || formatIstTimestamp(new Date());
  const replyTo = enquiry.email ? sanitizeHeaderValue(enquiry.email) : undefined;

  const fields = [
    ['Reference Number', enquiry.reference_number],
    ['Submission Date & Time', submittedAt],
    ['Enquiry Type', typeLabel],
    ['Full Name', enquiry.full_name],
    ['Mobile Number', enquiry.mobile],
    ['Email Address', enquiry.email || 'Not provided'],
    ['City / Locality', enquiry.city || 'Not provided'],
    ['Occupation', enquiry.occupation || 'Not provided'],
    ['Interested Service', enquiry.interested_service || 'Not specified'],
    ['Message', enquiry.message || 'Not provided'],
    ['Privacy Policy Consent', 'Accepted'],
  ];

  const text = [
    'New Website Enquiry – Unity Credit',
    '==================================',
    ...fields.map(([label, val]) => `${label}: ${val}`),
    '',
    `Source IP: ${enquiry.ip_address || 'Unknown'}`,
  ].join('\n');

  const htmlRows = fields
    .map(
      ([label, val]) =>
        `<tr><td style="padding:8px 12px;border:1px solid #e2e8f0;background:#f8fafc;font-weight:600;width:210px;color:#19274e;">${escapeHtml(label)}</td><td style="padding:8px 12px;border:1px solid #e2e8f0;color:#1e293b;">${escapeHtml(val).replace(/\n/g, '<br/>')}</td></tr>`,
    )
    .join('');

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:640px;margin:0 auto;color:#1e293b;">
      <div style="background:#19274e;color:#ffffff;padding:16px 20px;border-radius:8px 8px 0 0;">
        <h2 style="margin:0;font-size:18px;">New Website Enquiry – Unity Credit</h2>
        <p style="margin:4px 0 0;font-size:12px;color:#cbd5e1;">Unity Mutually Aided Thrift &amp; Credit Co-operative Society Ltd.</p>
      </div>
      <div style="border:1px solid #e2e8f0;border-top:none;padding:16px 20px;border-radius:0 0 8px 8px;">
        <table style="width:100%;border-collapse:collapse;font-size:14px;">${htmlRows}</table>
        <p style="margin:14px 0 0;font-size:12px;color:#64748b;">
          Submitted via https://unitycredit.in/ · Reference: ${escapeHtml(enquiry.reference_number)}
        </p>
      </div>
    </div>
  `;

  try {
    const info = await activeTransporter.sendMail({
      from: cfg.from ? `"Unity Credit Website" <${sanitizeHeaderValue(cfg.from)}>` : 'support@unitycredit.in',
      to: cfg.to,
      replyTo,
      subject: 'New Website Enquiry – Unity Credit',
      text,
      html,
    });
    return { messageId: info?.messageId || null, to: cfg.to };
  } catch (err) {
    throw new ApiError(
      502,
      'Unable to deliver your enquiry email right now. Please try again shortly or call +91 94407 77484.',
      { reason: err?.message || 'SMTP send failed' },
    );
  }
}
