import { timingSafeEqual } from "node:crypto";
import { publicSecurityPolicy, securityPolicy } from "@/lib/security-policy";
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { AUTH_COOKIE_OPTIONS } from "@/lib/supabase/cookie-options";
import { serviceFetch } from "@/lib/supabase/service-fetch";
import { isMachineRoute } from "@/lib/machine-routes";
import { isProtectedPage, safeReturnTo } from "@/lib/navigation";
import { DEVICE_LOCK_COOKIE, clearSingleDeviceCookie, getActiveDeviceToken } from "@/lib/device-lock";

const publicFastPaths = new Set([
  "/",
  "/personal",
  "/ca",
  "/pricing",
  "/privacy",
  "/terms",
  "/security",
]);

function privateResponse(response: NextResponse) {
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  response.headers.set("CDN-Cache-Control", "no-store");
  response.headers.set("Vercel-CDN-Cache-Control", "no-store");
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}

function getSupabaseProxyConfig(): { url: string; key: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !key) {
    const missing = [
      !url ? "NEXT_PUBLIC_SUPABASE_URL" : null,
      !key ? "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY" : null,
    ]
      .filter(Boolean)
      .join(", ");
    console.error(`[proxy] Missing required Supabase environment variable(s): ${missing}`);
    throw new Error(`Missing required Supabase environment variable(s): ${missing}`);
  }
  return { url, key };
}

function isQuotaExemptReadEndpoint(method: string, path: string): boolean {
  if (method !== "GET" && method !== "HEAD") return false;
  return (
    path === "/api/processing-readiness" ||
    path === "/api/upload/allowance" ||
    path === "/api/upload/status" ||
    path === "/api/legal/semantic-preference" ||
    path === "/api/categories" ||
    path === "/api/ca/categories" ||
    path === "/api/accounts" ||
    path.startsWith("/api/documents/") ||
    path.startsWith("/api/export/") ||
    path.startsWith("/api/statements") ||
    /^\/api\/ca\/clients\/[^/]+\/statements/.test(path)
  );
}

function deviceTokensMatch(expected: string, candidate: string | null): boolean {
  if (!candidate) return false;
  const expectedBuf = Buffer.from(expected, "utf8");
  const candidateBuf = Buffer.from(candidate, "utf8");
  if (expectedBuf.length !== candidateBuf.length) return false;
  return timingSafeEqual(expectedBuf, candidateBuf);
}

export async function proxy(request: NextRequest) {
  const { url: supabaseUrl, key: supabasePublishableKey } = getSupabaseProxyConfig();
  const path = request.nextUrl.pathname;
  const isPublicFastPath = (request.method === "GET" || request.method === "HEAD") && publicFastPaths.has(path);

  if (isPublicFastPath) {
    const publicPolicy = publicSecurityPolicy(supabaseUrl, process.env.NODE_ENV === "development");
    const publicHeaders = new Headers(request.headers);
    publicHeaders.delete("x-nonce");
    publicHeaders.set("Content-Security-Policy", publicPolicy);
    const response = await handleRequest(request, publicHeaders, supabaseUrl, supabasePublishableKey);
    const cacheHeader =
      path === "/pricing"
        ? "public, s-maxage=300, stale-while-revalidate=3600"
        : "public, s-maxage=3600, stale-while-revalidate=86400";
    response.headers.set("Content-Security-Policy", publicPolicy);
    response.headers.set("Cache-Control", cacheHeader);
    response.headers.set("CDN-Cache-Control", cacheHeader);
    response.headers.set("Vercel-CDN-Cache-Control", cacheHeader);
    if (request.nextUrl.hostname.endsWith(".vercel.app")) {
      response.headers.set("X-Robots-Tag", "noindex, nofollow");
    }
    return response;
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const policy = securityPolicy(
    nonce,
    supabaseUrl,
    process.env.NODE_ENV === "development",
    false,
    null,
  );
  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", policy);

  const response = await handleRequest(request, headers, supabaseUrl, supabasePublishableKey);
  response.headers.set("Content-Security-Policy", policy);
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  response.headers.set("CDN-Cache-Control", "no-store");
  response.headers.set("Vercel-CDN-Cache-Control", "no-store");
  if (request.nextUrl.hostname.endsWith(".vercel.app")) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
  }
  return response;
}

async function handleRequest(request: NextRequest, headers: Headers, supabaseUrl: string, supabasePublishableKey: string) {
  const path = request.nextUrl.pathname;

  if (
    request.nextUrl.hostname === "bankverto.vercel.app" &&
    ["GET", "HEAD"].includes(request.method) &&
    !path.startsWith("/api/") &&
    !path.startsWith("/auth/")
  ) {
    const destination = new URL("https://bankverto.com");
    destination.pathname = path;
    destination.search = request.nextUrl.search;
    return NextResponse.redirect(destination, 308);
  }

  // Legacy query-sanitizing & anchor-preserving redirects
  if (["GET", "HEAD"].includes(request.method)) {
    if (path === "/cookies" || path === "/subprocessors") {
      const target = new URL(`/privacy#${path.slice(1)}`, request.nextUrl.origin);
      return NextResponse.redirect(target, 308);
    }
    if (path === "/statements") {
      const target = new URL("/transactions", request.nextUrl.origin);
      request.nextUrl.searchParams.forEach((v, k) => {
        if (k !== "tab") target.searchParams.set(k, v);
      });
      target.searchParams.set("tab", "statements");
      return NextResponse.redirect(target, 307);
    }
    if (path === "/ca/review") {
      const target = new URL("/ca/clients", request.nextUrl.origin);
      request.nextUrl.searchParams.forEach((v, k) => {
        if (k !== "tab") target.searchParams.set(k, v);
      });
      target.searchParams.set("tab", "review");
      return NextResponse.redirect(target, 307);
    }
    if (path === "/billing/upgrade") {
      const target = new URL("/upgrade", request.nextUrl.origin);
      target.searchParams.set("tab", "billing");
      target.searchParams.set("billingView", "plans");
      return NextResponse.redirect(target, 307);
    }
  }

  // Case-insensitive redirects for legacy uppercase URLs (e.g. /Converters -> /)
  if (["GET", "HEAD"].includes(request.method) && path !== path.toLowerCase()) {
    const lower = path.toLowerCase();
    const legacyTarget =
      lower.startsWith("/personal-finance") ? "/personal" :
      lower.startsWith("/accountant-workspace") || lower.startsWith("/for-cas") ? "/ca" :
      lower.startsWith("/converters") || lower.startsWith("/features") || lower.startsWith("/guides") || lower === "/contact" ? "/" :
      null;
    if (legacyTarget) {
      return NextResponse.redirect(new URL(legacyTarget, request.nextUrl.origin), 308);
    }
  }

  const machineRoute = isMachineRoute(path);
  if (path.startsWith("/api/") && !["GET", "HEAD", "OPTIONS"].includes(request.method) && !machineRoute) {
    const origin = request.headers.get("origin");
    if (origin && origin !== request.nextUrl.origin) {
      return NextResponse.json({ error: "Request origin is not allowed." }, { status: 403 });
    }
    if (request.headers.get("sec-fetch-site") === "cross-site") {
      return NextResponse.json({ error: "Cross-site request rejected." }, { status: 403 });
    }
  }

  let response = NextResponse.next({ request: { headers } });
  if (machineRoute) return privateResponse(response);

  if ((request.method === "GET" || request.method === "HEAD") && publicFastPaths.has(path)) {
    return response;
  }

  const pendingCookies = new Map<string, { name: string; value: string; options: any }>();
  const supabase = createServerClient(
    supabaseUrl,
    supabasePublishableKey,
    {
      cookieOptions: AUTH_COOKIE_OPTIONS,
      global: { fetch: serviceFetch },
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(items) {
          items.forEach(({ name, value, options }) => {
            request.cookies.set(name, value);
            pendingCookies.set(name, { name, value, options });
          });
          headers.set("cookie", request.cookies.getAll().map((c) => `${c.name}=${c.value}`).join("; "));
          response = NextResponse.next({ request: { headers } });
          pendingCookies.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );

  const copyPendingCookies = (target: NextResponse) => {
    pendingCookies.forEach(({ name, value, options }) => target.cookies.set(name, value, options));
    return privateResponse(target);
  };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  const protectedPage = isProtectedPage(path);

  if (user && path !== "/api/auth/device-lock" && !path.startsWith("/auth/")) {
    // Authoritative server-only lookup (`public.user_device_sessions`).
    // Never fall back to client-editable auth metadata.
    // On transient DB/network errors, fail open with a structured non-PII warning log
    // to preserve app availability while Supabase Auth session validation remains active.
    let activeDeviceToken: string | null = null;
    try {
      activeDeviceToken = await getActiveDeviceToken(user.id);
    } catch (error) {
      const code =
        error && typeof error === "object" && "code" in error && typeof (error as { code?: unknown }).code === "string"
          ? (error as { code: string }).code
          : error instanceof Error && error.message === "server_database_unavailable"
            ? error.message
            : "unknown";
      console.warn(
        JSON.stringify({
          event: "device_lock_lookup_failed",
          source: "proxy",
          code,
          routeType: path.startsWith("/api/") ? "api" : "page",
          action: "fail_open",
        }),
      );
      activeDeviceToken = null;
    }
    const cookieDeviceToken = request.cookies.get(DEVICE_LOCK_COOKIE)?.value || null;
    if (activeDeviceToken && !deviceTokensMatch(activeDeviceToken, cookieDeviceToken)) {
      await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
      if (path.startsWith("/api/")) {
        const denied = NextResponse.json(
          { error: "Signed out because this account was signed in on another device.", code: "session_replaced" },
          { status: 401 },
        );
        clearSingleDeviceCookie(denied);
        return copyPendingCookies(denied);
      }
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      loginUrl.search = "?error=session-replaced";
      const redirected = NextResponse.redirect(loginUrl);
      clearSingleDeviceCookie(redirected);
      return copyPendingCookies(redirected);
    }
  }

  if (!user && (path === "/admin" || path.startsWith("/admin/"))) {
    return copyPendingCookies(new NextResponse(null, { status: 404 }));
  }
  if (protectedPage && !user) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    url.searchParams.set("next", path + request.nextUrl.search);
    return copyPendingCookies(NextResponse.redirect(url));
  }
  if (user && (path === "/login" || path === "/signup")) {
    const destination = safeReturnTo(request.nextUrl.searchParams.get("next"));
    return copyPendingCookies(NextResponse.redirect(new URL(destination, request.url)));
  }

  if (user && path.startsWith("/api/") && !isQuotaExemptReadEndpoint(request.method, path)) {
    const quota = await supabase.rpc("consume_api_quota", { p_bucket: "api" });
    if (quota.error) {
      return copyPendingCookies(NextResponse.json({ error: "Request limits could not be checked. Try again shortly." }, { status: 503 }));
    }
    if (quota.data !== true) {
      return copyPendingCookies(NextResponse.json({ error: "Too many requests. Try again in a minute." }, { status: 429, headers: { "Retry-After": "60" } }));
    }
  }

  const selected = request.cookies.get("bankverto_ca_workspace")?.value;
  if (user && selected && /^\/api\/ca(?:\/|$)/.test(path) && !request.nextUrl.searchParams.has("workspaceId")) {
    const url = request.nextUrl.clone();
    url.searchParams.set("workspaceId", selected);
    return copyPendingCookies(NextResponse.rewrite(url, { request: { headers } }));
  }

  return user || protectedPage || path.startsWith("/api/") || pendingCookies.size ? privateResponse(response) : response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp|ico|woff2?)$).*)"],
};
