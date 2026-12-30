import { notFound } from "next/navigation";
import { CalendarDays, Clock, FileText, MapPin, UserCheck, Users } from "lucide-react";
import { MobileTitle } from "@/components/mobile-shell";
import { Avatar, Notice, StatusPill } from "@/components/ui";
import { requireMember } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { fmtDate, fmtDateTime, fmtTime, todayUTC } from "@/lib/format";
import { memberCommitteeIds, resolutionVisible } from "@/lib/member-data";
import { fileUrl } from "@/lib/storage";
import { respondMeeting } from "@/server/member-app";
import { RespondForm } from "../respond-form";

export const metadata = { title: "Meeting" };

const FIT = 8; // two rows of four

/**
 * Members as photos with their full name below. Up to eight fit as they are; more become two rows that swipe
 * sideways, so the page stays short however many members there are.
 */
function People({ list, label, ring }: { list: { id: number; member: { name: string; photoFileId: number | null } }[]; label: string; ring: string }) {
  const swipe = list.length > FIT;
  return (
    <>
      <ul
        aria-label={label}
        tabIndex={swipe ? 0 : undefined}
        className={
          swipe
            ? "-mx-4 grid snap-x scroll-px-4 auto-cols-[calc((100%-0.5rem)/3.6)] grid-flow-col grid-rows-2 gap-x-2 gap-y-3 overflow-x-auto overscroll-x-contain px-4 pb-2 pt-1"
            : "grid grid-cols-4 gap-x-2 gap-y-3 pt-1"
        }
      >
        {list.map((i) => (
          <li key={i.id} className="flex min-w-0 snap-start flex-col items-center gap-1.5 text-center">
            <Avatar src={fileUrl(i.member.photoFileId)} name={i.member.name} size={52} className={ring} />
            <span className="w-full break-words text-[11px] font-medium leading-tight text-ink">{i.member.name.trim()}</span>
          </li>
        ))}
      </ul>
      {swipe && <p className="mt-1 text-center text-[11px] text-muted">Swipe sideways to see all {list.length}</p>}
    </>
  );
}

export default async function MemberMeeting({ params }: PageProps<"/o/[slug]/app/meetings/[id]">) {
  const { slug, id } = await params;
  const { org, member } = await requireMember(slug);
  const m = await db.meeting.findFirst({
    where: { id: Number(id) || 0, orgId: org.id },
    include: { committee: true, agendas: { orderBy: { seq: "asc" } }, attachments: { where: { deactivatedAt: null } }, invitees: { include: { member: { select: { name: true, photoFileId: true } } }, orderBy: { member: { name: "asc" } } } },
  });
  if (!m) notFound();
  const me = m.invitees.find((i) => i.memberId === member.id);
  const mine = await memberCommitteeIds(member.id);
  // Only invitees can open a meeting; others only see shared resolutions via the Resolutions tab.
  if (!me) notFound();
  if (!me.viewedAt) await db.meetingInvitee.update({ where: { id: me.id }, data: { viewedAt: new Date() } });
  const files = await db.fileAsset.findMany({ where: { id: { in: m.attachments.map((a) => a.fileId) } } });
  const canRespond = m.status === "SCHEDULED" && m.date >= todayUTC() && m.responseMode !== "NONE";
  const accepted = m.invitees.filter((i) => i.response === "ACCEPTED");
  const attended = m.invitees.filter((i) => i.attended);
  // before the meeting day there is no attendance to show yet
  const showAttended = attended.length > 0 || m.status === "COMPLETED" || (m.status === "SCHEDULED" && m.date <= todayUTC());

  return (
    <>
      <MobileTitle title="Meeting" back={`/o/${slug}/app/meetings`} />
      <div className="rounded-3xl bg-white p-4 shadow-card ring-1 ring-line/50">
        <div className="text-xs font-semibold uppercase tracking-wide text-brand-600">{m.committee?.name ?? "General Body"}</div>
        <h2 className="mt-1 text-xl font-bold text-navy-900">{m.title}</h2>
        <div className="mt-3 space-y-1.5 text-sm">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-brand-600" /> {fmtDate(m.date, "long")}
          </div>
          {m.startTime && (
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-brand-600" /> {fmtTime(m.startTime)}
              {m.endTime && ` – ${fmtTime(m.endTime)}`}
            </div>
          )}
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-brand-600" /> {m.venue}
          </div>
        </div>
        {m.description && <p className="mt-3 whitespace-pre-line text-sm text-muted">{m.description}</p>}
        <div className="mt-3">
          <StatusPill status={m.status} />
        </div>
      </div>

      {canRespond && (
        <div className="mt-4 rounded-3xl bg-white p-4 shadow-card ring-1 ring-line/50">
          <h3 className="mb-1 font-bold text-navy-900">Your Response</h3>
          {me.response && (
            <p className="mb-3 text-xs text-muted">
              You responded <b>{me.response.toLowerCase()}</b> on {fmtDateTime(me.respondedAt)}. You can change it until the meeting.
            </p>
          )}
          <RespondForm action={respondMeeting.bind(null, slug, m.id)} tentative={m.responseMode === "ACCEPT_REJECT_TENTATIVE"} current={me.response} reason={me.reason} />
        </div>
      )}
      {!canRespond && me.response && (
        <div className="mt-4">
          <Notice tone="blue">
            Your response: <b>{me.response.toLowerCase()}</b>
            {me.reason && ` — ${me.reason}`}
          </Notice>
        </div>
      )}

      <div className="mt-4 rounded-3xl bg-white p-4 shadow-card ring-1 ring-line/50">
        <h3 className="mb-3 font-bold text-navy-900">Agenda</h3>
        <ol className="space-y-2">
          {m.agendas.map((a) => {
            const show = a.resolution && resolutionVisible(a.visibility, m.committeeId, mine, true);
            return (
              <li key={a.id} className="rounded-xl bg-slate-50 p-3 text-sm">
                <div className="font-semibold">
                  {a.seq}. {a.title}
                </div>
                {show && <p className="mt-1.5 whitespace-pre-line rounded-lg bg-emerald-50 p-2 text-ink">Resolution: {a.resolution}</p>}
              </li>
            );
          })}
        </ol>
        {m.status === "COMPLETED" && m.discussionPoints && (
          <>
            <h3 className="mb-2 mt-4 font-bold text-navy-900">Discussion Points</h3>
            <p className="whitespace-pre-line text-sm text-muted">{m.discussionPoints}</p>
          </>
        )}
      </div>

      {files.length > 0 && (
        <div className="mt-4 space-y-2">
          {files.map((f) => (
            <a key={f.id} href={`${fileUrl(f.id)}?download=1`} className="flex items-center gap-3 rounded-2xl bg-white p-3 shadow-card ring-1 ring-line/50">
              <FileText className="h-5 w-5 text-brand-600" />
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{f.originalName}</span>
            </a>
          ))}
        </div>
      )}

      {showAttended && (
        <div className="mt-4 rounded-3xl bg-white p-4 shadow-card ring-1 ring-line/50">
          <h3 className="mb-2 flex items-center gap-2 font-bold text-navy-900">
            <UserCheck className="h-5 w-5 text-emerald-600" /> Attended By ({attended.length})
          </h3>
          {attended.length > 0 ? <People list={attended} label="Members who attended" ring="ring-emerald-300!" /> : <p className="text-sm text-muted">Attendance has not been marked yet.</p>}
        </div>
      )}

      <div className="mt-4 rounded-3xl bg-white p-4 shadow-card ring-1 ring-line/50">
        <h3 className="mb-3 flex items-center gap-2 font-bold text-navy-900">
          <Users className="h-5 w-5 text-brand-600" /> Attending ({accepted.length} of {m.invitees.length})
        </h3>
        {accepted.length === 0 && <p className="text-sm text-muted">No confirmations yet.</p>}
        {accepted.length > 0 && <People list={accepted} label="Members attending" ring="ring-brand-200!" />}
      </div>
    </>
  );
}
