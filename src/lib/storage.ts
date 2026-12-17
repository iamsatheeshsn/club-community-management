import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { del, get, put } from "@vercel/blob";
import { db } from "@/lib/db";
import { optimizeImage } from "@/lib/image-optimize";
import { THUMB_SIZES } from "@/lib/image-rules";

// Uploads go to local disk (storage/uploads) by default. When a Vercel Blob store is
// connected (BLOB_READ_WRITE_TOKEN is set, e.g. on Vercel) they go to Blob instead;
// those rows are stored as "blob:<pathname>" so both kinds can coexist.
const BLOB_PREFIX = "blob:";
const BLOB_ACCESS = process.env.BLOB_ACCESS === "public" ? "public" : "private";
const blobEnabled = () => !!process.env.BLOB_READ_WRITE_TOKEN;

export const UPLOAD_ROOT = path.resolve(/* turbopackIgnore: true */ process.cwd(), process.env.UPLOAD_DIR || "storage/uploads");

// Read-only files shipped with the app (demo profile photos), stored as "seed:<path under prisma/seed-assets>".
// They are shared by every seeded row, so deleting a row never deletes the file.
const SEED_PREFIX = "seed:";
const SEED_ROOT = path.resolve(/* turbopackIgnore: true */ process.cwd(), "prisma", "seed-assets");

const KINDS = {
  image: { exts: ["jpg", "jpeg", "png", "webp"], max: 2 * 1024 * 1024 },
  notice: { exts: ["pdf", "doc", "docx", "xls", "xlsx", "jpg", "jpeg", "png", "webp"], max: 10 * 1024 * 1024 },
  doc: { exts: ["pdf", "jpg", "jpeg", "png", "webp"], max: 5 * 1024 * 1024 },
  statement: { exts: ["pdf", "xls", "xlsx", "csv", "jpg", "jpeg", "png", "webp"], max: 10 * 1024 * 1024 },
  proof: { exts: ["jpg", "jpeg", "png", "webp", "pdf"], max: 4 * 1024 * 1024 }, // under Vercel's 4.5 MB request cap
} as const;

const IMAGE_EXTS = ["jpg", "jpeg", "png", "webp"];

const MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  csv: "text/csv",
};

export class UploadError extends Error {
  name = "UploadError";
}

export function isFile(v: FormDataEntryValue | null): v is File {
  return !!v && typeof v === "object" && "arrayBuffer" in v && (v as File).size > 0;
}

/** Validates and stores an uploaded file under storage/uploads/{org}/{module}/ and returns its FileAsset id.
 *  Images are resized for their module and converted to WebP first (see optimizeImage), so the size limit
 *  applies to the optimized file: a large phone photo is accepted once it has been shrunk. */
export async function saveUpload(
  file: File,
  opts: { orgId: number | null; module: string; kind: keyof typeof KINDS; isPublic?: boolean; by?: string },
): Promise<number> {
  const rule = KINDS[opts.kind];
  let ext = (file.name.split(".").pop() || "").toLowerCase();
  if (!(rule.exts as readonly string[]).includes(ext)) {
    throw new UploadError(`${file.name}: file type not allowed (${rule.exts.join(", ").toUpperCase()})`);
  }
  let bytes: Buffer = Buffer.from(await file.arrayBuffer());
  let name = file.name;
  if (IMAGE_EXTS.includes(ext)) {
    if (!looksLikeImage(bytes)) throw new UploadError(`${file.name}: not a valid image`);
    const optimized = await optimizeImage(bytes, opts.module).catch(() => {
      throw new UploadError(`${file.name}: not a valid image`);
    });
    if (optimized) {
      bytes = optimized.bytes;
      ext = optimized.ext;
      name = `${file.name.replace(/\.[^.]+$/, "")}.${ext}`;
    }
  }
  if (bytes.length > rule.max) {
    throw new UploadError(`${file.name}: file is larger than ${rule.max / 1024 / 1024} MB`);
  }

  const rel = `${opts.orgId ?? "platform"}/${opts.module}/${randomUUID()}.${ext}`;
  const mime = MIME[ext] ?? "application/octet-stream";
  let storedPath: string;
  if (blobEnabled()) {
    const blob = await put(`uploads/${rel}`, bytes, { access: BLOB_ACCESS, contentType: mime, addRandomSuffix: false });
    storedPath = BLOB_PREFIX + blob.pathname;
  } else {
    const abs = resolveStored(rel);
    await mkdir(path.dirname(abs), { recursive: true });
    await writeFile(abs, bytes);
    storedPath = rel;
  }
  const asset = await db.fileAsset.create({
    data: {
      orgId: opts.orgId,
      module: opts.module,
      originalName: name.slice(0, 250),
      storedPath,
      mime,
      size: bytes.length,
      isPublic: opts.isPublic ?? false,
      uploadedBy: opts.by,
    },
  });
  return asset.id;
}

export async function deleteUpload(id: number | null | undefined) {
  if (!id) return;
  const asset = await db.fileAsset.findUnique({ where: { id } });
  if (!asset) return;
  await db.fileAsset.delete({ where: { id } });
  // resized copies made by /api/files/[id]?s=|w= (local disk only; the temp-folder cache on Vercel is short-lived)
  for (const fit of ["s", "w"]) for (const px of THUMB_SIZES) await unlink(path.join(UPLOAD_ROOT, ".thumbs", `${id}-${asset.size}-${fit}${px}.webp`)).catch(() => {});
  if (asset.storedPath.startsWith(SEED_PREFIX)) return;
  if (asset.storedPath.startsWith(BLOB_PREFIX)) {
    await del(asset.storedPath.slice(BLOB_PREFIX.length)).catch(() => {});
  } else {
    await unlink(resolveStored(asset.storedPath)).catch(() => {});
  }
}

/** Reads a stored file's bytes from disk or Blob; null when it no longer exists. */
export async function readUpload(storedPath: string): Promise<Uint8Array | null> {
  try {
    if (storedPath.startsWith(SEED_PREFIX)) {
      const abs = path.resolve(/* turbopackIgnore: true */ SEED_ROOT, storedPath.slice(SEED_PREFIX.length));
      if (!abs.startsWith(SEED_ROOT + path.sep)) return null;
      return new Uint8Array(await readFile(abs));
    }
    if (storedPath.startsWith(BLOB_PREFIX)) {
      const res = await get(storedPath.slice(BLOB_PREFIX.length), { access: BLOB_ACCESS });
      if (!res || res.statusCode !== 200) return null;
      return new Uint8Array(await new Response(res.stream).arrayBuffer());
    }
    return new Uint8Array(await readFile(resolveStored(storedPath)));
  } catch {
    return null;
  }
}

export function resolveStored(rel: string) {
  const abs = path.resolve(/* turbopackIgnore: true */ UPLOAD_ROOT, rel);
  if (!abs.startsWith(UPLOAD_ROOT)) throw new Error("Invalid path");
  return abs;
}

function looksLikeImage(b: Buffer) {
  const jpg = b[0] === 0xff && b[1] === 0xd8;
  const png = b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
  const webp = b.subarray(0, 4).toString() === "RIFF" && b.subarray(8, 12).toString() === "WEBP";
  return jpg || png || webp;
}

export function fileUrl(id: number | null | undefined) {
  return id ? `/api/files/${id}` : null;
}
