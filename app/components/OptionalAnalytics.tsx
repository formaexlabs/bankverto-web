"use client";

import Link from "next/link";
import {usePathname} from "next/navigation";
import {useEffect, useState} from "react";

const CONSENT_KEY = "bankverto_analytics_consent";
const VISITOR_KEY = "bankverto_analytics_visitor";
const SESSION_KEY = "bankverto_analytics_session";
const POSTHOG_TOKEN = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN;
const POSTHOG_HOST = process.env.NEXT_PUBLIC_POSTHOG_HOST;

type Choice = "granted" | "denied";
type Page = {path: string; workspace: "marketing" | "personal" | "ca"};

const PUBLIC_PAGES = new Set([
  "/", "/features", "/pricing", "/personal-finance", "/accountant-workspace",
  "/signup", "/login", "/contact", "/privacy", "/cookies", "/terms",
  "/subprocessors", "/refunds", "/policies",
  "/features/pdf-bank-statement-converter",
  "/features/image-bank-statement-converter",
  "/features/bank-export-converter",
  "/features/bank-statement-to-tally-xml",
  "/personal-finance/subscription-tracker",
  "/personal-finance/ai-money-assistant",
]);
const PERSONAL_PAGES = new Set([
  "/dashboard", "/upload", "/statements", "/transactions", "/accounts",
  "/analytics", "/budgets", "/reports", "/settings",
]);

/** All paths are allowlisted or collapsed. Never send document, client or workspace IDs. */
function safePage(pathname: string): Page | null {
  const path = pathname.replace(/\/$/, "") || "/";
  if (PUBLIC_PAGES.has(path)) return {path, workspace: "marketing"};
  if (path === "/ca" || path.startsWith("/ca/")) return {path: "/ca", workspace: "ca"};
  for (const name of PERSONAL_PAGES) {
    if (path === name || path.startsWith(name + "/"))
      return {path: name, workspace: "personal"};
  }
  if (path.startsWith("/features/")) return {path: "/features", workspace: "marketing"};
  if (path.startsWith("/personal-finance/"))
    return {path: "/personal-finance", workspace: "marketing"};
  return null; // Admin, support tickets, account-specific URLs, callbacks and APIs.
}

function isConfigured(): boolean {
  return process.env.NEXT_PUBLIC_POSTHOG_ENABLED === "true"
    && typeof POSTHOG_TOKEN === "string"
    && /^phc_[A-Za-z0-9]+$/.test(POSTHOG_TOKEN)
    && POSTHOG_HOST === "https://us.i.posthog.com";
}

function getOrCreateId(key: string, store: Storage): string {
  const existing = store.getItem(key);
  if (existing && /^[0-9a-f-]{36}$/i.test(existing)) return existing;
  const id = crypto.randomUUID();
  store.setItem(key, id);
  return id;
}

function safeSource(): string {
  try {
    const host = new URL(document.referrer).hostname.toLowerCase();
    if (/^(www\.)?google\./.test(host)) return "google";
    if (/^(www\.)?bing\.com$/.test(host)) return "bing";
    if (/^(www\.)?duckduckgo\.com$/.test(host)) return "duckduckgo";
    if (host === "chatgpt.com") return "chatgpt";
    if (host === "bankverto.com" || !host) return "direct";
    return "other";
  } catch {
    return "direct";
  }
}

function capturePage(page: Page) {
  if (!isConfigured() || window.location.hostname !== "bankverto.com") return;
  if (window.localStorage.getItem(CONSENT_KEY) !== "granted") return;

  try {
    const distinctId = getOrCreateId(VISITOR_KEY, window.localStorage);
    const sessionId = getOrCreateId(SESSION_KEY, window.sessionStorage);
    const properties = {
      $process_person_profile: false,
      $current_url: "https://bankverto.com" + page.path,
      $pathname: page.path,
      $host: "bankverto.com",
      $session_id: sessionId,
      workspace: page.workspace,
      source_channel: safeSource(),
    };
    void fetch(POSTHOG_HOST! + "/i/v0/e/", {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      credentials: "omit",
      cache: "no-store",
      keepalive: true,
      body: JSON.stringify({
        api_key: POSTHOG_TOKEN,
        event: "$pageview",
        distinct_id: distinctId,
        properties,
      }),
    }).catch(() => { /* Tracking failure must never affect the product. */ });
  } catch {
    // Storage may be unavailable in private browsing; analytics stays disabled.
  }
}

/** Preference selector is available even after a choice has been saved. */
export function AnalyticsPreferenceButton() {
  return <button type="button" onClick={() => window.dispatchEvent(
    new Event("bankverto:edit-analytics-consent")
  )}>Change optional analytics preference</button>;
}

export default function OptionalAnalytics() {
  const pathname = usePathname();
  const [choice, setChoice] = useState<Choice | null | "loading">("loading");
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(CONSENT_KEY);
      setChoice(stored === "granted" || stored === "denied" ? stored : null);
    } catch {
      setChoice("denied"); // Fail closed when storage cannot be accessed.
    }
    const edit = () => setEditing(true);
    window.addEventListener("bankverto:edit-analytics-consent", edit);
    return () => window.removeEventListener("bankverto:edit-analytics-consent", edit);
  }, []);

  useEffect(() => {
    const page = safePage(pathname);
    if (choice === "granted" && page) capturePage(page);
  }, [choice, pathname]);

  if (!isConfigured() || choice === "loading") return null;

  function setConsent(next: Choice) {
    try {
      window.localStorage.setItem(CONSENT_KEY, next);
      if (next === "denied") {
        window.localStorage.removeItem(VISITOR_KEY);
        window.sessionStorage.removeItem(SESSION_KEY);
      }
      setChoice(next);
      setEditing(false);
    } catch {
      setChoice("denied");
      setEditing(false);
    }
  }

  if (choice !== null && !editing) return null;
  return <aside aria-label="Optional analytics choice" role="region" style={{
    position: "fixed", bottom: 16, left: 16, right: 16, width: "min(430px, calc(100% - 32px))",
    zIndex: 1200, background: "#fffdf8", color: "#171717", border: "1px solid #dedbd5",
    borderRadius: 16, padding: 18, boxShadow: "0 8px 24px rgba(0,0,0,.12)",
    fontSize: 14, lineHeight: 1.5,
  }}>
    <strong style={{display: "block", marginBottom: 6}}>Help improve Bankverto?</strong>
    <p style={{margin: "0 0 12px"}}>
      With your permission, we use PostHog to measure page visits and workspace usage.
      No statements, balances, transaction descriptions or form inputs are sent.
      See our <Link href="/cookies">Cookie Policy</Link>.
    </p>
    <div style={{display: "flex", gap: 8, flexWrap: "wrap"}}>
      <button type="button" onClick={() => setConsent("granted")} style={{
        background: "#171717", color: "#fff", border: 0, padding: "9px 14px",
        borderRadius: 9, cursor: "pointer",
      }}>Allow analytics</button>
      <button type="button" onClick={() => setConsent("denied")} style={{
        background: "#f0ede7", color: "#171717", border: "1px solid #d6d2cb",
        padding: "9px 14px", borderRadius: 9, cursor: "pointer",
      }}>No thanks</button>
    </div>
  </aside>;
}
