import type { NextConfig } from "next";

const pdfAssets = [
  "./node_modules/pdfjs-dist/legacy/build/pdf.{mjs,worker.mjs}",
  "./node_modules/pdfjs-dist/{cmaps,standard_fonts,wasm}/**/*",
  "./node_modules/@napi-rs/canvas-linux-x64-gnu/*.node",
];

const statementWorkerAssets = [
  ...pdfAssets,
  "./processing/native/**/*",
  "./node_modules/pyodide/**/*",
  "./node_modules/ws/**/*",
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  serverExternalPackages: ["pdfjs-dist", "@napi-rs/canvas", "pyodide"],
  outputFileTracingIncludes: {
    "/api/queues/process": pdfAssets,
    "/api/queues/process-priority": pdfAssets,
    "/api/queues/process-native": statementWorkerAssets,
    "/api/queues/process-native-priority": statementWorkerAssets,
    "/api/documents/*/source-crop": pdfAssets,
  },
  async redirects() {
    return [
      // Retired public SEO, converter & legal routes -> 7 canonical public pages
      { source: "/guides/:path*", destination: "/", permanent: true },
      { source: "/converters", destination: "/", permanent: true },
      { source: "/converters/:path*", destination: "/", permanent: true },
      { source: "/bank-converters/:path*", destination: "/", permanent: true },
      { source: "/statement-converter/:path*", destination: "/", permanent: true },
      { source: "/features", destination: "/", permanent: true },
      { source: "/features/:path*", destination: "/", permanent: true },
      { source: "/try-converter", destination: "/", permanent: true },
      { source: "/try-converter/:path*", destination: "/", permanent: true },
      { source: "/bank-statement-converter", destination: "/", permanent: true },
      { source: "/pdf-to-excel", destination: "/", permanent: true },
      { source: "/pdf-to-csv", destination: "/", permanent: true },
      { source: "/pdf-to-json", destination: "/", permanent: true },
      { source: "/image-to-excel", destination: "/", permanent: true },
      { source: "/image-to-csv", destination: "/", permanent: true },
      { source: "/image-to-json", destination: "/", permanent: true },
      { source: "/bank-statement-to-excel", destination: "/", permanent: true },
      { source: "/contact", destination: "/", permanent: true },
      { source: "/personal-finance", destination: "/personal", permanent: true },
      { source: "/personal-finance/:path*", destination: "/personal", permanent: true },
      { source: "/budget-tracker", destination: "/personal", permanent: true },
      { source: "/net-worth-tracker", destination: "/personal", permanent: true },
      { source: "/accountant-workspace", destination: "/ca", permanent: true },
      { source: "/accountant-workspace/:path*", destination: "/ca", permanent: true },
      { source: "/for-cas", destination: "/ca", permanent: true },
      { source: "/chartered-accountants/:path*", destination: "/ca", permanent: true },
      { source: "/cookies", destination: "/privacy#cookies", permanent: true },
      { source: "/legal/privacy", destination: "/privacy", permanent: true },
      { source: "/subprocessors", destination: "/privacy#subprocessors", permanent: true },
      { source: "/refunds", destination: "/terms", permanent: true },
      { source: "/legal/terms", destination: "/terms", permanent: true },
      { source: "/eula", destination: "/terms", permanent: true },
      { source: "/dpa", destination: "/security", permanent: true },
      { source: "/policies", destination: "/security", permanent: true },

      // Legacy authenticated workspace aliases -> isolated 6-page Personal & 4-page CA routes
      { source: "/dashboard", destination: "/overview", permanent: false },
      { source: "/statements", destination: "/transactions?tab=statements", permanent: false },
      { source: "/merchant-memory", destination: "/transactions", permanent: false },
      { source: "/analytics", destination: "/overview", permanent: false },
      { source: "/reports", destination: "/overview", permanent: false },
      { source: "/plan", destination: "/subscriptions", permanent: false },
      { source: "/budgets", destination: "/subscriptions", permanent: false },
      { source: "/assistant", destination: "/overview", permanent: false },
      { source: "/billing", destination: "/upgrade", permanent: false },
      { source: "/billing/upgrade", destination: "/upgrade?tab=billing&billingView=plans", permanent: false },
      { source: "/settings", destination: "/upgrade", permanent: false },
      { source: "/ca/documents", destination: "/ca/clients", permanent: false },
      { source: "/ca/books", destination: "/ca/clients", permanent: false },
      { source: "/ca/review", destination: "/ca/clients?tab=review", permanent: false },
      { source: "/ca/reconciliation", destination: "/ca/clients", permanent: false },
      { source: "/ca/invoices", destination: "/ca/clients", permanent: false },
      { source: "/ca/tally", destination: "/ca/clients", permanent: false },
      { source: "/ca/ledger", destination: "/ca/clients", permanent: false },
      { source: "/ca/rules", destination: "/ca/clients", permanent: false },
      { source: "/ca/reports", destination: "/ca/clients", permanent: false },
      { source: "/ca/audit", destination: "/ca/clients", permanent: false },
      { source: "/ca/billing", destination: "/ca/upgrade", permanent: false },
      { source: "/ca/billing/upgrade", destination: "/ca/upgrade", permanent: false },
      { source: "/ca/settings", destination: "/ca/upgrade", permanent: false },
      { source: "/ca/support", destination: "/ca/upgrade", permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
          { key: "X-DNS-Prefetch-Control", value: "off" },
          { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        ],
      },
      {
        source: "/_next/static/media/:font(.*\\.woff2?)",
        headers: [{ key: "X-Robots-Tag", value: "noindex" }],
      },
      {
        source: "/:path((?!auth/confirm/?$).*)",
        headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
      },
      {
        source: "/(dashboard|overview|transactions|try-converter|ca/clients.*)",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
    ];
  },
};

export default nextConfig;
