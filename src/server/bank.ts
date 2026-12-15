"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { latestBankReconciliation } from "@/lib/bank";
import { requireOrgAdmin } from "@/lib/auth/session";
import { errMsg, fieldErrors, formObject, zDate, zOpt, type ActionResult } from "@/lib/action";
import { flash } from "@/lib/flash";
import { fmtDate, inr } from "@/lib/format";
import { logActivity } from "@/lib/org";
import { deleteUpload, isFile, saveUpload, UploadError } from "@/lib/storage";

const schema = z.object({
  statementDate: zDate("Statement date"),
  bankBalance: z.coerce
    .number({ error: "Enter the bank balance shown on the statement" })
    .min(-99999999, "Bank balance is too large")
    .max(99999999, "Bank balance is too large"),
  bankName: zOpt(120),
  notes: zOpt(500),
});

function refresh(slug: string) {
  revalidatePath(`/o/${slug}/admin/reports`);
  revalidatePath(`/o/${slug}/admin/finance`, "layout");
}

/** Uploads a bank reconciliation statement. The latest upload becomes "Total in Bank" on the Finance page. */
export async function uploadBankReconciliation(slug: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { org, user } = await requireOrgAdmin(slug, "finance:write");
  const p = schema.safeParse(formObject(fd));
  const file = fd.get("statement");
  if (!p.success || !isFile(file)) {
    const res = p.success ? { error: "Please correct the highlighted fields.", fieldErrors: {} as Record<string, string> } : fieldErrors(p.error)!;
    if (!isFile(file)) res.fieldErrors = { ...res.fieldErrors, statement: "Attach the bank reconciliation statement" };
    return res;
  }
  const statementDate = new Date(`${p.data.statementDate}T00:00:00.000Z`);
  if (statementDate.getTime() > Date.now() + 86400000) return { error: "Please correct the highlighted fields.", fieldErrors: { statementDate: "Statement date cannot be in the future" } };

  let fileId: number;
  try {
    fileId = await saveUpload(file, { orgId: org.id, module: "bank-reconciliation", kind: "statement", by: user.name });
  } catch (e) {
    if (e instanceof UploadError) return { error: e.message, fieldErrors: { statement: e.message } };
    return { error: errMsg(e) };
  }
  await db.bankReconciliation.create({
    data: { orgId: org.id, statementDate, bankBalance: p.data.bankBalance, bankName: p.data.bankName, notes: p.data.notes, fileId, uploadedBy: user.name },
  });
  await logActivity(org.id, "payment", `Bank reconciliation for ${fmtDate(statementDate)} uploaded · Total in Bank ${inr(p.data.bankBalance, { decimals: true })}`);
  refresh(slug);
  return { ok: true, message: `Statement uploaded. Total in Bank is now ${inr(p.data.bankBalance, { decimals: true })}.` };
}

export async function deleteBankReconciliation(slug: string, fd: FormData) {
  const { org } = await requireOrgAdmin(slug, "finance:write");
  const r = await db.bankReconciliation.findFirst({ where: { id: Number(fd.get("id")), orgId: org.id } });
  if (!r) return;
  await db.bankReconciliation.delete({ where: { id: r.id } });
  await deleteUpload(r.fileId);
  const latest = await latestBankReconciliation(org.id);
  await flash(latest ? `Statement deleted. Total in Bank is now ${inr(latest.bankBalance, { decimals: true })} (statement of ${fmtDate(latest.statementDate)}).` : "Statement deleted. No bank reconciliation statement is on file now.");
  refresh(slug);
}
