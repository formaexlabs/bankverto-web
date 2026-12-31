import { cookies, headers } from "next/headers";
import { ArrowDown, Briefcase, Check } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { caMetadata, caWorkspaceSchema, faqPageSchema, safeJsonLd } from "@/lib/seo";
import CapsuleButton from "@/app/components/caldera/CapsuleButton";
import FaqSection, { type FaqItem } from "@/app/components/caldera/FaqSection";
import { RevealBlock } from "@/app/components/caldera/MotionPrimitives";
import {
  BulkReviewExportDemo,
  CAWorkflowTutorial,
  FYMatrixDemo,
  SplitContraDemo,
} from "@/app/components/caldera/CAShowcaseDemos";
import styles from "@/app/components/caldera/WorkspaceShowcase.module.css";

const CA_FAQS: readonly FaqItem[] = [
  {
    question: "How does multi-bank TallyPrime XML mapping work?",
    answer:
      "Register each client's current, savings, and OD accounts against their exact Tally Bank Ledger name (for example, HDFC Bank - 0423) and import your TallyPrime Chart of Accounts (.xml or .xlsx) so exported vouchers match existing masters.",
  },
  {
    question: "How are GST, TDS, Loan EMIs, and Contra transfers handled?",
    answer:
      "You can split Bank Charges + GST, TDS, or Loan EMIs into balanced Dr/Cr XML tags in one click, and pair cross-bank Contra transfers so secondary legs are excluded from duplicate posting.",
  },
  {
    question: "How does the Client Suspense Excel round-trip work?",
    answer:
      "Export unresolved Suspense A/c entries to a structured Excel query sheet for your client, then re-import their filled replies with fuzzy matching to update ledger mappings before final Tally export.",
  },
  {
    question: "Are client records isolated across the practice?",
    answer:
      "Yes. Each client's records, bank accounts, statements, and exports are strictly isolated inside that firm's workspace and that specific client profile, accessible only to authorised firm members and kept separate from Personal Finance accounts.",
  },
  {
    question: "How long are uploaded source statement files retained?",
    answer:
      "Raw source statement PDFs are automatically purged after processing completes and ledger entries are committed, keeping your client workspace lean and reducing unnecessary file retention.",
  },
  {
    question: "How do I import and safely re-import Bankverto XML in TallyPrime?",
    answer:
      "In TallyPrime, open Alt+O → Import → Transactions and select the downloaded XML file. Each voucher includes a deterministic <GUID>bv-{id}</GUID> and REMOTEID=\"bv-{id}\", so enabling \"Overwrite voucher when a voucher with the same GUID exists\" in Alt+O → Import → Configuration prevents duplicates on re-import. You can also toggle optional <SVCURRENTCOMPANY> targeting with the company-name enforcement setting. Note that the separate Tally Excel (.xlsx) workbook uses a user-defined mapping template in TallyPrime rather than automatic GUID overwrite.",
  },
  {
    question: "How does cross-bank Contra auto-pairing prevent duplicate entries?",
    answer:
      "Matching unexported debit and credit legs across distinct statements and bank accounts in the same currency are paired atomically into a single balanced Contra voucher, with the secondary leg skipped automatically during export.",
  },
];

export const metadata = caMetadata;

const MATRIX = [
  {
    workflow: "Multi-bank account mapping",
    manual: "Generic 'Bank Account' import errors inside Tally",
    bankverto: "Per-account Tally Bank Ledger registry & auto-binding",
  },
  {
    workflow: "GST, TDS & Loan EMI splits",
    manual: "Manual journal re-entry for every combined debit",
    bankverto: "Split presets with balanced Dr/Cr XML tags",
  },
  {
    workflow: "Cross-bank Contra transfers",
    manual: "Duplicate entries across two client bank books",
    bankverto: "Contra pairing excluding secondary legs from export",
  },
  {
    workflow: "Missing FY months",
    manual: "Chasing gaps discovered only at year-end finalisation",
    bankverto: "12-month Apr–Mar FY coverage grid per bank account",
  },
  {
    workflow: "Suspense & client queries",
    manual: "Screenshots and notes scattered across chats",
    bankverto: "Suspense Query Excel export & fuzzy-matched re-import",
  },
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
    <div className={`${styles.page} ${styles.caTheme}`}>
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: safeJsonLd(caWorkspaceSchema) }}
      />
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: safeJsonLd(faqPageSchema(CA_FAQS)) }}
      />

      {activeWorkspaceId ? (
        <aside className="ca-member-banner" aria-label="Active CA workspace shortcut">
          <span className="ca-member-banner-text">
            <Briefcase size={15} strokeWidth={1.9} aria-hidden="true" />
            You have an active CA workspace ready.
          </span>
          <CapsuleButton
            href={`/ca/clients?workspaceId=${encodeURIComponent(activeWorkspaceId)}`}
            variant="violet"
          >
            Open your CA workspace
          </CapsuleButton>
        </aside>
      ) : null}

      {/* Hero */}
      <section className={styles.hero} aria-label="CA Workspace overview">
        <div className={styles.heroCard}>
          <div>
            <span className={styles.eyebrow}>
              <Briefcase size={14} strokeWidth={2} aria-hidden="true" />
              CA Workspace
            </span>
            <h1 className={styles.heroTitle}>Twelve-month client books for TallyPrime</h1>
            <p className={styles.heroLead}>
              Organise every client&apos;s bank and OD accounts across the Apr–Mar financial year, import Tally Masters, split GST or EMI charges, pair Contras, and export balanced TallyPrime XML or Excel.
            </p>
          </div>
          <div className={styles.heroActions}>
            <CapsuleButton href="/signup" variant="violet" size="lg">
              Start CA Free (10 pages/mo)
            </CapsuleButton>
            <a href="#workflow" className={styles.anchorLink}>
              Walk through the CA workflow
              <ArrowDown size={15} aria-hidden="true" />
            </a>
          </div>
        </div>

        <div className={styles.heroPreviewFrame}>
          <FYMatrixDemo />
        </div>
      </section>

      {/* Interactive 5-Step CA Workflow */}
      <section id="workflow" className={styles.section} aria-labelledby="ca-workflow-heading">
        <RevealBlock className={styles.sectionHead}>
          <span className={styles.sectionKicker}>Interactive practice workflow</span>
          <h2 id="ca-workflow-heading" className={styles.sectionTitle}>
            Five steps to TallyPrime export
          </h2>
          <p className={styles.sectionSubtitle}>
            Step through a fictional CA client engagement to see how Bankverto structures statements, masters, balanced splits, and exports.
          </p>
        </RevealBlock>
        <CAWorkflowTutorial />
      </section>

      {/* Deep-Dive Alternating Feature Rows */}
      <section className={styles.section} aria-label="CA Workspace features">
        <RevealBlock className={styles.featureRow}>
          <div className={styles.featureCopy}>
            <span className={styles.sectionKicker}>FY continuity</span>
            <h2>12-month Apr–Mar coverage grid per account</h2>
            <p>
              Switch between a client&apos;s current, savings, and overdraft accounts to spot covered, needs-review, and missing months before you reconcile or export.
            </p>
            <ul className={styles.featurePoints}>
              <li>
                <Check size={16} strokeWidth={2.2} className={styles.stepBulletIcon} aria-hidden="true" />
                <span>Tracks every bank book separately for the Indian financial year</span>
              </li>
              <li>
                <Check size={16} strokeWidth={2.2} className={styles.stepBulletIcon} aria-hidden="true" />
                <span>Flags missing months and pending suspense items inline</span>
              </li>
              <li>
                <Check size={16} strokeWidth={2.2} className={styles.stepBulletIcon} aria-hidden="true" />
                <span>Supports PDF, scanned images, Excel, CSV, OFX, XML, and MT940</span>
              </li>
            </ul>
          </div>
          <div className={styles.featureVisual}>
            <FYMatrixDemo />
          </div>
        </RevealBlock>

        <RevealBlock className={`${styles.featureRow} ${styles.featureRowReverse}`}>
          <div className={styles.featureCopy}>
            <span className={styles.sectionKicker}>Masters, splits &amp; contras</span>
            <h2>Balanced Debit/Credit vouchers without manual re-entry</h2>
            <p>
              Import your TallyPrime Chart of Accounts (.xml or .xlsx), split combined Bank Charges + GST, TDS, or Loan EMIs, and pair cross-bank Contra transfers cleanly.
            </p>
            <ul className={styles.featurePoints}>
              <li>
                <Check size={16} strokeWidth={2.2} className={styles.stepBulletIcon} aria-hidden="true" />
                <span>Balanced Dr/Cr line preview before generating TallyPrime XML</span>
              </li>
              <li>
                <Check size={16} strokeWidth={2.2} className={styles.stepBulletIcon} aria-hidden="true" />
                <span>Secondary Contra legs excluded to avoid double posting</span>
              </li>
              <li>
                <Check size={16} strokeWidth={2.2} className={styles.stepBulletIcon} aria-hidden="true" />
                <span>Reusable narration rules with live preview matching</span>
              </li>
            </ul>
          </div>
          <div className={styles.featureVisual}>
            <SplitContraDemo />
          </div>
        </RevealBlock>

        <RevealBlock className={styles.featureRow}>
          <div className={styles.featureCopy}>
            <span className={styles.sectionKicker}>Review &amp; exports</span>
            <h2>Bulk review queue &amp; Tally-ready downloads</h2>
            <p>
              Resolve uncertain entries quickly, send a structured Suspense Query Excel sheet when client input is needed, and export balanced TallyPrime XML or multi-tab Excel workbooks.
            </p>
            <ul className={styles.featurePoints}>
              <li>
                <Check size={16} strokeWidth={2.2} className={styles.stepBulletIcon} aria-hidden="true" />
                <span>TallyPrime XML mapped to exact bank and party ledgers</span>
              </li>
              <li>
                <Check size={16} strokeWidth={2.2} className={styles.stepBulletIcon} aria-hidden="true" />
                <span>Clean Excel (.xlsx), CSV, JSON, and Tally workbook (.xlsx) outputs included</span>
              </li>
              <li>
                <Check size={16} strokeWidth={2.2} className={styles.stepBulletIcon} aria-hidden="true" />
                <span>Fuzzy-matched reply re-import for Suspense queries</span>
              </li>
            </ul>
          </div>
          <div className={styles.featureVisual}>
            <BulkReviewExportDemo />
          </div>
        </RevealBlock>
      </section>

      {/* Security & Honest Comparison */}
      <section className={styles.section} aria-labelledby="ca-trust-heading">
        <RevealBlock className={styles.sectionHead}>
          <span className={styles.sectionKicker}>Isolation &amp; security</span>
          <h2 id="ca-trust-heading" className={styles.sectionTitle}>
            How client books stay separated
          </h2>
          <p className={styles.sectionSubtitle}>
            Plain-English data boundaries for Chartered Accountants and bookkeeping teams.
          </p>
        </RevealBlock>

        <div className={styles.trustGrid}>
          <div className={styles.trustCard}>
            <h3>Per-client isolation</h3>
            <p>
              Each client&apos;s records, bank accounts, statements, and exports stay strictly isolated inside that firm&apos;s workspace and client profile, accessible only to authorised firm members.
            </p>
          </div>
          <div className={styles.trustCard}>
            <h3>Automatic source removal</h3>
            <p>
              Raw uploaded PDFs are removed after processing commits, reducing long-term storage of sensitive statement files.
            </p>
          </div>
          <div className={styles.trustCard}>
            <h3>Separate from Personal</h3>
            <p>
              CA Workspaces use separate storage, files, and page allowances from Personal Finance accounts.
            </p>
          </div>
        </div>

        <RevealBlock className={styles.matrixCard}>
          <div className={`${styles.matrixRow} ${styles.matrixHead}`}>
            <span>Workflow</span>
            <span>Manual Entry</span>
            <span className={styles.matrixAccent}>Bankverto CA</span>
          </div>
          {MATRIX.map((row) => (
            <div key={row.workflow} className={styles.matrixRow}>
              <strong>{row.workflow}</strong>
              <span style={{ color: "var(--color-muted)" }}>{row.manual}</span>
              <span style={{ fontWeight: 600 }}>{row.bankverto}</span>
            </div>
          ))}
        </RevealBlock>
      </section>

      <FaqSection
        subtitle="Practical details for Chartered Accountants and bookkeeping teams on TallyPrime XML, splits, and client isolation."
        items={CA_FAQS}
      />

      {/* Final CTA */}
      <section className={styles.finalCta} aria-label="Get started with CA Workspace">
        <div className={styles.finalCtaCopy}>
          <h2>Start your practice workspace free</h2>
          <p>
            Process up to 10 pages per month on the free tier. Scale to CA Solo, CA Practice, or CA Firm when your client volume grows.
          </p>
        </div>
        <div className={styles.finalCtaActions}>
          <CapsuleButton href="/signup" variant="violet" size="lg">
            Create CA workspace
          </CapsuleButton>
          <CapsuleButton href="/security" variant="outline" size="lg">
            Review security &amp; DPA
          </CapsuleButton>
        </div>
      </section>
    </div>
  );
}
