import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { db } from "@/lib/db";

export const UPLOAD_ROOT = path.resolve(/* turbopackIgnore: true */ process.cwd(), process.env.UPLOAD_DIR || "storage/uploads");

const KINDS = {
  image: { exts: ["jpg", "jpeg", "png", "webp"], max: 2 * 1024 * 1024 },
  notice: { exts: ["pdf", "doc", "docx", "xls", "xlsx", "jpg", "jpeg", "png"], max: 10 * 1024 * 1024 },
  doc: { exts: ["pdf", "jpg", "jpeg", "png"], max: 5 * 1024 * 1024 },
} as const;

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
};

export class UploadError extends Error {
  name = "UploadError";
}

export function isFile(v: FormDataEntryValue | null): v is File {
  return !!v && typeof v === "object" && "arrayBuffer" in v && (v as File).size > 0;
}

/** Validates and stores an uploaded file under storage/uploads/{org}/{module}/ and returns its FileAsset id. */
export async function saveUpload(
  file: File,
  opts: { orgId: number | null; module: string; kind: keyof typeof KINDS; isPublic?: boolean; by?: string },
): Promise<number> {
  const rule = KINDS[opts.kind];
  const ext = (file.name.split(".").pop() || "").toLowerCase();
  if (!(rule.exts as readonly string[]).includes(ext)) {
    throw new UploadError(`${file.name}: file type not allowed (${rule.exts.join(", ").toUpperCase()})`);
  }
  if (file.size > rule.max) {
    throw new UploadError(`${file.name}: file is larger than ${rule.max / 1024 / 1024} MB`);
  }
  const bytes = Buffer.from(await file.arrayBuffer());
  if (opts.kind === "image" && !looksLikeImage(bytes)) throw new UploadError(`${file.name}: not a valid image`);

  const rel = path.join(/* turbopackIgnore: true */ String(opts.orgId ?? "platform"), opts.module, `${randomUUID()}.${ext}`);
  const abs = path.join(/* turbopackIgnore: true */ UPLOAD_ROOT, rel);
  await mkdir(path.dirname(abs), { recursive: true });
  await writeFile(abs, bytes);
  const asset = await db.fileAsset.create({
    data: {
      orgId: opts.orgId,
      module: opts.module,
      originalName: file.name.slice(0, 250),
      storedPath: rel.replace(/\\/g, "/"),
      mime: MIME[ext] ?? "application/octet-stream",
      size: file.size,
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
  await unlink(resolveStored(asset.storedPath)).catch(() => {});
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
