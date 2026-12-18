import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { dateInput, toNum } from "@/lib/format";
import { fileUrl } from "@/lib/storage";
import { saveEvent } from "@/server/events";
import { EventForm } from "../../event-forms";

export const metadata = { title: "Edit Event" };

export default async function Page({ params }: PageProps<"/o/[slug]/admin/events/[id]/edit">) {
  const { slug, id } = await params;
  const { org } = await requireOrgAdmin(slug, "events:edit", "page");
  const e = await db.event.findFirst({ where: { id: Number(id) || 0, orgId: org.id } });
  if (!e) notFound();
  return (
    <>
      <PageHeader title="Edit Event" subtitle={e.name} back={{ href: `/o/${slug}/admin/events/${e.id}`, label: "Event" }} />
      <EventForm
        action={saveEvent.bind(null, slug, e.id)}
        values={{
          name: e.name,
          code: e.code ?? "",
          eventType: e.eventType ?? "",
          venue: e.venue ?? "",
          fromDate: dateInput(e.fromDate),
          toDate: dateInput(e.toDate),
          regStart: dateInput(e.regStart),
          regEnd: dateInput(e.regEnd),
          amount: String(toNum(e.amount)),
          regOpen: e.regOpen,
          description: e.description ?? "",
        }}
        bannerUrl={fileUrl(e.bannerFileId)}
        attachmentUrl={fileUrl(e.attachmentFileId)}
        cancelHref={`/o/${slug}/admin/events/${e.id}`}
      />
    </>
  );
}
