import { headers } from "next/headers";
import { breadcrumbSchema, publicPageMetadata, safeJsonLd } from "@/lib/seo";
import LegalDocumentLayout, { type LegalSection } from "@/app/components/caldera/LegalDocumentLayout";

export const metadata = publicPageMetadata({
  path: "/security",
  title: "Security & CA Data Processing Addendum (DPA) | Bankverto",
  description:
    "Multi-tenant PostgreSQL RLS isolation, ephemeral raw-file purge lifecycle, encryption controls, and the printable CA Data Processing Addendum.",
});

const SECTIONS: LegalSection[] = [
  {
    id: "rls-isolation",
    title: "1. Multi-Tenant Workspace & Client Isolation (RLS)",
    plainEnglish:
      "Personal Finance and CA Workspaces are strictly isolated by PostgreSQL Row-Level Security (RLS). Every CA client's data is scoped to (workspace_id, client_id).",
    content: (
      <ul>
        <li>
          <strong>Personal Isolation:</strong> Every personal account, statement, transaction, and recurring subscription is enforced by <code>auth.uid() = owner_id</code> via PostgreSQL RLS.
        </li>
        <li>
          <strong>CA Client Isolation:</strong> Every CA client record (<code>ca_clients</code>, <code>ca_client_accounts</code>, <code>documents</code>, <code>transactions</code>, <code>ca_tally_profiles</code>, <code>ca_invoices</code>, <code>exports</code>) is scoped by <code>is_ca_workspace_manager(workspace_id)</code> and client membership.
        </li>
        <li>
          <strong>Least-Privilege RPCs:</strong> Public/anon roles have zero access to internal processing RPCs; sensitive mutations run inside <code>SECURITY DEFINER</code> functions with explicit <code>SET search_path</code> and caller verification.
        </li>
      </ul>
    ),
  },
  {
    id: "encryption-purge",
    title: "2. Encryption & 4-Step Ephemeral Source Lifecycle",
    plainEnglish:
      "Files are encrypted over TLS 1.2+ and AES-256 at rest, processed under Zero Data Retention AI, and deleted immediately after verified extraction.",
    content: (
      <ol>
        <li>
          <strong>Encrypted Upload:</strong> Statements enter private Supabase Storage (<code>public = false</code>) over TLS 1.2+ and are encrypted at rest via AES-256. PDF passwords are sealed using AES-256-GCM (<code>BANKVERTO_PROCESSING_INPUT_KEY</code>) with short-lived expiry.
        </li>
        <li>
          <strong>Zero-Retention Inference:</strong> Gemma 4 26B on Cloudflare Workers AI executes with <code>store: false</code> and zero training retention.
        </li>
        <li>
          <strong>Verified Commit &amp; Immediate Purge:</strong> Upon committing the final page checkpoint, the worker deletes the raw file from object storage and stamps <code>source_deleted_at</code>.
        </li>
        <li>
          <strong>Cascading Deletion:</strong> Deleting a client or closing an account atomically removes all transactions, Tally profiles, invoice matches, and temporary export artifacts.
        </li>
      </ol>
    ),
  },
  {
    id: "ca-dpa",
    title: "3. Chartered Accountant Data Processing Addendum (DPA)",
    plainEnglish:
      "This embedded DPA governs all CA Workspace processing between your CA Firm (Data Fiduciary) and Formaexlabs (Data Processor) under the DPDP Act 2023.",
    content: (
      <div
        style={{
          border: "1.5px dotted var(--color-ink)",
          borderRadius: 20,
          padding: 24,
          background: "#ffffff",
        }}
      >
        <h3 style={{ marginTop: 0 }}>CA Data Processing Addendum (DPDP Act 2023)</h3>
        <p>
          <strong>Parties:</strong> The subscribing CA / Firm (&ldquo;Data Fiduciary&rdquo;) and <strong>Formaexlabs</strong>, Mumbai, Maharashtra, India (&ldquo;Data Processor&rdquo;).
        </p>
        <p>
          <strong>Scope &amp; Instructions:</strong> Processor shall process Client Personal and Financial Data solely on documented instructions from Data Fiduciary (uploading statements, verifying balances, mapping Tally ledgers, and generating exports).
        </p>
        <p>
          <strong>Confidentiality &amp; Sub-Processors:</strong> All personnel and vetted sub-processors (Supabase, Cloudflare Workers AI, Vercel, Razorpay, Resend) are bound by written confidentiality and zero-training obligations.
        </p>
        <p>
          <strong>Breach Notification &amp; Deletion:</strong> Processor shall notify Data Fiduciary without undue delay (and within 72 hours) upon confirming a personal data breach affecting CA Workspace records, and shall delete all client data upon client deletion or workspace termination.
        </p>
      </div>
    ),
  },
];

const securityBreadcrumb = breadcrumbSchema([
  { name: "Home", path: "/" },
  { name: "Security & CA DPA", path: "/security" },
]);

export default async function SecurityPage() {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <>
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: safeJsonLd(securityBreadcrumb) }}
      />
      <LegalDocumentLayout
        title="Security & CA DPA"
        subtitle="Architecture, Row-Level Security isolation, ephemeral raw-file purge, and our Chartered Accountant Data Processing Addendum."
        sections={SECTIONS}
      />
    </>
  );
}
