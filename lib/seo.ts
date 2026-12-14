import type { Metadata } from "next";

export const PUBLIC_SITE_ORIGIN = "https://bankverto.com";
export const PUBLIC_OG_IMAGE = `${PUBLIC_SITE_ORIGIN}/opengraph-image`;
export const HOME_TITLE = "Bankverto — AI Bank Statement Converter to Excel, CSV & JSON";
export const HOME_DESCRIPTION =
  "Online AI bank statement converter & OCR parser. Convert PDF, scanned & image bank statements to Excel, CSV, JSON, OFX, or Tally XML with balance verification.";
const SOCIAL_ALT = "Bankverto — AI Bank Statement Converter to Excel, CSV & JSON";

const canonicalBrand = (value: string) => value.replace(/\bBankVerto\b/g, "Bankverto");

export function publicPageMetadata({
  path,
  title,
  description,
}: {
  path: `/${string}`;
  title: string;
  description: string;
}): Metadata {
  const canonical = PUBLIC_SITE_ORIGIN + path;
  return {
    title,
    description,
    robots: { index: true, follow: true },
    alternates: { canonical },
    openGraph: {
      type: "website",
      locale: "en_IN",
      siteName: "Bankverto",
      url: canonical,
      title: canonicalBrand(title),
      description: canonicalBrand(description),
      images: [{ url: PUBLIC_OG_IMAGE, width: 1200, height: 630, alt: SOCIAL_ALT }],
    },
    twitter: {
      card: "summary_large_image",
      title: canonicalBrand(title),
      description: canonicalBrand(description),
      images: [{ url: PUBLIC_OG_IMAGE, alt: SOCIAL_ALT }],
    },
  };
}

export const homeMetadata = publicPageMetadata({
  path: "/",
  title: HOME_TITLE,
  description: HOME_DESCRIPTION,
});

export type FaqItem = {
  question: string;
  answer: string;
};

export const HOME_FAQS: FaqItem[] = [
  {
    question: "How do I convert a PDF or scanned bank statement to Excel or CSV without losing formatting?",
    answer:
      "Copy-pasting from a PDF or using generic tools like Adobe Acrobat often scrambles multi-line bank narrations and merges debit/credit columns. Bankverto uses AI OCR bank statement extraction and row-by-row opening-to-closing balance verification to output clean, structured Excel (.xlsx), CSV, JSON, OFX, or Tally XML files.",
  },
  {
    question: "How do I extract data from a password-protected or image bank statement?",
    answer:
      "Upload your password-protected PDF or scanned statement image (JPG/PNG) directly in Bankverto and enter the PDF password inline. Passwords are sealed with AES-256-GCM solely for extraction, OCR parses every transaction row, and raw source files are purged automatically once verified.",
  },
  {
    question: "How does Bankverto compare to DocuClipper, Nanonets, or Adobe Acrobat for bank statement conversion?",
    answer:
      "Adobe Acrobat treats statements as generic page layouts without financial math checks, while generic OCR tools like DocuClipper or Nanonets stop at basic table extraction. Bankverto verifies every page's running balance math, supports layout-free Indian and international banks, and exports directly to Excel, CSV, JSON, OFX, and TallyPrime XML.",
  },
  {
    question: "Does Bankverto retain my raw bank statement PDF files?",
    answer:
      "No. Once your verified page checkpoints are committed to your workspace ledger, the original raw statement file is automatically purged (0 bytes retained).",
  },
];

export const CA_FAQS: FaqItem[] = [
  {
    question: "How do I import a PDF or Excel bank statement into Tally Prime as XML?",
    answer:
      "Upload your client's PDF or Excel bank statements in the CA Workspace, import their TallyPrime Chart of Accounts (.xml or .xlsx) for group validation, apply reusable narration rules or inline ledger overrides, and export a balanced TallyPrime XML or Excel batch ready for direct import.",
  },
  {
    question: "How do cross-bank Contra transfers and Suspense entries work?",
    answer:
      "When a client holds multiple current, savings, or OD accounts, Bankverto automatically pairs cross-bank Contra transfers so secondary legs are not double-booked. Remaining unclassified rows can be exported as a Client Suspense Excel Query sheet and re-imported with fuzzy matching once the client replies.",
  },
  {
    question: "How are bulk client statements and 12-month financial years processed?",
    answer:
      "Bankverto supports bulk multi-statement uploads per client, tracks statement completeness across a 12-month April–March Financial Year continuity strip, handles multi-line split GST, TDS, and Loan EMI vouchers, and supports Maker/Reviewer sign-off before export.",
  },
];

export const PERSONAL_FAQS: FaqItem[] = [
  {
    question: "How do I analyze my bank statements automatically?",
    answer:
      "Upload PDF, scanned image, CSV, Excel, OFX, or MT940 statements from your bank or credit card accounts. Bankverto extracts every transaction with balance verification and builds an interactive personal finance dashboard showing monthly inflows, outflows, net cash flow, and category breakdowns.",
  },
  {
    question: "How are transactions categorized and cleaned automatically?",
    answer:
      "Bankverto's AI transaction categorization turns cryptic UPI, NEFT, IMPS, and NACH bank codes into plain-English merchant names and spending categories, while keeping the original bank narration inspectable and letting you save permanent manual overrides.",
  },
  {
    question: "How are recurring subscriptions and cash flow tracked across accounts?",
    answer:
      "Each Savings, Current, and Credit Card account is tracked separately for accurate cash flow and closing balances. Bankverto automatically detects recurring subscriptions across UPI AutoPay, Card Standing Instructions, and NACH mandates, and provides step-by-step cancellation guides.",
  },
];

function faqPageNode(id: string, faqs: FaqItem[]) {
  return {
    "@type": "FAQPage",
    "@id": id,
    mainEntity: faqs.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };
}

const PLAN_OFFERS = [
  { "@type": "Offer", name: "Free", price: "0", priceCurrency: "INR", url: `${PUBLIC_SITE_ORIGIN}/pricing` },
  { "@type": "Offer", name: "Personal Plus", price: "199", priceCurrency: "INR", url: `${PUBLIC_SITE_ORIGIN}/pricing` },
  { "@type": "Offer", name: "Personal Pro", price: "349", priceCurrency: "INR", url: `${PUBLIC_SITE_ORIGIN}/pricing` },
  { "@type": "Offer", name: "CA Starter", price: "699", priceCurrency: "INR", url: `${PUBLIC_SITE_ORIGIN}/pricing` },
  { "@type": "Offer", name: "CA Practice", price: "1799", priceCurrency: "INR", url: `${PUBLIC_SITE_ORIGIN}/pricing` },
  { "@type": "Offer", name: "CA Firm", price: "3999", priceCurrency: "INR", url: `${PUBLIC_SITE_ORIGIN}/pricing` },
];

export const publicFinancialSoftwareSchema = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${PUBLIC_SITE_ORIGIN}/#organization`,
      name: "Bankverto",
      alternateName: ["Bankverto.com"],
      url: `${PUBLIC_SITE_ORIGIN}/`,
      disambiguatingDescription:
        "Bankverto (bankverto.com) by Formaexlabs is an independent AI bank statement converter and TallyPrime accounting platform, unrelated to any bank savings account.",
      logo: { "@type": "ImageObject", url: `${PUBLIC_SITE_ORIGIN}/icon-512.png`, width: 512, height: 512 },
      parentOrganization: { "@type": "Organization", name: "Formaexlabs" },
    },
    {
      "@type": "WebSite",
      "@id": `${PUBLIC_SITE_ORIGIN}/#website`,
      name: "Bankverto",
      url: `${PUBLIC_SITE_ORIGIN}/`,
      alternateName: ["Bankverto.com"],
      publisher: { "@id": `${PUBLIC_SITE_ORIGIN}/#organization` },
      inLanguage: "en-IN",
      description: HOME_DESCRIPTION,
    },
    {
      "@type": "SoftwareApplication",
      "@id": `${PUBLIC_SITE_ORIGIN}/#application`,
      name: "Bankverto",
      url: `${PUBLIC_SITE_ORIGIN}/`,
      description: HOME_DESCRIPTION,
      applicationCategory: "FinanceApplication",
      operatingSystem: "Web",
      inLanguage: "en-IN",
      isAccessibleForFree: true,
      image: PUBLIC_OG_IMAGE,
      screenshot: PUBLIC_OG_IMAGE,
      publisher: { "@id": `${PUBLIC_SITE_ORIGIN}/#organization` },
      offers: PLAN_OFFERS,
      featureList: [
        "AI bank statement converter and OCR parser for digital PDFs, password-protected PDFs, scanned images, CSV, Excel, OFX, XML, and MT940",
        "Export clean Excel (.xlsx), CSV, JSON, OFX, QFX, and TallyPrime XML",
        "Row-by-row opening and closing balance math verification with automatic raw file purge",
        "Plain-English transaction humanization, AI expense categorization, and recurring subscription tracking",
        "CA 12-month Apr-Mar FY continuity strip, Tally Chart of Accounts validation, and Client Suspense Excel round-trip",
      ],
    },
    faqPageNode(`${PUBLIC_SITE_ORIGIN}/#faq`, HOME_FAQS),
    {
      "@type": "ItemList",
      "@id": `${PUBLIC_SITE_ORIGIN}/#sitenav`,
      name: "Primary Navigation",
      itemListElement: [
        ["Personal Finance", "/personal"],
        ["CA Workspace", "/ca"],
        ["Pricing", "/pricing"],
        ["Security", "/security"],
      ].map(([name, path], index) => ({
        "@type": "SiteNavigationElement",
        position: index + 1,
        name,
        url: PUBLIC_SITE_ORIGIN + path,
      })),
    },
  ],
} as const;

export function breadcrumbSchema(items: Array<{ name: string; path: `/${string}` | "/" }>) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      item: PUBLIC_SITE_ORIGIN + item.path,
    })),
  };
}

export const caWorkspaceSchema = {
  "@context": "https://schema.org",
  "@graph": [
    breadcrumbSchema([
      { name: "Home", path: "/" },
      { name: "CA Workspace", path: "/ca" },
    ]),
    {
      "@type": "SoftwareApplication",
      name: "Bankverto CA Workspace",
      url: `${PUBLIC_SITE_ORIGIN}/ca`,
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web",
      inLanguage: "en-IN",
      image: PUBLIC_OG_IMAGE,
      screenshot: PUBLIC_OG_IMAGE,
      description:
        "Bulk bank statement processing software for Chartered Accountants & bookkeepers. Convert PDF & Excel statements to Tally Prime XML, Excel, CSV, OFX, and QFX with automated reconciliation.",
      offers: PLAN_OFFERS.filter((o) => o.name.startsWith("CA") || o.name === "Free"),
      featureList: [
        "Multi-bank & OD account registry per client with 12-month FY statement continuity checks",
        "TallyPrime XML & Excel export with Chart of Accounts (.xml/.xlsx) group validation",
        "Multi-line split vouchers (Bank Charges + GST, TDS, Loan EMIs) & cross-bank Contra auto-pairing",
        "Client Suspense Excel Query export and fuzzy-matched reply re-import",
      ],
    },
    faqPageNode(`${PUBLIC_SITE_ORIGIN}/ca#faq`, CA_FAQS),
  ],
};

export const personalFinanceSchema = {
  "@context": "https://schema.org",
  "@graph": [
    breadcrumbSchema([
      { name: "Home", path: "/" },
      { name: "Personal Finance", path: "/personal" },
    ]),
    {
      "@type": "SoftwareApplication",
      name: "Bankverto Personal Finance",
      url: `${PUBLIC_SITE_ORIGIN}/personal`,
      applicationCategory: "FinanceApplication",
      operatingSystem: "Web",
      inLanguage: "en-IN",
      image: PUBLIC_OG_IMAGE,
      screenshot: PUBLIC_OG_IMAGE,
      description:
        "AI personal finance manager and bank statement analyzer with automatic expense categorization, plain-English merchant names, monthly cash flow tracking, and automated subscription monitoring.",
      offers: PLAN_OFFERS.filter((o) => o.name.startsWith("Personal") || o.name === "Free"),
    },
    faqPageNode(`${PUBLIC_SITE_ORIGIN}/personal#faq`, PERSONAL_FAQS),
  ],
};

export const pricingPageSchema = {
  "@context": "https://schema.org",
  "@graph": [
    breadcrumbSchema([
      { name: "Home", path: "/" },
      { name: "Pricing", path: "/pricing" },
    ]),
    {
      "@type": "SoftwareApplication",
      name: "Bankverto",
      url: `${PUBLIC_SITE_ORIGIN}/pricing`,
      applicationCategory: "FinanceApplication",
      operatingSystem: "Web",
      isAccessibleForFree: true,
      description:
        "Start with our free bank statement converter (50 pages/month) and compare transparent INR and USD plans for Personal Finance and Chartered Accountant practices. Supports Excel, CSV, JSON, OFX, QFX, and Tally XML.",
      offers: {
        "@type": "AggregateOffer",
        priceCurrency: "INR",
        lowPrice: "0",
        highPrice: "3999",
        offerCount: "6",
        url: `${PUBLIC_SITE_ORIGIN}/pricing`,
        offers: PLAN_OFFERS,
      },
    },
  ],
};

export function safeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
