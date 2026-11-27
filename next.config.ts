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
    "/try-converter/upload/convert": pdfAssets,
    "/api/queues/process": pdfAssets,
    "/api/queues/process-priority": pdfAssets,
    "/api/queues/process-native": statementWorkerAssets,
    "/api/queues/process-native-priority": statementWorkerAssets,
    "/api/documents/*/source-crop": pdfAssets,
  },
  async redirects() {
    return [
      // Old standalone views are permanent workbench aliases. Keep query scope and bookmarks.
      {source: "/statements", destination: "/transactions?tab=statements", permanent: false},
      {source: "/merchant-memory", destination: "/transactions?tab=merchants", permanent: false},
      {source: "/budgets", destination: "/plan?tab=budgets", permanent: false},
      {source: "/subscriptions", destination: "/plan?tab=subscriptions", permanent: false},
      {source: "/reports", destination: "/analytics?tab=reports", permanent: false},
      {source: "/billing", destination: "/settings?tab=billing", permanent: false},
      {source: "/billing/upgrade", destination: "/settings?tab=billing&billingView=plans", permanent: false},
      {source: "/ca/review", destination: "/ca/books?tab=review", permanent: false},
      {source: "/ca/reconciliation", destination: "/ca/books?tab=reconciliation", permanent: false},
      {source: "/ca/invoices", destination: "/ca/books?tab=invoices", permanent: false},
      {source: "/ca/ledger", destination: "/ca/tally?tab=mapping", permanent: false},
      {source: "/ca/rules", destination: "/ca/tally?tab=rules", permanent: false},
      {source: "/ca/audit", destination: "/ca/reports?tab=activity", permanent: false},
      {source: "/ca/billing", destination: "/ca/settings?tab=billing", permanent: false},
      {source: "/ca/billing/upgrade", destination: "/ca/settings?tab=billing&billingView=plans", permanent: false},
      {source: "/ca/support", destination: "/ca/settings?tab=support", permanent: false},

      {source: "/cookies", destination: "/privacy#cookies", permanent: true},
      {source: "/subprocessors", destination: "/privacy#subprocessors", permanent: true},
      {source: "/eula", destination: "/terms#software-licence", permanent: true},
      {source: "/bank-statement-converter", destination: "/", permanent: true},
      {source: "/pdf-to-excel", destination: "/features/pdf-bank-statement-converter", permanent: true},
      {source: "/pdf-to-csv", destination: "/features/pdf-bank-statement-converter", permanent: true},
      {source: "/pdf-to-json", destination: "/features/pdf-bank-statement-converter", permanent: true},
      {source: "/image-to-excel", destination: "/features/image-bank-statement-converter", permanent: true},
      {source: "/image-to-csv", destination: "/features/image-bank-statement-converter", permanent: true},
      {source: "/image-to-json", destination: "/features/image-bank-statement-converter", permanent: true},
      {source: "/budget-tracker", destination: "/features#budgets", permanent: true},
      {source: "/net-worth-tracker", destination: "/personal-finance", permanent: true},
      {source: "/bank-statement-to-excel", destination: "/features/pdf-bank-statement-converter", permanent: true},
    ];
  },
  async headers() {
    return [{
      source: "/(.*)",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
        { key: "X-DNS-Prefetch-Control", value: "off" },
        { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        { key: "Cross-Origin-Opener-Policy", value: "same-origin" }
      ]
    }, {
      // Font binaries can be crawled for rendering but should not occupy search results.
      source: "/_next/static/media/:font(.*\\.woff2?)",
      headers: [{ key: "X-Robots-Tag", value: "noindex" }],
    }, {
      // Native form POST documents need a real Origin header. The confirmation
      // handler sets its own policy; the challenge document is same-origin only.
      source: "/:path((?!(?:auth/confirm|try-converter)/?$).*)",
      headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
    }, {
      source: "/try-converter",
      headers: [{ key: "Referrer-Policy", value: "same-origin" }],
    }];
  }
};

export default nextConfig;
