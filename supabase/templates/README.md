# Bankverto authentication emails

Hosted Supabase settings are not updated by a frontend deployment. Configure custom SMTP in the production project before enabling confirmation for public signups. The provider must authorize the sender; use `Bankverto` as the display name. Never put SMTP passwords in this repository.

| Supabase template | Subject | Body file |
| --- | --- | --- |
| Confirm sign up | Confirm your Bankverto email | confirmation.html |
| Reset password | Reset your Bankverto password | recovery.html |
| Change email address | Confirm your Bankverto email change | email-change.html |
| Magic link or OTP | Your Bankverto sign-in link | magic-link.html |

Set Site URL to the current production origin, `https://bankverto.vercel.app`. Preserve the exact Go template placeholders. Token-hash links use `/auth/confirm` so a link opened on another device does not depend on a PKCE verifier stored in the original browser. The existing `/auth/callback` path remains for PKCE. The application accepts only supported email token types and safe workspace destinations. Tokens are one-time and expiry is enforced by Supabase.

Release the confirmation route, configure SMTP, install these templates, enable Confirm email, and then test a new signup with a controlled mailbox. Verify that login fails before confirmation, the email arrives with the expected sender, confirmation creates a session, a reused/expired link shows a useful error, resend works, and password recovery returns to the password form. Review delivery and rate limits before launch. Do not enable confirmation against the built-in sender and call public registration verified: the built-in sender restricts recipients to organization members.

For the .com migration, change Site URL, allowed callback URLs, NEXT_PUBLIC_APP_URL and the public canonical origin together. Recheck delivered links before removing the old origin.
