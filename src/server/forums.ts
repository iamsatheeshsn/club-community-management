"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireMember, requireOrgAdmin } from "@/lib/auth/session";
import type { ActionResult } from "@/lib/action";
import { gone, stale } from "@/lib/gone";
import { flash } from "@/lib/flash";
import { logActivity } from "@/lib/org";
import { forumWhere } from "@/lib/member-data";
import { noticeAudience, queuePush } from "@/lib/push";
import { deleteUpload, isFile, saveUpload, UploadError } from "@/lib/storage";

const MAX_IMAGES = 4;
type Author = { memberId: number | null; orgUserId: number | null; authorName: string };

const revalidate = (slug: string) => {
  revalidatePath(`/o/${slug}/admin/forums`, "layout");
  revalidatePath(`/o/${slug}/app/forums`, "layout");
};

function text(fd: FormData, key: string) {
  return String(fd.get(key) ?? "").replace(/\r\n/g, "\n").trim();
}

/** Saves the pictures attached to a post (already compressed in the browser; the server optimizes again). */
async function saveImages(files: FormDataEntryValue[], orgId: number, by: string): Promise<number[] | { error: string }> {
  const picked = files.filter(isFile);
  if (picked.length > MAX_IMAGES) return { error: `Attach up to ${MAX_IMAGES} pictures.` };
  const ids: number[] = [];
  try {
    for (const f of picked) ids.push(await saveUpload(f, { orgId, module: "forums", kind: "image", by }));
  } catch (e) {
    for (const id of ids) await deleteUpload(id);
    if (e instanceof UploadError) return { error: e.message };
    throw e;
  }
  return ids;
}

/** Title and message, with what is wrong with them. */
function readPost(fd: FormData) {
  const title = text(fd, "title");
  const body = text(fd, "body");
  const fe: Record<string, string> = {};
  if (!title) fe.title = "Give your discussion a title";
  else if (title.length > 160) fe.title = "Keep the title under 160 characters";
  if (!body) fe.body = "Write something to start the discussion";
  else if (body.length > 5000) fe.body = "Keep the message under 5000 characters";
  return { title, body, fe };
}

type Audience = { audienceType: "ALL" | "COMMITTEE"; audienceRefId: number | null };

/** Who the discussion is for: every member, or one of the club's committees. */
async function readAudience(orgId: number, fd: FormData): Promise<{ audience: Audience; label: string } | { fe: Record<string, string> }> {
  const type = text(fd, "audience");
  if (type === "ALL") return { audience: { audienceType: "ALL", audienceRefId: null }, label: "All Members" };
  if (type !== "COMMITTEE") return { fe: { audience: "Select who can see this discussion" } };
  const c = await db.committee.findFirst({ where: { id: Number(fd.get("committeeId")) || 0, orgId }, select: { id: true, name: true } });
  if (!c) return { fe: { committeeId: "Select a committee" } };
  return { audience: { audienceType: "COMMITTEE", audienceRefId: c.id }, label: c.name };
}

const invalid = (fe: Record<string, string>): ActionResult => ({ error: Object.values(fe)[0], fieldErrors: fe });

/** Tells the members a discussion is for about it; `before`: only those who could not see it with that audience. */
function pushThread(slug: string, orgId: number, t: Audience & { id: number; title: string; memberId: number | null }, before?: { audienceType: string; audienceRefId: number | null }) {
  const recipients = async () => {
    const [now, had] = await Promise.all([noticeAudience(orgId, t.audienceType, t.audienceRefId), before ? noticeAudience(orgId, before.audienceType, before.audienceRefId) : []]);
    const skip = new Set<number | null>([...had, t.memberId]);
    return now.filter((id) => !skip.has(id));
  };
  queuePush(orgId, recipients, { title: "New discussion", body: t.title, url: `/o/${slug}/app/forums/${t.id}`, tag: `forum-${t.id}` });
}

async function createReply(slug: string, orgId: number, threadId: number, author: Author, fd: FormData, admin: boolean): Promise<ActionResult> {
  // members: only discussions they can see; admins: all of the club's
  const thread = await db.forumThread.findFirst({ where: { ...(author.memberId ? await forumWhere(orgId, author.memberId) : { orgId }), id: threadId } });
  if (!thread) return stale(slug, "This discussion is no longer available, so your reply was not posted.");
  if (thread.locked && !admin) return stale(slug, "This discussion is locked. New replies are turned off.");
  const body = text(fd, "body");
  if (!body) return { error: "Write a reply first.", fieldErrors: { body: "Write a reply" } };
  if (body.length > 3000) return { error: "Keep the reply under 3000 characters.", fieldErrors: { body: "Too long" } };
  const image = fd.get("image");
  let imageFileId: number | null = null;
  if (isFile(image)) {
    const saved = await saveImages([image], orgId, author.authorName);
    if ("error" in saved) return { error: saved.error, fieldErrors: { image: saved.error } };
    imageFileId = saved[0];
  }
  const now = new Date();
  await db.$transaction([
    db.forumReply.create({ data: { threadId, body, imageFileId, ...author, createdAt: now } }),
    db.forumThread.update({ where: { id: threadId }, data: { lastPostAt: now } }),
  ]);
  // let the member who started the discussion know (not when they reply to themselves, or can no longer see it)
  const starter = thread.memberId;
  if (starter && starter !== author.memberId) {
    queuePush(orgId, async () => (await noticeAudience(orgId, thread.audienceType, thread.audienceRefId)).filter((id) => id === starter), {
      title: `${author.authorName} replied to your discussion`,
      body: `${thread.title}: ${body.length > 90 ? `${body.slice(0, 89)}…` : body}`,
      url: `/o/${slug}/app/forums/${threadId}`,
      tag: `forum-${threadId}`,
    });
  }
  revalidate(slug);
  return { ok: true, message: "Reply posted." };
}

// Posts are deactivated, not deleted: replies, likes and photos stay with them and come back on reactivation.
async function removeThread(id: number) {
  await db.forumThread.update({ where: { id }, data: { deactivatedAt: new Date() } });
}

async function removeReply(id: number) {
  await db.forumReply.update({ where: { id }, data: { deactivatedAt: new Date() } });
}

/* ───────── admin portal ───────── */

export async function adminStartThread(slug: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { org, user } = await requireOrgAdmin(slug, "forums:create");
  const { title, body, fe } = readPost(fd);
  const to = await readAudience(org.id, fd);
  if ("fe" in to) return invalid({ ...to.fe, ...fe });
  if (Object.keys(fe).length) return invalid(fe);
  const images = await saveImages(fd.getAll("images"), org.id, user.name);
  if ("error" in images) return invalid({ images: images.error });
  const t = await db.forumThread.create({
    data: { orgId: org.id, title, body, ...to.audience, orgUserId: user.id, authorName: user.name, images: { create: images.map((fileId, i) => ({ fileId, sortOrder: i })) } },
  });
  await logActivity(org.id, "forum", `Discussion started: ${title} (${to.label})`, user.name);
  pushThread(slug, org.id, { ...to.audience, id: t.id, title, memberId: null });
  revalidate(slug);
  await flash("Discussion posted.");
  redirect(`/o/${slug}/admin/forums/${t.id}`);
}

/** Changes who a discussion is for, and its title and message unless a member wrote them. */
export async function adminEditThread(slug: string, id: number, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { org, user } = await requireOrgAdmin(slug, "forums:edit");
  const t = await db.forumThread.findFirst({ where: { id, orgId: org.id } });
  if (!t) return stale(slug, "This discussion is no longer available, so your changes were not saved.");
  const post = t.memberId ? { title: t.title, body: t.body, fe: {} } : readPost(fd);
  const to = await readAudience(org.id, fd);
  if ("fe" in to) return invalid({ ...to.fe, ...post.fe });
  if (Object.keys(post.fe).length) return invalid(post.fe);
  await db.forumThread.update({ where: { id: t.id }, data: { title: post.title, body: post.body, ...to.audience } });
  await logActivity(org.id, "forum", `Discussion updated: ${post.title} (${to.label})`, user.name);
  if (to.audience.audienceType !== t.audienceType || to.audience.audienceRefId !== t.audienceRefId) pushThread(slug, org.id, { ...to.audience, id: t.id, title: post.title, memberId: t.memberId }, t);
  revalidate(slug);
  await flash("Discussion updated.");
  redirect(`/o/${slug}/admin/forums/${t.id}`);
}

export async function adminReply(slug: string, threadId: number, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { org, user } = await requireOrgAdmin(slug, "forums:create");
  return createReply(slug, org.id, threadId, { memberId: null, orgUserId: user.id, authorName: user.name }, fd, true);
}

export async function moderateForum(slug: string, fd: FormData) {
  const op = String(fd.get("op"));
  const { org, user } = await requireOrgAdmin(slug, op.startsWith("delete") ? "forums:delete" : "forums:edit");
  const id = Number(fd.get("id"));
  if (op === "delete-reply") {
    const r = await db.forumReply.findFirst({ where: { id, thread: { orgId: org.id } }, include: { thread: { select: { title: true } } } });
    if (!r) return gone(slug, "reply");
    await removeReply(r.id);
    await logActivity(org.id, "forum", `Reply by ${r.authorName} deactivated in: ${r.thread.title}`, user.name);
    await flash("Reply deactivated. It can be reactivated from the discussion’s “Show deactivated” replies.");
    revalidate(slug);
    return;
  }
  const t = await db.forumThread.findFirst({ where: { id, orgId: org.id } });
  if (!t) return gone(slug, "discussion");
  if (op === "delete") {
    await removeThread(t.id);
    await logActivity(org.id, "forum", `Discussion deactivated: ${t.title}`, user.name);
    await flash("Discussion deactivated. You can reactivate it from “Show deactivated”.");
    revalidate(slug);
    redirect(`/o/${slug}/admin/forums`);
  }
  const data = op === "pin" ? { pinned: true } : op === "unpin" ? { pinned: false } : op === "lock" ? { locked: true } : op === "unlock" ? { locked: false } : null;
  if (!data) return;
  await db.forumThread.update({ where: { id: t.id }, data });
  await logActivity(org.id, "forum", `Discussion ${{ pin: "pinned", unpin: "unpinned", lock: "locked", unlock: "unlocked" }[op as "pin"]}: ${t.title}`, user.name);
  await flash({ pin: "Pinned to the top.", unpin: "Unpinned.", lock: "Locked. Members can no longer reply.", unlock: "Unlocked. Members can reply again." }[op as "pin"]);
  revalidate(slug);
}

/* ───────── member app: members reply and like; only admins start discussions ───────── */

export async function memberReply(slug: string, threadId: number, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { org, member } = await requireMember(slug);
  return createReply(slug, org.id, threadId, { memberId: member.id, orgUserId: null, authorName: member.name }, fd, false);
}

export async function toggleForumLike(slug: string, threadId: number) {
  const { org, member } = await requireMember(slug);
  const t = await db.forumThread.findFirst({ where: { ...(await forumWhere(org.id, member.id)), id: threadId }, select: { id: true } });
  if (!t) return gone(slug, "discussion");
  const mine = await db.forumLike.findUnique({ where: { threadId_memberId: { threadId, memberId: member.id } } });
  if (mine) await db.forumLike.delete({ where: { id: mine.id } });
  else await db.forumLike.create({ data: { threadId, memberId: member.id } }).catch(() => null);
  revalidate(slug);
}

/** Members may remove their own discussions and replies. */
export async function memberDeletePost(slug: string, fd: FormData) {
  const { org, member } = await requireMember(slug);
  const id = Number(fd.get("id"));
  const mayUse = await forumWhere(org.id, member.id);
  if (fd.get("kind") === "reply") {
    const r = await db.forumReply.findFirst({ where: { id, memberId: member.id, thread: mayUse } });
    if (!r) return gone(slug, "reply");
    await removeReply(r.id);
    await flash("Your reply was deactivated. A club admin can reactivate it.");
    revalidate(slug);
    return;
  }
  const t = await db.forumThread.findFirst({ where: { ...mayUse, id, memberId: member.id } });
  if (!t) return gone(slug, "discussion");
  await removeThread(t.id);
  await logActivity(org.id, "forum", `Discussion deactivated: ${t.title}`, member.name, "member");
  await flash("Your discussion was deactivated. A club admin can reactivate it.");
  revalidate(slug);
  redirect(`/o/${slug}/app/forums`);
}
