import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every page in this app is per-user (session cookies), so Cache Components / PPR are left off.
  cacheComponents: false,
  // sanitize-html is bundled on purpose: it require()s htmlparser2, which is ES-module only. Loaded from
  // node_modules that only works on Node 22.12+, so on Vercel the notices pages crashed (ERR_REQUIRE_ESM).
  // pdfkit reads its font metrics from node_modules/pdfkit/js/data at run time, so it must not be bundled.
  serverExternalPackages: ["pdfkit", "@prisma/adapter-mariadb", "mariadb", "@prisma/adapter-libsql", "@libsql/client", "libsql"],
  // Demo builds (scripts/vercel-build.mjs) bake these in; they are empty for normal builds.
  env: {
    DEMO_MODE: process.env.DEMO_MODE ?? "",
    DEMO_AUTH_SECRET: process.env.DEMO_AUTH_SECRET ?? "",
  },
  // Ship the bundled demo database and the demo profile photos (prisma/seed-assets) with every server function.
  outputFileTracingIncludes: {
    "/**": ["./prisma/demo/demo.db", "./prisma/seed-assets/**/*"],
    // pdfkit's standard-font metrics (Helvetica.afm etc.), read from disk when a PDF is drawn
    "/api/members-pdf": ["./node_modules/pdfkit/js/data/**/*"],
    "/api/reports/[key]": ["./node_modules/pdfkit/js/data/**/*"],
  },
  experimental: {
    // Run the Tailwind/PostCSS loaders in worker threads instead of child processes that talk over local sockets:
    // Hostinger's build sandbox refuses those socket connections (ECONNREFUSED 127.0.0.1).
    turbopackPluginRuntimeStrategy: "workerThreads",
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
