import { PageHeader } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { addMonths, dateInput, todayUTC } from "@/lib/format";
import { saveCommittee } from "@/server/committees";
import { CommitteeForm } from "../committee-form";
import { memberOptions } from "../committee-data";

export const metadata = { title: "Add Committee" };

export default async function Page({ params }: PageProps<"/o/[slug]/admin/committees/new">) {
  const { slug } = await params;
  const { org } = await requireOrgAdmin(slug, "committees:write");
  const today = todayUTC();
  return (
    <>
      <PageHeader title="Add Committee" subtitle="Create a committee and assign members with designations." back={{ href: `/o/${slug}/admin/committees`, label: "Committees" }} />
      <CommitteeForm
        action={saveCommittee.bind(null, slug, null)}
        values={{ fromDate: dateInput(today), toDate: dateInput(addMonths(today, 12)) }}
        members={await memberOptions(org.id)}
        cancelHref={`/o/${slug}/admin/committees`}
      />
    </>
  );
}
