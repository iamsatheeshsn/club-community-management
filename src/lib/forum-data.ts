import "server-only";
import { db } from "@/lib/db";
import { fileUrl } from "@/lib/storage";

type Authored = { memberId: number | null; orgUserId: number | null; member?: { photoFileId: number | null } | null };

/** Photo URL for each post author: members from their profile, admins from their account. */
export async function authorPhotos(orgId: number, posts: Authored[]) {
  const adminIds = [...new Set(posts.map((p) => p.orgUserId).filter((x): x is number => !!x))];
  const admins = adminIds.length ? await db.orgUser.findMany({ where: { orgId, id: { in: adminIds } }, select: { id: true, photoFileId: true } }) : [];
  const adminPhoto = new Map(admins.map((a) => [a.id, fileUrl(a.photoFileId)]));
  return (p: Authored) => (p.orgUserId ? (adminPhoto.get(p.orgUserId) ?? null) : fileUrl(p.member?.photoFileId ?? null));
}
