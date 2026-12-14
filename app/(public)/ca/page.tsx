import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { CA_FAQS, publicPageMetadata, caWorkspaceSchema, safeJsonLd } from "@/lib/seo";
import { FyContinuityVisual } from "@/app/components/caldera/FeatureVisuals";
import CapsuleButton from "@/app/components/caldera/CapsuleButton";
import FaqSection from "@/app/components/caldera/FaqSection";
import { RevealBlock, StaggerGrid, StaggerItem } from "@/app/components/caldera/MotionPrimitives";

export const metadata = publicPageMetadata({
  path: "/ca",
  title: "Bank Statement Converter for CAs & Tally Prime XML | Bankverto",
  description:
    "Bulk bank statement processing software for Chartered Accountants & bookkeepers. Convert PDF & Excel statements to Tally Prime XML with automated reconciliation.",
});

const CA_STEPS = [
  { num: "01", title: "Multi-bank registry", desc: "Register each client's current, savings, and OD accounts mapped to exact Tally Bank Ledgers (e.g. HDFC Bank - 0423)." },
  { num: "02", title: "Tally Masters & rules", desc: "Import TallyPrime Chart of Accounts (.xml/.xlsx) with group validation and create live-previewed narration rules." },
  { num: "03", title: "Splits, Contra & Suspense", desc: "Split Bank Charges + GST, TDS, or Loan EMIs, auto-pair cross-bank Contra transfers, and run Client Suspense Excel round-trips." },
  { num: "04", title: "Verified Tally export", desc: "Run pre-flight continuity checks and export balanced TallyPrime XML and Excel batches with Maker/Reviewer sign-off." },
];

const MATRIX = [
  { metric: "Multi-bank account mapping", manual: "Generic 'Bank Account' import errors", bankverto: "Per-account Tally Bank Ledger registry & auto-binding" },
  { metric: "GST, TDS & Loan EMI splits", manual: "Manual journal re-entry in Tally", bankverto: "1-click split presets with balanced Dr/Cr XML tags" },
  { metric: "Cross-bank Contra transfers", manual: "Duplicate entries across two bank books", bankverto: "Automated Contra pairing excluding secondary legs" },
  { metric: "Suspense & client queries", manual: "Screenshots in scattered chats", bankverto: "Suspense Query Excel export & fuzzy-matched reply re-import" },
];

export default async function CAShowcasePage({
  searchParams,
}: {
  searchParams: Promise<{ workspaceId?: string }>;
}) {
  let activeWorkspaceId: string | null = null;
  let shouldRedirectToWorkspaces = false;
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      const [query, jar, { data: memberships }] = await Promise.all([
        searchParams,
        cookies(),
        supabase.rpc("get_user_ca_workspaces"),
      ]);
      const list = (memberships || []) as { workspace_id: string; role: string }[];
      const requested = query.workspaceId || jar.get("bankverto_ca_workspace")?.value;
      const active = requested
        ? list.find((w) => w.workspace_id === requested)
        : list.find((w) => ["owner", "admin"].includes(w.role)) || list[0];
      if (active) {
        activeWorkspaceId = active.workspace_id;
      } else {
        shouldRedirectToWorkspaces = true;
      }
    }
  } catch {
    // Public preview / unconfigured environment falls through to marketing view
  }

  if (activeWorkspaceId) {
    redirect(`/ca/clients?workspaceId=${encodeURIComponent(activeWorkspaceId)}`);
  }
  if (shouldRedirectToWorkspaces) {
    redirect("/workspaces");
  }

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
            <p style={{ margin: 0, fontSize: 17, color: "var(--color-muted)", maxWidth: "48ch", lineHeight: 1.6 }}>
              Built as a bank statement converter for accountants and Chartered Accountants. Use bulk bank statement processing software to convert bank statement PDF to Excel for CA practices or Tally Prime XML, run automated bank reconciliation data extraction, and import bank statements in Tally Prime from PDF or Excel with 12-month Apr–Mar FY continuity.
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
          <h2 className="caldera-section-heading" style={{ marginBottom: 14 }}>
            Four steps for practice bookkeeping
          </h2>
          <p style={{ margin: "0 0 28px", fontSize: 16, color: "var(--color-muted)", maxWidth: "70ch", lineHeight: 1.6 }}>
            Bankverto is bank statement processing software for accountants designed for bank statement extraction for accounting and bookkeeping. Move from raw client files to bank statement to accounting software exports using our bank statement import utility for Tally Prime, bank statement Excel to Tally XML converter, and clean CSV/Excel/OFX/QFX outputs.
          </p>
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

      <FaqSection
        title="CA Practice & Tally Prime FAQs"
        subtitle="How Chartered Accountants convert PDF and Excel bank statements to Tally Prime XML, pair Contra entries, and process bulk client books."
        faqs={CA_FAQS}
      />
    </div>
  );
}
