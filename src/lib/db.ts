import "server-only";
import { copyFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { PrismaClient } from "@/generated/prisma/client";
import { makeAdapter } from "@/lib/db-adapter";
import { hideDeactivated } from "@/lib/deactivate";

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
  // Deactivated records stay in the database but are left out of every read (see src/lib/deactivate.ts).
  return new PrismaClient({ adapter: makeAdapter(databaseUrl()) }).$extends(hideDeactivated);
}
type Db = ReturnType<typeof makeClient>;

// In development one client is kept per generated client class across hot reloads. After `prisma generate`
// (a schema change) the class is new, so a fresh client with the new models is made without restarting `next dev`.
// The cache name changes with the client's extensions, so a client made before them is not reused.
const globalForPrisma = globalThis as unknown as { prismaClientsHideDeactivated?: WeakMap<typeof PrismaClient, Db> };

const clients = (globalForPrisma.prismaClientsHideDeactivated ??= new WeakMap());
export const db: Db = clients.get(PrismaClient) ?? makeClient();
if (process.env.NODE_ENV !== "production") clients.set(PrismaClient, db);
