import { getOrgSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { membersPdf } from "@/lib/members-pdf";
import { currentFeePlan } from "@/lib/org";
import type { Prisma } from "@/generated/prisma/client";

export const runtime = "nodejs";
export const maxDuration = 60;

const STATUS_LABEL: Record<string, string> = { ACTIVE: "Active", PENDING: "Pending", EXPIRED: "Expired", INACTIVE: "Inactive" };
const FEE_LABEL: Record<string, string> = { PAID: "Fee paid", PENDING: "Fee pending", NONE: "No fee record" };

/** Members › Export: the member list as a PDF with photos, honouring the same filters as the Members page.
 *  ?org=<slug> must match the signed-in admin's organization. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const s = await getOrgSession();
  const org = s ? await db.organization.findUnique({ where: { id: s.orgId } }) : null;
  if (!s || !org || org.slug !== url.searchParams.get("org")) return new Response("Unauthorized", { status: 401 });

  const q = (k: string) => url.searchParams.get(k)?.trim() || "";
  const search = q("q");
  const status = STATUS_LABEL[q("status")] ? q("status") : "";
  const category = Number(q("category")) || undefined;
  const fee = FEE_LABEL[q("fee")] ? q("fee") : "";
  const plan = fee ? await currentFeePlan(org.id) : null;

  const where: Prisma.MemberWhereInput = {
    orgId: org.id,
    status: status ? (status as "ACTIVE") : undefined,
    categoryId: category,
    ...(search ? { OR: [{ name: { contains: search } }, { membershipCode: { contains: search } }, { mobile: { contains: search.replace(/\s+/g, "") } }] } : {}),
    ...(plan && fee ? { fees: fee === "NONE" ? { none: { feePlanId: plan.id } } : { some: { feePlanId: plan.id, status: fee as "PAID" } } } : {}),
  };
  const [members, cat] = await Promise.all([
    db.member.findMany({ where, include: { category: { select: { name: true } } }, orderBy: { membershipCode: "asc" } }),
    category ? db.memberCategory.findFirst({ where: { id: category, orgId: org.id }, select: { name: true } }) : null,
  ]);

  const filters = [
    status && `Status: ${STATUS_LABEL[status]}`,
    cat && `Category: ${cat.name}`,
    fee && plan && `${FEE_LABEL[fee]} (${plan.name})`,
    search && `Search: "${search}"`,
  ].filter((f): f is string => !!f);

  const pdf = await membersPdf({ org, members, filters });
  const day = new Date().toISOString().slice(0, 10);
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${org.slug}-members-${day}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
