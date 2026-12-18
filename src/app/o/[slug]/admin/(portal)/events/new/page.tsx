import { PageHeader } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { addDays, dateInput, todayUTC } from "@/lib/format";
import { saveEvent } from "@/server/events";
import { EventForm } from "../event-forms";

export const metadata = { title: "Create Event" };

export default async function Page({ params }: PageProps<"/o/[slug]/admin/events/new">) {
  const { slug } = await params;
  await requireOrgAdmin(slug, "events:create", "page");
  const d = addDays(todayUTC(), 30);
  return (
    <>
      <PageHeader title="Create Event" subtitle="Members can register from the app while registration is open." back={{ href: `/o/${slug}/admin/events`, label: "Events" }} />
      <EventForm action={saveEvent.bind(null, slug, null)} values={{ fromDate: dateInput(d), toDate: dateInput(d), regStart: dateInput(todayUTC()), regEnd: dateInput(addDays(d, -2)) }} cancelHref={`/o/${slug}/admin/events`} />
    </>
  );
}
