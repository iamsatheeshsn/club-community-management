import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every page in this app is per-user (session cookies), so Cache Components / PPR are left off.
  cacheComponents: false,
  serverExternalPackages: ["@prisma/adapter-mariadb", "mariadb", "@prisma/adapter-libsql", "@libsql/client", "libsql", "sanitize-html"],
  // Demo builds (scripts/vercel-build.mjs) bake these in; they are empty for normal builds.
  env: {
    DEMO_MODE: process.env.DEMO_MODE ?? "",
    DEMO_AUTH_SECRET: process.env.DEMO_AUTH_SECRET ?? "",
  },
  // Ship the bundled demo database with every server function.
  outputFileTracingIncludes: {
    "/**": ["./prisma/demo/demo.db"],
  },
  experimental: {
    serverActions: {
      // notice attachments are up to 10 MB each
      bodySizeLimit: "25mb",
    },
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
