import { PageHeader } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { dateInput, todayUTC } from "@/lib/format";
import { nextMembershipCode } from "@/lib/org";
import { saveMember } from "@/server/members";
import { MemberForm } from "../member-form";

export const metadata = { title: "Add Member" };

export default async function NewMemberPage({ params }: PageProps<"/o/[slug]/admin/members/new">) {
  const { slug } = await params;
  const { org, can } = await requireOrgAdmin(slug, "members:create", "page");
  const categories = await db.memberCategory.findMany({ where: { orgId: org.id }, orderBy: { name: "asc" } });
  const last = await db.member.findFirst({ where: { orgId: org.id }, orderBy: { id: "desc" }, select: { membershipCode: true } });
  const prefix = last?.membershipCode.match(/^[A-Za-z-]*/)?.[0] || org.slug.slice(0, 3).toUpperCase();
  const t = todayUTC();
  return (
    <>
      <PageHeader title="Add Member" subtitle="Create a new member record with complete details." back={{ href: `/o/${slug}/admin/members`, label: "Member Accounts" }} />
      <MemberForm
        action={saveMember.bind(null, slug, null)}
        categories={categories}
        slug={slug}
        canAddCategory={can("masterdata:create")}
        isNew
        cancelHref={`/o/${slug}/admin/members`}
        values={{
          membershipCode: await nextMembershipCode(org.id, prefix),
          status: "ACTIVE",
          validTill: dateInput(new Date(Date.UTC(t.getUTCFullYear() + 1, t.getUTCMonth(), t.getUTCDate()))),
          categoryId: categories[0] ? String(categories[0].id) : "",
        }}
      />
    </>
  );
}
