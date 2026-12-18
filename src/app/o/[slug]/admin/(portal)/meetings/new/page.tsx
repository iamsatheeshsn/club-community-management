import { PageHeader } from "@/components/ui";
import { sp } from "@/components/list-tools";
import { requireOrgAdmin } from "@/lib/auth/session";
import { addDays, dateInput, todayUTC } from "@/lib/format";
import { saveMeeting } from "@/server/meetings";
import { MeetingForm } from "../meeting-form";
import { committeeOptions } from "../meeting-data";

export const metadata = { title: "Create Meeting" };

export default async function Page({ params, searchParams }: PageProps<"/o/[slug]/admin/meetings/new">) {
  const { slug } = await params;
  const q = await searchParams;
  const { org } = await requireOrgAdmin(slug, "meetings:create", "page");
  return (
    <>
      <PageHeader title="Create Meeting" subtitle="Invitees are generated from the committee (or all active members for General Body)." back={{ href: `/o/${slug}/admin/meetings`, label: "Meetings" }} />
      <MeetingForm
        action={saveMeeting.bind(null, slug, null)}
        values={{ committeeId: sp(q, "committee") ?? "", date: dateInput(addDays(todayUTC(), 7)), startTime: "18:00", endTime: "19:30" }}
        committees={await committeeOptions(org.id)}
        cancelHref={`/o/${slug}/admin/meetings`}
      />
    </>
  );
}
