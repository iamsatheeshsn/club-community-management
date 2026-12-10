// Build entry used by Vercel (`vercel-build` script).
// Applies pending migrations only when a database is configured, then builds Next.js.
import { execSync } from "node:child_process";

const run = (cmd) => execSync(cmd, { stdio: "inherit" });

if (process.env.DATABASE_URL) {
  console.log("DATABASE_URL is set: applying Prisma migrations…");
  run("npx prisma migrate deploy");
} else {
  console.warn("DATABASE_URL is not set: skipping migrations. Pages that read data will fail until a database is connected.");
}
run("npx next build");
