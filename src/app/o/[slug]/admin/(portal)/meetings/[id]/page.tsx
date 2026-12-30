import { notFound } from "next/navigation";
import { CalendarDays, CheckCircle2, CircleHelp, Clock, Eye, FileText, MapPin, NotebookPen, Pencil, Printer, Ban, Users, XCircle } from "lucide-react";
import { PrintButton } from "@/components/client-bits";
import { DeactivatedTag, DeactivatedToggle, ReactivateButton, showingDeactivated } from "@/components/deactivated";
import { InlineAction } from "@/components/form";
import { People } from "@/components/people";
import { Tabs, sp, Pagination, paginate } from "@/components/list-tools";
import { Avatar, Card, CardHeader, LinkButton, MiniStat, PageHeader, Pill, StatusPill, Table, Td, Th } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { ACTIVE, ONLY_DEACTIVATED } from "@/lib/deactivate";
import { fmtDate, fmtDateTime, fmtTime, todayUTC } from "@/lib/format";
import { fileUrl } from "@/lib/storage";
import { deleteMeeting, removeMeetingAttachment } from "@/server/meetings";

export const metadata = { title: "Meeting" };

const VIS: Record<string, string> = { COMMITTEE: "This committee", ALL_COMMITTEES: "All committees", ALL_MEMBERS: "All members" };

type Invitee = { id: number; designation: string | null; response: string | null; reason: string | null; viewedAt: Date | null; attended: boolean; member: { name: string; membershipCode: string; photoFileId: number | null } };

/** The Invitees list on screen, and the attended members on the printout. */
function InviteeTable({ list, noResponse, print }: { list: Invitee[]; noResponse: boolean; print?: boolean }) {
  return (
    <Table>
      <thead>
        <tr>
          <Th>Member</Th>
          <Th>Designation</Th>
          <Th>Response</Th>
          <Th>Reason</Th>
          <Th>Viewed</Th>
          <Th>Attended</Th>
        </tr>
      </thead>
      <tbody>
        {list.map((i) => (
          <tr key={i.id}>
            <Td>
              <div className="flex items-center gap-3">
                <Avatar src={fileUrl(i.member.photoFileId)} name={i.member.name} size={32} eager={print} />
                <div>
                  <div className="font-semibold">{i.member.name}</div>
                  <div className="text-xs text-muted">{i.member.membershipCode}</div>
                </div>
              </div>
            </Td>
            <Td>{i.designation ?? "Member"}</Td>
            <Td>{i.response ? <StatusPill status={i.response} /> : <span className="text-muted">{noResponse ? "–" : "No response"}</span>}</Td>
            <Td className="max-w-[220px] truncate text-muted">{i.reason}</Td>
            <Td className="whitespace-nowrap text-muted">{i.viewedAt ? fmtDateTime(i.viewedAt) : "–"}</Td>
            <Td>{i.attended ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <span className="text-muted">–</span>}</Td>
          </tr>
        ))}
        {list.length === 0 && (
          <tr>
            <Td colSpan={6} className="py-8 text-center text-muted">
              Nobody in this list.
            </Td>
          </tr>
        )}
      </tbody>
    </Table>
  );
}

export default async function MeetingView({ params, searchParams }: PageProps<"/o/[slug]/admin/meetings/[id]">) {
  const { slug, id } = await params;
  const q = await searchParams;
  const { org, can } = await requireOrgAdmin(slug, "meetings");
  const m = await db.meeting.findFirst({
    where: { id: Number(id) || 0, orgId: org.id },
    include: {
      committee: true,
      agendas: { orderBy: { seq: "asc" } },
      invitees: { include: { member: true }, orderBy: { member: { name: "asc" } } },
      attachments: { where: ACTIVE },
    },
  });
  if (!m) notFound();
  const canEdit = can("meetings:edit");
  // deactivated attachments, shown instead of the active ones with ?deactivated=1 (only to those who can edit)
  const offAtt = canEdit && showingDeactivated(q);
  const offAttachments = canEdit ? await db.meetingAttachment.findMany({ where: { meetingId: m.id, ...ONLY_DEACTIVATED }, orderBy: { deactivatedAt: "desc" } }) : [];
  const shown = offAtt ? offAttachments : m.attachments;
  const files = await db.fileAsset.findMany({ where: { id: { in: shown.map((a) => a.fileId) } } });
  const base = `/o/${slug}/admin/meetings/${m.id}`;
  const canDelete = can("meetings:delete");
  const tab = sp(q, "r") ?? "all";
  const by = (r: string | null) => m.invitees.filter((i) => i.response === r);
  const list =
    tab === "accepted" ? by("ACCEPTED") : tab === "rejected" ? by("REJECTED") : tab === "tentative" ? by("TENTATIVE") : tab === "pending" ? by(null) : tab === "attended" ? m.invitees.filter((i) => i.attended) : m.invitees;
  const tentative = m.responseMode === "ACCEPT_REJECT_TENTATIVE";
  const pg = paginate(list, q, 10);
  const attended = m.invitees.filter((i) => i.attended);
  const accepted = by("ACCEPTED");
  // before the meeting day there is no attendance to show yet (same as the member app)
  const showAttended = attended.length > 0 || m.status === "COMPLETED" || (m.status === "SCHEDULED" && m.date <= todayUTC());

  return (
    <>
      <PageHeader
        title={m.title}
        subtitle={`${m.committee?.name ?? "General Body"} meeting`}
        back={{ href: `/o/${slug}/admin/meetings`, label: "Meetings" }}
        actions={
          <div className="no-print flex flex-wrap gap-2">
            <PrintButton>
              <Printer className="h-4 w-4" /> Print
            </PrintButton>
            {canEdit && (
              <>
                <LinkButton href={`${base}/edit`} variant="outline">
                  <Pencil className="h-4 w-4" /> Edit
                </LinkButton>
                <LinkButton href={`${base}/minutes`}>
                  <NotebookPen className="h-4 w-4" /> Agendas & Resolutions
                </LinkButton>
              </>
            )}
          </div>
        }
      />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="space-y-4">
          <Card className="p-5">
            <div className="flex flex-wrap items-center gap-3">
              <StatusPill status={m.status} />
              <Pill tone="blue">{m.responseMode === "NONE" ? "No response needed" : tentative ? "Accept / Reject / Tentative" : "Accept / Reject"}</Pill>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-4 text-sm sm:grid-cols-3">
              <div className="flex items-center gap-2">
                <CalendarDays className="h-4 w-4 text-brand-600" /> {fmtDate(m.date, "long")}
              </div>
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-brand-600" /> {m.startTime ? `${fmtTime(m.startTime)}${m.endTime ? ` – ${fmtTime(m.endTime)}` : ""}` : "Time TBA"}
              </div>
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-brand-600" /> {m.venue}
              </div>
            </div>
            {m.description && <p className="mt-4 whitespace-pre-line text-sm text-muted">{m.description}</p>}
          </Card>

          <Card>
            <CardHeader title="Agendas & Resolutions" />
            <ol className="space-y-3 p-4">
              {m.agendas.map((a) => (
                <li key={a.id} className="rounded-xl border border-line p-4">
                  <div className="flex break-after-avoid flex-wrap items-start justify-between gap-2">
                    <span className="font-semibold">
                      {a.seq}. {a.title}
                    </span>
                    {a.resolution && <Pill tone="violet">{VIS[a.visibility]}</Pill>}
                  </div>
                  {a.resolution ? <p className="mt-2 whitespace-pre-line rounded-lg bg-emerald-50/60 p-3 text-sm text-ink">{a.resolution}</p> : <p className="mt-1 text-xs text-muted">No resolution recorded yet.</p>}
                </li>
              ))}
            </ol>
            {m.discussionPoints && (
              <div className="border-t border-line p-4">
                <h3 className="mb-2 text-sm font-bold">Discussion Points</h3>
                <p className="whitespace-pre-line text-sm text-muted">{m.discussionPoints}</p>
              </div>
            )}
          </Card>

          {/* the printout has a table of the attended members instead (below the counts) */}
          <Card className="no-print">
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-4">
              <h2 className="text-base font-bold">Invitees</h2>
              <div className="min-w-0 max-w-full">
                <Tabs
                  items={[
                    { href: `${base}`, label: "All", active: tab === "all", count: m.invitees.length },
                    ...(m.responseMode !== "NONE"
                      ? [
                          { href: `${base}?r=accepted`, label: "Accepted", active: tab === "accepted", count: by("ACCEPTED").length },
                          ...(tentative ? [{ href: `${base}?r=tentative`, label: "Tentative", active: tab === "tentative", count: by("TENTATIVE").length }] : []),
                          { href: `${base}?r=rejected`, label: "Rejected", active: tab === "rejected", count: by("REJECTED").length },
                          { href: `${base}?r=pending`, label: "No Response", active: tab === "pending", count: by(null).length },
                        ]
                      : []),
                    { href: `${base}?r=attended`, label: "Attended", active: tab === "attended", count: m.invitees.filter((i) => i.attended).length },
                  ]}
                />
              </div>
            </div>
            <div className="p-4">
              <InviteeTable list={pg.items} noResponse={m.responseMode === "NONE"} />
            <Pagination base={base} params={q} total={pg.total} page={pg.page} size={pg.size} noun="invitees" />
            </div>
          </Card>
        </div>

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 print:auto-cols-fr print:grid-flow-col print:grid-cols-none">
            <MiniStat icon={Users} tone="blue" label="Invited" value={m.invitees.length} />
            {m.responseMode !== "NONE" && <MiniStat icon={CheckCircle2} tone="green" label="Accepted" value={by("ACCEPTED").length} />}
            {tentative && <MiniStat icon={CircleHelp} tone="amber" label="Tentative" value={by("TENTATIVE").length} />}
            {m.responseMode !== "NONE" && <MiniStat icon={XCircle} tone="rose" label="Rejected" value={by("REJECTED").length} />}
            <MiniStat icon={Eye} tone="violet" label="Viewed" value={m.invitees.filter((i) => i.viewedAt).length} />
          </div>
          {showAttended && (
            <div className="hidden print:block">
              <CardHeader title={`Attended Members (${attended.length})`} className="px-0!" />
              <div className="pt-3">
                {attended.length > 0 ? <InviteeTable print list={attended} noResponse={m.responseMode === "NONE"} /> : <p className="text-sm text-muted">Attendance has not been marked yet.</p>}
              </div>
            </div>
          )}
          {showAttended && (
            <Card className="no-print">
              <CardHeader title={`Attended By (${attended.length})`} />
              <div className="p-4 pt-3">
                {attended.length > 0 ? <People scroll="down" list={attended} label="Members who attended" ring="ring-emerald-300!" /> : <p className="text-sm text-muted">Attendance has not been marked yet.</p>}
              </div>
            </Card>
          )}
          {m.responseMode !== "NONE" && (
            <Card className="no-print">
              <CardHeader title={`Attending (${accepted.length} of ${m.invitees.length})`} />
              <div className="p-4 pt-3">
                {accepted.length > 0 ? <People scroll="down" list={accepted} label="Members attending" ring="ring-brand-200!" /> : <p className="text-sm text-muted">No confirmations yet.</p>}
              </div>
            </Card>
          )}
          <Card className={files.length === 0 ? "no-print" : undefined}>
            <CardHeader title={offAtt ? "Deactivated Attachments" : "Attachments"} action={canEdit && <DeactivatedToggle base={base} showing={offAtt} count={offAttachments.length} keep={{ r: tab === "all" ? undefined : tab }} className="no-print" />} />
            <ul className="space-y-2 p-4">
              {files.length === 0 && <li className="text-sm text-muted">{offAtt ? "No deactivated attachments." : "No attachments."}</li>}
              {shown.map((a) => {
                const f = files.find((x) => x.id === a.fileId);
                if (!f) return null;
                return (
                  <li key={a.id} className="flex items-center gap-3 rounded-xl border border-line p-3">
                    <FileText className="h-5 w-5 shrink-0 text-brand-600" />
                    <a href={`${fileUrl(f.id)}?download=1`} className="min-w-0 flex-1 truncate text-sm font-medium hover:text-brand-600">
                      {f.originalName}
                    </a>
                    {offAtt ? (
                      <span className="no-print flex shrink-0 items-center gap-2">
                        <DeactivatedTag at={a.deactivatedAt} />
                        <ReactivateButton slug={slug} kind="meetingAttachment" id={a.id} compact />
                      </span>
                    ) : canEdit && (
                      <InlineAction action={removeMeetingAttachment.bind(null, slug)} hidden={{ id: a.id }} confirm="Deactivate this attachment? It is hidden from members but kept, and you can reactivate it later." btn="no-print rounded-lg p-1 text-rose-600 hover:bg-rose-50" title="Deactivate">
                        <Ban className="h-4 w-4" />
                      </InlineAction>
                    )}
                  </li>
                );
              })}
            </ul>
          </Card>
          {canDelete && (
            <Card className="no-print p-4">
              <InlineAction action={deleteMeeting.bind(null, slug)} hidden={{ id: m.id }} confirm="Deactivate this meeting? It will be hidden from members and lists. Its agendas, responses and attachments are kept and you can reactivate it later." btn="inline-flex items-center gap-2 text-sm font-semibold text-rose-600 hover:underline">
                <Ban className="h-4 w-4" /> Deactivate meeting
              </InlineAction>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
