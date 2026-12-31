import { OG_CONTENT_TYPE, OG_SIZE, renderOgCard } from "@/lib/og-card";

export const alt = "AI Bank Statement Converter to Excel, CSV & JSON | Bankverto";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default async function Image() {
  return renderOgCard({
    headlineTop: "Statements",
    headlineBottom: "to Clean Books",
    badgeText: "Excel · CSV · Tally XML",
    accentColor: "#fc5000",
    badgeBg: "rgba(252, 80, 0, 0.12)",
    badgeColor: "#c93f00",
  });
}
