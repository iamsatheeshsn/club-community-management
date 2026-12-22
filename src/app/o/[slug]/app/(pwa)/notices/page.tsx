import Link from "next/link";
import { ChevronRight, Megaphone, Paperclip } from "lucide-react";
import { MobileTitle } from "@/components/mobile-shell";
import { Tabs, sp, Pagination, paginate } from "@/components/list-tools";
import { StatusPill } from "@/components/ui";
import { requireMember } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { ACTIVE } from "@/lib/deactivate";
import { fmtDate } from "@/lib/format";
import { noticeWhere } from "@/lib/member-data";

export const metadata = { title: "Notices" };

export default async function MemberNotices({ params, searchParams }: PageProps<"/o/[slug]/app/notices">) {
  const { slug } = await params;
  const q = await searchParams;
  const { org, member } = await requireMember(slug);
  const base = `/o/${slug}/app/notices`;
  const pr = sp(q, "priority");
  const notices = await db.notice.findMany({
    where: { ...(await noticeWhere(org.id, member)), priority: pr ? (pr as "HIGH") : undefined },
    orderBy: [{ publishDate: "desc" }, { id: "desc" }],
    include: { _count: { select: { attachments: { where: ACTIVE } } } },
    take: 100,
  });
  const strip = (h: string) => h.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
  const pgNotices = paginate(notices, q, 8);
  return (
    <>
      <MobileTitle title="Notices">
        <Tabs
          items={[
            { href: base, label: "All", active: !pr },
            { href: `${base}?priority=HIGH`, label: "High", active: pr === "HIGH" },
            { href: `${base}?priority=MEDIUM`, label: "Medium", active: pr === "MEDIUM" },
            { href: `${base}?priority=LOW`, label: "Low", active: pr === "LOW" },
          ]}
        />
      </MobileTitle>
      <div className="space-y-3">
        {notices.length === 0 && (
          <div className="flex flex-col items-center gap-2 rounded-2xl bg-white p-8 text-center text-sm text-muted">
            <Megaphone className="h-8 w-8 text-slate-300" /> No notices right now.
          </div>
        )}
        {pgNotices.items.map((n) => (
          <Link key={n.id} href={`${base}/${n.id}`} className="flex gap-3 rounded-2xl bg-white p-3 shadow-card ring-1 ring-line/50">
            <span className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${n.priority === "HIGH" ? "bg-rose-500" : n.priority === "MEDIUM" ? "bg-amber-500" : "bg-sky-500"}`} />
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-semibold leading-snug text-navy-900">{n.title}</h3>
                <StatusPill status={n.priority} />
              </div>
              <p className="mt-1 line-clamp-2 text-xs text-muted">{strip(n.bodyHtml)}</p>
              <div className="mt-2 flex items-center gap-3 text-[11px] text-muted">
                <span>{fmtDate(n.noticeDate)}</span>
                {n._count.attachments > 0 && (
                  <span className="flex items-center gap-0.5">
                    <Paperclip className="h-3 w-3" /> {n._count.attachments}
                  </span>
                )}
              </div>
            </div>
            <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-muted" />
          </Link>
        ))}
      </div>
      <Pagination compact base={`/o/${slug}/app/notices`} params={q} total={pgNotices.total} page={pgNotices.page} size={pgNotices.size} noun="notices" />
    </>
  );
}
