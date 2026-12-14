import { headers } from "next/headers";
import { personalMetadata, personalFinanceSchema, safeJsonLd } from "@/lib/seo";
import { SubscriptionRevokeVisual } from "@/app/components/caldera/FeatureVisuals";
import CapsuleButton from "@/app/components/caldera/CapsuleButton";
import { RevealBlock, StaggerGrid, StaggerItem } from "@/app/components/caldera/MotionPrimitives";

export const metadata = personalMetadata;

const BENEFITS = [
  {
    title: "Readable descriptions",
    body: "Turn cryptic UPI, NEFT, and NACH codes into clear sentences, and edit any description inline with permanent manual override protection.",
  },
  {
    title: "Separate account tracking",
    body: "Group Savings, Current, and Credit Card statements under dedicated accounts with isolated per-account balance charts.",
  },
  {
    title: "1-click subscription revoke",
    body: "Spot monthly, quarterly, and yearly mandates, suppress false positives, and follow exact UPI AutoPay or NACH cancel steps.",
  },
];

const STEPS = [
  { num: "01", title: "Upload", desc: "Drop PDF, CSV, Excel, OFX, XML, MT940, or scanned images. Unlock password-protected PDFs inline." },
  { num: "02", title: "Overview", desc: "Inspect monthly page quota, cross-account inflows and outflows, net savings, and category breakdowns." },
  { num: "03", title: "Accounts", desc: "Track every bank and credit card account separately with closing balances and statement counts." },
  { num: "04", title: "Transactions", desc: "Latest-on-top ledger with raw narration tooltips, inline edits, and CSV or Excel exports." },
  { num: "05", title: "Subscriptions", desc: "Detect recurring charges by rail (UPI AutoPay, Card SI, NACH) and stop unwanted tracking in 1 click." },
  { num: "06", title: "Upgrade", desc: "Start Free (50 pages/mo) or scale to Personal Plus (₹199/mo) and Personal Pro (₹349/mo)." },
];

export default async function PersonalShowcasePage() {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <div className="caldera-container" style={{ paddingTop: 92, paddingBottom: 48 }}>
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: safeJsonLd(personalFinanceSchema) }}
      />
      {/* Split Opening: Copy Left, Interactive Visual Right */}
      <section className="caldera-split-hero" style={{ marginBottom: 48 }}>
        <div
          className="caldera-panel-cream"
          style={{
            padding: 36,
            borderRadius: 24,
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            gap: 28,
          }}
        >
          <div>
            <span className="caldera-chip-lemon" style={{ marginBottom: 18 }}>
              Personal Finance Workspace
            </span>
            <h1
              className="display-font"
              style={{ fontSize: "clamp(40px, 4.6vw, 64px)", lineHeight: 0.96, margin: "0 0 18px" }}
            >
              Every statement in plain English
            </h1>
            <p style={{ margin: 0, fontSize: 17, color: "var(--color-muted)", maxWidth: "48ch", lineHeight: 1.6 }}>
              Upload your bank and credit card statements to see plain-English merchant names, automatic expense categories, monthly cash flow, and recurring subscriptions across every account.
            </p>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
            <CapsuleButton href="/signup" variant="charcoal" size="lg">
              Start free personal account
            </CapsuleButton>
            <CapsuleButton href="/pricing" variant="outline" size="lg">
              Compare plans
            </CapsuleButton>
          </div>
        </div>

        <SubscriptionRevokeVisual />
      </section>

      {/* 3 Compact Benefit Cards */}
      <StaggerGrid className="caldera-grid-3" style={{ marginBottom: 64 }}>
        {BENEFITS.map((b) => (
          <StaggerItem key={b.title} className="caldera-panel-cream" style={{ borderRadius: 20, padding: 24 }}>
            <h2 className="display-font" style={{ fontSize: 24, lineHeight: 1.1, margin: "0 0 10px" }}>
              {b.title}
            </h2>
            <p style={{ margin: 0, fontSize: 15, color: "var(--color-muted)" }}>{b.body}</p>
          </StaggerItem>
        ))}
      </StaggerGrid>

      {/* 6-Page Workflow (Balanced 3x2 Grid) */}
      <section>
        <RevealBlock>
          <h2 className="caldera-section-heading" style={{ marginBottom: 14 }}>
            Six pages from upload to export
          </h2>
          <p style={{ margin: "0 0 28px", fontSize: 16, color: "var(--color-muted)", maxWidth: "70ch", lineHeight: 1.6 }}>
            Track Savings, Current, and Credit Card accounts in one calm workspace—from statement upload and AI categorization to monthly cash flow and recurring mandate management.
          </p>
        </RevealBlock>
        <StaggerGrid className="caldera-grid-3">
          {STEPS.map((s) => (
            <StaggerItem key={s.num} className="caldera-panel-cream" style={{ borderRadius: 20, padding: 24, display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span className="tabular-nums" style={{ fontSize: 12, fontWeight: 700, padding: "4px 10px", borderRadius: 9999, background: "rgba(252, 80, 0, 0.12)", color: "var(--color-orange)" }}>
                  {s.num}
                </span>
                <h3 className="display-font" style={{ fontSize: 24, lineHeight: 1, margin: 0 }}>
                  {s.title}
                </h3>
              </div>
              <p style={{ margin: 0, fontSize: 14, color: "var(--color-muted)" }}>{s.desc}</p>
            </StaggerItem>
          ))}
        </StaggerGrid>
      </section>
    </div>
  );
}
