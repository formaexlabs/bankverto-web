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
      // The confirmation handler sets its own policy for the native form POST.
      source: "/:path((?!auth/confirm/?$).*)",
      headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
    }];
  }
};

export default nextConfig;
