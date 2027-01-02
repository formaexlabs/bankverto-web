import 'server-only';
import {createServiceAdmin} from '../supabase/service-admin';

const origin = 'https://bankverto.com';
const from = 'Bankverto <noreply@bankverto.com>';
const templates = {
  welcome: {
    badge: 'Welcome',
    subject: 'Welcome to Bankverto',
    preheader: 'Your Bankverto account is confirmed. Create a workspace and upload your first statement.',
    heading: 'Your records, ready to review.',
    text: () => 'Your email is confirmed. Create your workspace, upload a statement, review the extracted transactions and export your records.',
    calloutLabel: 'Getting started:',
    calloutText: 'Upload a bank statement PDF, CSV, or Excel file to verify balances, categorize entries, and export clean records.',
    button: 'Open Bankverto',
  },
  subscription: {
    badge: 'Subscription Active',
    subject: 'Your Bankverto subscription is active',
    preheader: 'Your Bankverto paid plan is active. Review your plan and billing controls anytime.',
    heading: 'Your plan is active.',
    text: (plan: string) => `Your ${plan} subscription is active. You can review your plan, billing period and recurring billing controls in Bankverto.`,
    calloutLabel: 'Billing controls:',
    calloutText: 'You can inspect your plan details, billing period, and renewal settings anytime inside your Bankverto workspace.',
    button: 'Manage your subscription',
  },
};
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, character => (
  {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#x27;'}[character]!
));

type Notification = {
  id: string;
  lease_token: string;
  recipient: string;
  kind: keyof typeof templates;
  plan_name: string | null;
};

function message(row: Notification) {
  const template = Object.hasOwn(templates, row.kind) ? templates[row.kind] : null;
  if (!template) return null;
  const {badge, subject, preheader, heading, calloutLabel, calloutText, button} = template;
  const body = template.text(row.plan_name ?? '');
  const link = origin + '/workspaces';
  const text = `${subject}\n\n${heading}\n${body}\n\n${button}: ${link}\n\nBankverto · Financial records, made reviewable.\nWe never ask for your bank password, card PIN, or payment OTP by email.\nSupport: support@bankverto.com\nPrivacy: ${origin}/privacy\nSecurity: ${origin}/security\n© 2026 Formaexlabs · Mumbai, Maharashtra, India`;
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#e2e2df;color:#070607;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;-webkit-font-smoothing:antialiased;line-height:1.6;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${escapeHtml(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;background-color:#e2e2df;border-collapse:collapse;">
  <tr>
    <td align="center" style="padding:32px 16px;">
      <!--[if mso]><table role="presentation" width="560" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:560px;margin:0 auto;table-layout:fixed;background-color:#ffffff;border:1px solid #d7d6d1;border-radius:16px;border-collapse:separate;overflow:hidden;">
        <tr>
          <td bgcolor="#fc5000" style="height:4px;line-height:4px;font-size:0;background-color:#fc5000;">&nbsp;</td>
        </tr>
        <tr>
          <td style="padding:24px 28px 20px;border-bottom:1px solid #e6e5e0;">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
              <tr>
                <td valign="middle" style="padding-right:12px;">
                  <img src="${origin}/icon-192.png" width="32" height="32" alt="Bankverto" style="display:block;border:0;width:32px;height:32px;border-radius:8px;">
                </td>
                <td valign="middle">
                  <div style="font-size:20px;font-weight:800;line-height:1.15;letter-spacing:-0.03em;color:#070607;">Bankverto</div>
                  <div style="font-size:11px;font-weight:600;line-height:1.3;color:#575552;margin-top:1px;">by Formaexlabs</div>
                </td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td style="padding:28px 28px 24px;">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:16px;border-collapse:collapse;">
              <tr>
                <td style="background-color:#fff1eb;border:1px solid #f6d0be;border-radius:9999px;padding:4px 12px;font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#b33800;line-height:1.2;">${escapeHtml(badge)}</td>
              </tr>
            </table>
            <h1 style="margin:0 0 12px;font-size:24px;font-weight:800;line-height:1.25;letter-spacing:-0.02em;color:#070607;">${escapeHtml(heading)}</h1>
            <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#2e2c30;">${escapeHtml(body)}</p>
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px;border-collapse:collapse;">
              <tr>
                <td align="center" bgcolor="#fc5000" style="background-color:#fc5000;border-radius:9999px;">
                  <a href="${link}" style="display:inline-block;padding:13px 26px;font-size:15px;font-weight:700;line-height:1.2;color:#070607;text-decoration:none;border-radius:9999px;">${escapeHtml(button)}</a>
                </td>
              </tr>
            </table>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:0 0 20px;background-color:#f7f6f2;border:1px solid #e6e5e0;border-left:3px solid #fc5000;border-radius:8px;border-collapse:separate;">
              <tr>
                <td style="padding:14px 16px;font-size:13px;line-height:1.55;color:#2e2c30;">
                  <strong style="color:#070607;">${escapeHtml(calloutLabel)}</strong> ${escapeHtml(calloutText)}
                </td>
              </tr>
            </table>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;table-layout:fixed;background-color:#f7f6f2;border:1px solid #e6e5e0;border-radius:8px;border-collapse:separate;">
              <tr>
                <td style="padding:12px 14px;font-size:12px;line-height:1.5;color:#575552;">
                  <div style="font-weight:600;color:#2e2c30;margin-bottom:4px;">Button not working? Copy and paste this link:</div>
                  <div style="word-break:break-all;overflow-wrap:anywhere;">
                    <a href="${link}" style="color:#b33800;text-decoration:underline;word-break:break-all;overflow-wrap:anywhere;">${link}</a>
                  </div>
                </td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td style="padding:20px 28px 24px;background-color:#f7f6f2;border-top:1px solid #e6e5e0;font-size:12px;line-height:1.6;color:#575552;">
            <div style="font-weight:700;color:#070607;margin-bottom:4px;">Bankverto &middot; Financial records, made reviewable.</div>
            <div style="margin-bottom:10px;">We never ask for your bank password, card PIN, or payment OTP by email.</div>
            <div style="margin-bottom:8px;">
              <a href="mailto:support@bankverto.com" style="color:#2e2c30;text-decoration:underline;">support@bankverto.com</a>
              &nbsp;&middot;&nbsp;
              <a href="${origin}/privacy" style="color:#2e2c30;text-decoration:underline;">Privacy</a>
              &nbsp;&middot;&nbsp;
              <a href="${origin}/security" style="color:#2e2c30;text-decoration:underline;">Security</a>
            </div>
            <div style="font-size:11px;color:#575552;">&copy; 2026 Formaexlabs &middot; Mumbai, Maharashtra, India</div>
          </td>
        </tr>
      </table>
      <!--[if mso]></td></tr></table><![endif]-->
    </td>
  </tr>
</table>
</body>
</html>`;
  return {from, to: [row.recipient], subject, text, html};
}

export type OutboxErrorClass =
  | 'missing_api_key'
  | 'provider_4xx'
  | 'provider_429'
  | 'provider_5xx'
  | 'timeout'
  | 'network_error'
  | 'invalid_payload'
  | 'unknown_error';

const MISSING_COLUMN_CODES = new Set(['42703', 'PGRST204']);

function normalizeHttpStatus(status: number | null | undefined): number | null {
  if (typeof status !== 'number' || !Number.isInteger(status) || status < 100 || status > 599) return null;
  return status;
}

function classifyHttpError(status: number): {status: number | null; errorClass: OutboxErrorClass} {
  const normalized = normalizeHttpStatus(status);
  if (normalized === 429) return {status: 429, errorClass: 'provider_429'};
  if (normalized !== null && normalized >= 500 && normalized <= 599) return {status: normalized, errorClass: 'provider_5xx'};
  if (normalized !== null && normalized >= 400 && normalized <= 499) return {status: normalized, errorClass: 'provider_4xx'};
  return {status: normalized, errorClass: 'unknown_error'};
}

function classifyThrownError(error: unknown): {status: null; errorClass: OutboxErrorClass} {
  if (error && typeof error === 'object') {
    const name = 'name' in error && typeof error.name === 'string' ? error.name : '';
    if (name === 'TimeoutError' || name === 'AbortError') {
      return {status: null, errorClass: 'timeout'};
    }
    if (name === 'TypeError') {
      return {status: null, errorClass: 'network_error'};
    }
    if (name === 'SyntaxError') {
      return {status: null, errorClass: 'invalid_payload'};
    }
  }
  return {status: null, errorClass: 'unknown_error'};
}

async function setOutboxErrorState(
  db: ReturnType<typeof createServiceAdmin>,
  filter: {id: string; leaseToken: string} | {userId?: string},
  state: {last_error_status: number | null; last_error_class: OutboxErrorClass | null},
  deadline?: AbortSignal,
) {
  try {
    let query = db.from('transactional_emails').update({
      last_error_status: normalizeHttpStatus(state.last_error_status),
      last_error_class: state.last_error_class,
    });
    if ('id' in filter) {
      query = query.eq('id', filter.id).eq('lease_token', filter.leaseToken);
    } else {
      query = query.is('sent_at', null).or(`lease_until.is.null,lease_until.lt.${new Date().toISOString()}`);
      if (filter.userId) query = query.eq('user_id', filter.userId);
    }
    const result = deadline ? await query.abortSignal(deadline) : await query;
    if (result?.error && result.error.code && MISSING_COLUMN_CODES.has(result.error.code)) {
      // Migration not applied yet; preserve existing send/retry behavior cleanly.
      return;
    }
  } catch {
    // Non-PII error tracking must never disrupt sending or lease retries.
  }
}

/** Deliver existing leased rows. Provider retries use the same outbox identity. */
export async function drainTransactionalOutbox(userId?: string) {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) {
    try {
      const db = createServiceAdmin();
      await setOutboxErrorState(
        db,
        {userId},
        {last_error_status: null, last_error_class: 'missing_api_key'},
        AbortSignal.timeout(5_000),
      );
    } catch {
      // Keep missing-key failure behavior unchanged even if DB admin is unavailable.
    }
    throw new Error('transactional_email_unavailable');
  }
  const db = createServiceAdmin();
  const deadline = AbortSignal.timeout(26_000);
  const claimed = await db.rpc('claim_transactional_emails', {p_user_id: userId ?? null}).abortSignal(deadline);
  if (claimed.error || !Array.isArray(claimed.data)) throw new Error('transactional_email_claim_failed');
  const rows = claimed.data as Notification[];
  for (let offset = 0; offset < rows.length && !deadline.aborted; offset += 4) {
    await Promise.all(rows.slice(offset, offset + 4).map(async row => {
      try {
        const payload = message(row);
        if (!payload) {
          await setOutboxErrorState(
            db,
            {id: row.id, leaseToken: row.lease_token},
            {last_error_status: null, last_error_class: 'invalid_payload'},
            deadline,
          );
          return;
        }
        const response = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'Idempotency-Key': `bankverto/${row.id}`},
          body: JSON.stringify(payload),
          redirect: 'error',
          cache: 'no-store',
          signal: AbortSignal.any([deadline, AbortSignal.timeout(8_000)]),
        });
        if (!response.ok) {
          const classified = classifyHttpError(response.status);
          await setOutboxErrorState(
            db,
            {id: row.id, leaseToken: row.lease_token},
            {last_error_status: classified.status, last_error_class: classified.errorClass},
            deadline,
          );
          return;
        }
        const receipt = await response.json();
        if (typeof receipt?.id !== 'string' || !receipt.id || receipt.id.length > 200) {
          await setOutboxErrorState(
            db,
            {id: row.id, leaseToken: row.lease_token},
            {last_error_status: normalizeHttpStatus(response.status), last_error_class: 'invalid_payload'},
            deadline,
          );
          return;
        }
        await db.rpc('complete_transactional_email', {
          p_id: row.id, p_lease: row.lease_token, p_provider_id: receipt.id,
        }).abortSignal(deadline);
        await setOutboxErrorState(
          db,
          {id: row.id, leaseToken: row.lease_token},
          {last_error_status: null, last_error_class: null},
          deadline,
        );
      } catch (error) {
        // Leave leased rows for retry. Recipients, receipts and provider errors stay out of logs.
        const classified = classifyThrownError(error);
        await setOutboxErrorState(
          db,
          {id: row.id, leaseToken: row.lease_token},
          {last_error_status: classified.status, last_error_class: classified.errorClass},
          deadline,
        );
      }
    }));
  }
}
