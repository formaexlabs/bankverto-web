# Bankverto authentication emails

Hosted Supabase settings are not updated by a frontend deployment. Configure custom SMTP in the production project before enabling confirmation for public signups. The provider must authorize the sender; use `Bankverto` as the display name. Never put SMTP passwords in this repository.

| Supabase template (Dashboard slot) | Subject | Body file | Token variable(s) |
| --- | --- | --- | --- |
| Confirm signup | Confirm your Bankverto email | confirmation.html | `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=signup` |
| Invite user | You're invited to Bankverto | invite.html | `{{ .ConfirmationURL }}` |
| Magic Link | Your Bankverto sign-in link | magic-link.html | `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email` |
| Change Email Address | Confirm your Bankverto email change | email-change.html | `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email_change` |
| Reset Password | Reset your Bankverto password | recovery.html | `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery` |
| Reauthentication | Your Bankverto verification code | reauthentication.html | `{{ .Token }}` |

> **Invite template caveat:** `app/auth/confirm/route.ts` only accepts `type=signup`, `type=email`, `type=recovery`, and `type=email_change`. It intentionally rejects `type=invite` (redirects to `/login?error=invalid-link`). Keep `{{ .ConfirmationURL }}` in `invite.html` until `/auth/confirm` explicitly supports invite flows.

Set Site URL to the current production origin, `https://bankverto.com`. Preserve the exact Go template placeholders. Token-hash links use `/auth/confirm` so a link opened on another device does not depend on a PKCE verifier stored in the original browser. The existing `/auth/callback` path remains for PKCE. The application accepts only supported email token types and safe workspace destinations. Tokens are one-time and expiry is enforced by Supabase.

Release the confirmation route, configure SMTP, install these templates, enable Confirm email, and then test a new signup with a controlled mailbox. Verify that login fails before confirmation, the email arrives with the expected sender, confirmation creates a session, a reused/expired link shows a useful error, resend works, and password recovery returns to the password form. Review delivery and rate limits before launch. Do not enable confirmation against the built-in sender and call public registration verified: the built-in sender restricts recipients to organization members.

Production uses bankverto.com. Keep Site URL, allowed callback URLs, NEXT_PUBLIC_APP_URL and the public canonical origin aligned. Legacy /auth and /api routes remain available on the old hostname for in-flight callbacks.

## Resend SMTP setup

Use an existing Resend account and a sending domain whose DNS records are verified in that account. Website hosting and authenticated email sending both use the owned `bankverto.com` domain. The shared `vercel.app` domain is not a sender domain Bankverto can authenticate.

- Host: `smtp.resend.com`
- Port: `465` (TLS)
- Username: `resend`
- Password: a sending-only Resend API key restricted to the verified sender domain where supported; enter directly in Supabase, never in source or chat.
- Sender name: `Bankverto`
- Sender address: an authorized address under the verified sending domain.

Resend's `onboarding@resend.dev` sender is limited to the account's own test recipient; it is not a production sender for public signups. A signed-in dashboard, saved SMTP form or accepted API request is not proof of recipient delivery.

Keep email click/open tracking disabled for authentication messages. Preserve single-use verification URLs without link rewriting. After saving SMTP and the branded templates, verify a delivered recovery message for a controlled existing account before enabling Confirm Email. Then complete the registration, pre-confirmation denial, confirmation, reuse/expiry, resend and password-recovery acceptance sequence above.

Official setup: https://resend.com/docs/send-with-supabase-smtp
