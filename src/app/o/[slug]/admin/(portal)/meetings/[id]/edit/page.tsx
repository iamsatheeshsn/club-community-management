import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { dateInput } from "@/lib/format";
import { saveMeeting } from "@/server/meetings";
import { MeetingForm } from "../../meeting-form";
import { committeeOptions } from "../../meeting-data";

export const metadata = { title: "Edit Meeting" };

export default async function Page({ params }: PageProps<"/o/[slug]/admin/meetings/[id]/edit">) {
  const { slug, id } = await params;
  const { org } = await requireOrgAdmin(slug, "meetings:edit", "page");
  const m = await db.meeting.findFirst({ where: { id: Number(id) || 0, orgId: org.id }, include: { agendas: { orderBy: { seq: "asc" } } } });
  if (!m) notFound();
  return (
    <>
      <PageHeader title="Edit Meeting" subtitle={m.title} back={{ href: `/o/${slug}/admin/meetings/${m.id}`, label: "Meeting" }} />
      <MeetingForm
        action={saveMeeting.bind(null, slug, m.id)}
        values={{
          committeeId: m.committeeId ? String(m.committeeId) : "",
          title: m.title,
          date: dateInput(m.date),
          startTime: m.startTime ?? "",
          endTime: m.endTime ?? "",
          venue: m.venue,
          description: m.description ?? "",
          responseMode: m.responseMode,
          agendas: m.agendas.map((a) => a.title),
        }}
        committees={await committeeOptions(org.id)}
        cancelHref={`/o/${slug}/admin/meetings/${m.id}`}
      />
    </>
  );
}
