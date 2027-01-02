import Link from "next/link";
import { headers } from "next/headers";
import { faqPageSchema, homeMetadata, publicFinancialSoftwareSchema, safeJsonLd } from "@/lib/seo";
import HalftonePoster from "@/app/components/caldera/HalftonePoster";
import ProofStrip from "@/app/components/caldera/ProofStrip";
import WorkspaceSwitcher from "@/app/components/caldera/WorkspaceSwitcher";
import { BalanceMathVisual, TallyExportVisual } from "@/app/components/caldera/FeatureVisuals";
import GrayHalftoneField from "@/app/components/caldera/GrayHalftoneField";
import CapsuleButton from "@/app/components/caldera/CapsuleButton";
import FaqSection, { type FaqItem } from "@/app/components/caldera/FaqSection";
import { RevealBlock } from "@/app/components/caldera/MotionPrimitives";
import { ShieldCheck, FileSpreadsheet } from "lucide-react";

const HOME_FAQS: readonly FaqItem[] = [
  {
    question: "Which statement formats and banks does Bankverto support?",
    answer:
      "Bankverto reads digital PDFs, scanned images, password-protected PDFs, CSV, Excel (.xlsx/.xls), OFX, XML, and MT940 files and handles varied bank statement layouts across Indian and international banks without rigid bank-specific templates.",
  },
  {
    question: "How does row-by-row balance math verification work?",
    answer:
      "On every extracted page, Bankverto checks the previous running balance plus credits minus debits against the current row balance. Any mismatch is flagged in the review queue before you export.",
  },
  {
    question: "What happens to my uploaded PDF or spreadsheet after conversion?",
    answer:
      "Uploaded source files enter encrypted private storage strictly for extraction, run under zero-data-retention AI inference (no model training), and are purged immediately once the verified page checkpoint is committed.",
  },
  {
    question: "What export formats are available?",
    answer:
      "You can export reviewed transactions to clean Excel (.xlsx), CSV, JSON, TallyPrime XML, and Tally workbook (.xlsx) depending on your workspace and plan.",
  },
  {
    question: "Can I try Bankverto for free?",
    answer:
      "Yes. Personal accounts start free with 10 pages per month, and Chartered Accountant workspaces have a free tier with 10 pages per month for 1 active client, with no overlap between Personal and CA quotas.",
  },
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
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: safeJsonLd(faqPageSchema(HOME_FAQS)) }}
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
            Upload digital PDFs, scanned images, CSV, Excel, OFX, QFX, XML, or MT940 files, including password-protected statements. Bankverto verifies every row against opening and closing balances before exporting clean Excel, CSV, JSON, or TallyPrime XML.
          </p>
        </RevealBlock>
        <ProofStrip />
      </section>

      {/* Interactive Dual-Workspace Switcher */}
      <section className="caldera-container" style={{ paddingBottom: 72 }}>
        <RevealBlock style={{ textAlign: "center", maxWidth: 820, margin: "0 auto 40px" }}>
          <h2 className="caldera-section-heading">Two isolated workspaces</h2>
          <p style={{ margin: "16px auto 0", fontSize: 17, color: "var(--color-muted)", maxWidth: 620 }}>
            Personal finances and Chartered Accountant client books use separate tables, storage buckets, and quotas.
          </p>
        </RevealBlock>
        <RevealBlock delay={0.08}>
          <WorkspaceSwitcher />
          <nav
            aria-label="Workspace pages"
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "center",
              gap: "12px 28px",
              marginTop: 20,
              fontSize: 15,
              fontWeight: 600,
            }}
          >
            <Link href="/personal">Explore Personal Finance</Link>
            <Link href="/ca">Explore CA Workspace</Link>
          </nav>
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
                letterSpacing: "-0.02em",
                marginBottom: 48,
                textAlign: "center",
              }}
            >
              Verified math
              <br />
              No raw files kept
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
                  Security, encryption &amp; CA DPA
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
                  Map each client&apos;s multi-bank and OD accounts against imported Tally Chart of Accounts, split GST/TDS vouchers (CA Practice+), pair Contra transfers across linked accounts, and resolve Suspense A/c via Excel round-trip.
                </p>
                <CapsuleButton href="/pricing" variant="primary">
                  Compare Personal &amp; CA pricing
                </CapsuleButton>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="caldera-container">
        <FaqSection
          subtitle="Clear answers on supported formats, balance math verification, automatic file deletion, and exports."
          items={HOME_FAQS}
        />
      </div>
    </>
  );
}
