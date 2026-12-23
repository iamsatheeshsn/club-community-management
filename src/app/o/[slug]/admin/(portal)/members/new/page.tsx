import { PageHeader } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { modeChoices } from "@/lib/pay-modes";
import { feePlanForToday, feeState } from "@/lib/fees";
import { dateInput, num, todayUTC } from "@/lib/format";
import { temporaryPassword } from "@/lib/member-password";
import { nextMembershipCode, splitMembershipCode } from "@/lib/org";
import { saveMember } from "@/server/members";
import { MemberForm } from "../member-form";

export const metadata = { title: "Add Member" };

export default async function NewMemberPage({ params }: PageProps<"/o/[slug]/admin/members/new">) {
  const { slug } = await params;
  const { org, can } = await requireOrgAdmin(slug, "members:create", "page");
  const categories = await db.memberCategory.findMany({ where: { orgId: org.id }, orderBy: { name: "asc" } });
  const last = await db.member.findFirst({ where: { orgId: org.id }, orderBy: { id: "desc" }, select: { membershipCode: true } });
  const [lastPrefix, lastDigits] = last ? splitMembershipCode(last.membershipCode) : ["", ""];
  const prefix = lastPrefix || org.slug.slice(0, 3).toUpperCase();
  const width = Math.max(3, lastDigits.length);
  const t = todayUTC();
  const plan = await feePlanForToday(org.id);
  return (
    <>
      <PageHeader title="Add Member" subtitle="A few details are enough to start. The member can complete the rest in the app." back={{ href: `/o/${slug}/admin/members`, label: "Member Accounts" }} />
      <MemberForm
        action={saveMember.bind(null, slug, null)}
        categories={categories}
        slug={slug}
        canAddCategory={can("masterdata:create")}
        isNew
        today={dateInput(t)}
        feeSettingsHref={can("fees:create") ? `/o/${slug}/admin/settings?tab=fee` : null}
        fee={plan && { planId: plan.id, name: plan.name, amount: num(plan.amount), status: "UNPAID", paidOn: "", mode: "", modes: await modeChoices(org.id), reference: "", was: feeState(null), canRecord: can("fees:edit") }}
        cancelHref={`/o/${slug}/admin/members`}
        values={{
          membershipCode: await nextMembershipCode(org.id, prefix, width),
          password: temporaryPassword(),
          status: "ACTIVE",
          validTill: dateInput(new Date(Date.UTC(t.getUTCFullYear() + 1, t.getUTCMonth(), t.getUTCDate()))),
          categoryId: categories[0] ? String(categories[0].id) : "",
        }}
      />
    </>
  );
}
