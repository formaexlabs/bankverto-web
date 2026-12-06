import { publicPageMetadata } from "@/lib/seo";
import { SubscriptionRevokeVisual } from "@/app/components/caldera/FeatureVisuals";
import CapsuleButton from "@/app/components/caldera/CapsuleButton";
import { RevealBlock, StaggerGrid, StaggerItem } from "@/app/components/caldera/MotionPrimitives";

export const metadata = publicPageMetadata({
  path: "/personal",
  title: "Personal Bank Statement Converter & Subscription Tracker | Bankverto",
  description:
    "Convert bank and credit card statements to Excel or CSV, read plain-English transactions, track multiple accounts, and revoke recurring subscriptions in 1 click.",
  keywords: [
    "personal bank statement converter",
    "bank statement to excel",
    "subscription tracker bank statement",
    "UPI autopay tracker",
    "personal finance ledger India",
  ],
});

const BENEFITS = [
  {
    title: "Full-Context Humanization",
    body: "Turn cryptic UPI, NEFT, and NACH codes into clear sentences, and edit any description inline with permanent manual override protection.",
  },
  {
    title: "Multi-Account Clarity",
    body: "Group Savings, Current, and Credit Card statements under dedicated accounts with isolated per-account balance charts.",
  },
  {
    title: "1-Click Subscription Revoke",
    body: "Spot monthly, quarterly, and yearly mandates, suppress false positives forever, and follow exact UPI AutoPay / NACH cancel steps.",
  },
];

const STEPS = [
  { num: "01", title: "Upload", desc: "Drop PDF, CSV, Excel, OFX, XML, MT940, or scanned images. Unlock password-protected PDFs inline." },
  { num: "02", title: "Overview", desc: "Inspect monthly page quota, cross-account inflows/outflows, net savings, and category breakdowns." },
  { num: "03", title: "Accounts", desc: "Track every bank and credit card account separately with closing balances and statement counts." },
  { num: "04", title: "Transactions", desc: "Latest-on-top ledger with raw narration hover tooltips, inline edits, and CSV/Excel exports." },
  { num: "05", title: "Subscriptions", desc: "Detect recurring charges by rail (UPI AutoPay, Card SI, NACH) and revoke unwanted tracking in 1 click." },
  { num: "06", title: "Upgrade", desc: "Start Free (15 pages/mo) or scale to Personal Plus (₹199/mo) and Personal Pro (₹399/mo)." },
];

export default function PersonalShowcasePage() {
  return (
    <div className="caldera-container" style={{ paddingTop: 92 }}>
      {/* Split Opening */}
      <section
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(290px, 1fr))",
          gap: 16,
          marginBottom: 48,
        }}
      >
        <SubscriptionRevokeVisual />

        <div
          className="caldera-panel-cream"
          style={{
            padding: 32,
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            gap: 24,
          }}
        >
          <div>
            <span className="caldera-chip-lemon" style={{ marginBottom: 20 }}>
              Personal Finance Workspace
            </span>
            <h1
              className="display-font"
              style={{ fontSize: "clamp(44px, 5vw, 70px)", lineHeight: 0.94, margin: "0 0 20px" }}
            >
              Every Statement, Readable In Plain English.
            </h1>
            <p style={{ margin: 0, fontSize: 18 }}>
              Designed for individuals, freelancers, and households who want complete visibility across bank accounts and recurring mandates without manual spreadsheets.
            </p>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
            <CapsuleButton href="/signup" variant="charcoal" size="lg">
              Start Free Personal Account
            </CapsuleButton>
            <CapsuleButton href="/pricing" variant="outline" size="lg">
              Compare Plans
            </CapsuleButton>
          </div>
        </div>
      </section>

      {/* 3 Compact Benefit Cards */}
      <StaggerGrid
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
          gap: 16,
          marginBottom: 100,
        }}
      >
        {BENEFITS.map((b) => (
          <StaggerItem key={b.title} className="caldera-panel-cream" style={{ borderRadius: 32, padding: 32 }}>
            <h2 className="display-font" style={{ fontSize: 27, lineHeight: 1, letterSpacing: "0.02em", margin: "0 0 12px" }}>
              {b.title}
            </h2>
            <p style={{ margin: 0, fontSize: 15 }}>{b.body}</p>
          </StaggerItem>
        ))}
      </StaggerGrid>

      {/* 6-Page Workflow */}
      <section style={{ marginBottom: 40 }}>
        <RevealBlock>
          <h2 className="caldera-section-heading" style={{ marginBottom: 40 }}>
            Six Focused Pages. Zero Clutter.
          </h2>
        </RevealBlock>
        <StaggerGrid
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
            gap: 16,
          }}
        >
          {STEPS.map((s) => (
            <StaggerItem key={s.num} className="caldera-panel-cream" style={{ borderRadius: 32, padding: 32 }}>
              <div className="display-font" style={{ fontSize: 48, color: "var(--color-orange)", lineHeight: 1, marginBottom: 12 }}>
                {s.num}
              </div>
              <h3 className="display-font" style={{ fontSize: 32, lineHeight: 1, margin: "0 0 10px" }}>
                {s.title}
              </h3>
              <p style={{ margin: 0, fontSize: 15 }}>{s.desc}</p>
            </StaggerItem>
          ))}
        </StaggerGrid>
      </section>
    </div>
  );
}
