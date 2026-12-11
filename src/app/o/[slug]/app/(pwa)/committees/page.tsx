import { MobileTitle } from "@/components/mobile-shell";
import { Pagination, paginate } from "@/components/list-tools";
import { Avatar, Pill } from "@/components/ui";
import { requireMember } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { fmtDate, todayUTC } from "@/lib/format";
import { fileUrl } from "@/lib/storage";

export const metadata = { title: "Committees" };

export default async function MemberCommittees({ params, searchParams }: PageProps<"/o/[slug]/app/committees">) {
  const { slug } = await params;
  const q = await searchParams;
  const { org, member } = await requireMember(slug);
  const today = todayUTC();
  const committees = await db.committee.findMany({
    where: { orgId: org.id, isActive: true, toDate: { gte: today } },
    include: { members: { include: { member: { select: { id: true, name: true, photoFileId: true, mobile: true } } }, orderBy: { id: "asc" } } },
    orderBy: { name: "asc" },
  });
  const pgCommittees = paginate(committees, q, 5);
  return (
    <>
      <MobileTitle title="Committees" back={`/o/${slug}/app/more`} />
      <div className="space-y-4">
        {committees.length === 0 && <p className="rounded-2xl bg-white p-5 text-center text-sm text-muted">No active committees.</p>}
        {pgCommittees.items.map((c) => (
          <details key={c.id} className="group rounded-2xl bg-white shadow-card ring-1 ring-line/50" open={c.members.some((m) => m.memberId === member.id)}>
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 p-4">
              <div>
                <div className="font-bold text-navy-900">{c.name}</div>
                <div className="text-xs text-muted">
                  {fmtDate(c.fromDate)} – {fmtDate(c.toDate)} · {c.members.length} members
                </div>
              </div>
              {c.members.some((m) => m.memberId === member.id) && <Pill tone="green">You</Pill>}
            </summary>
            <ul className="space-y-2 border-t border-line px-4 pb-4 pt-3">
              {c.members.map((m) => (
                <li key={m.id} className="flex items-center gap-3">
                  <Avatar src={fileUrl(m.member.photoFileId)} name={m.member.name} size={36} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold">{m.member.name}</div>
                    <div className="text-xs font-medium text-brand-600">{m.designation}</div>
                  </div>
                  <a href={`tel:${m.member.mobile}`} className="text-xs font-semibold text-brand-600">
                    Call
                  </a>
                </li>
              ))}
            </ul>
          </details>
        ))}
      </div>
      <Pagination compact base={`/o/${slug}/app/committees`} params={q} total={pgCommittees.total} page={pgCommittees.page} size={pgCommittees.size} noun="committees" />
    </>
  );
}
