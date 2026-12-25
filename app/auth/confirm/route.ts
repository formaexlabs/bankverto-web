import {createServerClient, type CookieOptions} from '@supabase/ssr';
import {isAuthSessionMissingError} from '@supabase/supabase-js';
import {NextResponse, type NextRequest} from 'next/server';
import {safeReturnTo} from '@/lib/navigation';
import {readBoundedRequestBody} from '@/lib/request-body';
import {AUTH_COOKIE_OPTIONS} from '@/lib/supabase/cookie-options';
import {serviceFetch} from '@/lib/supabase/service-fetch';
import {scheduleTransactionalMail} from '@/lib/transactional-mail';
import {activateSingleDeviceSession} from '@/lib/device-lock';

type LinkType = 'email' | 'signup' | 'recovery' | 'email_change';
const privateHeaders = {
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow',
};

function linkParameters(params: URLSearchParams): {hash: string; type: LinkType; next: string} | null {
  const hash = params.get('token_hash');
  const type = params.get('type');
  if (!hash || !/^[A-Za-z0-9_-]{1,1024}$/.test(hash)) return null;
  if (type !== 'email' && type !== 'signup' && type !== 'recovery' && type !== 'email_change') return null;
  return {hash, type, next: safeReturnTo(params.get('next'))};
}

function redirect(origin: string, path: string) {
  return NextResponse.redirect(new URL(path, origin), {status: 303, headers: privateHeaders});
}

function html(body: string, status = 200, referrerPolicy = 'no-referrer', nonce = '') {
  const nonceAttr = nonce ? ` nonce="${escapeAttribute(nonce)}"` : '';
  return new Response(`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="${referrerPolicy}">
<title>Bankverto — Account confirmation</title>
<style${nonceAttr}>
  :root {
    color-scheme: light dark;
    --bg: #e2e2df;
    --card: #f7f6f2;
    --ink: #070607;
    --muted: #575552;
    --border: rgba(7, 6, 7, 0.1);
    --btn-border: rgba(7, 6, 7, 0.2);
  }
  @media (prefers-color-scheme: dark) {
    :root {
      --bg: #151317;
      --card: #1e1c21;
      --ink: #f4f3ef;
      --muted: #a9a6a0;
      --border: rgba(244, 243, 239, 0.12);
      --btn-border: rgba(244, 243, 239, 0.22);
    }
  }
  *, *::before, *::after { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    min-height: 100%;
    background: var(--bg);
    color: var(--ink);
    font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  .confirm-shell {
    min-height: 100dvh;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 24px 16px;
  }
  .confirm-card {
    width: 100%;
    max-width: 420px;
    background: var(--card);
    border: 1px solid var(--border);
    border-radius: 20px;
    padding: 32px 28px;
  }
  .confirm-brand {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 22px;
    font-weight: 700;
    font-size: 20px;
    letter-spacing: -0.02em;
    color: var(--ink);
    text-decoration: none;
  }
  h1 {
    margin: 0 0 10px;
    font-size: 24px;
    line-height: 1.25;
    letter-spacing: -0.02em;
    color: var(--ink);
  }
  p {
    margin: 0 0 24px;
    font-size: 15px;
    line-height: 1.55;
    color: var(--muted);
  }
  .confirm-btn {
    width: 100%;
    min-height: 46px;
    padding: 12px 20px;
    border: 0;
    border-radius: 9999px;
    background: #fc5000;
    color: #f7f6f2;
    font-family: inherit;
    font-size: 15px;
    font-weight: 600;
    cursor: pointer;
    touch-action: manipulation;
    transition: opacity 0.14s ease, transform 0.14s ease;
  }
  .confirm-btn:hover:not(:disabled) { opacity: 0.94; }
  .confirm-btn:active:not(:disabled) { transform: scale(0.97); }
  .confirm-btn:disabled { opacity: 0.65; cursor: not-allowed; }
  .confirm-back {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    min-height: 44px;
    padding: 10px 18px;
    border-radius: 9999px;
    border: 1px solid var(--btn-border);
    color: var(--ink);
    font-size: 14px;
    font-weight: 600;
    text-decoration: none;
  }
  .confirm-foot {
    margin: 18px 0 0;
    font-size: 12px;
    color: var(--muted);
  }
</style>
</head>
<body>
<main class="confirm-shell">
  <section class="confirm-card">
    <div class="confirm-brand">
      <svg width="28" height="28" viewBox="0 0 36 36" fill="none" aria-hidden="true">
        <path d="M4 5h16l11 11-11 11h-9l11-11-5-5H4V5Z" fill="#28231f"/>
        <path d="M32 31H16L5 20l11-11h9L14 20l5 5h13v6Z" fill="#fc5000"/>
      </svg>
      <span>Bankverto</span>
    </div>
    ${body}
  </section>
</main>
</body>
</html>`, {
    status,
    headers: {...privateHeaders, 'Content-Type': 'text/html; charset=utf-8', 'Referrer-Policy': referrerPolicy},
  });
}

function escapeAttribute(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

const headings: Record<LinkType, string> = {
  email: 'Continue signing in',
  signup: 'Confirm your email address',
  recovery: 'Continue resetting your password',
  email_change: 'Confirm your email change',
};

export function GET(request: NextRequest) {
  const url = new URL(request.url);
  const link = linkParameters(url.searchParams);
  if (!link) return redirect(url.origin, '/login?error=invalid-link');
  const nonce = request.headers.get('x-nonce') || '';
  const nonceAttr = nonce ? ` nonce="${escapeAttribute(nonce)}"` : '';

  // The initial email link is safe to open without spending its one-time token.
  // Strict-origin sends only the origin and preserves the native POST Origin header.
  return html(`<h1>${headings[link.type]}</h1>
<p>Click below to verify your email and open your Bankverto workspace.</p>
<form method="post" action="/auth/confirm">
  <input type="hidden" name="token_hash" value="${link.hash}">
  <input type="hidden" name="type" value="${link.type}">
  <input type="hidden" name="next" value="${escapeAttribute(link.next)}">
  <button type="submit" class="confirm-btn" id="confirm-submit">Continue to Bankverto</button>
</form>
<p class="confirm-foot">Continue only if you requested this email from Bankverto.</p>
<script${nonceAttr}>
  (function () {
    var form = document.querySelector('form[action="/auth/confirm"]');
    var btn = document.getElementById('confirm-submit');
    if (form && btn) {
      form.addEventListener('submit', function () {
        btn.disabled = true;
        btn.textContent = 'Verifying\\u2026';
      });
    }
  })();
</script>`, 200, 'strict-origin', nonce);
}

export async function POST(request: NextRequest) {
  const {origin} = new URL(request.url);
  if (request.headers.get('origin') !== origin) return new Response(null, {status: 403, headers: privateHeaders});
  if (request.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() !== 'application/x-www-form-urlencoded') {
    return new Response(null, {status: 415, headers: privateHeaders});
  }
  let link;
  try {
    const body = await readBoundedRequestBody(request, 16 * 1024);
    link = linkParameters(new URLSearchParams(body.toString('utf8')));
  } catch {
    return redirect(origin, '/login?error=invalid-link');
  }
  if (!link) return redirect(origin, '/login?error=invalid-link');

  const pendingCookies = new Map<string, {value: string; options: CookieOptions}>();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookieOptions: AUTH_COOKIE_OPTIONS,
      global: {fetch: serviceFetch},
      cookies: {
        getAll: () => {
          const base = request.cookies.getAll().filter((c) => !pendingCookies.has(c.name));
          pendingCookies.forEach(({value}, name) => base.push({name, value}));
          return base;
        },
        setAll: items => items.forEach(({name, value, options}) => pendingCookies.set(name, {value, options})),
      },
    },
  );
  try {
    const {data: {user: existingUser}, error: sessionError} = await supabase.auth.getUser();
    if (sessionError && !isAuthSessionMissingError(sessionError)
        && sessionError.code !== 'session_not_found' && sessionError.code !== 'refresh_token_not_found') {
      return redirect(origin, '/login?error=verification-unavailable');
    }

    const {data, error} = await supabase.auth.verifyOtp({token_hash: link.hash, type: link.type});
    if (error) return redirect(origin, '/login?error=expired-link');
    if (existingUser && data.user && existingUser.id !== data.user.id) {
      return html('<h1>This link is for a different account</h1><p>Sign out and request a new link for the account you want to use.</p>', 409);
    }
    if (link.type === 'email_change' && !data.session) {
      return html('<h1>Email confirmation received</h1><p>Confirm the email sent to your other address if prompted.</p><a class="confirm-back" href="/settings">Back to settings</a>');
    }
    if (!data.session || !data.user) return redirect(origin, '/login?error=verification-unavailable');

    const response = redirect(origin, link.type === 'recovery' ? '/reset-password' : link.next);
    pendingCookies.forEach(({value, options}, name) => response.cookies.set(name, value, options));
    await activateSingleDeviceSession(supabase, response);
    // Re-flush any refreshed session cookies written during updateUser/signOut in activateSingleDeviceSession
    pendingCookies.forEach(({value, options}, name) => response.cookies.set(name, value, options));
    if (data.user.email_confirmed_at) scheduleTransactionalMail(data.user.id);
    return response;
  } catch {
    return redirect(origin, '/login?error=verification-unavailable');
  }
}
