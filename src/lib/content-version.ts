import "server-only";
import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { todayUTC } from "@/lib/format";
import { forumWhere, noticeWhere, pollWhere } from "@/lib/member-data";

/**
 * A short code for everything the member app lists right now for this member. It changes when something is
 * published, edited, closed, deactivated, reactivated or expires, so an open app knows its page is out of date.
 */
export async function contentVersion(orgId: number, m: { id: number; categoryId: number | null }) {
  const today = todayUTC();
  const forums = await forumWhere(orgId, m.id);
  const [notices, polls, meetings, invites, events, allEvents, threads, replies, regs, fees] = await Promise.all([
    noticeWhere(orgId, m).then((where) => db.notice.findMany({ where, orderBy: { id: "asc" }, select: { id: true, updatedAt: true } })),
    pollWhere(orgId, m).then((where) => db.poll.findMany({ where, orderBy: { id: "asc" }, select: { id: true, updatedAt: true } })),
    db.meetingInvitee.findMany({
      where: { memberId: m.id, meeting: { orgId, date: { gte: today } } },
      orderBy: { id: "asc" },
      select: { id: true, response: true, meeting: { select: { title: true, date: true, startTime: true, endTime: true, venue: true, status: true, responseMode: true } } },
    }),
    db.meetingInvitee.count({ where: { memberId: m.id, meeting: { orgId } } }),
    db.event.findMany({
      where: { orgId, toDate: { gte: today } },
      orderBy: { id: "asc" },
      select: { id: true, name: true, venue: true, fromDate: true, toDate: true, regStart: true, regEnd: true, regOpen: true, amount: true, bannerFileId: true },
    }),
    db.event.count({ where: { orgId } }),
    db.forumThread.aggregate({ where: forums, _count: true, _max: { updatedAt: true } }),
    db.forumReply.aggregate({ where: { thread: forums }, _count: true, _max: { id: true } }),
    db.eventRegistration.findMany({ where: { orgId, memberId: m.id }, orderBy: { id: "asc" }, select: { id: true, paymentStatus: true } }),
    db.memberFee.findMany({ where: { orgId, memberId: m.id }, orderBy: { id: "asc" }, select: { id: true, status: true } }),
  ]);
  // `today`: polls, notices and events also open and expire by date alone
  const all = [today, notices, polls, meetings, invites, events, allEvents, threads, replies, regs, fees];
  return createHash("sha1").update(JSON.stringify(all)).digest("base64url");
}
