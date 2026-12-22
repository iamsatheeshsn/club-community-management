import "server-only";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import { ACTIVE } from "@/lib/deactivate";
import { todayUTC } from "@/lib/format";
import { noticeWhere, pollWhere } from "@/lib/member-data";

// NEW badges in the member app. Something is new for a member when it was published after
// member.newContentSince and they have not opened it since it was (last) published. What they opened is
// stored per member (ContentView, or MeetingInvitee.viewedAt for meetings), so it is the same on every device
// and does not depend on push notifications.

export const NEW_MODULES = ["notices", "meetings", "polls", "events", "forums"] as const;
export type NewModule = (typeof NEW_MODULES)[number];
export type NewCounts = Record<NewModule, number>;
type ViewKind = "notice" | "poll" | "event" | "forum";
type Viewer = { id: number; orgId: number; categoryId: number | null; newContentSince: Date };

/** Keeps the items this member has not opened since `at`. */
async function unopened(memberId: number, kind: ViewKind, items: { id: number; at: Date }[]) {
  if (!items.length) return [];
  const views = await db.contentView.findMany({ where: { memberId, kind, refId: { in: items.map((i) => i.id) } }, select: { refId: true, viewedAt: true } });
  const opened = new Map(views.map((v) => [v.refId, v.viewedAt]));
  return items.filter((i) => !(opened.get(i.id)! >= i.at)).map((i) => i.id);
}

const FIND: Record<NewModule, (m: Viewer) => Promise<number[]>> = {
  async notices(m) {
    const since = m.newContentSince;
    const rows = await db.notice.findMany({
      // publishDate: a notice published earlier for a later date becomes new on that date
      where: { AND: [await noticeWhere(m.orgId, m), { OR: [{ publishedAt: { gte: since } }, { publishDate: { gt: since } }] }] },
      select: { id: true, publishedAt: true },
      take: 200,
    });
    return unopened(m.id, "notice", rows.map((r) => ({ id: r.id, at: r.publishedAt ?? since })));
  },
  async polls(m) {
    const since = m.newContentSince;
    const rows = await db.poll.findMany({
      where: { AND: [await pollWhere(m.orgId, m), { closedAt: null, endDate: { gte: todayUTC() } }, { OR: [{ publishedAt: { gte: since } }, { startDate: { gt: since } }] }] },
      select: { id: true, publishedAt: true },
      take: 200,
    });
    return unopened(m.id, "poll", rows.map((r) => ({ id: r.id, at: r.publishedAt ?? since })));
  },
  async events(m) {
    const rows = await db.event.findMany({ where: { orgId: m.orgId, createdAt: { gte: m.newContentSince }, toDate: { gte: todayUTC() } }, select: { id: true, createdAt: true }, take: 200 });
    return unopened(m.id, "event", rows.map((r) => ({ id: r.id, at: r.createdAt })));
  },
  async meetings(m) {
    const rows = await db.meetingInvitee.findMany({
      where: { memberId: m.id, viewedAt: null, meeting: { orgId: m.orgId, status: "SCHEDULED", date: { gte: todayUTC() } } },
      select: { meetingId: true },
      take: 200,
    });
    return rows.map((r) => r.meetingId);
  },
  /** Discussions started by others, and others' replies to the member's own discussions. */
  async forums(m) {
    const others = { OR: [{ memberId: null }, { memberId: { not: m.id } }] };
    const [started, answered] = await Promise.all([
      db.forumThread.findMany({ where: { orgId: m.orgId, createdAt: { gte: m.newContentSince }, ...others }, select: { id: true, createdAt: true }, take: 200 }),
      db.forumThread.findMany({
        where: { orgId: m.orgId, memberId: m.id, replies: { some: { ...ACTIVE, createdAt: { gte: m.newContentSince }, ...others } } },
        select: { id: true, replies: { where: { ...ACTIVE, ...others }, orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true } } },
        take: 200,
      }),
    ]);
    return unopened(m.id, "forum", [...started.map((t) => ({ id: t.id, at: t.createdAt })), ...answered.map((t) => ({ id: t.id, at: t.replies[0].createdAt }))]);
  },
};

/** Ids of the items in a module that are new for this member. */
export async function newIds(module: NewModule, member: Viewer) {
  return new Set(await FIND[module](member));
}

/** How many new items each module has for this member (home screen badges). */
export async function newCounts(member: Viewer): Promise<NewCounts> {
  const found = await Promise.all(NEW_MODULES.map((k) => FIND[k](member)));
  return Object.fromEntries(NEW_MODULES.map((k, i) => [k, found[i].length])) as NewCounts;
}

/** Remembers that the member opened an item. Called by its details page. */
export async function markViewed(memberId: number, kind: ViewKind, refId: number) {
  if ((await headers()).has("next-router-prefetch")) return; // loaded ahead by the browser, not opened
  const viewedAt = new Date();
  const key = { memberId, kind, refId };
  await db.contentView
    .upsert({ where: { memberId_kind_refId: key }, create: { ...key, viewedAt }, update: { viewedAt } })
    .catch(() => null); // the same item opened twice at once
}
