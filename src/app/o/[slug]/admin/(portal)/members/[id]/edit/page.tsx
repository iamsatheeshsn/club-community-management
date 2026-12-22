import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { dateInput } from "@/lib/format";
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
        canAddCategory={can("masterdata:create")} isNew={false} cancelHref={`/o/${slug}/admin/members/${m.id}`} values={values} />
    </>
  );
}
