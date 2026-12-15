import { db } from "@/lib/db";
import { getMemberSession, getOrgSession, getSuperSession } from "@/lib/auth/session";
import { readUpload } from "@/lib/storage";

// Serves uploaded files. Public assets (org logos/banners) are open; everything else
// requires a session belonging to the same organization (or the platform super admin).
// Members only get files the member app shows them, plus payment screenshots they uploaded:
// not finance attachments, bank statements or other members' payment proofs.
const MEMBER_MODULES = new Set(["members", "events", "meetings", "notices", "logo", "banner"]);

async function memberMayRead(asset: { id: number; module: string }, memberId: number) {
  if (MEMBER_MODULES.has(asset.module)) return true;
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
      (asset.orgId !== null && (org?.orgId === asset.orgId || (mem?.orgId === asset.orgId && (await memberMayRead(asset, mem.uid)))));
    if (!allowed) return new Response("Not found", { status: 404 });
  }

  const bytes = await readUpload(asset.storedPath);
  if (!bytes) return new Response("File missing", { status: 404 });
  const download = new URL(req.url).searchParams.has("download");
  const inline = !download && (asset.mime.startsWith("image/") || asset.mime === "application/pdf");
  return new Response(bytes as Uint8Array<ArrayBuffer>, {
    headers: {
      "Content-Type": asset.mime,
      "Content-Length": String(bytes.length),
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${encodeURIComponent(asset.originalName)}"`,
      "Cache-Control": asset.isPublic ? "public, max-age=3600" : "private, max-age=600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
