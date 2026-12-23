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

// In development one client is kept across hot reloads. It is stored under the extension it was made with, which is a
// new object after `prisma generate` (a schema change) or an edit of deactivate.ts: then a fresh client is made
// without restarting `next dev`.
const globalForPrisma = globalThis as unknown as { prismaClientsByExtension?: WeakMap<object, Db> };

const clients = (globalForPrisma.prismaClientsByExtension ??= new WeakMap());
export const db: Db = clients.get(hideDeactivated) ?? makeClient();
if (process.env.NODE_ENV !== "production") clients.set(hideDeactivated, db);
