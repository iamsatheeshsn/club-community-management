import "server-only";
import { copyFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { PrismaClient } from "@/generated/prisma/client";
import { makeAdapter } from "@/lib/db-adapter";

/** True when this build is the self-contained demo (SQLite file bundled into the deployment). */
export const DEMO_MODE = process.env.DEMO_MODE === "1";

function databaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  if (DEMO_MODE) {
    // The bundled file is read-only on Vercel, so each server instance works on its own copy in /tmp.
    // Changes last until that instance is recycled.
    const bundled = path.join(/* turbopackIgnore: true */ process.cwd(), "prisma", "demo", "demo.db");
    const working = path.join(/* turbopackIgnore: true */ tmpdir(), "communityos-demo.db");
    if (!existsSync(working)) copyFileSync(bundled, working);
    return `file:${working}`;
  }
  return "mysql://root:@localhost:3306/club_community";
}

function makeClient() {
  return new PrismaClient({ adapter: makeAdapter(databaseUrl()) });
}

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const db = globalForPrisma.prisma ?? makeClient();
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;
