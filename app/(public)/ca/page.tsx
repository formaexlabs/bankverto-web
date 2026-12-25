import { cookies, headers } from "next/headers";
import { Briefcase } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { caMetadata, caWorkspaceSchema, safeJsonLd } from "@/lib/seo";
import { FyContinuityVisual } from "@/app/components/caldera/FeatureVisuals";
import CapsuleButton from "@/app/components/caldera/CapsuleButton";
import FaqSection, { type FaqItem } from "@/app/components/caldera/FaqSection";
import { RevealBlock, StaggerGrid, StaggerItem } from "@/app/components/caldera/MotionPrimitives";

const CA_FAQS: readonly FaqItem[] = [
  {
    question: "How does multi-bank TallyPrime XML mapping work?",
    answer:
      "Register each client's current, savings, and OD accounts against their exact Tally Bank Ledger name (for example, HDFC Bank - 0423) and import your TallyPrime Chart of Accounts (.xml or .xlsx) so exported vouchers match existing masters.",
  },
  {
    question: "How are GST, TDS, Loan EMIs, and Contra transfers handled?",
    answer:
      "You can split Bank Charges + GST, TDS, or Loan EMIs into balanced Dr/Cr XML tags in one click, and auto-pair cross-bank Contra transfers so secondary legs are excluded from duplicate posting.",
  },
  {
    question: "How does the Client Suspense Excel round-trip work?",
    answer:
      "Export unresolved Suspense A/c entries to a structured Excel query sheet for your client, then re-import their filled replies with fuzzy matching to update ledger mappings before final Tally export.",
  },
  {
    question: "Are client records isolated across the practice?",
    answer:
      "Yes. Every CA client's accounts, statements, ledgers, invoices, and exports are scoped to (workspace_id, client_id) under PostgreSQL Row-Level Security, separate from Personal Finance tables and storage.",
  },
];

export const metadata = caMetadata;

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
      }
    }
  } catch {
    // Public preview / unconfigured environment falls through to marketing view
  }

  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <div className="caldera-container" style={{ paddingTop: 92, paddingBottom: 48 }}>
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: safeJsonLd(caWorkspaceSchema) }}
      />
      {activeWorkspaceId ? (
        <aside className="ca-member-banner" aria-label="Active CA workspace shortcut">
          <span className="ca-member-banner-text">
            <Briefcase size={15} strokeWidth={1.9} aria-hidden="true" />
            You have an active CA workspace ready.
          </span>
          <CapsuleButton
            href={`/ca/clients?workspaceId=${encodeURIComponent(activeWorkspaceId)}`}
            variant="primary"
          >
            Open your CA workspace
          </CapsuleButton>
        </aside>
      ) : null}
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
              For Chartered Accountants &amp; tax practitioners
            </span>
            <h1
              className="display-font"
              style={{ fontSize: "clamp(40px, 4.6vw, 64px)", lineHeight: 0.96, margin: "0 0 18px" }}
            >
              Twelve-month client books for TallyPrime
            </h1>
            <p style={{ margin: 0, fontSize: 17, color: "var(--color-muted)", maxWidth: "48ch", lineHeight: 1.6 }}>
              Upload bulk client PDF or Excel statements, map each bank and OD account to its Tally ledger, run automated reconciliation checks, and export balanced TallyPrime XML or Excel batches with 12-month Apr–Mar FY continuity.
            </p>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
            <CapsuleButton href="/signup" variant="primary" size="lg">
              Start CA Free (25 Pages / Month)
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
            Move from raw client statements to verified TallyPrime XML, Excel, CSV, OFX, and QFX exports in four structured steps.
          </p>
        </RevealBlock>
        <StaggerGrid className="caldera-grid-2">
          {CA_STEPS.map((s) => (
            <StaggerItem key={s.num} className="caldera-panel-cream" style={{ borderRadius: 20, padding: 24, display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span className="tabular-nums" style={{ fontSize: 12, fontWeight: 700, padding: "4px 10px", borderRadius: 9999, background: "var(--surface-accent-tint)", color: "var(--color-violet-text)" }}>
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
          <div className="caldera-matrix-row caldera-matrix-head" style={{ paddingBottom: 14, borderBottom: "var(--border-strong)", fontWeight: 600, fontSize: 13 }}>
            <span>Workflow</span>
            <span>Manual Process</span>
            <span style={{ color: "var(--color-orange-text)" }}>Bankverto CA</span>
          </div>
          {MATRIX.map((row, idx) => (
            <div
              key={row.metric}
              className="caldera-matrix-row"
              style={{
                padding: "16px 0",
                borderBottom: idx === MATRIX.length - 1 ? "none" : "var(--border-hairline)",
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
        subtitle="Practical details for Chartered Accountants and bookkeeping teams on TallyPrime XML, splits, and client isolation."
        items={CA_FAQS}
      />
    </div>
  );
}
