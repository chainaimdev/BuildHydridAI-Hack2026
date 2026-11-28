import type { NextConfig } from "next";

// `npm run export` (or NEXT_OUTPUT=export) → static site in ./out (deploy to Firebase Hosting).
// npm_lifecycle_event works on every shell, including Windows cmd/PowerShell. Default: normal Next.js server.
const staticExport = process.env.NEXT_OUTPUT === "export" || process.env.npm_lifecycle_event === "export";

const nextConfig: NextConfig = {
  ...(staticExport ? { output: "export" as const, images: { unoptimized: true } } : {}),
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
