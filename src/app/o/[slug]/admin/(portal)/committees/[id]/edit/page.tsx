import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { dateInput } from "@/lib/format";
import { saveCommittee } from "@/server/committees";
import { CommitteeForm } from "../../committee-form";
import { memberOptions } from "../../committee-data";
import { ensureDesignations } from "@/lib/designations";

export const metadata = { title: "Edit Committee" };

export default async function Page({ params }: PageProps<"/o/[slug]/admin/committees/[id]/edit">) {
  const { slug, id } = await params;
  const { org, can } = await requireOrgAdmin(slug, "committees:edit", "page");
  const designations = (await ensureDesignations(org.id)).map((d) => d.name);
  const c = await db.committee.findFirst({ where: { id: Number(id) || 0, orgId: org.id }, include: { members: { orderBy: { id: "asc" } } } });
  if (!c) notFound();
  return (
    <>
      <PageHeader title={`Edit ${c.name}`} back={{ href: `/o/${slug}/admin/committees`, label: "Committees" }} />
      <CommitteeForm
        action={saveCommittee.bind(null, slug, c.id)}
        values={{
          name: c.name,
          description: c.description ?? "",
          fromDate: dateInput(c.fromDate),
          toDate: dateInput(c.toDate),
          isActive: c.isActive,
          rows: c.members.map((m) => ({ memberId: m.memberId, designation: m.designation })),
        }}
        members={await memberOptions(org.id)}
        designations={designations}
        slug={slug}
        canAddDesignation={can("masterdata:create")}
        cancelHref={`/o/${slug}/admin/committees`}
      />
    </>
  );
}
