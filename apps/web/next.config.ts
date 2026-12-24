import type { NextConfig } from "next";

const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), publickey-credentials-get=(self), publickey-credentials-create=(self)" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  transpilePackages: ["@tactveil/server", "@tactveil/sdk", "@tactveil/solana"],
  serverExternalPackages: ["@electric-sql/pglite", "@semaphore-protocol/proof", "@semaphore-protocol/core", "snarkjs"],
  outputFileTracingIncludes: { "/api/**": ["./lib/schema.sql"], "/dashboard/**": ["./lib/schema.sql"] },
  async rewrites() {
    return ["/health", "/api/health"].map((source) => ({ source, destination: "/api/v1/health" }));
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
