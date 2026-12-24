import { mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { db } from "@/lib/db";
import { getMemberSession, getOrgSession, getSuperSession } from "@/lib/auth/session";
import { forumWhere } from "@/lib/member-data";
import { resizeForDisplay } from "@/lib/image-optimize";
import { OPTIMIZABLE, THUMB_SIZES } from "@/lib/image-rules";
import { UPLOAD_ROOT, readUpload } from "@/lib/storage";

// Resized copies (?s= / ?w=) are cached next to the uploads, or in the temp folder where the app folder is
// read-only (Vercel). The key includes the file size, so a file optimized in place gets fresh thumbnails.
const THUMB_DIR = process.env.VERCEL ? path.join(tmpdir(), "cos-thumbs") : path.join(UPLOAD_ROOT, ".thumbs");

async function thumbnail(asset: { id: number; size: number; storedPath: string }, px: number, fit: "cover" | "width") {
  const file = path.join(THUMB_DIR, `${asset.id}-${asset.size}-${fit === "cover" ? "s" : "w"}${px}.webp`);
  const cached = await readFile(file).catch(() => null);
  if (cached) return new Uint8Array(cached);
  const original = await readUpload(asset.storedPath);
  if (!original) return null;
  const out = await resizeForDisplay(original, px, fit).catch(() => null);
  if (!out) return original; // undecodable: serve the original rather than fail
  await mkdir(THUMB_DIR, { recursive: true })
    .then(() => writeFile(file, out))
    .catch(() => {});
  return new Uint8Array(out);
}

// Serves uploaded files. Public assets (org logos/banners) are open; everything else
// requires a session belonging to the same organization (or the platform super admin).
// Members only get files the member app shows them (a discussion's photos: only if they can see the discussion), plus payment screenshots they uploaded:
// not finance attachments, bank statements or other members' payment proofs.
const MEMBER_MODULES = new Set(["members", "events", "meetings", "notices", "logo", "banner"]);

async function memberMayRead(asset: { id: number; module: string }, orgId: number, memberId: number) {
  if (MEMBER_MODULES.has(asset.module)) return true;
  if (asset.module === "forums") {
    const thread = await forumWhere(orgId, memberId);
    const [photo, reply] = await Promise.all([
      db.forumImage.findFirst({ where: { fileId: asset.id, thread }, select: { id: true } }),
      db.forumReply.findFirst({ where: { imageFileId: asset.id, thread }, select: { id: true } }),
    ]);
    return !!(photo || reply);
  }
  if (asset.module === "payment-proof") return !!(await db.eventRegistration.findFirst({ where: { proofFileId: asset.id, memberId }, select: { id: true } }));
  return false;
}
export async function GET(req: Request, ctx: RouteContext<"/api/files/[id]">) {
  const { id } = await ctx.params;
  const asset = await db.fileAsset.findUnique({ where: { id: Number(id) || 0 } });
  if (!asset) return new Response("Not found", { status: 404 });

  if (!asset.isPublic) {
    const [sup, org, mem] = await Promise.all([getSuperSession(), getOrgSession(), getMemberSession()]);
    const allowed =
      !!sup ||
      (asset.orgId !== null && (org?.orgId === asset.orgId || (mem?.orgId === asset.orgId && (await memberMayRead(asset, mem.orgId, mem.uid)))));
    if (!allowed) return new Response("Not found", { status: 404 });
  }

  const params = new URL(req.url).searchParams;
  const download = params.has("download");
  // ?s=128 (shortest side, for avatars) or ?w=640 (width, for banners): a small WebP copy for display.
  const want = Number(params.get("s") ?? params.get("w"));
  const px = !download && OPTIMIZABLE.test(asset.mime) && (THUMB_SIZES as readonly number[]).includes(want) ? want : 0;
  const bytes = px ? await thumbnail(asset, px, params.has("s") ? "cover" : "width") : await readUpload(asset.storedPath);
  if (!bytes) return new Response("File missing", { status: 404 });
  const resized = px > 0 && bytes.length > 0 && bytes[8] === 0x57 && bytes[9] === 0x45; // "WE"BP header
  const mime = resized ? "image/webp" : asset.mime;
  const inline = !download && (asset.mime.startsWith("image/") || asset.mime === "application/pdf");
  const name = resized ? asset.originalName.replace(/\.[^.]+$/, "") + ".webp" : asset.originalName;
  return new Response(bytes as Uint8Array<ArrayBuffer>, {
    headers: {
      "Content-Type": mime,
      "Content-Length": String(bytes.length),
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${encodeURIComponent(name)}"`,
      // File ids are never reused, so browsers may keep images for a day (logos and banners for a week).
      "Cache-Control": asset.isPublic ? "public, max-age=604800, stale-while-revalidate=86400" : "private, max-age=86400",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
