import 'server-only';
import {createServiceAdmin} from '../supabase/service-admin';

const origin = 'https://bankverto.com';
const from = 'Bankverto <noreply@bankverto.com>';
const templates = {
  welcome: {
    subject: 'Welcome to Bankverto',
    heading: 'Your records, ready to review.',
    text: () => 'Your email is confirmed. Create your workspace, upload a statement, review the extracted transactions and export your records.',
    button: 'Open Bankverto',
  },
  subscription: {
    subject: 'Your Bankverto subscription is active',
    heading: 'Your plan is active.',
    text: (plan: string) => `Your ${plan} subscription is active. You can review your plan, billing period and recurring billing controls in Bankverto.`,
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
  const {subject, heading, button} = template;
  const body = template.text(row.plan_name ?? '');
  const link = origin + '/workspaces';
  const text = `${subject}\n\n${heading}\n${body}\n\n${button}: ${link}\n\nBankverto · Financial records, made reviewable.\nSupport: ${origin}/contact\nPrivacy: ${origin}/privacy`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${subject}</title></head>
<body style="margin:0;background:#f7f6f2;color:#171717;font-family:Arial,Helvetica,sans-serif;line-height:1.6">
<table role="presentation" width="100%"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;max-width:560px;background:#fff;border:1px solid #deded9">
<tr><td style="padding:28px;border-bottom:1px solid #deded9;font-size:24px;font-weight:700"><img src="https://bankverto.com/icon-192.png" width="32" height="32" alt="Bankverto" style="display:inline-block;vertical-align:middle;border:0;margin-right:10px">Bankverto</td></tr>
<tr><td style="padding:28px"><h1 style="font-size:24px;line-height:1.3">${heading}</h1><p>${escapeHtml(body)}</p>
<p style="margin:28px 0"><a href="${link}" style="display:inline-block;background:#171717;color:#fff;padding:13px 20px;text-decoration:none;font-weight:700">${button}</a></p></td></tr>
<tr><td style="padding:20px 28px;border-top:1px solid #deded9;font-size:12px;color:#525252">Bankverto · Financial records, made reviewable.<br>We never ask for your bank password, card PIN or payment OTP by email.<br><a href="${origin}/contact">Contact support</a> · <a href="${origin}/privacy">Privacy</a></td></tr>
</table></td></tr></table></body></html>`;
  return {from, to: [row.recipient], subject, text, html};
}

/** Deliver existing leased rows. Provider retries use the same outbox identity. */
export async function drainTransactionalOutbox(userId?: string) {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) throw new Error('transactional_email_unavailable');
  const db = createServiceAdmin();
  const deadline = AbortSignal.timeout(26_000);
  const claimed = await db.rpc('claim_transactional_emails', {p_user_id: userId ?? null}).abortSignal(deadline);
  if (claimed.error || !Array.isArray(claimed.data)) throw new Error('transactional_email_claim_failed');
  const rows = claimed.data as Notification[];
  for (let offset = 0; offset < rows.length && !deadline.aborted; offset += 4) {
    await Promise.all(rows.slice(offset, offset + 4).map(async row => {
      try {
        const payload = message(row);
        if (!payload) return;
        const response = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'Idempotency-Key': `bankverto/${row.id}`},
          body: JSON.stringify(payload),
          redirect: 'error',
          cache: 'no-store',
          signal: AbortSignal.any([deadline, AbortSignal.timeout(8_000)]),
        });
        if (!response.ok) return;
        const receipt = await response.json();
        if (typeof receipt?.id !== 'string' || !receipt.id || receipt.id.length > 200) return;
        await db.rpc('complete_transactional_email', {
          p_id: row.id, p_lease: row.lease_token, p_provider_id: receipt.id,
        }).abortSignal(deadline);
      } catch {
        // Leave leased rows for retry. Recipients, receipts and provider errors stay out of logs.
      }
    }));
  }
}
