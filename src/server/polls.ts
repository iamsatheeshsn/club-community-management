"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireMember, requireOrgAdmin } from "@/lib/auth/session";
import { errMsg, fieldErrors, formObject, zDate, zReq, type ActionResult } from "@/lib/action";
import { gone, stale } from "@/lib/gone";
import { flash } from "@/lib/flash";
import { parseDateInput, todayUTC } from "@/lib/format";
import { pollWhere } from "@/lib/member-data";
import { logActivity } from "@/lib/org";
import { pollPhase } from "@/lib/polls";
import { noticeAudience, queuePush } from "@/lib/push";

const schema = z
  .object({
    question: zReq("Question", 250),
    description: z.string().max(2000).optional(),
    results: z.enum(["ALWAYS", "AFTER_VOTE", "AFTER_CLOSE"]),
    startDate: zDate("Opens on"),
    endDate: zDate("Closes on"),
    audience: z.string().regex(/^(ALL|CATEGORY:\d+|COMMITTEE:\d+)$/, "Select who can vote"),
    intent: z.enum(["draft", "publish"]),
  })
  .refine((v) => v.endDate >= v.startDate, { message: "Closing date must be on or after the opening date", path: ["endDate"] });

const revalidate = (slug: string) => {
  revalidatePath(`/o/${slug}/admin/polls`, "layout");
  revalidatePath(`/o/${slug}/app`, "layout");
};

export async function savePoll(slug: string, id: number | null, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { org, user } = await requireOrgAdmin(slug, id ? "polls:edit" : "polls:create");
  const p = schema.safeParse(formObject(fd));
  if (!p.success) return fieldErrors(p.error);
  const v = p.data;
  const existing = id ? await db.poll.findFirst({ where: { id, orgId: org.id }, include: { options: { orderBy: { sortOrder: "asc" } }, _count: { select: { votes: true } } } }) : null;
  if (id && !existing) return { error: "Poll not found." };
  const locked = (existing?._count.votes ?? 0) > 0; // once people have voted, the choices stay as they are

  const options = fd.getAll("option").map((o) => String(o).trim()).filter(Boolean);
  const multiple = fd.get("multiple") === "on";
  let maxChoices: number | null = null;
  if (!locked) {
    if (options.length < 2) return { error: "Add at least two options.", fieldErrors: { option: "At least two options" } };
    if (options.length > 10) return { error: "A poll can have at most 10 options." };
    if (options.some((o) => o.length > 200)) return { error: "Keep each option under 200 characters." };
    if (new Set(options.map((o) => o.toLowerCase())).size !== options.length) return { error: "Two options are the same. Make each option different." };
    if (multiple) {
      const raw = String(fd.get("maxChoices") ?? "").trim();
      if (raw) {
        const n = Number(raw);
        if (!Number.isInteger(n) || n < 2 || n > options.length) return { error: `Maximum choices must be between 2 and ${options.length}.`, fieldErrors: { maxChoices: "Invalid" } };
        maxChoices = n === options.length ? null : n;
      }
    }
  }
  const [aType, aRef] = v.audience.split(":");
  if (aType === "CATEGORY" && !(await db.memberCategory.count({ where: { id: Number(aRef), orgId: org.id } }))) return { error: "Invalid audience." };
  if (aType === "COMMITTEE" && !(await db.committee.count({ where: { id: Number(aRef), orgId: org.id } }))) return { error: "Invalid audience." };

  const data = {
    question: v.question,
    description: v.description?.trim() || null,
    anonymous: fd.get("anonymous") === "on",
    results: v.results,
    startDate: parseDateInput(v.startDate)!,
    endDate: parseDateInput(v.endDate)!,
    audienceType: aType as "ALL" | "CATEGORY" | "COMMITTEE",
    audienceRefId: aRef ? Number(aRef) : null,
    status: v.intent === "publish" ? ("PUBLISHED" as const) : existing?.status === "PUBLISHED" ? ("PUBLISHED" as const) : ("DRAFT" as const),
    ...(locked ? {} : { multiple, maxChoices }),
    ...(v.intent === "publish" && existing?.status !== "PUBLISHED" ? { publishedAt: new Date() } : {}),
  };
  // a poll whose dates were moved forward is open again
  if (existing?.closedAt && data.endDate >= todayUTC() && existing.endDate.getTime() !== data.endDate.getTime()) Object.assign(data, { closedAt: null });
  let pollId = id;
  try {
    if (existing) {
      await db.poll.update({ where: { id: existing.id }, data });
      if (!locked) {
        await db.pollOption.deleteMany({ where: { pollId: existing.id } });
        await db.pollOption.createMany({ data: options.map((text, i) => ({ pollId: existing.id, text, sortOrder: i })) });
      }
    } else {
      pollId = (await db.poll.create({ data: { ...data, orgId: org.id, createdBy: user.name, options: { create: options.map((text, i) => ({ text, sortOrder: i })) } } })).id;
    }
  } catch (e) {
    return { error: errMsg(e) };
  }
  if (data.status === "PUBLISHED" && existing?.status !== "PUBLISHED") {
    await logActivity(org.id, "poll", `New poll: ${v.question}`, user.name);
    pushPoll(slug, org.id, { id: pollId!, ...data, closedAt: null });
  } else await logActivity(org.id, "poll", `${data.status === "PUBLISHED" ? "Poll updated" : "Poll draft saved"}: ${v.question}`, user.name);
  revalidate(slug);
  await flash(v.intent === "publish" ? (existing?.status === "PUBLISHED" ? "Poll updated." : "Poll published.") : existing?.status === "PUBLISHED" ? "Poll updated." : "Draft saved.");
  redirect(`/o/${slug}/admin/polls/${pollId}`);
}

/** Tell the poll's audience it is open for voting (only when it opens today or earlier). */
function pushPoll(slug: string, orgId: number, p: { id: number; question: string; status: string; startDate: Date; endDate: Date; closedAt: Date | null; audienceType: string; audienceRefId: number | null }) {
  if (pollPhase(p, todayUTC()) !== "LIVE") return;
  queuePush(orgId, () => noticeAudience(orgId, p.audienceType, p.audienceRefId), {
    title: "New poll: cast your vote",
    body: p.question,
    url: `/o/${slug}/app/polls/${p.id}`,
    tag: `poll-${p.id}`,
  });
}

export async function pollAction(slug: string, fd: FormData) {
  const op = String(fd.get("op"));
  const { org, user } = await requireOrgAdmin(slug, op === "delete" ? "polls:delete" : op === "duplicate" ? "polls:create" : "polls:edit");
  const id = Number(fd.get("id"));
  const poll = await db.poll.findFirst({ where: { id, orgId: org.id }, include: { options: { orderBy: { sortOrder: "asc" } } } });
  if (!poll) return gone(slug, "poll");
  const today = todayUTC();
  if (op === "delete") {
    await db.poll.update({ where: { id }, data: { deactivatedAt: new Date() } }); // options and votes stay
    await logActivity(org.id, "poll", `Poll deactivated: ${poll.question}`, user.name);
    await flash("Poll deactivated. You can reactivate it from “Show deactivated”.");
    revalidate(slug);
    redirect(`/o/${slug}/admin/polls`);
  } else if (op === "duplicate") {
    const copy = await db.poll.create({
      data: {
        orgId: org.id,
        question: `${poll.question} (copy)`.slice(0, 250),
        description: poll.description,
        multiple: poll.multiple,
        maxChoices: poll.maxChoices,
        anonymous: poll.anonymous,
        results: poll.results,
        startDate: today,
        endDate: new Date(today.getTime() + 7 * 86400000),
        audienceType: poll.audienceType,
        audienceRefId: poll.audienceRefId,
        createdBy: user.name,
        options: { create: poll.options.map((o, i) => ({ text: o.text, sortOrder: i })) },
      },
    });
    await flash("Draft copy created.");
    revalidate(slug);
    redirect(`/o/${slug}/admin/polls/${copy.id}/edit`);
  } else if (op === "publish") {
    await db.poll.update({ where: { id }, data: { status: "PUBLISHED", ...(poll.status !== "PUBLISHED" ? { publishedAt: new Date() } : {}) } });
    await logActivity(org.id, "poll", `New poll: ${poll.question}`, user.name);
    pushPoll(slug, org.id, { ...poll, status: "PUBLISHED" });
    await flash("Poll published.");
  } else if (op === "close") {
    await db.poll.update({ where: { id }, data: { closedAt: new Date() } });
    await logActivity(org.id, "poll", `Poll closed: ${poll.question}`, user.name);
    await flash("Poll closed. Members can now see the final results.");
  } else if (op === "reopen") {
    if (poll.endDate < today) {
      await flash("The closing date has passed. Edit the poll and choose a later closing date to reopen it.", "error");
    } else {
      await db.poll.update({ where: { id }, data: { closedAt: null } });
      await logActivity(org.id, "poll", `Poll reopened: ${poll.question}`, user.name);
      await flash("Poll reopened for voting.");
    }
  }
  revalidate(slug);
}

/* ───────── member app ───────── */

export async function votePoll(slug: string, pollId: number, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { org, member } = await requireMember(slug);
  const poll = await db.poll.findFirst({ where: { id: pollId, ...(await pollWhere(org.id, member)) }, include: { options: true } });
  if (!poll) return stale(slug, "This poll is no longer available, so your vote was not saved.");
  if (pollPhase(poll, todayUTC()) !== "LIVE") return stale(slug, "Voting has closed for this poll, so your vote was not saved.");
  const valid = new Set(poll.options.map((o) => o.id));
  const picked = [...new Set(fd.getAll("option").map(Number))].filter((n) => valid.has(n));
  if (!picked.length) return { error: poll.multiple ? "Choose at least one option." : "Choose an option." };
  if (!poll.multiple && picked.length > 1) return { error: "Choose only one option." };
  if (poll.multiple && poll.maxChoices && picked.length > poll.maxChoices) return { error: `Choose up to ${poll.maxChoices} options.` };
  const had = await db.pollVote.count({ where: { pollId, memberId: member.id } });
  await db.$transaction([
    db.pollVote.deleteMany({ where: { pollId, memberId: member.id } }),
    db.pollVote.createMany({ data: picked.map((optionId) => ({ pollId, optionId, memberId: member.id })) }),
  ]);
  revalidate(slug);
  return { ok: true, message: had ? "Your vote has been updated." : "Thanks! Your vote has been recorded." };
}
