import "server-only";
import { db } from "@/lib/db";
import { INCLUDE_DEACTIVATED } from "@/lib/deactivate";
import { fileUrl } from "@/lib/storage";

type Authored = { memberId: number | null; orgUserId: number | null; member?: { photoFileId: number | null } | null };

/** Photo URL for each post author: members from their profile, admins from their account. */
export async function authorPhotos(orgId: number, posts: Authored[]) {
  const adminIds = [...new Set(posts.map((p) => p.orgUserId).filter((x): x is number => !!x))];
  const admins = adminIds.length ? await db.orgUser.findMany({ where: { orgId, id: { in: adminIds } }, select: { id: true, photoFileId: true } }) : [];
  const adminPhoto = new Map(admins.map((a) => [a.id, fileUrl(a.photoFileId)]));
  return (p: Authored) => (p.orgUserId ? (adminPhoto.get(p.orgUserId) ?? null) : fileUrl(p.member?.photoFileId ?? null));
}

type Addressed = { audienceType: string; audienceRefId: number | null };

/** The committee each discussion is limited to; null = all members. */
export async function audienceNames(orgId: number, threads: Addressed[]) {
  const ids = [...new Set(threads.filter((t) => t.audienceType === "COMMITTEE").map((t) => t.audienceRefId ?? 0))];
  const rows = ids.length ? await db.committee.findMany({ where: { orgId, id: { in: ids }, ...INCLUDE_DEACTIVATED }, select: { id: true, name: true, deactivatedAt: true } }) : [];
  const names = new Map(rows.map((c) => [c.id, c.deactivatedAt ? `${c.name} (deactivated)` : c.name]));
  return (t: Addressed) => (t.audienceType === "COMMITTEE" ? (names.get(t.audienceRefId ?? 0) ?? "Committee") : null);
}
