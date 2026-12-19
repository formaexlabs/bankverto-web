"use client";

import Link from "next/link";
import {usePathname} from "next/navigation";
import {useEffect, useState, useSyncExternalStore} from "react";
import {sanitizeAnalyticsPath, type AnalyticsPage} from "@/lib/posthog-routing";

const CONSENT_KEY = "bankverto_analytics_consent";
const VISITOR_KEY = "bankverto_analytics_visitor";
const SESSION_KEY = "bankverto_analytics_session";
const POSTHOG_TOKEN = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN;
const POSTHOG_HOST = process.env.NEXT_PUBLIC_POSTHOG_HOST;

type Choice = "granted" | "denied";

// The saved choice lives in localStorage, an external store: read it with a subscription instead of
// copying it into state from an effect. The server render and first hydration see "loading".
let storageFailed = false;
const choiceListeners = new Set<() => void>();
const notifyChoice = () => choiceListeners.forEach((listener) => listener());
function subscribeChoice(listener: () => void) {
  choiceListeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    choiceListeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}
function readChoice(): Choice | null {
  if (storageFailed) return "denied"; // Fail closed when storage cannot be written.
  try {
    const stored = window.localStorage.getItem(CONSENT_KEY);
    return stored === "granted" || stored === "denied" ? stored : null;
  } catch {
    return "denied"; // Fail closed when storage cannot be accessed.
  }
}
const loadingChoice = (): "loading" => "loading";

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
    let host = "";
    if (document.referrer) {
      host = new URL(document.referrer).hostname.toLowerCase();
    }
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

function capturePage(page: AnalyticsPage) {
  if (!isConfigured() || window.location.hostname !== "bankverto.com") return;

  try {
    if (window.localStorage.getItem(CONSENT_KEY) !== "granted") return;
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
  const choice = useSyncExternalStore(subscribeChoice, readChoice, loadingChoice);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    const edit = () => setEditing(true);
    window.addEventListener("bankverto:edit-analytics-consent", edit);
    return () => window.removeEventListener("bankverto:edit-analytics-consent", edit);
  }, []);

  useEffect(() => {
    const page = sanitizeAnalyticsPath(pathname);
    if (choice === "granted" && page) capturePage(page);
  }, [choice, pathname]);

  if (!isConfigured() || choice === "loading" || pathname==='/try-converter' || pathname.startsWith('/try-converter/')) return null;

  function setConsent(next: Choice) {
    try {
      window.localStorage.setItem(CONSENT_KEY, next);
      if (next === "denied") {
        window.localStorage.removeItem(VISITOR_KEY);
        window.sessionStorage.removeItem(SESSION_KEY);
      }
    } catch {
      storageFailed = true;
    }
    notifyChoice();
    setEditing(false);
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
      See our <Link href="/privacy#cookies">Cookie Policy</Link>.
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
