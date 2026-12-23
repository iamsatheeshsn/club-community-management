import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { modeChoices } from "@/lib/pay-modes";
import { INCLUDE_DEACTIVATED } from "@/lib/deactivate";
import { feeState } from "@/lib/fees";
import { dateInput, num, todayUTC } from "@/lib/format";
import { currentFeePlan } from "@/lib/org";
import { fileUrl } from "@/lib/storage";
import { saveMember } from "@/server/members";
import { MemberForm, type MemberValues } from "../../member-form";

export const metadata = { title: "Edit Member" };

export default async function EditMemberPage({ params }: PageProps<"/o/[slug]/admin/members/[id]/edit">) {
  const { slug, id } = await params;
  const { org, can } = await requireOrgAdmin(slug, "members:edit", "page");
  const m = await db.member.findFirst({ where: { id: Number(id) || 0, orgId: org.id } });
  if (!m) notFound();
  const categories = await db.memberCategory.findMany({ where: { orgId: org.id }, orderBy: { name: "asc" } });
  const plan = await currentFeePlan(org.id);
  const due = plan ? await db.memberFee.findFirst({ where: { orgId: org.id, memberId: m.id, feePlanId: plan.id, ...INCLUDE_DEACTIVATED } }) : null;
  const values: MemberValues = {
    version: m.updatedAt.toISOString(),
    photo: fileUrl(m.photoFileId),
    dob: dateInput(m.dob),
    validTill: dateInput(m.validTill),
    children: m.children?.toString() ?? "",
    categoryId: m.categoryId?.toString() ?? "",
  };
  for (const k of ["membershipCode", "name", "nickname", "gender", "bloodGroup", "maritalStatus", "spouseName", "mobile", "whatsapp", "email", "address", "locality", "emergencyContactName", "emergencyContactNumber", "occupation", "company", "qualification", "skills", "medicalCondition", "allergy", "medication", "status", "notes"] as const) {
    values[k] = (m[k] as string | null) ?? "";
  }
  return (
    <>
      <PageHeader title="Edit Member" subtitle={`${m.name} · ${m.membershipCode}`} back={{ href: `/o/${slug}/admin/members/${m.id}`, label: m.name }} />
      <MemberForm action={saveMember.bind(null, slug, m.id)} categories={categories}
        slug={slug}
        canAddCategory={can("masterdata:create")} isNew={false}
        today={dateInput(todayUTC())}
        feeSettingsHref={can("fees:create") ? `/o/${slug}/admin/settings?tab=fee` : null}
        fee={
          plan && {
            planId: plan.id,
            name: plan.name,
            amount: num(due?.amount ?? plan.amount),
            status: due?.status ?? "",
            paidOn: dateInput(due?.paidOn),
            mode: due?.mode ?? "",
            modes: await modeChoices(org.id, due?.mode),
            reference: due?.reference ?? "",
            was: feeState(due),
            canRecord: can("fees:edit"),
            deactivated: !!due?.deactivatedAt,
          }
        }
        cancelHref={`/o/${slug}/admin/members/${m.id}`} values={values} />
    </>
  );
}
