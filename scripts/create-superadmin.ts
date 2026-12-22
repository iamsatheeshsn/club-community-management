/* Creates the first platform super admin on a new production database (the demo seed would wipe it instead).
 *
 *   SUPERADMIN_USERNAME  login name, e.g. "superadmin"
 *   SUPERADMIN_PASSWORD  at least 10 characters
 *
 * Does nothing when a super admin already exists or the variables are not set, so it is safe to run on every
 * deploy (`npm run build` runs it when DB_SETUP_ON_BUILD=1, see scripts/prebuild.mjs). Remove SUPERADMIN_PASSWORD from the host's settings after the first login. */
import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaClient } from "../src/generated/prisma/client";
import { makeAdapter } from "../src/lib/db-adapter";

async function main() {
  const username = process.env.SUPERADMIN_USERNAME?.trim();
  const password = process.env.SUPERADMIN_PASSWORD ?? "";
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");

  const db = new PrismaClient({ adapter: makeAdapter(process.env.DATABASE_URL) });
  try {
    if ((await db.superAdmin.count()) > 0) {
      console.log("Super admin: already set up.");
      return;
    }
    if (!username || !password) {
      console.log("Super admin: none yet. Set SUPERADMIN_USERNAME and SUPERADMIN_PASSWORD and deploy again to create one.");
      return;
    }
    if (password.length < 10) throw new Error("SUPERADMIN_PASSWORD must be at least 10 characters");
    await db.superAdmin.create({ data: { username, passwordHash: await bcrypt.hash(password, 10), name: "Platform Admin" } });
    console.log(`Super admin "${username}" created. Remove SUPERADMIN_PASSWORD from the settings now.`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
