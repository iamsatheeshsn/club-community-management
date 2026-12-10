import { readFile } from "node:fs/promises";
import { db } from "@/lib/db";
import { getMemberSession, getOrgSession, getSuperSession } from "@/lib/auth/session";
import { resolveStored } from "@/lib/storage";

// Serves uploaded files. Public assets (org logos/banners) are open; everything else
// requires a session belonging to the same organization (or the platform super admin).
export async function GET(req: Request, ctx: RouteContext<"/api/files/[id]">) {
  const { id } = await ctx.params;
  const asset = await db.fileAsset.findUnique({ where: { id: Number(id) || 0 } });
  if (!asset) return new Response("Not found", { status: 404 });

  if (!asset.isPublic) {
    const [sup, org, mem] = await Promise.all([getSuperSession(), getOrgSession(), getMemberSession()]);
    const allowed =
      !!sup ||
      (asset.orgId !== null && (org?.orgId === asset.orgId || mem?.orgId === asset.orgId));
    if (!allowed) return new Response("Not found", { status: 404 });
  }

  let bytes: Buffer;
  try {
    bytes = await readFile(resolveStored(asset.storedPath));
  } catch {
    return new Response("File missing", { status: 404 });
  }
  const download = new URL(req.url).searchParams.has("download");
  const inline = !download && (asset.mime.startsWith("image/") || asset.mime === "application/pdf");
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": asset.mime,
      "Content-Length": String(bytes.length),
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${encodeURIComponent(asset.originalName)}"`,
      "Cache-Control": asset.isPublic ? "public, max-age=3600" : "private, max-age=600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
