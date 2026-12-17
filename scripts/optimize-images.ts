/* One-time (re-runnable) optimization of images that were uploaded before automatic compression existed.
 * Each JPEG/PNG/WebP upload is resized for its module and converted to WebP with the same rules as new uploads
 * (src/lib/image-rules.ts); files that would not get smaller are left alone. Rows that point at bundled demo
 * images (seed:…) are moved to the WebP versions now shipped in prisma/seed-assets.
 *
 *   npm run images:optimize -- --dry-run   # report only
 *   npm run images:optimize                # convert, update the database, delete the old files
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { del, get, put } from "@vercel/blob";
import { PrismaClient } from "../src/generated/prisma/client";
import { makeAdapter } from "../src/lib/db-adapter";
import { optimizeImage } from "../src/lib/image-optimize";

const dry = process.argv.includes("--dry-run");
const db = new PrismaClient({ adapter: makeAdapter(process.env.DATABASE_URL!) });
const UPLOAD_ROOT = path.resolve(process.cwd(), process.env.UPLOAD_DIR || "storage/uploads");
const BLOB = "blob:";
const access = process.env.BLOB_ACCESS === "public" ? "public" : "private";
const kb = (n: number) => `${Math.round(n / 1024)} KB`;

async function read(stored: string) {
  if (stored.startsWith(BLOB)) {
    const res = await get(stored.slice(BLOB.length), { access });
    return res && res.statusCode === 200 ? Buffer.from(await new Response(res.stream).arrayBuffer()) : null;
  }
  return readFile(path.join(UPLOAD_ROOT, stored)).catch(() => null);
}

/** Demo rows still pointing at seed:…/x.jpg (the bundled files are now x.webp). */
async function repointSeedRows() {
  const SEED_ROOT = path.resolve(process.cwd(), "prisma", "seed-assets");
  const rows = await db.fileAsset.findMany({ where: { storedPath: { startsWith: "seed:" }, NOT: { mime: "image/webp" } } });
  let moved = 0;
  for (const r of rows) {
    const rel = r.storedPath.slice("seed:".length);
    const webp = rel.replace(/\.(jpe?g|png)$/i, ".webp");
    if (webp === rel) continue;
    const bytes = await readFile(path.join(SEED_ROOT, webp)).catch(() => null);
    if (!bytes) continue;
    moved++;
    if (!dry) await db.fileAsset.update({ where: { id: r.id }, data: { storedPath: `seed:${webp}`, mime: "image/webp", size: bytes.length, originalName: path.basename(webp) } });
  }
  if (moved) console.log(`${dry ? "[dry run] would move" : "Moved"} ${moved} demo images to their WebP versions.`);
}

async function main() {
  await repointSeedRows();
  const assets = await db.fileAsset.findMany({
    where: { mime: { in: ["image/jpeg", "image/png", "image/webp"] }, NOT: { storedPath: { startsWith: "seed:" } } },
    orderBy: { id: "asc" },
  });
  let before = 0;
  let after = 0;
  let changed = 0;
  for (const a of assets) {
    const bytes = await read(a.storedPath);
    if (!bytes) {
      console.log(`  #${a.id} missing file, skipped`);
      continue;
    }
    const out = await optimizeImage(bytes, a.module).catch(() => null);
    if (!out) continue;
    before += bytes.length;
    after += out.bytes.length;
    changed++;
    console.log(`  #${a.id} ${a.module.padEnd(20)} ${kb(bytes.length).padStart(8)} → ${kb(out.bytes.length).padStart(7)}  ${a.originalName}`);
    if (dry) continue;

    const dir = a.storedPath.startsWith(BLOB) ? path.posix.dirname(a.storedPath.slice(BLOB.length)) : path.posix.dirname(a.storedPath);
    let storedPath: string;
    if (a.storedPath.startsWith(BLOB)) {
      const blob = await put(`${dir}/${randomUUID()}.webp`, out.bytes, { access, contentType: out.mime, addRandomSuffix: false });
      storedPath = BLOB + blob.pathname;
    } else {
      storedPath = `${dir}/${randomUUID()}.webp`;
      await mkdir(path.dirname(path.join(UPLOAD_ROOT, storedPath)), { recursive: true });
      await writeFile(path.join(UPLOAD_ROOT, storedPath), out.bytes);
    }
    await db.fileAsset.update({
      where: { id: a.id },
      data: { storedPath, mime: out.mime, size: out.bytes.length, originalName: `${a.originalName.replace(/\.[^.]+$/, "")}.webp`.slice(0, 250) },
    });
    if (a.storedPath.startsWith(BLOB)) await del(a.storedPath.slice(BLOB.length)).catch(() => {});
    else await unlink(path.join(UPLOAD_ROOT, a.storedPath)).catch(() => {});
  }
  if (!dry) await rm(path.join(UPLOAD_ROOT, ".thumbs"), { recursive: true, force: true }); // rebuilt on demand
  const saved = before ? Math.round((1 - after / before) * 100) : 0;
  console.log(`${dry ? "[dry run] would optimize" : "Optimized"} ${changed} of ${assets.length} images: ${kb(before)} → ${kb(after)} (${saved}% smaller).`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
