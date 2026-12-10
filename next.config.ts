import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every page in this app is per-user (session cookies), so Cache Components / PPR are left off.
  cacheComponents: false,
  serverExternalPackages: ["@prisma/adapter-mariadb", "mariadb", "sanitize-html"],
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
