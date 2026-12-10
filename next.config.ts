import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
  },
  // the PDF report reads its fonts from disk at run time, which tracing can't see
  outputFileTracingIncludes: { "/teacher/groups/[groupId]/report": ["./src/assets/fonts/*.ttf"] },
  serverExternalPackages: ["pdfkit", "write-excel-file"],
  cacheComponents: true,
  partialPrefetching: true,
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
