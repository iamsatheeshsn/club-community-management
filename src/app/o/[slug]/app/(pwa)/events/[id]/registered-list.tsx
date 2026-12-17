import Link from "next/link";
import { Search, Users, X } from "lucide-react";
import { Pagination, sp, type SP } from "@/components/list-tools";
import { Avatar } from "@/components/ui";
import { db } from "@/lib/db";
import { cn } from "@/lib/format";
import { fileUrl } from "@/lib/storage";

type Filter = "all" | "paid" | "verifying" | "unpaid";
const STATUS_OF: Record<Exclude<Filter, "all">, "PAID" | "PENDING_VERIFICATION" | "UNPAID"> = { paid: "PAID", verifying: "PENDING_VERIFICATION", unpaid: "UNPAID" };
const PAGE = 20;

const BADGE = {
  PAID: { label: "Paid", text: "text-emerald-700", dot: "bg-emerald-500" },
  PENDING_VERIFICATION: { label: "Verifying", text: "text-amber-700", dot: "bg-amber-500" },
  UNPAID: { label: "Unpaid", text: "text-rose-700", dot: "bg-rose-500" },
  REGISTERED: { label: "Registered", text: "text-brand-700", dot: "bg-brand-500" },
} as const;

/** "12 Dec" (India time); the year only when it isn't this year. */
function shortDate(d: Date) {
  const tz = "Asia/Kolkata";
  const year = (x: Date) => new Intl.DateTimeFormat("en-GB", { year: "numeric", timeZone: tz }).format(x);
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", ...(year(d) !== year(new Date()) ? { year: "numeric" } : {}), timeZone: tz }).format(d);
}

/**
 * Member app › Event › Registered Members. Built for hundreds of registrations: a one-line status bar with counts,
 * name / member ID search and 20-per-page paging, all done in the database. Free events show "Registered".
 * Rows give the name the full width (wrapping to two lines rather than cutting off); the status sits on the
 * detail line and as a dot on the photo.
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
      <div className="px-3.5 pb-3 pt-3.5">
        <h3 className="flex items-center gap-2 font-bold text-navy-900">
          <Users className="h-5 w-5 text-brand-600" /> Registered Members
          <span className="ml-auto rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-bold text-brand-700">{all}</span>
        </h3>

        {paid && all > 0 && (
          <>
            {/* paid share of registrations */}
            <div className="mt-2.5 flex h-1.5 overflow-hidden rounded-full bg-slate-100">
              <span className="bg-emerald-500" style={{ width: `${(count("PAID") / all) * 100}%` }} />
              <span className="bg-amber-400" style={{ width: `${(count("PENDING_VERIFICATION") / all) * 100}%` }} />
              <span className="bg-rose-400" style={{ width: `${(count("UNPAID") / all) * 100}%` }} />
            </div>
            {/* status filter: one slim segmented bar */}
            <nav aria-label="Filter by payment status" className="mt-2.5 flex gap-0.5 rounded-xl bg-slate-100 p-0.5">
              {tabs.map((t) => {
                const on = filter === t.key;
                return (
                  <Link
                    key={t.key}
                    href={href({ rs: t.key === "all" ? undefined : t.key })}
                    scroll={false}
                    aria-current={on ? "true" : undefined}
                    className={cn(
                      "flex h-8 min-w-0 flex-auto items-center justify-center gap-1 rounded-[10px] px-1.5 text-[11.5px] max-[359px]:px-1 max-[359px]:text-[11px] font-semibold transition active:scale-95",
                      on ? "bg-white text-navy-900 shadow-sm ring-1 ring-line/70" : "text-muted",
                    )}>
                    {t.key !== "all" && <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full max-[359px]:hidden", t.dot)} />}
                    <span className="truncate">{t.label}</span>
                    <span className={cn("shrink-0 font-extrabold tabular-nums", on ? "text-brand-700" : "text-ink")}>{t.n}</span>
                  </Link>
                );
              })}
            </nav>
          </>
        )}

        {all > 0 && (
          <form action={`${base}#registered`} className="relative mt-2.5">
            {filter !== "all" && <input type="hidden" name="rs" value={filter} />}
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              name="rq"
              defaultValue={search}
              placeholder="Search name or member ID"
              enterKeyHint="search"
              className="h-9 w-full rounded-xl border-0 bg-slate-50 pl-9 pr-9 text-sm text-ink ring-1 ring-inset ring-line focus:outline-none focus:ring-2 focus:ring-brand-400"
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
              <li key={r.id} className={cn("flex items-center gap-3 px-3.5 py-2.5", me && "bg-brand-50/60")}>
                <span className="relative shrink-0">
                  <Avatar src={fileUrl(r.member.photoFileId)} name={r.member.name} size={38} />
                  <span aria-hidden className={cn("absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full ring-2 ring-white", b.dot)} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold leading-snug text-navy-900 [overflow-wrap:anywhere] line-clamp-2">
                    {r.member.name}
                    {me && <span className="ml-1.5 inline-block rounded-full bg-brand-600 px-1.5 py-px align-[1px] text-[10px] font-bold leading-4 text-white">You</span>}
                  </div>
                  <div className="mt-0.5 flex items-center gap-2 text-[11px] leading-4">
                    <span className="min-w-0 truncate text-muted">
                      {r.member.membershipCode} · {shortDate(r.registeredAt)}
                    </span>
                    <span className={cn("ml-auto inline-flex shrink-0 items-center gap-1 font-semibold", b.text)}>
                      <span className={cn("h-1.5 w-1.5 rounded-full", b.dot)} />
                      {b.label}
                    </span>
                  </div>
                </div>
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
