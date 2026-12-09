import type { Metadata } from "next";

export const PUBLIC_SITE_ORIGIN = "https://bankverto.com";
export const PUBLIC_OG_IMAGE = `${PUBLIC_SITE_ORIGIN}/opengraph-image`;
export const HOME_TITLE = "Bankverto | AI Bank Statement Converter: PDF to Excel, CSV & TallyPrime";
const SOCIAL_ALT = "Bankverto | AI Bank Statement Converter to Excel, CSV and TallyPrime";

const canonicalBrand = (value: string) => value.replace(/\bBankVerto\b/g, "Bankverto");

export function publicPageMetadata({
  path,
  title,
  description,
  keywords,
}: {
  path: `/${string}`;
  title: string;
  description: string;
  keywords?: string[];
}): Metadata {
  const canonical = PUBLIC_SITE_ORIGIN + path;
  return {
    title,
    description,
    keywords: keywords ?? [
      "bank statement converter",
      "pdf bank statement to excel",
      "convert bank statement to csv",
      "bank statement pdf to excel converter",
      "free bank statement converter",
      "bank statement ocr software",
      "extract transactions from pdf bank statement",
      "convert scanned bank statement to excel",
      "bulk bank statement converter",
      "bank statement to tally",
      "TallyPrime bank statement import",
      "best bank statement converter software",
      "docuclipper alternative",
      "nanonets bank statement alternative",
      "adobe acrobat vs bank statement converter",
      "how to copy bank statement from pdf to excel without losing formatting",
      "why is my pdf bank statement scrambled in excel",
      "how to extract data from password protected bank statement pdf",
    ],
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

const HOME_DESCRIPTION =
  "Convert PDF, scanned, CSV, Excel, OFX, XML, and MT940 bank statements into clean Excel, CSV, Personal Finance ledgers, or TallyPrime-ready CA workbooks with verified balance math.";

export const homeMetadata = publicPageMetadata({
  path: "/",
  title: HOME_TITLE,
  description: HOME_DESCRIPTION,
});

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
      operatingSystem: "Web browser",
      inLanguage: "en-IN",
      isAccessibleForFree: true,
      image: PUBLIC_OG_IMAGE,
      screenshot: PUBLIC_OG_IMAGE,
      publisher: { "@id": `${PUBLIC_SITE_ORIGIN}/#organization` },
      offers: { "@type": "Offer", price: "0", priceCurrency: "INR", url: `${PUBLIC_SITE_ORIGIN}/pricing` },
      featureList: [
        "AI bank statement converter across multiple formats (PDF, scanned images, CSV, Excel, OFX, XML, MT940)",
        "Plain-English transaction humanization with permanent manual overrides",
        "Personal subscription detection and 1-click mandate revocation",
        "CA 12-month Apr-Mar FY continuity strip and PDF snippet proof",
        "TallyPrime XML, Clean Excel, CSV, and Client Query Sheet exports",
      ],
    },
    {
      "@type": "FAQPage",
      "@id": `${PUBLIC_SITE_ORIGIN}/#faq`,
      mainEntity: [
        {
          "@type": "Question",
          name: "What bank statement formats can Bankverto convert?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Bankverto converts digital PDFs, password-protected PDFs, scanned statement images, CSV, Excel (XLSX), OFX, XML, and MT940 files from banks worldwide into clean Excel, CSV, Personal Finance ledgers, or TallyPrime-ready workbooks.",
          },
        },
        {
          "@type": "Question",
          name: "Does Bankverto retain my raw bank statement PDF files?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "No. Once your verified page checkpoints are committed to your ledger, the original raw statement file is automatically purged (0 bytes retained).",
          },
        },
        {
          "@type": "Question",
          name: "How are Personal Finance and Chartered Accountant (CA) workspaces separated?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Personal Finance and CA Practice workspaces use isolated database tables, quotas, and storage rules so personal ledgers and client accounting books never overlap.",
          },
        },
        {
          "@type": "Question",
          name: "Can Chartered Accountants export converted bank statements to TallyPrime?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Yes. The CA Workspace supports 12-month Apr-Mar financial year continuity tracking, inline Tally Ledger and Voucher Type overrides, PDF snippet proof, and 1-click TallyPrime XML/XLSX and Client Query Sheet exports.",
          },
        },
        {
          "@type": "Question",
          name: "How do I convert a bank statement from PDF to Excel without losing formatting or scrambled columns?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Copy-pasting or using generic tools like Adobe Acrobat often scrambles multi-line narrations and debit/credit columns. Bankverto uses bank statement OCR and row-by-row balance math verification to extract clean transactions into Excel and CSV.",
          },
        },
        {
          "@type": "Question",
          name: "Can Bankverto extract transactions from password-protected or scanned bank statement PDFs?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Yes. You can unlock password-protected bank statement PDFs inline and convert scanned image statements to Excel or CSV with automated balance verification.",
          },
        },
      ],
    },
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
      operatingSystem: "Web browser",
      inLanguage: "en-IN",
      image: PUBLIC_OG_IMAGE,
      screenshot: PUBLIC_OG_IMAGE,
      description:
        "Chartered Accountant multi-bank statement to TallyPrime XML and XLSX accounting workspace with Chart of Accounts group validation, split GST/TDS/EMI vouchers, cross-bank Contra auto-pairing, and Client Suspense Excel round-trips.",
      offers: { "@type": "Offer", price: "0", priceCurrency: "INR", url: `${PUBLIC_SITE_ORIGIN}/pricing` },
      featureList: [
        "Multi-bank & OD account registry per client with FY statement continuity checks",
        "TallyPrime XML & XLSX export with Chart of Accounts (.xml/.xlsx) group validation",
        "Multi-line split vouchers (Bank Charges + GST, TDS, Loan EMIs) & cross-bank Contra auto-pairing",
        "Client Suspense Excel Query export and fuzzy-matched reply re-import",
      ],
    },
    {
      "@type": "FAQPage",
      mainEntity: [
        {
          "@type": "Question",
          name: "How does Bankverto compare as a DocuClipper or Nanonets alternative for CAs?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Unlike generic PDF-to-CSV converters such as DocuClipper or Nanonets, Bankverto provides a 12-month Apr-Mar FY coverage strip, row-by-row balance math verification, Tally Masters XML/XLSX import, reusable client rules, and direct TallyPrime XML and clean Excel/CSV exports ready for Tally, Xero, or QuickBooks Online.",
          },
        },
        {
          "@type": "Question",
          name: "Can I import my client's Tally Chart of Accounts into Bankverto?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Yes. Inside any client workspace, open Tally Setup & Rules to import a Tally Masters .xml or .xlsx ledger list, map rows with AI suggestions or inline rules, and export directly to TallyPrime XML or Excel.",
          },
        },
      ],
    },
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
      operatingSystem: "Web browser",
      inLanguage: "en-IN",
      image: PUBLIC_OG_IMAGE,
      screenshot: PUBLIC_OG_IMAGE,
      description:
        "Convert bank and credit card statements from HDFC, ICICI, SBI, Axis, Kotak, Chase, Bank of America, Wells Fargo, Barclays, HSBC, and more into clean Excel or CSV ledgers with plain-English narrations and 1-click subscription revocation.",
      offers: { "@type": "Offer", price: "0", priceCurrency: "INR", url: `${PUBLIC_SITE_ORIGIN}/pricing` },
    },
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
      operatingSystem: "Web browser",
      offers: {
        "@type": "AggregateOffer",
        priceCurrency: "INR",
        lowPrice: "0",
        highPrice: "4999",
        offerCount: "6",
        url: `${PUBLIC_SITE_ORIGIN}/pricing`,
      },
    },
  ],
};

export function safeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
