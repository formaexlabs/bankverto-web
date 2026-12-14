import { headers } from "next/headers";
import { HOME_FAQS, homeMetadata, publicFinancialSoftwareSchema, safeJsonLd } from "@/lib/seo";
import HalftonePoster from "@/app/components/caldera/HalftonePoster";
import ProofStrip from "@/app/components/caldera/ProofStrip";
import WorkspaceSwitcher from "@/app/components/caldera/WorkspaceSwitcher";
import { BalanceMathVisual, TallyExportVisual } from "@/app/components/caldera/FeatureVisuals";
import GrayHalftoneField from "@/app/components/caldera/GrayHalftoneField";
import CapsuleButton from "@/app/components/caldera/CapsuleButton";
import FaqSection from "@/app/components/caldera/FaqSection";
import { RevealBlock } from "@/app/components/caldera/MotionPrimitives";
import { ShieldCheck, FileSpreadsheet } from "lucide-react";

const INDIAN_BANKS = [
  "HDFC Bank",
  "ICICI Bank",
  "State Bank of India (SBI)",
  "Axis Bank",
  "Kotak Mahindra Bank",
  "Punjab National Bank (PNB)",
  "Bank of Baroda",
  "Canara Bank",
  "Union Bank of India",
  "Bank of India",
  "IDFC First Bank",
  "IndusInd Bank",
  "Yes Bank",
  "Federal Bank",
  "IDBI Bank",
  "Indian Bank",
  "Central Bank of India",
  "AU Small Finance Bank",
  "Ujjivan Small Finance Bank",
  "Standard Chartered Bank",
];

const INTERNATIONAL_BANKS = [
  "Chase",
  "Bank of America",
  "Wells Fargo",
  "Citibank",
  "Capital One",
  "TD Bank",
  "Barclays",
  "HSBC",
  "Lloyds",
  "NatWest",
  "Santander",
  "Deutsche Bank",
  "DBS Bank",
  "Revolut",
];

export const metadata = homeMetadata;

export default async function HomePage() {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <>
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: safeJsonLd(publicFinancialSoftwareSchema) }}
      />

      {/* First Screen: Unified Astryx Hero Stage */}
      <div className="caldera-container" style={{ paddingTop: 92 }}>
        <HalftonePoster />
      </div>

      {/* Quantified Proof Strip */}
      <section className="caldera-container caldera-section-pad">
        <RevealBlock style={{ textAlign: "center", maxWidth: 820, margin: "0 auto 40px" }}>
          <h2 className="caldera-section-heading">Reads PDFs, scans, and bank exports</h2>
          <p style={{ margin: "16px auto 0", fontSize: 17, color: "var(--color-muted)", maxWidth: 660, lineHeight: 1.6 }}>
            Use Bankverto as your bank statement converter online and bank statement parser online. Our bank statement data extraction software performs automated bank transaction extraction—from OCR bank statement to Excel, bank statement image to Excel, and PDF bank statement to Excel/CSV, to a clean bank statement to CSV converter, bank statement to JSON converter, or bulk multi-statement conversion into a structured spreadsheet converter.
          </p>
        </RevealBlock>
        <ProofStrip />
      </section>

      {/* Interactive Dual-Workspace Switcher */}
      <section className="caldera-container" style={{ paddingBottom: 72 }}>
        <RevealBlock style={{ textAlign: "center", maxWidth: 820, margin: "0 auto 40px" }}>
          <h2 className="caldera-section-heading">Two isolated workspaces</h2>
          <p style={{ margin: "16px auto 0", fontSize: 17, color: "var(--color-muted)", maxWidth: 620 }}>
            Personal finances and Chartered Accountant client books never share tables, storage buckets, or quotas.
          </p>
        </RevealBlock>
        <RevealBlock delay={0.08}>
          <WorkspaceSwitcher />
        </RevealBlock>
      </section>

      {/* Manifesto & Alternating Isometric Mechanisms */}
      <section style={{ position: "relative", paddingTop: 32, paddingBottom: 64, overflow: "hidden" }}>
        <GrayHalftoneField />
        <div className="caldera-container" style={{ position: "relative", zIndex: 1 }}>
          <RevealBlock>
            <div
              className="display-font"
              style={{
                fontSize: "clamp(44px, 8vw, 124px)",
                lineHeight: 0.94,
                marginBottom: 48,
                textAlign: "center",
              }}
            >
              Verified math.
              <br />
              No raw files kept.
            </div>
          </RevealBlock>

          {/* Pair 1: Narrow Cream Text + Wide Orange Illustration */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(290px, 1fr))",
              gap: 16,
              marginBottom: 16,
            }}
          >
            <div
              className="caldera-panel-cream"
              style={{
                padding: 32,
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                gap: 36,
              }}
            >
              <span className="caldera-icon-badge orange">
                <ShieldCheck size={24} strokeWidth={1.85} aria-hidden="true" />
              </span>
              <div>
                <h3 className="caldera-compact-heading" style={{ marginBottom: 12 }}>
                  Automatic source purge and balance checks
                </h3>
                <p style={{ margin: "0 0 20px", fontSize: 16, color: "var(--color-muted)" }}>
                  Each extracted page checks previous balance plus credits minus debits against the current balance. Once committed, Bankverto deletes the raw PDF.
                </p>
                <CapsuleButton href="/security" variant="outline">
                  Read security and DPA
                </CapsuleButton>
              </div>
            </div>

            <BalanceMathVisual />
          </div>

          {/* Pair 2: Wide Violet Export Visual + Narrow Cream Text */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(290px, 1fr))",
              gap: 16,
            }}
          >
            <TallyExportVisual />

            <div
              className="caldera-panel-cream"
              style={{
                padding: 32,
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                gap: 36,
              }}
            >
              <span className="caldera-icon-badge violet">
                <FileSpreadsheet size={24} strokeWidth={1.85} aria-hidden="true" />
              </span>
              <div>
                <h3 className="caldera-compact-heading" style={{ marginBottom: 12 }}>
                  Multi-bank TallyPrime XML &amp; Excel exports
                </h3>
                <p style={{ margin: "0 0 20px", fontSize: 16, color: "var(--color-muted)" }}>
                  Map each client&apos;s multi-bank and OD accounts against imported Tally Chart of Accounts, split GST/TDS vouchers, auto-pair Contra transfers, and resolve Suspense A/c via Excel round-trip.
                </p>
                <CapsuleButton href="/pricing" variant="primary">
                  View pricing
                </CapsuleButton>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Supported Banks Showcase (layout-free PDF/CSV/Excel support) */}
      <section className="caldera-container" style={{ paddingTop: 24, paddingBottom: 24 }}>
        <RevealBlock style={{ maxWidth: 780, marginBottom: 28 }}>
          <h2 className="caldera-section-heading" style={{ fontSize: "clamp(30px, 3.6vw, 48px)" }}>
            Layout-free support across Indian &amp; global banks
          </h2>
          <p style={{ margin: "12px 0 0", fontSize: 16, color: "var(--color-muted)", lineHeight: 1.6 }}>
            Convert digital PDFs, scanned images, CSV, and Excel statements from major Indian and international banks without rigid templates—every row is checked against opening and closing balances.
          </p>
        </RevealBlock>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
            gap: 16,
          }}
        >
          <div className="caldera-panel-cream" style={{ padding: 28, borderRadius: 20 }}>
            <h3 className="display-font" style={{ fontSize: 22, margin: "0 0 14px", color: "var(--color-ink)" }}>
              Indian Banks
            </h3>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {INDIAN_BANKS.map((bank) => (
                <span
                  key={bank}
                  style={{
                    padding: "6px 12px",
                    borderRadius: 9999,
                    background: "var(--color-canvas)",
                    border: "var(--border-hairline)",
                    fontSize: 13,
                    fontWeight: 600,
                    color: "var(--color-ink)",
                  }}
                >
                  {bank}
                </span>
              ))}
            </div>
          </div>

          <div className="caldera-panel-cream" style={{ padding: 28, borderRadius: 20 }}>
            <h3 className="display-font" style={{ fontSize: 22, margin: "0 0 14px", color: "var(--color-ink)" }}>
              International Banks
            </h3>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {INTERNATIONAL_BANKS.map((bank) => (
                <span
                  key={bank}
                  style={{
                    padding: "6px 12px",
                    borderRadius: 9999,
                    background: "var(--color-canvas)",
                    border: "var(--border-hairline)",
                    fontSize: 13,
                    fontWeight: 600,
                    color: "var(--color-ink)",
                  }}
                >
                  {bank}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Problem-Aware & Comparison FAQs (matching FAQPage JSON-LD) */}
      <div className="caldera-container" style={{ paddingBottom: 32 }}>
        <FaqSection
          title="Frequently asked questions"
          subtitle="Answers on PDF-to-Excel formatting, password-protected and scanned statements, and how Bankverto compares to generic OCR tools."
          faqs={HOME_FAQS}
        />
      </div>
    </>
  );
}
