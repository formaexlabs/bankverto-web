import { publicPageMetadata } from "@/lib/seo";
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
  { num: "01", title: "Bulk Upload", desc: "Drop multi-bank client PDFs & spreadsheets with a single 'Apply password to all locked files' prompt." },
  { num: "02", title: "Clients Overview", desc: "Track client roster coverage (10/12), Needs Review counts, and Last Exported dates in one view." },
  { num: "03", title: "Client Workspace", desc: "12-month Apr–Mar FY strip, inline Tally Ledger + Voucher Type edits, Q-key flagging, and PDF snippet proof." },
  { num: "04", title: "Upgrade & PAYG", desc: "Scale cleanly with CA Starter, Practice, or Firm plans plus 12-month PAYG page packs for audit season." },
];

const MATRIX = [
  { metric: "Missing Month Detection", manual: "Manual folder & email hunting", bankverto: "12-month Apr–Mar visual strip + 1-click WhatsApp reminder" },
  { metric: "Balance Continuity Check", manual: "Manual Excel formula checks", bankverto: "Automated row-by-row math + Red break-date filtering" },
  { metric: "Tally Ledger Mapping", manual: "Copy-paste narration cleanup", bankverto: "Tally Masters autocomplete + If-contains-X client rules" },
  { metric: "Audit & Client Queries", manual: "Screenshots in scattered chats", bankverto: "Q-key Flagged tag + 1-click Client Query Sheet XLSX" },
];

export default function CAShowcasePage() {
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
        <FyContinuityVisual />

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
              For Chartered Accountants &amp; Tax Practitioners
            </span>
            <h1
              className="display-font"
              style={{ fontSize: "clamp(44px, 5vw, 70px)", lineHeight: 0.94, margin: "0 0 20px" }}
            >
              12-Month Client Books, Ready For TallyPrime.
            </h1>
            <p style={{ margin: 0, fontSize: 18 }}>
              Built for Indian CA practices managing multi-bank Apr–Mar Financial Year statements, Tally Masters, invoice/GSTR-2B matching, and strict client-level isolation.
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
      </section>

      {/* 4-Step CA Workflow */}
      <section style={{ marginBottom: 100 }}>
        <RevealBlock>
          <h2 className="caldera-section-heading" style={{ marginBottom: 40 }}>
            Four Pages Built For Practice Speed.
          </h2>
        </RevealBlock>
        <StaggerGrid
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
            gap: 16,
          }}
        >
          {CA_STEPS.map((s) => (
            <StaggerItem key={s.num} className="caldera-panel-cream" style={{ borderRadius: 32, padding: 32 }}>
              <div className="display-font" style={{ fontSize: 48, color: "var(--color-violet)", lineHeight: 1, marginBottom: 12 }}>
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

      {/* 938px Outcome Matrix */}
      <RevealBlock style={{ maxWidth: 938, margin: "0 auto 40px" }}>
        <h2 className="caldera-section-heading" style={{ textAlign: "center", marginBottom: 40 }}>
          Manual Spreadsheets vs. Bankverto CA.
        </h2>
        <div className="caldera-panel-cream" style={{ padding: 36 }}>
          <div className="caldera-matrix-row caldera-matrix-head" style={{ paddingBottom: 14, borderBottom: "1.5px dotted var(--color-ink)", fontWeight: 700, fontSize: 13, textTransform: "uppercase" }}>
            <span>Workflow</span>
            <span>Manual Process</span>
            <span style={{ color: "var(--color-orange)" }}>Bankverto CA</span>
          </div>
          {MATRIX.map((row, idx) => (
            <div
              key={row.metric}
              className="caldera-matrix-row"
              style={{
                padding: "18px 0",
                borderBottom: idx === MATRIX.length - 1 ? "none" : "1.5px dotted rgba(7,6,7,0.25)",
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
