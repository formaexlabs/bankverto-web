import type { Metadata } from "next";

export const PUBLIC_SITE_ORIGIN = "https://bankverto.com";
export const PUBLIC_OG_IMAGE = `${PUBLIC_SITE_ORIGIN}/opengraph-image`;
export const HOME_TITLE = "AI Bank Statement Converter to Excel, CSV & JSON | Bankverto";
export const HOME_DESCRIPTION =
  "Online AI bank statement converter & OCR parser. Convert PDF, scanned & image bank statements to Excel, CSV, JSON, OFX, QFX, or Tally XML with balance verification.";
const SOCIAL_ALT = HOME_TITLE;

const canonicalBrand = (value: string) => value.replace(/\bBankVerto\b/g, "Bankverto");

export function publicPageMetadata({
  path,
  title,
  description,
  ogImage = PUBLIC_OG_IMAGE,
  ogAlt = SOCIAL_ALT,
}: {
  path: `/${string}`;
  title: string;
  description: string;
  ogImage?: string;
  ogAlt?: string;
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
      images: [{ url: ogImage, width: 1200, height: 630, alt: ogAlt }],
    },
    twitter: {
      card: "summary_large_image",
      title: canonicalBrand(title),
      description: canonicalBrand(description),
      images: [{ url: ogImage, alt: ogAlt }],
    },
  };
}

export const homeMetadata = publicPageMetadata({
  path: "/",
  title: HOME_TITLE,
  description: HOME_DESCRIPTION,
});

export const caMetadata = publicPageMetadata({
  path: "/ca",
  title: "Bank Statement Converter for CAs & TallyPrime XML | Bankverto",
  description:
    "Bulk bank statement processing software for Chartered Accountants & bookkeepers. Convert PDF & Excel statements to TallyPrime XML with automated reconciliation.",
  ogImage: `${PUBLIC_SITE_ORIGIN}/og/ca.png`,
  ogAlt: "Bank Statement Converter for CAs & TallyPrime XML | Bankverto",
});

export const personalMetadata = publicPageMetadata({
  path: "/personal",
  title: "Personal Finance & Bank Statement Analyzer | Bankverto",
  description:
    "Analyze bank statements automatically with AI expense categorization, plain-English merchant names, monthly cash flow tracking, and subscription monitoring.",
  ogImage: `${PUBLIC_SITE_ORIGIN}/og/personal.png`,
  ogAlt: "Personal Finance & Bank Statement Analyzer | Bankverto",
});

export const pricingMetadata = publicPageMetadata({
  path: "/pricing",
  title: "Free & Paid Bank Statement Converter Plans | Bankverto",
  description:
    "Start with our free bank statement converter (10 pages/month) and spreadsheet converter. Compare transparent INR and USD plans for Personal Finance and Chartered Accountant practices.",
  ogImage: `${PUBLIC_SITE_ORIGIN}/og/pricing.png`,
  ogAlt: "Free & Paid Bank Statement Converter Plans | Bankverto",
});

const PLAN_OFFERS = [
  { "@type": "Offer", name: "Free", price: "0", priceCurrency: "INR", url: `${PUBLIC_SITE_ORIGIN}/pricing` },
  { "@type": "Offer", name: "Personal Plus", price: "199", priceCurrency: "INR", url: `${PUBLIC_SITE_ORIGIN}/pricing` },
  { "@type": "Offer", name: "Personal Pro", price: "399", priceCurrency: "INR", url: `${PUBLIC_SITE_ORIGIN}/pricing` },
  { "@type": "Offer", name: "CA Solo", price: "799", priceCurrency: "INR", url: `${PUBLIC_SITE_ORIGIN}/pricing` },
  { "@type": "Offer", name: "CA Practice", price: "1999", priceCurrency: "INR", url: `${PUBLIC_SITE_ORIGIN}/pricing` },
  { "@type": "Offer", name: "CA Firm", price: "4499", priceCurrency: "INR", url: `${PUBLIC_SITE_ORIGIN}/pricing` },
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
        "Bankverto (bankverto.com) by Formaexlabs (Mumbai, India) is an independent AI bank statement converter and TallyPrime accounting platform, unrelated to any bank savings account or other Verto brand.",
      logo: { "@type": "ImageObject", url: `${PUBLIC_SITE_ORIGIN}/icon-512.png`, width: 512, height: 512 },
      parentOrganization: { "@type": "Organization", name: "Formaexlabs" },
      sameAs: [
        "https://www.instagram.com/bankverto/",
        "https://x.com/formaexlabs",
      ],
      address: {
        "@type": "PostalAddress",
        addressLocality: "Mumbai",
        addressRegion: "Maharashtra",
        addressCountry: "IN",
      },
      contactPoint: {
        "@type": "ContactPoint",
        email: "support@bankverto.com",
        contactType: "customer support",
      },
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
        "Exports clean Excel (.xlsx), CSV, JSON, OFX, QFX, and TallyPrime XML with row-by-row balance verification",
        "Zero-data-retention AI extraction with automatic purge of uploaded source statement files after verification",
        "Handles varied Indian and international bank statement layouts without rigid bank-specific templates",
        "Plain-English transaction humanization, AI expense categorization, and recurring subscription tracking",
        "CA 12-month Apr-Mar FY continuity strip, Tally Chart of Accounts validation, and Client Suspense Excel round-trip",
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

export function faqPageSchema(items: ReadonlyArray<{ question: string; answer: string }>) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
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
        "Bulk bank statement processing software for Chartered Accountants & bookkeepers. Convert PDF & Excel statements to TallyPrime XML, Excel, CSV, OFX, and QFX with automated bank reconciliation.",
      offers: PLAN_OFFERS.filter((o) => o.name.startsWith("CA") || o.name === "Free"),
      featureList: [
        "Bulk bank statement processing software for Chartered Accountants and accounting practices",
        "Automated bank reconciliation data extraction with 12-month Apr-Mar FY continuity checks",
        "TallyPrime XML import and Excel-to-Tally XML converter with Chart of Accounts (.xml/.xlsx) group validation",
        "Multi-bank & OD account registry per client with multi-line split vouchers (Bank Charges + GST, TDS, Loan EMIs) & cross-bank Contra auto-pairing",
        "Client Suspense Excel Query export and fuzzy-matched reply re-import",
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
      operatingSystem: "Web",
      inLanguage: "en-IN",
      image: PUBLIC_OG_IMAGE,
      screenshot: PUBLIC_OG_IMAGE,
      description:
        "AI personal finance manager and bank statement analyzer with automatic AI expense categorization, plain-English merchant names, monthly cash flow tracking, net worth tracking, and automated subscription monitoring.",
      offers: PLAN_OFFERS.filter((o) => o.name.startsWith("Personal") || o.name === "Free"),
      featureList: [
        "AI personal finance manager and bank statement analyzer for PDF, scanned image, CSV, Excel, OFX, XML, and MT940 statements",
        "Automatic AI expense categorization turning cryptic UPI, NEFT, IMPS, and NACH codes into plain-English merchant names",
        "Monthly cash flow tracker and net worth tracking across isolated Savings, Current, and Credit Card accounts",
        "Automated subscription tracking across UPI AutoPay, Card Standing Instructions, and NACH mandates with step-by-step cancellation guides",
      ],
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
      operatingSystem: "Web",
      isAccessibleForFree: true,
      description:
        "Start with our free bank statement converter (10 pages/month) and spreadsheet converter. Compare transparent INR and USD plans for Personal Finance and Chartered Accountant practices supporting Excel, CSV, JSON, OFX, QFX, and Tally XML.",
      featureList: [
        "Free bank statement converter (10 pages/month) and structured spreadsheet converter",
        "Personal Plus and Personal Pro plans with AI expense categorization and subscription tracking",
        "CA Solo, CA Practice, and CA Firm plans with bulk processing and TallyPrime XML export",
      ],
      offers: {
        "@type": "AggregateOffer",
        priceCurrency: "INR",
        lowPrice: "0",
        highPrice: "4499",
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
