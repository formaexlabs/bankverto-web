import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { Barlow_Condensed } from "next/font/google";
import "./styles/tokens.css";
import "./styles/base.css";
import OptionalAnalytics from "./components/OptionalAnalytics";
import MotionProvider from "./components/MotionProvider";
import { PUBLIC_SITE_ORIGIN, PUBLIC_OG_IMAGE, HOME_TITLE, HOME_DESCRIPTION, HOME_KEYWORDS } from "@/lib/seo";
import { THEME_COOKIE_NAME, parseThemePreference, themePreferenceToAttr } from "@/lib/theme";

const barlowCondensed = Barlow_Condensed({
  subsets: ["latin"],
  weight: ["800", "900"],
  display: "swap",
  variable: "--font-barlow-condensed",
});

const googleVerification =
  process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || process.env.GOOGLE_SITE_VERIFICATION;

export const metadata: Metadata = {
  metadataBase: new URL(PUBLIC_SITE_ORIGIN),
  applicationName: "Bankverto",
  title: HOME_TITLE,
  description: HOME_DESCRIPTION,
  keywords: HOME_KEYWORDS,
  ...(googleVerification ? { verification: { google: googleVerification } } : {}),
  openGraph: {
    type: "website",
    locale: "en_IN",
    siteName: "Bankverto",
    images: [{ url: PUBLIC_OG_IMAGE, width: 1200, height: 630, alt: "Bankverto | Bank statements, turned into clean books" }],
  },
  twitter: { card: "summary_large_image", images: [PUBLIC_OG_IMAGE] },
  icons: {
    icon: [
      { url: "/icon-192.png?v=20261009b", type: "image/png", sizes: "192x192" },
      { url: "/icon.svg?v=20261009b", type: "image/svg+xml" },
    ],
    shortcut: "/icon-192.png?v=20261009b",
    apple: "/apple-touch-icon.png?v=20261009b",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#e2e2df" },
    { media: "(prefers-color-scheme: dark)", color: "#151317" },
  ],
};

export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const theme = parseThemePreference(cookieStore.get(THEME_COOKIE_NAME)?.value);
  const dataTheme = themePreferenceToAttr(theme);
  return (
    <html lang="en-IN" className={barlowCondensed.variable} data-theme={dataTheme}>
      <body>
        <MotionProvider>
          {children}
          <OptionalAnalytics />
        </MotionProvider>
      </body>
    </html>
  );
}
