import Link from "next/link";
import { Search, Users, X } from "lucide-react";
import { Pagination, sp, type SP } from "@/components/list-tools";
import { Avatar } from "@/components/ui";
import { db } from "@/lib/db";
import { cn, fmtDate } from "@/lib/format";
import { fileUrl } from "@/lib/storage";

type Filter = "all" | "paid" | "verifying" | "unpaid";
const STATUS_OF: Record<Exclude<Filter, "all">, "PAID" | "PENDING_VERIFICATION" | "UNPAID"> = { paid: "PAID", verifying: "PENDING_VERIFICATION", unpaid: "UNPAID" };
const PAGE = 20;

const BADGE = {
  PAID: { label: "Paid", cls: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  PENDING_VERIFICATION: { label: "Verifying", cls: "bg-amber-50 text-amber-700 ring-amber-200" },
  UNPAID: { label: "Unpaid", cls: "bg-rose-50 text-rose-700 ring-rose-200" },
  REGISTERED: { label: "Registered", cls: "bg-brand-50 text-brand-700 ring-brand-200" },
} as const;

/**
 * Member app › Event › Registered Members. Built for hundreds of registrations: status tabs with counts,
 * name / member ID search and 20-per-page paging, all done in the database. Free events show "Registered".
 */
export async function RegisteredMembers({ slug, eventId, paid, memberId, q }: { slug: string; eventId: number; paid: boolean; memberId: number; q: SP }) {
  const base = `/o/${slug}/app/events/${eventId}`;
  const search = (sp(q, "rq") ?? "").trim();
  const raw = sp(q, "rs") as Filter | undefined;
  const filter: Filter = paid && raw && raw in STATUS_OF ? raw : "all";
  const page = Math.max(1, Number(sp(q, "rpage")) || 1);

  const where = {
    eventId,
    ...(filter !== "all" ? { paymentStatus: STATUS_OF[filter as Exclude<Filter, "all">] } : {}),
    ...(search ? { member: { OR: [{ name: { contains: search } }, { membershipCode: { contains: search } }] } } : {}),
  };
  const [groups, total, rows] = await Promise.all([
    db.eventRegistration.groupBy({ by: ["paymentStatus"], where: { eventId }, _count: true }),
    db.eventRegistration.count({ where }),
    db.eventRegistration.findMany({
      where,
      select: { id: true, memberId: true, paymentStatus: true, registeredAt: true, member: { select: { name: true, membershipCode: true, photoFileId: true } } },
      orderBy: [{ member: { name: "asc" } }, { id: "asc" }],
      skip: (page - 1) * PAGE,
      take: PAGE,
    }),
  ]);
  const count = (s?: string) => groups.filter((g) => !s || g.paymentStatus === s).reduce((a, g) => a + g._count, 0);
  const all = count();

  const href = (patch: Record<string, string | undefined>) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries(q)) {
      const val = Array.isArray(v) ? v[0] : v;
      if (val) u.set(k, val);
    }
    u.delete("rpage");
    for (const [k, v] of Object.entries(patch)) {
      if (v) u.set(k, v);
      else u.delete(k);
    }
    const s = u.toString();
    return `${base}${s ? `?${s}` : ""}#registered`;
  };

  const tabs: { key: Filter; label: string; n: number; dot: string }[] = [
    { key: "all", label: "All", n: all, dot: "bg-brand-500" },
    { key: "paid", label: "Paid", n: count("PAID"), dot: "bg-emerald-500" },
    { key: "verifying", label: "Verifying", n: count("PENDING_VERIFICATION"), dot: "bg-amber-500" },
    { key: "unpaid", label: "Unpaid", n: count("UNPAID"), dot: "bg-rose-500" },
  ];

  return (
    <section id="registered" className="scroll-mt-20 overflow-hidden rounded-3xl bg-white shadow-card ring-1 ring-line/50">
      <div className="p-4 pb-3">
        <h3 className="flex items-center gap-2 font-bold text-navy-900">
          <Users className="h-5 w-5 text-brand-600" /> Registered Members
          <span className="ml-auto rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-bold text-brand-700">{all}</span>
        </h3>

        {paid && all > 0 && (
          <>
            {/* paid share of registrations */}
            <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-slate-100">
              <span className="bg-emerald-500" style={{ width: `${(count("PAID") / all) * 100}%` }} />
              <span className="bg-amber-400" style={{ width: `${(count("PENDING_VERIFICATION") / all) * 100}%` }} />
              <span className="bg-rose-400" style={{ width: `${(count("UNPAID") / all) * 100}%` }} />
            </div>
            <div className="mt-3 grid grid-cols-4 gap-1.5">
              {tabs.map((t) => {
                const on = filter === t.key;
                return (
                  <Link
                    key={t.key}
                    href={href({ rs: t.key === "all" ? undefined : t.key })}
                    scroll={false}
                    aria-current={on ? "true" : undefined}
                    className={cn(
                      "flex flex-col items-center rounded-xl px-1 py-1.5 ring-1 ring-inset transition active:scale-95",
                      on ? "bg-navy-900 text-white ring-navy-900" : "bg-white text-ink ring-line",
                    )}>
                    <span className="text-base font-extrabold leading-5">{t.n}</span>
                    <span className={cn("flex items-center gap-1 text-[10.5px] font-semibold", on ? "text-white/85" : "text-muted")}>
                      {t.key !== "all" && <span className={cn("h-1.5 w-1.5 rounded-full", t.dot)} />}
                      {t.label}
                    </span>
                  </Link>
                );
              })}
            </div>
          </>
        )}

        {all > 0 && (
          <form action={`${base}#registered`} className="relative mt-3">
            {filter !== "all" && <input type="hidden" name="rs" value={filter} />}
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              name="rq"
              defaultValue={search}
              placeholder="Search name or member ID"
              enterKeyHint="search"
              className="h-10 w-full rounded-xl border-0 bg-slate-50 pl-9 pr-9 text-sm text-ink ring-1 ring-inset ring-line focus:outline-none focus:ring-2 focus:ring-brand-400"
            />
            {search && (
              <Link href={href({ rq: undefined })} scroll={false} aria-label="Clear search" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted hover:bg-slate-200">
                <X className="h-4 w-4" />
              </Link>
            )}
          </form>
        )}
      </div>

      {all === 0 ? (
        <p className="px-4 pb-4 text-sm text-muted">No one has registered yet. Be the first!</p>
      ) : rows.length === 0 ? (
        <p className="border-t border-line px-4 py-6 text-center text-sm text-muted">No members match{search ? ` “${search}”` : ""}.</p>
      ) : (
        <ul className="divide-y divide-line border-t border-line">
          {rows.map((r) => {
            const me = r.memberId === memberId;
            const b = paid ? BADGE[r.paymentStatus] : BADGE.REGISTERED;
            return (
              <li key={r.id} className={cn("flex items-center gap-3 px-4 py-2.5", me && "bg-brand-50/60")}>
                <Avatar src={fileUrl(r.member.photoFileId)} name={r.member.name} size={40} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-sm font-semibold text-navy-900">{r.member.name}</span>
                    {me && <span className="shrink-0 rounded-full bg-brand-600 px-1.5 py-px text-[10px] font-bold text-white">You</span>}
                  </div>
                  <div className="truncate text-[11px] text-muted">
                    {r.member.membershipCode} · Registered {fmtDate(r.registeredAt)}
                  </div>
                </div>
                <span className={cn("inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset", b.cls)}>
                  <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
                  {b.label}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {total > PAGE && (
        <div className="border-t border-line px-4">
          <Pagination compact base={base} params={q} total={total} page={page} size={PAGE} param="rpage" noun={filter === "all" && !search ? "registered" : "found"} />
        </div>
      )}
    </section>
  );
}
