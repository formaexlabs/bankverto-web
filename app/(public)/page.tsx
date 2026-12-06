import { headers } from "next/headers";
import { homeMetadata, publicFinancialSoftwareSchema, safeJsonLd } from "@/lib/seo";
import HalftonePoster from "@/app/components/caldera/HalftonePoster";
import ProofStrip from "@/app/components/caldera/ProofStrip";
import WorkspaceSwitcher from "@/app/components/caldera/WorkspaceSwitcher";
import { BalanceMathVisual, TallyExportVisual } from "@/app/components/caldera/FeatureVisuals";
import GrayHalftoneField from "@/app/components/caldera/GrayHalftoneField";
import CapsuleButton from "@/app/components/caldera/CapsuleButton";
import { RevealBlock } from "@/app/components/caldera/MotionPrimitives";
import { ShieldCheck, FileSpreadsheet } from "lucide-react";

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
        <RevealBlock style={{ textAlign: "center", maxWidth: 780, margin: "0 auto 40px" }}>
          <h2 className="caldera-section-heading">Built For Multiple Statement Formats</h2>
          <p style={{ margin: "16px auto 0", fontSize: 17, color: "var(--color-muted)", maxWidth: 580 }}>
            No bank specific templates required. Bankverto AI reads visual PDFs, scans, and native spreadsheets with row by row balance math verification.
          </p>
        </RevealBlock>
        <ProofStrip />
      </section>

      {/* Interactive Dual-Workspace Switcher */}
      <section className="caldera-container" style={{ paddingBottom: 72 }}>
        <RevealBlock style={{ textAlign: "center", maxWidth: 820, margin: "0 auto 40px" }}>
          <h2 className="caldera-section-heading">Two Isolated Workspaces. Zero Overlap.</h2>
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
              }}
            >
              Zero Raw Files.
              <br />
              100% Verified Math.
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
                  Ephemeral Source Purge &amp; Self-Healing Balances
                </h3>
                <p style={{ margin: "0 0 20px", fontSize: 16, color: "var(--color-muted)" }}>
                  Every extracted page checks Previous Balance + Credit - Debit = Current Balance. Once committed, the raw PDF is purged automatically.
                </p>
                <CapsuleButton href="/security" variant="outline">
                  Read Security &amp; DPA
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
                  Plain English Context &amp; TallyPrime Ready Exports
                </h3>
                <p style={{ margin: "0 0 20px", fontSize: 16, color: "var(--color-muted)" }}>
                  Every UPI, NEFT, RTGS, NACH, and SWIFT narration is humanized in full context, and manual edits stay locked against AI overwrites.
                </p>
                <CapsuleButton href="/pricing" variant="primary">
                  View Transparent Pricing
                </CapsuleButton>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
