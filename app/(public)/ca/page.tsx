import { headers } from "next/headers";
import { publicPageMetadata, caWorkspaceSchema, safeJsonLd } from "@/lib/seo";
import { FyContinuityVisual } from "@/app/components/caldera/FeatureVisuals";
import CapsuleButton from "@/app/components/caldera/CapsuleButton";
import { RevealBlock, StaggerGrid, StaggerItem } from "@/app/components/caldera/MotionPrimitives";

export const metadata = publicPageMetadata({
  path: "/ca",
  title: "CA Bank Statement to TallyPrime Converter & FY Ledger | Bankverto",
  description:
    "Convert multi-bank client PDFs into TallyPrime XLSX and XML with a 12-month Apr-Mar continuity strip, inline ledger overrides, and PDF snippet proof.",
  keywords: [
    "bank statement to tally",
    "TallyPrime bank statement converter",
    "CA bank statement converter",
    "PDF to Tally XML",
    "12 month bank statement reconciliation",
  ],
});

const CA_STEPS = [
  { num: "01", title: "Bulk upload", desc: "Drop multi-bank client PDFs and spreadsheets with a single password prompt for locked files." },
  { num: "02", title: "Clients overview", desc: "Track client roster coverage, pending review counts, and last exported dates in one view." },
  { num: "03", title: "Client workspace", desc: "12-month Apr to Mar FY strip, inline Tally Ledger and Voucher Type edits, Q-key flagging, and PDF proof." },
  { num: "04", title: "Upgrade and PAYG", desc: "Scale with CA Starter, Practice, or Firm plans plus 12-month PAYG page packs for audit season." },
];

const MATRIX = [
  { metric: "Missing month detection", manual: "Manual folder and email hunting", bankverto: "12-month Apr to Mar visual strip and 1-click WhatsApp reminder" },
  { metric: "Balance continuity check", manual: "Manual Excel formula checks", bankverto: "Automated row-by-row math and break-date filtering" },
  { metric: "Tally ledger mapping", manual: "Copy-paste narration cleanup", bankverto: "Tally Masters autocomplete and client-specific rules" },
  { metric: "Audit and client queries", manual: "Screenshots in scattered chats", bankverto: "Q-key Flagged tag and 1-click Client Query Sheet XLSX" },
];

export default async function CAShowcasePage() {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <div className="caldera-container" style={{ paddingTop: 92, paddingBottom: 48 }}>
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: safeJsonLd(caWorkspaceSchema) }}
      />
      {/* Split Opening: Copy Left, Interactive FY Continuity Visual Right */}
      <section className="caldera-split-hero" style={{ marginBottom: 56 }}>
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
              For Chartered Accountants &amp; Tax Practitioners
            </span>
            <h1
              className="display-font"
              style={{ fontSize: "clamp(40px, 4.6vw, 64px)", lineHeight: 0.96, margin: "0 0 18px" }}
            >
              Twelve-month client books for TallyPrime
            </h1>
            <p style={{ margin: 0, fontSize: 17, color: "var(--color-muted)", maxWidth: "46ch" }}>
              Built for Indian CA practices managing multi-bank Apr to Mar Financial Year statements, Tally Masters, invoice and GSTR-2B matching, and strict client-level isolation.
            </p>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
            <CapsuleButton href="/signup" variant="primary" size="lg">
              Start CA Free Trial (25 Pages)
            </CapsuleButton>
            <CapsuleButton href="/security" variant="outline" size="lg">
              Inspect CA DPA &amp; RLS
            </CapsuleButton>
          </div>
        </div>

        <FyContinuityVisual />
      </section>

      {/* 4-Step CA Workflow (Balanced 2x2 Grid) */}
      <section style={{ marginBottom: 64 }}>
        <RevealBlock>
          <h2 className="caldera-section-heading" style={{ marginBottom: 28 }}>
            Four steps for practice bookkeeping
          </h2>
        </RevealBlock>
        <StaggerGrid className="caldera-grid-2">
          {CA_STEPS.map((s) => (
            <StaggerItem key={s.num} className="caldera-panel-cream" style={{ borderRadius: 20, padding: 24, display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span className="tabular-nums" style={{ fontSize: 12, fontWeight: 700, padding: "4px 10px", borderRadius: 9999, background: "rgba(109, 40, 217, 0.1)", color: "var(--color-violet)" }}>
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

      {/* Full-Width Outcome Matrix */}
      <RevealBlock>
        <h2 className="caldera-section-heading" style={{ marginBottom: 28 }}>
          Manual spreadsheets vs. Bankverto CA
        </h2>
        <div className="caldera-panel-cream" style={{ padding: 28, borderRadius: 20 }}>
          <div className="caldera-matrix-row caldera-matrix-head" style={{ paddingBottom: 14, borderBottom: "1.5px dotted var(--color-ink)", fontWeight: 600, fontSize: 13 }}>
            <span>Workflow</span>
            <span>Manual Process</span>
            <span style={{ color: "var(--color-orange)" }}>Bankverto CA</span>
          </div>
          {MATRIX.map((row, idx) => (
            <div
              key={row.metric}
              className="caldera-matrix-row"
              style={{
                padding: "16px 0",
                borderBottom: idx === MATRIX.length - 1 ? "none" : "1.5px dotted rgba(7,6,7,0.22)",
                fontSize: 15,
              }}
            >
              <strong>{row.metric}</strong>
              <span style={{ color: "var(--color-muted)" }}>{row.manual}</span>
              <span style={{ fontWeight: 600 }}>{row.bankverto}</span>
            </div>
          ))}
        </div>
      </RevealBlock>
    </div>
  );
}
