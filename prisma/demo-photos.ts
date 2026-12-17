/* Gives every member, org user and the platform admin a profile photo from prisma/seed-assets/avatars.
 * Photos are stock portraits (randomuser.me) for demo data only; real members upload their own.
 * Files are referenced as "seed:avatars/<file>" and served by /api/files like any upload (see src/lib/storage.ts). */
import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import type { PrismaClient } from "../src/generated/prisma/client";

const DIR = path.join(process.cwd(), "prisma", "seed-assets", "avatars");

export async function assignDemoPhotos(db: PrismaClient, opts: { onlyMissing?: boolean } = {}) {
  const files = readdirSync(DIR)
    .filter((f) => f.endsWith(".webp"))
    .sort();
  const men = files.filter((f) => f.startsWith("m-"));
  const women = files.filter((f) => f.startsWith("f-"));
  if (men.length < 5 || women.length < 2) throw new Error(`Not enough demo photos in ${DIR}`);

  // The last few portraits are kept for the admin accounts so they never share a face with a member.
  const adminPhoto: Record<string, string> = {
    "Satheesh S": men[men.length - 1],
    "Ravi Shankar": men[men.length - 2],
    "Audit Viewer": men[men.length - 3],
    "Platform Admin": men[men.length - 4],
    "Lekha Mohan": women[women.length - 1],
  };
  const memberMen = men.slice(0, -4);
  const memberWomen = women.slice(0, -1);

  const sizes = new Map(files.map((f) => [f, statSync(path.join(DIR, f)).size]));
  const asset = async (orgId: number | null, file: string, module: string) =>
    (
      await db.fileAsset.create({
        data: { orgId, module, originalName: file, storedPath: `seed:avatars/${file}`, mime: "image/webp", size: sizes.get(file) ?? 0, isPublic: false, uploadedBy: "Demo data" },
      })
    ).id;
  const missing = opts.onlyMissing ? { photoFileId: null } : {};
  let count = 0;

  const members = await db.member.findMany({ where: missing, select: { id: true, orgId: true, gender: true }, orderBy: [{ orgId: "asc" }, { id: "asc" }] });
  const seen = new Map<string, number>(); // per org + gender, so each club's members all get different faces
  for (const m of members) {
    const female = (m.gender ?? "").toLowerCase().startsWith("f");
    const pool = female ? memberWomen : memberMen;
    const k = `${m.orgId}:${female ? "f" : "m"}`;
    const n = seen.get(k) ?? 0;
    seen.set(k, n + 1);
    await db.member.update({ where: { id: m.id }, data: { photoFileId: await asset(m.orgId, pool[n % pool.length], "members") } });
    count++;
  }

  const users = await db.orgUser.findMany({ where: missing, select: { id: true, orgId: true, name: true } });
  for (const u of users) {
    const file = adminPhoto[u.name] ?? men[(u.id * 7) % men.length];
    await db.orgUser.update({ where: { id: u.id }, data: { photoFileId: await asset(u.orgId, file, "users") } });
    count++;
  }

  const supers = await db.superAdmin.findMany({ where: missing, select: { id: true, name: true } });
  for (const s of supers) {
    await db.superAdmin.update({ where: { id: s.id }, data: { photoFileId: await asset(null, adminPhoto[s.name] ?? adminPhoto["Platform Admin"], "users") } });
    count++;
  }
  return count;
}
