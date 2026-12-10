// Build entry used by Vercel (`vercel-build` script).
//  - DATABASE_URL set   → apply Prisma migrations to that MySQL database, then build.
//  - DATABASE_URL unset → DEMO MODE: build a seeded SQLite file into the deployment, then build.
import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";

const run = (cmd, env = process.env) => execSync(cmd, { stdio: "inherit", env });

if (process.env.DATABASE_URL) {
  console.log("DATABASE_URL is set: applying Prisma migrations…");
  run("npx prisma migrate deploy");
  run("npx next build");
} else {
  console.log("DATABASE_URL is not set: building DEMO MODE (bundled SQLite demo database).");
  run("node scripts/demo-db.mjs");
  run("npx next build", {
    ...process.env,
    DEMO_MODE: "1",
    // Sessions in demo builds are signed with a random per-build secret unless AUTH_SECRET is set.
    DEMO_AUTH_SECRET: process.env.AUTH_SECRET ? "" : randomBytes(32).toString("hex"),
  });
}
