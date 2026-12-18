import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";
import { fileUrl } from "@/lib/storage";
import { saveMinutes } from "@/server/meetings";
import { MinutesForm } from "../../minutes-form";

export const metadata = { title: "Agendas & Resolutions" };

export default async function Page({ params }: PageProps<"/o/[slug]/admin/meetings/[id]/minutes">) {
  const { slug, id } = await params;
  const { org } = await requireOrgAdmin(slug, "meetings:edit", "page");
  const m = await db.meeting.findFirst({
    where: { id: Number(id) || 0, orgId: org.id },
    include: { committee: true, agendas: { orderBy: { seq: "asc" } }, invitees: { include: { member: true }, orderBy: { member: { name: "asc" } } } },
  });
  if (!m) notFound();
  return (
    <>
      <PageHeader title="Agendas & Resolutions" subtitle={`${m.title} · ${m.committee?.name ?? "General Body"} · ${fmtDate(m.date)}`} back={{ href: `/o/${slug}/admin/meetings/${m.id}`, label: "Meeting" }} />
      <MinutesForm
        action={saveMinutes.bind(null, slug, m.id)}
        agendas={m.agendas.map((a) => ({ id: a.id, seq: a.seq, title: a.title, resolution: a.resolution ?? "", visibility: a.visibility }))}
        invitees={m.invitees.map((i) => ({ memberId: i.memberId, name: i.member.name, photo: fileUrl(i.member.photoFileId), designation: i.designation, attended: i.attended, response: i.response }))}
        status={m.status}
        discussionPoints={m.discussionPoints ?? ""}
        cancelHref={`/o/${slug}/admin/meetings/${m.id}`}
      />
    </>
  );
}
