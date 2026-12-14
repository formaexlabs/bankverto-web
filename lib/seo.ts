import type { Metadata } from "next";

export const PUBLIC_SITE_ORIGIN = "https://bankverto.com";
export const PUBLIC_OG_IMAGE = `${PUBLIC_SITE_ORIGIN}/opengraph-image`;
export const HOME_TITLE = "Bankverto — AI Bank Statement Converter to Excel, CSV & JSON";
export const HOME_DESCRIPTION =
  "Online AI bank statement converter & OCR parser. Convert PDF, scanned & image bank statements to Excel, CSV, JSON, OFX, QFX, or Tally XML with balance verification.";
const SOCIAL_ALT = "Bankverto — AI Bank Statement Converter to Excel, CSV & JSON";

const canonicalBrand = (value: string) => value.replace(/\bBankVerto\b/g, "Bankverto");

export const HOME_KEYWORDS: string[] = [
  "bank statement converter",
  "bank statement converter online",
  "AI bank statement converter",
  "bank statement parser online",
  "bank statement data extraction software",
  "automated bank transaction extraction",
  "OCR bank statement to Excel",
  "bank statement image to Excel",
  "PDF bank statement to Excel",
  "PDF bank statement to CSV",
  "bank statement to CSV converter",
  "bank statement to JSON converter",
  "bank statement to OFX",
  "bank statement to QFX",
  "bank statement to Tally XML",
  "bulk multi-statement conversion",
  "structured spreadsheet converter",
  "scanned bank statement converter",
  "password-protected PDF bank statement converter",
  "DocuClipper alternative",
  "Nanonets alternative",
  "Adobe Acrobat alternative",
  "scrambled PDF in Excel",
  "HDFC Bank statement converter",
  "ICICI Bank statement converter",
  "SBI bank statement converter",
  "Axis Bank statement converter",
  "Kotak Mahindra Bank statement converter",
  "PNB bank statement converter",
  "Bank of Baroda statement converter",
  "Canara Bank statement converter",
  "Union Bank of India statement converter",
  "Bank of India statement converter",
  "IDFC First Bank statement converter",
  "IndusInd Bank statement converter",
  "Yes Bank statement converter",
  "Federal Bank statement converter",
  "IDBI Bank statement converter",
  "Indian Bank statement converter",
  "Central Bank of India statement converter",
  "AU Small Finance Bank statement converter",
  "Ujjivan Small Finance Bank statement converter",
  "Standard Chartered Bank statement converter",
  "Chase bank statement converter",
  "Bank of America statement converter",
  "Wells Fargo statement converter",
  "Citibank statement converter",
  "Capital One statement converter",
  "TD Bank statement converter",
  "Barclays bank statement converter",
  "HSBC bank statement converter",
  "Lloyds bank statement converter",
  "NatWest bank statement converter",
  "Santander bank statement converter",
  "Deutsche Bank statement converter",
  "DBS Bank statement converter",
  "Revolut statement converter",
];

export const CA_KEYWORDS: string[] = [
  "Chartered Accountant bank statement converter",
  "bank statement converter for accountants",
  "bulk bank statement processing software",
  "automated bank reconciliation",
  "automated bank reconciliation data extraction",
  "Tally Prime XML import",
  "Tally Prime XML converter",
  "convert bank statement PDF to Excel for CA",
  "bank statement Excel to Tally XML converter",
  "bank statement import utility for Tally Prime",
  "bank statement extraction for accounting and bookkeeping",
  "bank statement to accounting software",
];

export const PERSONAL_KEYWORDS: string[] = [
  "AI personal finance manager",
  "AI personal finance software",
  "bank statement analyzer",
  "bank statement analysis tool",
  "automatic AI expense categorization",
  "AI transaction categorization",
  "AI expense tracker",
  "monthly cash flow tracker",
  "personal cash flow tracker",
  "net worth tracking software",
  "automated subscription tracking",
  "automated subscription tracking software",
  "personal finance dashboard",
  "AI money management tool",
  "bank statement expense tracker",
  "monthly expense analysis",
];

export const PRICING_KEYWORDS: string[] = [
  "free bank statement converter",
  "spreadsheet converter",
  "PDF bank statement to Excel",
  "bank statement to CSV",
  "bank statement to JSON",
  "bank statement to OFX",
  "bank statement to QFX",
  "bank statement to Tally XML",
  "Chartered Accountant bank statement pricing",
  "personal finance bank statement analyzer pricing",
];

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
    ...(keywords?.length ? { keywords } : {}),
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
  keywords: HOME_KEYWORDS,
});

export const caMetadata = publicPageMetadata({
  path: "/ca",
  title: "Bank Statement Converter for CAs & Tally Prime XML | Bankverto",
  description:
    "Bulk bank statement processing software for Chartered Accountants & bookkeepers. Convert PDF & Excel statements to Tally Prime XML with automated reconciliation.",
  keywords: CA_KEYWORDS,
});

export const personalMetadata = publicPageMetadata({
  path: "/personal",
  title: "AI Personal Finance Manager & Bank Statement Analyzer | Bankverto",
  description:
    "Analyze bank statements automatically with AI expense categorization, plain-English merchant names, monthly cash flow tracking, and subscription monitoring.",
  keywords: PERSONAL_KEYWORDS,
});

export const pricingMetadata = publicPageMetadata({
  path: "/pricing",
  title: "Bankverto Pricing — Free & Paid Bank Statement Converter Plans",
  description:
    "Start with our free bank statement converter (50 pages/month) and spreadsheet converter. Compare transparent INR and USD plans for Personal Finance and Chartered Accountant practices.",
  keywords: PRICING_KEYWORDS,
});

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
      keywords: HOME_KEYWORDS.join(", "),
      featureList: [
        "AI bank statement converter and OCR parser for digital PDFs, password-protected PDFs, scanned images, CSV, Excel, OFX, XML, and MT940",
        "Structured spreadsheet converter exporting clean Excel (.xlsx), CSV, JSON, OFX, QFX, and TallyPrime XML without scrambled PDF columns",
        "DocuClipper alternative, Nanonets alternative, and Adobe Acrobat alternative with row-by-row opening and closing balance math verification and automatic raw file purge",
        "Layout-free support for Indian banks: HDFC, ICICI, SBI, Axis, Kotak, PNB, Bank of Baroda, Canara, Union Bank, Bank of India, IDFC First, IndusInd, Yes Bank, Federal, IDBI, Indian Bank, Central Bank of India, AU Small Finance, Ujjivan, and Standard Chartered",
        "Layout-free support for international banks: Chase, Bank of America, Wells Fargo, Citibank, Capital One, TD Bank, Barclays, HSBC, Lloyds, NatWest, Santander, Deutsche Bank, DBS, and Revolut",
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
        "Bulk bank statement processing software for Chartered Accountants & bookkeepers. Convert PDF & Excel statements to Tally Prime XML, Excel, CSV, OFX, and QFX with automated bank reconciliation.",
      offers: PLAN_OFFERS.filter((o) => o.name.startsWith("CA") || o.name === "Free"),
      keywords: CA_KEYWORDS.join(", "),
      featureList: [
        "Bulk bank statement processing software for Chartered Accountants and accounting practices",
        "Automated bank reconciliation data extraction with 12-month Apr-Mar FY continuity checks",
        "Tally Prime XML import and Excel-to-Tally XML converter with Chart of Accounts (.xml/.xlsx) group validation",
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
      keywords: PERSONAL_KEYWORDS.join(", "),
      featureList: [
        "AI personal finance manager and bank statement analyzer for PDF, scanned image, CSV, Excel, OFX, XML, and MT940 statements",
        "Automatic AI expense categorization turning cryptic UPI, NEFT, IMPS, and NACH codes into plain-English merchant names",
        "Monthly cash flow tracker and net worth tracking across isolated Savings, Current, and Credit Card accounts",
        "Automated subscription tracking across UPI AutoPay, Card Standing Instructions, and NACH mandates with 1-click cancellation guides",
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
        "Start with our free bank statement converter (50 pages/month) and spreadsheet converter. Compare transparent INR and USD plans for Personal Finance and Chartered Accountant practices supporting Excel, CSV, JSON, OFX, QFX, and Tally XML.",
      keywords: PRICING_KEYWORDS.join(", "),
      featureList: [
        "Free bank statement converter (50 pages/month) and structured spreadsheet converter",
        "Personal Plus and Personal Pro plans with AI expense categorization and subscription tracking",
        "CA Starter, CA Practice, and CA Firm plans with bulk processing and Tally Prime XML export",
      ],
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
