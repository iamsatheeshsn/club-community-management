import "server-only";
import { db } from "@/lib/db";
import { todayUTC } from "@/lib/format";
import type { Prisma } from "@/generated/prisma/client";

/** Committee ids the member currently belongs to. */
export async function memberCommitteeIds(memberId: number) {
  const rows = await db.committeeMember.findMany({ where: { memberId }, select: { committeeId: true } });
  return rows.map((r) => r.committeeId);
}

/** Notices visible in the app to this member: published, within publish/valid window, audience matches. */
export async function noticeWhere(orgId: number, member: { id: number; categoryId: number | null }): Promise<Prisma.NoticeWhereInput> {
  const today = todayUTC();
  const committees = await memberCommitteeIds(member.id);
  const aud: Prisma.NoticeWhereInput[] = [{ audienceType: "ALL" }];
  if (member.categoryId) aud.push({ audienceType: "CATEGORY", audienceRefId: member.categoryId });
  if (committees.length) aud.push({ audienceType: "COMMITTEE", audienceRefId: { in: committees } });
  return { orgId, status: "PUBLISHED", publishDate: { lte: today }, validFrom: { lte: today }, validTo: { gte: today }, OR: aud };
}

/**
 * Discussions this member may see and take part in: those for everyone, and those of the committees they are in.
 * Every member-side read or action on a discussion (its replies, likes and photos too) goes through this.
 */
export async function forumWhere(orgId: number, memberId: number): Promise<Prisma.ForumThreadWhereInput> {
  return { orgId, OR: [{ audienceType: "ALL" }, { audienceType: "COMMITTEE", audienceRefId: { in: await memberCommitteeIds(memberId) } }] };
}

/** Whether a resolution with the given visibility can be seen by this member for a meeting of `committeeId`. */
export function resolutionVisible(visibility: string, meetingCommitteeId: number | null, myCommittees: number[], invited: boolean) {
  if (visibility === "ALL_MEMBERS") return true;
  if (visibility === "ALL_COMMITTEES") return myCommittees.length > 0 || invited;
  // COMMITTEE: members of that committee (or, for General Body meetings, the invitees)
  return meetingCommitteeId ? myCommittees.includes(meetingCommitteeId) : invited;
}

/** Polls this member can see in the app: published, open or already started, addressed to them. */
export async function pollWhere(orgId: number, member: { id: number; categoryId: number | null }): Promise<Prisma.PollWhereInput> {
  const today = todayUTC();
  const committees = await memberCommitteeIds(member.id);
  const aud: Prisma.PollWhereInput[] = [{ audienceType: "ALL" }];
  if (member.categoryId) aud.push({ audienceType: "CATEGORY", audienceRefId: member.categoryId });
  if (committees.length) aud.push({ audienceType: "COMMITTEE", audienceRefId: { in: committees } });
  return { orgId, status: "PUBLISHED", startDate: { lte: today }, OR: aud };
}

