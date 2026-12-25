export type RecurringClassification =
  | "subscription"
  | "loan_emi"
  | "brokerage_transfer"
  | "unknown_recurring";

export type CancelMethod = "web_portal" | "app_store" | "email" | "upi_app";

export type RailKey = "upi_autopay" | "card_si" | "enach";

export type SubscriptionStatus =
  | "active"
  | "cancel_requested"
  | "verified_stopped"
  | "charged_again"
  | "stopped_tracking"
  | "revoked"
  | "cancelled";

export type CancelGuide = {
  id: string;
  merchant: string;
  category: string;
  method: CancelMethod;
  billingUrl?: string;
  supportEmail?: string;
  steps: string[];
  isRailFallback?: boolean;
  note?: string;
};

type MerchantGuideEntry = CancelGuide & {
  match: RegExp;
};

const BROKERAGE_RE =
  /^(?:fyers|raise|zerodha|groww|upstox|dhan|angel(?:\s+(?:one|broking))?|icici\s*direct|hdfc\s*securities|kotak\s*securities|motilal\s*oswal|sharekhan|5paisa)\b/i;

const LOAN_EMI_RE =
  /\b(?:emi|loan|mortgage|home\s+loan|auto\s+loan|car\s+loan|personal\s+loan|education\s+loan|bike\s+loan|two[\s-]?wheeler\s+loan|gold\s+loan|instal?ment|bajaj\s*fin(?:serv|ance)?|tata\s*capital|lic\s*housing|hdfc\s*ltd|muthoot|manappuram|mahindra\s*finance|shriram\s*finance|chola(?:mandalam)?|piramal|kreditbee|fibe|earlysalary|moneyview|lazypay\s*emi|zestmoney)\b/i;

const SUBSCRIPTION_HINT_RE =
  /\b(?:subscription|auto[\s-]?renew(?:al)?|membership|ott|prime|netflix|spotify|youtube|hotstar|icloud|google\s*one|chatgpt|openai|claude|anthropic|notion|figma|canva|adobe|microsoft\s*365|office\s*365|dropbox|grammarly|linkedin\s*premium|strava|cult\.?fit|swiggy\s*one|zomato\s*gold|uber\s*one|github|slack|zoom|audible|sonyliv|zee5|hoichoi|sun\s*nxt|jiocinema|jiohotstar|jiosaavn|gaana|the\s*hindu|indian\s*express|livemint|the\s*ken|morning\s*context|et\s*prime)\b/i;

const UPI_TOKEN_RE = /\b(?:upi|gpay|google\s*pay|phonepe|paytm|bhim|vpa|autopay|auto[\s-]?pay)\b|@[a-z0-9._-]+/i;
const NACH_TOKEN_RE = /\b(?:nach|e[\s-]?nach|ecs|ach|umrn|bank\s+auto[\s-]?debit)\b/i;
const CARD_SI_TOKEN_RE = /\b(?:card\s*si|standing\s+instruction|sihub|credit\s+card|debit\s+card|visa\s+si|mastercard\s+si|rupay\s+si)\b/i;
const MANDATE_TOKEN_RE = /\b(?:mandate|e[\s-]?mandate|auto[\s-]?pay|autopay|nach|e[\s-]?nach|ecs|standing\s+instruction|umrn)\b/i;

export const BROKERAGE_RAIL = "Brokerage funding";
export const LOAN_EMI_RAIL = "Loan / EMI";
export const RECURRING_DEBIT_RAIL = "Recurring debit";
export const UPI_AUTOPAY_RAIL = "UPI AutoPay";
export const NACH_RAIL = "NACH / e-mandate";
export const CARD_SI_RAIL = "Card SI / recurring";

export const RAIL_CANCEL_GUIDES: Record<RailKey, CancelGuide> = {
  upi_autopay: {
    id: "rail-upi-autopay",
    merchant: "UPI AutoPay mandate",
    category: "Payment rail",
    method: "upi_app",
    isRailFallback: true,
    steps: [
      "Open the UPI app where you approved the mandate (Google Pay, PhonePe, Paytm, or BHIM).",
      "Go to Profile or Settings → Autopay / Mandates and select the active merchant.",
      "Tap Cancel or Revoke Autopay and confirm with your UPI PIN.",
      "Upload your next statement after one billing cycle to confirm no further debit appears.",
    ],
  },
  card_si: {
    id: "rail-card-si",
    merchant: "Card Standing Instruction (SI)",
    category: "Payment rail",
    method: "web_portal",
    billingUrl: "https://www.sihub.in/",
    isRailFallback: true,
    steps: [
      "Sign in to SI Hub (sihub.in) or your card issuer's NetBanking → Cards → Standing Instructions.",
      "Locate the active recurring mandate matching this merchant and amount.",
      "Select Cancel / Delete e-Mandate and verify using your issuer's standard prompt.",
      "Also cancel inside the merchant's own billing page so the account stops renewing.",
    ],
  },
  enach: {
    id: "rail-enach",
    merchant: "e-NACH / Bank auto-debit",
    category: "Payment rail",
    method: "web_portal",
    isRailFallback: true,
    steps: [
      "Log in to your bank's NetBanking → Payments / Transfers → e-Mandates or NACH / ECS.",
      "Find the active mandate for this biller and review the end date and UMRN reference.",
      "Submit a cancel/stop request (some banks require 3–7 working days before the next cycle).",
      "Keep the cancellation acknowledgement from your bank and check the next statement.",
    ],
  },
};

export const MERCHANT_CANCEL_GUIDES: MerchantGuideEntry[] = [
  // Streaming & audio
  {
    id: "netflix",
    merchant: "Netflix",
    category: "Streaming",
    method: "web_portal",
    billingUrl: "https://www.netflix.com/account",
    match: /\bnetflix\b/i,
    steps: [
      "Sign in at netflix.com/account in a browser.",
      "Select Membership → Cancel Membership (if billed via Apple/Google Play/telecom, cancel there).",
      "Click Finish Cancellation and save the confirmation email.",
    ],
  },
  {
    id: "amazon-prime",
    merchant: "Amazon Prime",
    category: "Streaming",
    method: "web_portal",
    billingUrl: "https://www.amazon.in/gp/primecentral",
    match: /\b(?:amazon\s*prime|prime\s*video|amzn\s*prime)\b/i,
    steps: [
      "Open Manage Prime Membership on amazon.in.",
      "Choose Manage Membership → Update, cancel and more → End Membership.",
      "Follow the prompts to confirm cancellation (or revoke UPI AutoPay if billed via UPI).",
    ],
  },
  {
    id: "jiohotstar",
    merchant: "JioHotstar / Disney+ Hotstar",
    category: "Streaming",
    method: "web_portal",
    billingUrl: "https://www.hotstar.com/in/mypage",
    match: /\b(?:jio\s*hotstar|hotstar|disney\s*\+?\s*hotstar)\b/i,
    steps: [
      "Open My Space / Account Settings on JioHotstar.",
      "Tap Cancel Subscription (for app-store billing, manage it in Google Play or Apple Subscriptions).",
      "Revoke the matching UPI AutoPay mandate if your bank shows one.",
    ],
  },
  {
    id: "spotify",
    merchant: "Spotify",
    category: "Music",
    method: "web_portal",
    billingUrl: "https://www.spotify.com/account/",
    match: /\bspotify\b/i,
    steps: [
      "Sign in at spotify.com/account in a browser.",
      "Scroll to Your plan → Change plan → Cancel Premium.",
      "Confirm until you see the confirmation that your plan switches to Free at cycle end.",
    ],
  },
  {
    id: "youtube-premium",
    merchant: "YouTube Premium",
    category: "Streaming",
    method: "web_portal",
    billingUrl: "https://www.youtube.com/paid_memberships",
    match: /\b(?:youtube\s*premium|youtube\s*music|yt\s*premium|google\s*\*?\s*youtube)\b/i,
    steps: [
      "Visit youtube.com/paid_memberships while signed in to the billed Google account.",
      "Select Manage membership → Deactivate → Continue to cancel.",
      "Confirm the cancellation and check Google Play / UPI AutoPay for any active mandate.",
    ],
  },
  {
    id: "sonyliv",
    merchant: "SonyLIV",
    category: "Streaming",
    method: "web_portal",
    billingUrl: "https://www.sonyliv.com/",
    match: /\bsonyliv\b/i,
    steps: [
      "Open SonyLIV → More / My Account → My Subscriptions.",
      "Select Cancel Subscription and complete the confirmation step.",
      "If billed via Apple, Google Play, or UPI AutoPay, cancel the mandate there as well.",
    ],
  },
  {
    id: "zee5",
    merchant: "ZEE5",
    category: "Streaming",
    method: "web_portal",
    billingUrl: "https://www.zee5.com/myaccount/subscription",
    match: /\bzee\s*5\b/i,
    steps: [
      "Open ZEE5 → My Account → My Subscription.",
      "Choose Cancel Renewal / Stop Auto-Renewal and confirm.",
      "If billed via a UPI app or app store, revoke the mandate there too.",
    ],
  },
  {
    id: "apple-services",
    merchant: "Apple (iCloud+ / Music / One)",
    category: "Cloud & Media",
    method: "app_store",
    billingUrl: "https://account.apple.com/",
    match: /\b(?:apple\.com\/bill|apple\s*services|icloud\+?|apple\s*music|apple\s*one|apple\s*tv)\b/i,
    steps: [
      "On iPhone/iPad open Settings → your name → Subscriptions (or use App Store / account.apple.com).",
      "Pick the recurring plan (iCloud+, Music, TV+, or One).",
      "Tap Cancel Subscription and verify the expiry date shown.",
    ],
  },
  {
    id: "jiocinema",
    merchant: "JioCinema",
    category: "Streaming",
    method: "web_portal",
    match: /\bjiocinema\b/i,
    steps: [
      "Open the JioCinema / JioHotstar app and go to Account → Subscriptions.",
      "Select your active plan and tap Cancel Autopay / Cancel Subscription.",
      "Also check your UPI app's Autopay section and revoke any remaining mandate.",
    ],
  },
  {
    id: "audible",
    merchant: "Audible",
    category: "Audio",
    method: "web_portal",
    billingUrl: "https://www.audible.in/account/overview",
    match: /\baudible\b/i,
    steps: [
      "Sign in at audible.in/account/overview on desktop web.",
      "Select Cancel membership under Your Membership details.",
      "Follow through the final confirmation screen and check your confirmation email.",
    ],
  },
  {
    id: "hoichoi",
    merchant: "Hoichoi",
    category: "Streaming",
    method: "web_portal",
    match: /\bhoichoi\b/i,
    steps: [
      "Sign in on the Hoichoi website and open Account → Subscription.",
      "Select Cancel Auto-Renewal / Manage Subscription.",
      "If subscribed via Google Play or Apple, cancel through the respective store.",
    ],
  },
  {
    id: "sunnxt",
    merchant: "Sun NXT",
    category: "Streaming",
    method: "web_portal",
    match: /\bsun\s*nxt\b/i,
    steps: [
      "Open Sun NXT → Account → My Subscriptions.",
      "Tap Cancel Auto-Renewal and confirm.",
      "Verify no active UPI AutoPay or app-store subscription remains.",
    ],
  },
  {
    id: "aha",
    merchant: "aha Video",
    category: "Streaming",
    method: "web_portal",
    match: /\baha\s*(?:video|ott|media)?\b/i,
    steps: [
      "Sign in to aha → My Account → Subscriptions.",
      "Choose Cancel Auto-Renewal and confirm.",
      "Revoke the matching UPI AutoPay or app-store mandate if present.",
    ],
  },
  {
    id: "jiosaavn",
    merchant: "JioSaavn",
    category: "Music",
    method: "web_portal",
    match: /\bjiosaavn|saavn\b/i,
    steps: [
      "Open JioSaavn → Settings → Subscription / Manage Plan.",
      "Turn off auto-renewal or cancel the Pro subscription.",
      "If billed through Google Play, Apple, or UPI AutoPay, cancel there too.",
    ],
  },
  {
    id: "gaana",
    merchant: "Gaana",
    category: "Music",
    method: "web_portal",
    match: /\bgaana\b/i,
    steps: [
      "Open Gaana → Settings → Manage Subscription.",
      "Cancel auto-renewal before the next billing date.",
      "Check Google Play / Apple / UPI AutoPay to confirm the mandate is revoked.",
    ],
  },

  // Cloud & storage
  {
    id: "google-one",
    merchant: "Google One",
    category: "Cloud",
    method: "web_portal",
    billingUrl: "https://one.google.com/settings",
    match: /\b(?:google\s*one|google\s*\*?\s*storage|google\s*play\s*storage)\b/i,
    steps: [
      "Open one.google.com/settings on the Google account being billed.",
      "Select Cancel membership and confirm.",
      "Note: keep your storage usage under the free 15 GB limit before the cycle ends.",
    ],
  },
  {
    id: "google-workspace",
    merchant: "Google Workspace",
    category: "SaaS",
    method: "web_portal",
    billingUrl: "https://admin.google.com/",
    match: /\b(?:google\s*workspace|g\s*suite)\b/i,
    steps: [
      "Sign in to admin.google.com as an administrator.",
      "Go to Billing → Subscriptions → select Google Workspace → Cancel Subscription.",
      "Download any needed invoices and data exports before cancelling.",
    ],
  },
  {
    id: "microsoft-365",
    merchant: "Microsoft 365",
    category: "Cloud & Productivity",
    method: "web_portal",
    billingUrl: "https://account.microsoft.com/services",
    match: /\b(?:microsoft\s*365|office\s*365|msft\s*\*?\s*365|onedrive)\b/i,
    steps: [
      "Sign in at account.microsoft.com/services.",
      "Select Manage next to Microsoft 365 and choose Cancel subscription.",
      "Follow the prompts until recurring billing is turned off.",
    ],
  },
  {
    id: "dropbox",
    merchant: "Dropbox",
    category: "Cloud",
    method: "web_portal",
    billingUrl: "https://www.dropbox.com/account/plan",
    match: /\bdropbox\b/i,
    steps: [
      "Sign in at dropbox.com/account/plan.",
      "Click Cancel plan at the bottom of the page.",
      "Confirm the downgrade to Basic so renewals stop at period end.",
    ],
  },
  {
    id: "adobe",
    merchant: "Adobe Creative Cloud",
    category: "SaaS",
    method: "web_portal",
    billingUrl: "https://account.adobe.com/plans",
    match: /\badobe\b/i,
    steps: [
      "Sign in at account.adobe.com/plans.",
      "Click Manage plan → Cancel your plan.",
      "Review any early-termination fee warning before confirming annual-billed-monthly plans.",
    ],
  },

  // SaaS, AI & developer tools
  {
    id: "openai-chatgpt",
    merchant: "ChatGPT / OpenAI",
    category: "AI & SaaS",
    method: "web_portal",
    billingUrl: "https://chatgpt.com/",
    match: /\b(?:openai|chatgpt)\b/i,
    steps: [
      "Open ChatGPT → Profile → Settings → Subscription (or API Billing at platform.openai.com).",
      "Click Manage → Cancel Plan.",
      "If subscribed through the iOS or Android app, cancel in Apple or Google Play Subscriptions.",
    ],
  },
  {
    id: "anthropic-claude",
    merchant: "Claude / Anthropic",
    category: "AI & SaaS",
    method: "web_portal",
    billingUrl: "https://claude.ai/settings/billing",
    match: /\b(?:anthropic|claude\.ai|claude\s*pro)\b/i,
    steps: [
      "Sign in at claude.ai/settings/billing.",
      "Select Cancel subscription and complete confirmation.",
      "If billed via Apple App Store or Google Play, cancel through the app store instead.",
    ],
  },
  {
    id: "notion",
    merchant: "Notion",
    category: "SaaS",
    method: "web_portal",
    billingUrl: "https://www.notion.so/",
    match: /\bnotion\b/i,
    steps: [
      "In Notion, open Settings & members → Billing.",
      "Click Downgrade to Free (or Manage plan → Cancel).",
      "Confirm the change before the next renewal date.",
    ],
  },
  {
    id: "figma",
    merchant: "Figma",
    category: "SaaS",
    method: "web_portal",
    billingUrl: "https://www.figma.com/",
    match: /\bfigma\b/i,
    steps: [
      "Open Figma → Admin / Settings → Billing.",
      "Select Downgrade to Starter or remove paid seats before the renewal date.",
      "Save the billing confirmation email.",
    ],
  },
  {
    id: "canva",
    merchant: "Canva",
    category: "SaaS",
    method: "web_portal",
    billingUrl: "https://www.canva.com/settings/billing-and-teams",
    match: /\bcanva\b/i,
    steps: [
      "Open Canva → Settings → Billing & plans.",
      "Click the menu next to your subscription → Cancel subscription.",
      "Confirm cancellation (or cancel via Google Play / Apple if billed on mobile).",
    ],
  },
  {
    id: "slack",
    merchant: "Slack",
    category: "SaaS",
    method: "web_portal",
    match: /\bslack\b/i,
    steps: [
      "Workspace Owners can open Workspace Settings → Billing.",
      "Select Settings → Cancel Plan and follow the downgrade prompts.",
      "Export needed history before the billing period ends.",
    ],
  },
  {
    id: "zoom",
    merchant: "Zoom",
    category: "SaaS",
    method: "web_portal",
    billingUrl: "https://zoom.us/billing",
    match: /\bzoom(?:\.us|\s*video|\s*communications|\s*pro)?\b/i,
    steps: [
      "Sign in at zoom.us/billing.",
      "Go to Current Plans → Manage → Cancel Subscription.",
      "Complete the short confirmation flow so auto-renewal stops.",
    ],
  },
  {
    id: "github",
    merchant: "GitHub",
    category: "Developer",
    method: "web_portal",
    billingUrl: "https://github.com/settings/billing",
    match: /\bgithub\b/i,
    steps: [
      "Open github.com/settings/billing (or your organization's Billing settings).",
      "Under Plans or Add-ons (Pro / Copilot), choose Cancel or Downgrade.",
      "Confirm the effective cancellation date.",
    ],
  },
  {
    id: "grammarly",
    merchant: "Grammarly",
    category: "SaaS",
    method: "web_portal",
    billingUrl: "https://account.grammarly.com/subscription",
    match: /\bgrammarly\b/i,
    steps: [
      "Sign in at account.grammarly.com/subscription.",
      "Select Cancel Subscription at the bottom of the page.",
      "Confirm cancellation until the status shows cancelled.",
    ],
  },
  {
    id: "linkedin-premium",
    merchant: "LinkedIn Premium",
    category: "Career",
    method: "web_portal",
    billingUrl: "https://www.linkedin.com/mypreferences/d/manage-subscription",
    match: /\blinkedin\b/i,
    steps: [
      "Open LinkedIn → Me → Settings & Privacy → Account preferences → Subscriptions.",
      "Click Manage subscription → Cancel subscription.",
      "If billed through Apple or Google Play, cancel directly in that store.",
    ],
  },
  {
    id: "x-premium",
    merchant: "X Premium (Twitter)",
    category: "Social",
    method: "web_portal",
    match: /\b(?:x\s*premium|twitter\s*blue|x\s*corp)\b/i,
    steps: [
      "Open X → More → Premium → Manage your current subscription.",
      "Follow the Stripe/web portal link to cancel renewal.",
      "For mobile app-store subscriptions, cancel in Apple or Google Play.",
    ],
  },
  {
    id: "duolingo",
    merchant: "Duolingo",
    category: "Education",
    method: "app_store",
    billingUrl: "https://www.duolingo.com/settings/super",
    match: /\bduolingo\b/i,
    steps: [
      "Open Duolingo → Profile → Settings → Manage Subscription.",
      "Select Cancel Subscription (web subscriptions cancel at duolingo.com/settings/super).",
      "For mobile subscriptions, cancel inside Google Play or Apple Subscriptions.",
    ],
  },
  {
    id: "1password",
    merchant: "1Password",
    category: "Security",
    method: "web_portal",
    billingUrl: "https://1password.com/",
    match: /\b1password|agilebits\b/i,
    steps: [
      "Sign in to your account on 1password.com.",
      "Go to Billing → Freeze or Cancel subscription.",
      "Export an emergency backup of vaults before the account freezes.",
    ],
  },

  // News & publications
  {
    id: "the-hindu",
    merchant: "The Hindu",
    category: "News",
    method: "web_portal",
    billingUrl: "https://www.thehindu.com/",
    match: /\bthe\s*hindu\b/i,
    steps: [
      "Sign in at thehindu.com → Account → My Subscriptions.",
      "Turn off auto-renewal or submit a cancellation request.",
      "Revoke any matching UPI AutoPay or Card SI mandate after confirming.",
    ],
  },
  {
    id: "indian-express",
    merchant: "The Indian Express",
    category: "News",
    method: "web_portal",
    billingUrl: "https://indianexpress.com/",
    match: /\bindian\s*express\b/i,
    steps: [
      "Sign in at indianexpress.com and open your profile → Subscriptions.",
      "Disable auto-renewal or contact support before the renewal date.",
      "Check your UPI app or SI Hub for any remaining mandate.",
    ],
  },
  {
    id: "livemint",
    merchant: "Mint / LiveMint",
    category: "News",
    method: "web_portal",
    billingUrl: "https://www.livemint.com/",
    match: /\b(?:livemint|ht\s*digital|mint\s*sub)\b/i,
    steps: [
      "Sign in at livemint.com → My Account → Subscriptions.",
      "Select Manage / Cancel Auto-Renewal.",
      "Revoke the matching UPI AutoPay or Card SI mandate if still active.",
    ],
  },
  {
    id: "the-ken",
    merchant: "The Ken",
    category: "News",
    method: "web_portal",
    billingUrl: "https://the-ken.com/",
    match: /\bthe\s*-?\s*ken\b/i,
    steps: [
      "Sign in at the-ken.com → Account → Subscription.",
      "Disable auto-renewal or cancel your active plan.",
      "Verify no active card SI or UPI AutoPay mandate remains.",
    ],
  },
  {
    id: "morning-context",
    merchant: "The Morning Context",
    category: "News",
    method: "web_portal",
    billingUrl: "https://themorningcontext.com/",
    match: /\bmorning\s*context\b/i,
    steps: [
      "Sign in at themorningcontext.com → Account → Subscription.",
      "Select Cancel Subscription / Turn off auto-renewal.",
      "Check your next bank statement to confirm the charge stops.",
    ],
  },
  {
    id: "et-prime",
    merchant: "Economic Times Prime",
    category: "News",
    method: "web_portal",
    billingUrl: "https://economictimes.indiatimes.com/",
    match: /\b(?:et\s*prime|times\s*prime|times\s*internet)\b/i,
    steps: [
      "Sign in to ET Prime / Times Prime → My Subscriptions.",
      "Select Cancel Auto-Renewal and confirm.",
      "Revoke any UPI AutoPay or Card SI mandate in your bank/UPI app.",
    ],
  },

  // Fitness & wellness
  {
    id: "cultfit",
    merchant: "Cult.fit",
    category: "Fitness",
    method: "web_portal",
    match: /\b(?:cult\.?fit|cure\.?fit)\b/i,
    steps: [
      "Open the Cult.fit app → Profile → Orders / Memberships.",
      "Select your active membership and check pause/cancellation options.",
      "If billed via EMI or auto-pay, cancel the mandate only after Cult confirms the closure.",
    ],
  },
  {
    id: "strava",
    merchant: "Strava",
    category: "Fitness",
    method: "web_portal",
    billingUrl: "https://www.strava.com/settings/membership",
    match: /\bstrava\b/i,
    steps: [
      "Open strava.com/settings/membership on desktop web.",
      "Select Cancel Your Subscription and follow the confirmation prompts.",
      "If subscribed on mobile, cancel in Apple or Google Play Subscriptions.",
    ],
  },
  {
    id: "headspace",
    merchant: "Headspace",
    category: "Wellness",
    method: "web_portal",
    billingUrl: "https://www.headspace.com/settings/subscriptions",
    match: /\bheadspace\b/i,
    steps: [
      "Sign in at headspace.com/settings/subscriptions.",
      "Select Turn off auto-renew or Cancel.",
      "For mobile-billed plans, cancel in Apple or Google Play Subscriptions.",
    ],
  },
  {
    id: "calm",
    merchant: "Calm",
    category: "Wellness",
    method: "web_portal",
    billingUrl: "https://www.calm.com/",
    match: /\bcalm(?:\.com|\s*app|\s*sleep)?\b/i,
    steps: [
      "Sign in at calm.com → Profile → Manage Subscription.",
      "Select Cancel Subscription and keep the confirmation message.",
      "If billed via Apple or Google Play, cancel through the respective store.",
    ],
  },

  // Delivery & mobility
  {
    id: "swiggy-one",
    merchant: "Swiggy One",
    category: "Delivery",
    method: "upi_app",
    match: /\bswiggy(?:\s*one)?\b/i,
    steps: [
      "Open the Swiggy app → Profile → Swiggy One Membership.",
      "Check auto-renewal settings and turn off auto-renew if enabled.",
      "If billed via UPI AutoPay, revoke the Swiggy mandate in your UPI app.",
    ],
  },
  {
    id: "zomato-gold",
    merchant: "Zomato Gold",
    category: "Delivery",
    method: "upi_app",
    match: /\bzomato(?:\s*gold)?\b/i,
    steps: [
      "Open the Zomato app → Profile → Zomato Gold.",
      "Turn off auto-renewal inside membership settings.",
      "Revoke the matching UPI AutoPay mandate if your UPI app lists one.",
    ],
  },
  {
    id: "uber-one",
    merchant: "Uber One",
    category: "Mobility",
    method: "web_portal",
    match: /\buber\s*one\b/i,
    steps: [
      "Open the Uber app → Account → Uber One.",
      "Select Manage Membership → End Membership.",
      "Confirm cancellation at least 48 hours before your next renewal date.",
    ],
  },
];

export function expandBrokerName(name: string): string {
  if (BROKERAGE_RE.test(name) && /\sSe$/i.test(name)) {
    return name.replace(/\sSe$/i, " Securities");
  }
  return name;
}

export function classifyRecurringItem(
  name: string,
  options?: {
    evidence?: string;
    storedRail?: string | null;
    isSubscriptionHint?: boolean;
  },
): RecurringClassification {
  const combined = `${name || ""} ${options?.evidence || ""} ${options?.storedRail || ""}`.trim();
  if (BROKERAGE_RE.test(String(name || "").trim())) {
    return "brokerage_transfer";
  }
  if (LOAN_EMI_RE.test(combined)) {
    return "loan_emi";
  }
  if (
    options?.isSubscriptionHint === true ||
    MERCHANT_CANCEL_GUIDES.some((entry) => entry.match.test(String(name || ""))) ||
    SUBSCRIPTION_HINT_RE.test(combined)
  ) {
    return "subscription";
  }
  return "unknown_recurring";
}

export function resolveRecurringRail(
  name: string,
  classification: RecurringClassification,
  storedRail: string | null | undefined,
  evidence: string,
): string {
  const rawStored = typeof storedRail === "string" ? storedRail.trim() : "";
  const explicitStored = rawStored && rawStored !== UPI_AUTOPAY_RAIL ? rawStored : null;
  const combined = `${name || ""} ${evidence || ""}`.trim();

  if (classification === "brokerage_transfer") {
    if (explicitStored) return explicitStored;
    if (MANDATE_TOKEN_RE.test(combined)) {
      return NACH_TOKEN_RE.test(combined) ? NACH_RAIL : UPI_AUTOPAY_RAIL;
    }
    return BROKERAGE_RAIL;
  }

  if (classification === "loan_emi") {
    if (explicitStored && explicitStored !== RECURRING_DEBIT_RAIL) return explicitStored;
    if (UPI_TOKEN_RE.test(combined)) return UPI_AUTOPAY_RAIL;
    if (NACH_TOKEN_RE.test(combined)) return NACH_RAIL;
    return LOAN_EMI_RAIL;
  }

  if (explicitStored) return explicitStored;
  if (UPI_TOKEN_RE.test(combined)) return UPI_AUTOPAY_RAIL;
  if (NACH_TOKEN_RE.test(combined)) return NACH_RAIL;
  if (CARD_SI_TOKEN_RE.test(combined)) return CARD_SI_RAIL;
  if (rawStored === UPI_AUTOPAY_RAIL && UPI_TOKEN_RE.test(combined)) return UPI_AUTOPAY_RAIL;
  return RECURRING_DEBIT_RAIL;
}

export function getRailKey(paymentRail: string | null | undefined): RailKey {
  const rail = String(paymentRail || "");
  if (NACH_TOKEN_RE.test(rail) || /mandate/i.test(rail)) return "enach";
  if (CARD_SI_TOKEN_RE.test(rail) || /\bcard\b/i.test(rail)) return "card_si";
  return "upi_autopay";
}

export function getCancelGuide(merchantName: string, paymentRail?: string | null): CancelGuide {
  const matched = MERCHANT_CANCEL_GUIDES.find((entry) => entry.match.test(String(merchantName || "")));
  if (matched) {
    const { match: _unused, ...guide } = matched;
    return guide;
  }
  return RAIL_CANCEL_GUIDES[getRailKey(paymentRail)];
}

export function formatCycleLabel(cycle: string | null | undefined): string {
  const normalized = String(cycle || "monthly").toLowerCase();
  if (normalized === "yearly" || normalized === "annual") return "yearly";
  if (normalized === "quarterly") return "quarterly";
  return "monthly";
}

export function buildCancellationDraft(input: {
  merchantName: string;
  amount: string | number;
  currency: string;
  billingCycle: string;
  lastChargedAt: string;
}): { subject: string; body: string; text: string } {
  const merchant = String(input.merchantName || "Merchant").trim();
  const currency = /^[A-Za-z]{3}$/.test(input.currency || "") ? input.currency.toUpperCase() : "INR";
  const amountText = `${currency} ${String(input.amount)}`;
  const cycle = formatCycleLabel(input.billingCycle);
  const lastDate = String(input.lastChargedAt || "").trim();

  const subject = `Request to cancel recurring subscription - ${merchant}`;
  const body = [
    `Hello ${merchant} Support,`,
    "",
    `Please cancel my recurring ${cycle} subscription and stop all future renewals and auto-debit charges.`,
    "",
    "Charge details for reference:",
    `- Merchant: ${merchant}`,
    `- Last charge amount: ${amountText}`,
    `- Last charge date: ${lastDate}`,
    `- Billing cycle: ${cycle}`,
    "",
    "Please reply with written confirmation once the cancellation is complete.",
    "",
    "Thank you.",
  ].join("\n");

  return {
    subject,
    body,
    text: `Subject: ${subject}\n\n${body}`,
  };
}

export function buildCancellationMailto(
  guide: Pick<CancelGuide, "supportEmail">,
  draft: { subject: string; body: string },
): string {
  const recipient = guide.supportEmail ? encodeURIComponent(guide.supportEmail) : "";
  const query = `subject=${encodeURIComponent(draft.subject)}&body=${encodeURIComponent(draft.body)}`;
  return `mailto:${recipient}?${query}`;
}

export function billingCycleDays(cycle: string | null | undefined): number {
  const normalized = String(cycle || "monthly").toLowerCase();
  if (normalized === "yearly" || normalized === "annual") return 365;
  if (normalized === "quarterly") return 90;
  return 30;
}

function addUtcDays(isoDate: string, days: number): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const parsed = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return null;
  parsed.setUTCDate(parsed.getUTCDate() + days);
  return parsed.toISOString().slice(0, 10);
}

export function computeExpectedEndDate(lastChargedAt: string, billingCycle: string): string | null {
  return addUtcDays(lastChargedAt, billingCycleDays(billingCycle));
}

export type CancellationEvaluationInput = {
  status: SubscriptionStatus;
  billingCycle: string;
  cancelRequestedAt: string | null;
  expectedEndDate: string | null;
  matchingDebitDatesAfterRequest: string[];
  latestCompletedStatementPeriodEnd: string | null;
};

/**
 * Pure mirror of the SQL reconciliation rules:
 * - Only `cancel_requested` rows are promoted automatically.
 * - A matching debit dated strictly after `cancel_requested_at` promotes to `charged_again`.
 * - Otherwise, a completed statement whose `review_period_end` covers at least one full
 *   billing cycle past `expected_end_date` promotes to `verified_stopped`.
 */
export function evaluateCancellationStatus(input: CancellationEvaluationInput): {
  status: SubscriptionStatus;
  chargedAgainAt: string | null;
} {
  if (input.status !== "cancel_requested" || !input.cancelRequestedAt) {
    return { status: input.status, chargedAgainAt: null };
  }

  const requestDay = input.cancelRequestedAt.slice(0, 10);
  const laterDebits = input.matchingDebitDatesAfterRequest
    .filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date) && date > requestDay)
    .sort();
  if (laterDebits.length > 0) {
    return {
      status: "charged_again",
      chargedAgainAt: laterDebits[laterDebits.length - 1],
    };
  }

  if (input.expectedEndDate && input.latestCompletedStatementPeriodEnd) {
    const verificationCutoff = addUtcDays(input.expectedEndDate, billingCycleDays(input.billingCycle));
    if (verificationCutoff && input.latestCompletedStatementPeriodEnd >= verificationCutoff) {
      return { status: "verified_stopped", chargedAgainAt: null };
    }
  }

  return { status: "cancel_requested", chargedAgainAt: null };
}
