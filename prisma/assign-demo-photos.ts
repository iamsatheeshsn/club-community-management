/* Adds demo profile photos to members and admin users that don't have one yet (keeps existing photos).
 * Run: npx tsx prisma/assign-demo-photos.ts */
import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma/client";
import { makeAdapter } from "../src/lib/db-adapter";
import { assignDemoPhotos } from "./demo-photos";

const db = new PrismaClient({ adapter: makeAdapter(process.env.DATABASE_URL!) });

assignDemoPhotos(db, { onlyMissing: true })
  .then((n) => console.log(`Assigned ${n} profile photo(s).`))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
