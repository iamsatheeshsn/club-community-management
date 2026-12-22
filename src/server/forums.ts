"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireMember, requireOrgAdmin } from "@/lib/auth/session";
import type { ActionResult } from "@/lib/action";
import { gone, stale } from "@/lib/gone";
import { flash } from "@/lib/flash";
import { logActivity } from "@/lib/org";
import { queuePush } from "@/lib/push";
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

async function createThread(slug: string, orgId: number, author: Author, fd: FormData, after: string): Promise<ActionResult> {
  const title = text(fd, "title");
  const body = text(fd, "body");
  const fe: Record<string, string> = {};
  if (!title) fe.title = "Give your discussion a title";
  else if (title.length > 160) fe.title = "Keep the title under 160 characters";
  if (!body) fe.body = "Write something to start the discussion";
  else if (body.length > 5000) fe.body = "Keep the message under 5000 characters";
  if (Object.keys(fe).length) return { error: Object.values(fe)[0], fieldErrors: fe };
  const images = await saveImages(fd.getAll("images"), orgId, author.authorName);
  if ("error" in images) return { error: images.error, fieldErrors: { images: images.error } };
  const t = await db.forumThread.create({ data: { orgId, title, body, ...author, images: { create: images.map((fileId, i) => ({ fileId, sortOrder: i })) } } });
  await logActivity(orgId, "forum", `Discussion started: ${title}`, author.authorName, author.memberId ? "member" : "admin");
  revalidate(slug);
  await flash("Discussion posted.");
  redirect(`${after}/${t.id}`);
}

async function createReply(slug: string, orgId: number, threadId: number, author: Author, fd: FormData, admin: boolean): Promise<ActionResult> {
  const thread = await db.forumThread.findFirst({ where: { id: threadId, orgId } });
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
  // let the person who started the discussion know (not when they reply to themselves)
  if (thread.memberId && thread.memberId !== author.memberId) {
    queuePush(orgId, [thread.memberId], {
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
  return createThread(slug, org.id, { memberId: null, orgUserId: user.id, authorName: user.name }, fd, `/o/${slug}/admin/forums`);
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

/* ───────── member app ───────── */

export async function memberStartThread(slug: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { org, member } = await requireMember(slug);
  return createThread(slug, org.id, { memberId: member.id, orgUserId: null, authorName: member.name }, fd, `/o/${slug}/app/forums`);
}

export async function memberReply(slug: string, threadId: number, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { org, member } = await requireMember(slug);
  return createReply(slug, org.id, threadId, { memberId: member.id, orgUserId: null, authorName: member.name }, fd, false);
}

export async function toggleForumLike(slug: string, threadId: number) {
  const { org, member } = await requireMember(slug);
  const t = await db.forumThread.findFirst({ where: { id: threadId, orgId: org.id }, select: { id: true } });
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
  if (fd.get("kind") === "reply") {
    const r = await db.forumReply.findFirst({ where: { id, memberId: member.id, thread: { orgId: org.id } } });
    if (!r) return gone(slug, "reply");
    await removeReply(r.id);
    await flash("Your reply was deactivated. A club admin can reactivate it.");
    revalidate(slug);
    return;
  }
  const t = await db.forumThread.findFirst({ where: { id, memberId: member.id, orgId: org.id } });
  if (!t) return gone(slug, "discussion");
  await removeThread(t.id);
  await logActivity(org.id, "forum", `Discussion deactivated: ${t.title}`, member.name, "member");
  await flash("Your discussion was deactivated. A club admin can reactivate it.");
  revalidate(slug);
  redirect(`/o/${slug}/app/forums`);
}
