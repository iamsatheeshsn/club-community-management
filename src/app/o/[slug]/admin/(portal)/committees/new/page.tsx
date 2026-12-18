import { PageHeader } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { addMonths, dateInput, todayUTC } from "@/lib/format";
import { saveCommittee } from "@/server/committees";
import { CommitteeForm } from "../committee-form";
import { memberOptions } from "../committee-data";
import { ensureDesignations } from "@/lib/designations";

export const metadata = { title: "Add Committee" };

export default async function Page({ params }: PageProps<"/o/[slug]/admin/committees/new">) {
  const { slug } = await params;
  const { org, can } = await requireOrgAdmin(slug, "committees:create", "page");
  const designations = (await ensureDesignations(org.id)).map((d) => d.name);
  const today = todayUTC();
  return (
    <>
      <PageHeader title="Add Committee" subtitle="Create a committee and assign members with designations." back={{ href: `/o/${slug}/admin/committees`, label: "Committees" }} />
      <CommitteeForm
        action={saveCommittee.bind(null, slug, null)}
        values={{ fromDate: dateInput(today), toDate: dateInput(addMonths(today, 12)) }}
        members={await memberOptions(org.id)}
        designations={designations}
        slug={slug}
        canAddDesignation={can("masterdata:create")}
        cancelHref={`/o/${slug}/admin/committees`}
      />
    </>
  );
}
