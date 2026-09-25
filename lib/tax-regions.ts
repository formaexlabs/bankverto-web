export type TaxRegion = "US" | "UK" | "EU" | "UAE" | "IN";

export const TAX_REGION_PROFILES: Record<TaxRegion, {
  label: string;
  periodLabel: string;
  primaryTaxConcepts: string[];
  exportColumns: string[];
}> = {
  US: {
    label: "United States",
    periodLabel: "Tax year",
    primaryTaxConcepts: ["income", "business expense", "bank interest", "tax payment", "transfer", "refund", "review"],
    exportColumns: ["Tax Year", "Date", "Merchant", "Description", "Amount", "Currency", "Direction", "Category", "Review Required", "Source Page", "Source Row"],
  },
  UK: {
    label: "United Kingdom",
    periodLabel: "Tax year (6 Apr–5 Apr)",
    primaryTaxConcepts: ["self-employment income", "business expense", "property income", "property expense", "tax payment", "transfer", "refund", "review"],
    exportColumns: ["Tax Year", "Date", "Merchant", "Description", "Amount", "Currency", "Direction", "Category", "Review Required", "Source Page", "Source Row"],
  },
  EU: {
    label: "European Union",
    periodLabel: "Tax/VAT period",
    primaryTaxConcepts: ["sales", "business expense", "input VAT", "output VAT", "intra-EU", "import", "reverse charge", "transfer", "review"],
    exportColumns: ["Period", "Date", "Merchant", "Description", "Amount", "Currency", "Direction", "Category", "Review Required", "Source Page", "Source Row"],
  },
  UAE: {
    label: "United Arab Emirates",
    periodLabel: "Tax period",
    primaryTaxConcepts: ["business income", "business expense", "VAT input", "VAT output", "tax payment", "transfer", "refund", "review"],
    exportColumns: ["Tax Period", "Date", "Merchant", "Description", "Amount", "Currency", "Direction", "Category", "Review Required", "Source Page", "Source Row"],
  },
  IN: {
    label: "India",
    periodLabel: "Financial year (1 Apr–31 Mar)",
    primaryTaxConcepts: ["business income", "business expense", "interest", "TDS/TCS-related", "GST-related", "tax payment", "transfer", "refund", "review"],
    exportColumns: ["Financial Year", "Date", "Merchant", "Description", "Amount", "Currency", "Direction", "Category", "Review Required", "Source Page", "Source Row"],
  },
};

export function normalizeTaxRegion(value: string | null | undefined): TaxRegion {
  const normalized = (value || "").toUpperCase();
  return normalized === "UK" || normalized === "EU" || normalized === "UAE" || normalized === "IN" || normalized === "US"
    ? normalized
    : "IN";
}
