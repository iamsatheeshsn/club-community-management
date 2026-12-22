"use server";

import { gone } from "@/lib/gone";
import { flash } from "@/lib/flash";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireOrgAdmin } from "@/lib/auth/session";
import { errMsg, fieldErrors, formObject, zDate, zOpt, zReq, type ActionResult } from "@/lib/action";
import { parseDateInput } from "@/lib/format";
import { logActivity } from "@/lib/org";

const schema = z.object({ name: zReq("Committee name", 120), description: zOpt(2000), fromDate: zDate("From date"), toDate: zDate("To date") });

export async function saveCommittee(slug: string, id: number | null, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { org, user } = await requireOrgAdmin(slug, id ? "committees:edit" : "committees:create");
  const p = schema.safeParse(formObject(fd));
  if (!p.success) return fieldErrors(p.error);
  const from = parseDateInput(p.data.fromDate)!;
  const to = parseDateInput(p.data.toDate)!;
  if (to < from) return { error: "Tenure end must be after the start.", fieldErrors: { toDate: "Before start" } };

  // member rows: memberId[] + designation[]
  const ids = fd.getAll("memberId").map(Number);
  const desigs = fd.getAll("designation").map((d) => String(d).trim().slice(0, 60));
  const rows = new Map<number, string>();
  ids.forEach((mid, i) => {
    if (mid > 0 && !rows.has(mid)) rows.set(mid, desigs[i] || "Member");
  });
  if (rows.size === 0) return { error: "Add at least one committee member." };
  const valid = await db.member.count({ where: { orgId: org.id, id: { in: [...rows.keys()] } } });
  if (valid !== rows.size) return { error: "One or more selected members are invalid." };

  const data = { name: p.data.name, description: p.data.description ?? null, fromDate: from, toDate: to, isActive: fd.get("isActive") === "on" };
  try {
    let cid = id;
    if (id) {
      const c = await db.committee.findFirst({ where: { id, orgId: org.id } });
      if (!c) return { error: "Committee not found." };
      await db.committee.update({ where: { id }, data });
      await db.committeeMember.deleteMany({ where: { committeeId: id } });
    } else {
      cid = (await db.committee.create({ data: { ...data, orgId: org.id } })).id;
    }
    await db.committeeMember.createMany({ data: [...rows].map(([memberId, designation]) => ({ committeeId: cid!, memberId, designation })) });
    await logActivity(org.id, "committee", `Committee ${id ? "updated" : "created"}: ${data.name}`, user.name);
  } catch (e) {
    return { error: errMsg(e) };
  }
  revalidatePath(`/o/${slug}/admin/committees`);
  await flash(id ? "Committee updated." : "Committee created.");
  redirect(`/o/${slug}/admin/committees`);
}

export async function deleteCommittee(slug: string, fd: FormData) {
  const { org, user } = await requireOrgAdmin(slug, "committees:delete");
  const c = await db.committee.findFirst({ where: { id: Number(fd.get("id")), orgId: org.id } });
  if (!c) return gone(slug, "committee");
  await db.committee.update({ where: { id: c.id }, data: { deactivatedAt: new Date() } });
  await logActivity(org.id, "committee", `Committee deactivated: ${c.name}`, user.name);
  revalidatePath(`/o/${slug}/admin/committees`);
  await flash(`Committee “${c.name}” deactivated. You can reactivate it from “Show deactivated”.`);
}
