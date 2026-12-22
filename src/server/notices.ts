"use server";

import { gone } from "@/lib/gone";
import { flash } from "@/lib/flash";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireOrgAdmin } from "@/lib/auth/session";
import { errMsg, fieldErrors, formObject, zDate, zReq, type ActionResult } from "@/lib/action";
import { parseDateInput, todayUTC } from "@/lib/format";
import { logActivity } from "@/lib/org";
import { noticeAudience, queuePush, textPreview } from "@/lib/push";
import { cleanHtml } from "@/lib/sanitize";
import { isFile, saveUpload } from "@/lib/storage";

const schema = z
  .object({
    title: zReq("Title", 200),
    bodyHtml: zReq("Notice details", 100000),
    priority: z.enum(["HIGH", "MEDIUM", "LOW"]),
    noticeDate: zDate("Notice date"),
    publishDate: zDate("Publish date"),
    validFrom: zDate("Valid from"),
    validTo: zDate("Valid to"),
    audience: z.string().regex(/^(ALL|CATEGORY:\d+|COMMITTEE:\d+)$/, "Select who to publish to"),
    intent: z.enum(["draft", "publish"]),
  })
  .refine((v) => v.validTo >= v.validFrom, { message: "Valid-to must be on or after valid-from", path: ["validTo"] });

export async function saveNotice(slug: string, id: number | null, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { org, user } = await requireOrgAdmin(slug, id ? "notices:edit" : "notices:create");
  const p = schema.safeParse(formObject(fd));
  if (!p.success) return fieldErrors(p.error);
  const v = p.data;
  const body = cleanHtml(v.bodyHtml);
  if (!body.replace(/<[^>]+>/g, "").trim()) return { error: "Notice details are required.", fieldErrors: { bodyHtml: "Required" } };
  const [aType, aRef] = v.audience.split(":");
  if (aType === "CATEGORY" && !(await db.memberCategory.count({ where: { id: Number(aRef), orgId: org.id } }))) return { error: "Invalid audience." };
  if (aType === "COMMITTEE" && !(await db.committee.count({ where: { id: Number(aRef), orgId: org.id } }))) return { error: "Invalid audience." };
  const data = {
    title: v.title,
    bodyHtml: body,
    priority: v.priority,
    noticeDate: parseDateInput(v.noticeDate)!,
    publishDate: parseDateInput(v.publishDate)!,
    validFrom: parseDateInput(v.validFrom)!,
    validTo: parseDateInput(v.validTo)!,
    audienceType: aType as "ALL" | "CATEGORY" | "COMMITTEE",
    audienceRefId: aRef ? Number(aRef) : null,
    status: v.intent === "publish" ? ("PUBLISHED" as const) : ("DRAFT" as const),
  };
  let wasPublished = false;
  try {
    let noticeId = id;
    if (id) {
      wasPublished = (await db.notice.findFirst({ where: { id, orgId: org.id }, select: { status: true } }))?.status === "PUBLISHED";
      const r = await db.notice.updateMany({ where: { id, orgId: org.id }, data: { ...data, ...(v.intent === "publish" && !wasPublished ? { publishedAt: new Date() } : {}) } });
      if (!r.count) return { error: "Notice not found." };
    } else {
      noticeId = (await db.notice.create({ data: { ...data, publishedAt: v.intent === "publish" ? new Date() : null, orgId: org.id, createdBy: user.name } })).id;
    }
    for (const f of fd.getAll("attachments")) {
      if (!isFile(f)) continue;
      const fileId = await saveUpload(f, { orgId: org.id, module: "notices", kind: "notice", by: user.name });
      await db.noticeAttachment.create({ data: { noticeId: noticeId!, fileId } });
    }
    await logActivity(org.id, "notice", v.intent === "draft" ? `Notice draft saved: ${v.title}` : wasPublished ? `Notice updated: ${v.title}` : `New notice: ${v.title}`, user.name);
    if (v.intent === "publish" && !wasPublished) pushNotice(slug, org.id, { id: noticeId!, ...data });
  } catch (e) {
    return { error: errMsg(e) };
  }
  revalidatePath(`/o/${slug}/admin/notices`);
  await flash(v.intent === "publish" ? "Notice published." : "Draft saved.");
  redirect(`/o/${slug}/admin/notices`);
}

/** Push a just-published notice to its audience — only once it is live (publish date reached, still valid). */
function pushNotice(slug: string, orgId: number, n: { id: number; title: string; bodyHtml: string; priority: string; publishDate: Date; validFrom: Date; validTo: Date; audienceType: string; audienceRefId: number | null }) {
  const today = todayUTC();
  if (n.publishDate > today || n.validFrom > today || n.validTo < today) return;
  queuePush(orgId, () => noticeAudience(orgId, n.audienceType, n.audienceRefId), {
    title: `${n.priority === "HIGH" ? "Important notice" : "New notice"}: ${n.title}`,
    body: textPreview(n.bodyHtml),
    url: `/o/${slug}/app/notices/${n.id}`,
    tag: `notice-${n.id}`,
  });
}

export async function noticeAction(slug: string, fd: FormData) {
  const op = String(fd.get("op"));
  const { org, user } = await requireOrgAdmin(slug, op === "delete" ? "notices:delete" : op === "duplicate" ? "notices:create" : "notices:edit");
  const id = Number(fd.get("id"));
  const n = await db.notice.findFirst({ where: { id, orgId: org.id }, include: { attachments: true } });
  if (!n) return gone(slug, "notice");
  if (op === "delete") {
    await db.notice.update({ where: { id }, data: { deactivatedAt: new Date() } }); // attachments stay with it
    await logActivity(org.id, "notice", `Notice deactivated: ${n.title}`, user.name);
    await flash("Notice deactivated. You can reactivate it from “Show deactivated”.");
  } else if (op === "duplicate") {
    const { id: _id, createdAt: _c, updatedAt: _u, attachments: _a, ...rest } = n;
    void _id; void _c; void _u; void _a;
    await db.notice.create({ data: { ...rest, title: `${n.title} (copy)`, status: "DRAFT", publishedAt: null, createdBy: user.name } });
    await flash("Draft copy created.");
  } else if (op === "publish") {
    await db.notice.update({ where: { id }, data: { status: "PUBLISHED", ...(n.status !== "PUBLISHED" ? { publishedAt: new Date() } : {}) } });
    await logActivity(org.id, "notice", `New notice: ${n.title}`, user.name);
    if (n.status !== "PUBLISHED") pushNotice(slug, org.id, n);
    await flash("Notice published.");
  } else if (op === "archive") {
    await db.notice.update({ where: { id }, data: { status: "ARCHIVED" } });
    await logActivity(org.id, "notice", `Notice archived: ${n.title}`, user.name);
    await flash("Notice archived.");
  }
  revalidatePath(`/o/${slug}/admin/notices`);
}

export async function removeNoticeAttachment(slug: string, fd: FormData) {
  const { org, user } = await requireOrgAdmin(slug, "notices:edit");
  const a = await db.noticeAttachment.findFirst({ where: { id: Number(fd.get("id")), notice: { orgId: org.id } }, include: { notice: { select: { title: true } } } });
  if (!a) return gone(slug, "attachment");
  await db.noticeAttachment.update({ where: { id: a.id }, data: { deactivatedAt: new Date() } });
  await logActivity(org.id, "notice", `Attachment deactivated in notice: ${a.notice.title}`, user.name);
  revalidatePath(`/o/${slug}/admin/notices/${a.noticeId}/edit`);
  await flash("Attachment deactivated. You can reactivate it from the notice’s edit page.");
}
