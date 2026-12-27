import { headers } from "next/headers";
import { breadcrumbSchema, publicPageMetadata, safeJsonLd } from "@/lib/seo";
import LegalDocumentLayout, { type LegalSection } from "@/app/components/caldera/LegalDocumentLayout";

export const metadata = publicPageMetadata({
  path: "/security",
  title: "Bankverto | Security & CA Data Processing Addendum (DPA)",
  description:
    "How Bankverto isolates Personal and CA client workspaces, encrypts and automatically deletes original statement files, and sets out the CA Data Processing Addendum.",
});

const SECTIONS: LegalSection[] = [
  {
    id: "rls-isolation",
    title: "1. Private Workspace & Client Separation",
    plainEnglish:
      "Every Personal Finance account and every CA client is kept strictly separated inside the database so one user or client can never see another's records.",
    content: (
      <ul>
        <li>
          <strong>Personal Accounts:</strong> Every personal bank account, statement,
          transaction, and recurring bill is tied directly to the signed-in owner. No other user
          can view or change your records.
        </li>
        <li>
          <strong>CA Client Separation:</strong> Each CA client&apos;s profiles, bank accounts,
          documents, transactions, Tally setups, invoices, and exports are separated by both the
          firm&apos;s workspace and that specific client, and restricted to authorised firm
          members.
        </li>
        <li>
          <strong>Strict Access Controls:</strong> Anonymous visitors and unauthenticated
          requests have no access to internal processing actions. Sensitive updates run only
          through restricted server actions that verify who is making the request first.
        </li>
      </ul>
    ),
  },
  {
    id: "encryption-purge",
    title: "2. Encryption & Automatic File Deletion",
    plainEnglish:
      "Your statements are protected by industry-standard encryption in transit and in storage, processed by zero-retention AI, and deleted automatically right after your ledger is saved.",
    content: (
      <ol>
        <li>
          <strong>Protected Upload &amp; Passwords:</strong> Uploaded statements are sent over an
          encrypted connection and kept in private storage protected with industry-standard
          encryption. If you provide a PDF password, it is encrypted with a short expiry window
          strictly to unlock that statement.
        </li>
        <li>
          <strong>Zero-Retention AI Reading:</strong> Automated reading runs on Cloudflare
          Workers AI with storage disabled, so your statement pages and text are not retained or
          used to train models.
        </li>
        <li>
          <strong>Automatic Deletion After Saving:</strong> As soon as the final verified page is
          saved to your ledger, our worker deletes the original file from storage and records the
          deletion time. Failed or abandoned uploads are removed automatically within 24 hours.
        </li>
        <li>
          <strong>Complete Removal on Request:</strong> Deleting a CA client or closing your
          account removes all linked transactions, Tally profiles, invoice matches, and temporary
          export files together.
        </li>
      </ol>
    ),
  },
  {
    id: "ca-dpa",
    title: "3. Chartered Accountant Data Processing Addendum (DPA)",
    plainEnglish:
      "This addendum covers all CA Workspace processing between your CA firm (Data Fiduciary) and Formaexlabs (Data Processor) under the DPDP Act 2023.",
    content: (
      <div className="legal-dpa-card">
        <h3>CA Data Processing Addendum (DPDP Act 2023)</h3>
        <p>
          <strong>Parties:</strong> The subscribing CA or firm (&ldquo;Data Fiduciary&rdquo;) and{" "}
          <strong>Formaexlabs</strong>, Mumbai, Maharashtra, India (&ldquo;Data Processor&rdquo;).
        </p>
        <p>
          <strong>Purpose &amp; Instructions:</strong> Formaexlabs processes client personal and
          financial data only on documented instructions from your firm—to read statements, check
          balances, map Tally ledgers, and create requested exports.
        </p>
        <p>
          <strong>Confidentiality &amp; Service Providers:</strong> Team members and vetted
          service providers (Supabase, Cloudflare Workers AI, Vercel, Razorpay, and Resend) are
          bound by written confidentiality and zero-training commitments.
        </p>
        <p>
          <strong>Breach Notice &amp; Deletion:</strong> If we confirm a personal data breach
          affecting CA Workspace records, we will notify your firm without undue delay and within
          72 hours. We delete all client records when you delete a client or end your workspace.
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
        subtitle="How we keep your financial records separated, encrypted, and automatically cleared—plus our Chartered Accountant Data Processing Addendum."
        sections={SECTIONS}
      />
    </>
  );
}
