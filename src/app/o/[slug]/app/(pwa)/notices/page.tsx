import Link from "next/link";
import { ChevronRight, Megaphone } from "lucide-react";
import { MobileTitle } from "@/components/mobile-shell";
import { NewDot } from "@/components/new-content";
import { Tabs, sp, Pagination, paginate } from "@/components/list-tools";
import { requireMember } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { dateInput, fmtDate } from "@/lib/format";
import { noticeWhere } from "@/lib/member-data";
import { newIds } from "@/lib/new-content";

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
    select: { id: true, title: true, publishDate: true },
    take: 100,
  });
  const fresh = await newIds("notices", member);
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
          <Link
            key={n.id}
            href={`${base}/${n.id}`}
            className="flex items-center gap-3 rounded-2xl bg-white px-4 py-3.5 shadow-card ring-1 ring-line/50 transition active:scale-[0.99] active:bg-brand-50/60"
          >
            <div className="min-w-0 flex-1">
              <h3 className="text-[15px] font-semibold leading-snug text-navy-900 [overflow-wrap:anywhere]">
                <NewDot show={fresh.has(n.id)} />
                {n.title}
              </h3>
              <time dateTime={dateInput(n.publishDate)} className="mt-1 block text-xs text-muted">
                {fmtDate(n.publishDate, "long")}
              </time>
            </div>
            <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-slate-400" />
          </Link>
        ))}
      </div>
      <Pagination compact base={`/o/${slug}/app/notices`} params={q} total={pgNotices.total} page={pgNotices.page} size={pgNotices.size} noun="notices" />
    </>
  );
}
