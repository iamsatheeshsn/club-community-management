import Link from "next/link";
import { Activity as ActivityIcon, CalendarClock, CalendarRange, History, Layers, SearchX, UserRound, Zap } from "lucide-react";
import { activityLook } from "@/components/activity";
import { FilterBar, FilterDate, FilterSelect, pageOf, Pagination, sp, type SP } from "@/components/list-tools";
import { Avatar, Card, CardHeader, EmptyState, IconTile, MiniStat, PageHeader, Pill, TONES } from "@/components/ui";
import type { Prisma } from "@/generated/prisma/client";
import { ACTIVITY_KINDS, type ActivityKind } from "@/lib/activity";
import { requireOrgAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { addDays, cn, dateInput, fmtDateTime, indiaDay, indiaDayStart, parseDateInput, timeAgo, todayUTC } from "@/lib/format";

export const metadata = { title: "Activity Log" };

const CHART_DAYS = 14;
const weekday = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
const clock = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

export default async function ActivityPage({ params, searchParams }: PageProps<"/o/[slug]/admin/activity">) {
  const { slug } = await params;
  const q: SP = await searchParams;
  const { org } = await requireOrgAdmin(slug, "activity");
  const base = `/o/${slug}/admin/activity`;
  const today = todayUTC();

  const text = sp(q, "q")?.trim() ?? "";
  const askedKind = sp(q, "kind");
  const kind = askedKind && askedKind in ACTIVITY_KINDS ? (askedKind as ActivityKind) : undefined;
  const by = sp(q, "by");
  const from = parseDateInput(sp(q, "from"));
  const to = parseDateInput(sp(q, "to"));
  const filtered = !!(text || kind || by || from || to);

  // everything except the type, so the type chips can show how many each one would give
  const where: Prisma.ActivityWhereInput = {
    orgId: org.id,
    ...(text ? { OR: [{ message: { contains: text } }, { actor: { contains: text } }] } : {}),
    ...(by ? { actor: by } : {}),
    ...(from || to ? { createdAt: { ...(from ? { gte: indiaDayStart(from) } : {}), ...(to ? { lt: indiaDayStart(addDays(to, 1)) } : {}) } } : {}),
  };
  const { page, size, skip, take } = pageOf(q, 25);
  const since = (daysBack: number) => ({ orgId: org.id, createdAt: { gte: indiaDayStart(addDays(today, -daysBack)) } });
  const [rows, kinds, people, recent, last30, all] = await Promise.all([
    db.activity.findMany({ where: { ...where, ...(kind ? { kind } : {}) }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip, take }),
    db.activity.groupBy({ by: ["kind"], where, _count: true }),
    db.activity.groupBy({ by: ["actor"], where: { orgId: org.id, actor: { not: null } }, orderBy: { actor: "asc" }, take: 200 }),
    db.activity.findMany({ where: since(CHART_DAYS - 1), select: { createdAt: true } }),
    db.activity.count({ where: since(29) }),
    db.activity.count({ where: { orgId: org.id } }),
  ]);
  const countOf = (k: string) => kinds.find((x) => x.kind === k)?._count ?? 0;
  const matching = kinds.reduce((n, k) => n + k._count, 0);
  const total = kind ? countOf(kind) : matching;

  const perDay = new Map<string, number>();
  for (const r of recent) perDay.set(indiaDay(r.createdAt), (perDay.get(indiaDay(r.createdAt)) ?? 0) + 1);
  const chart = Array.from({ length: CHART_DAYS }, (_, i) => {
    const d = addDays(today, i - CHART_DAYS + 1);
    return { d, key: dateInput(d), n: perDay.get(dateInput(d)) ?? 0 };
  });
  const peak = Math.max(1, ...chart.map((c) => c.n));
  const todayCount = chart[CHART_DAYS - 1].n;
  const yesterdayCount = chart[CHART_DAYS - 2].n;
  const week = chart.slice(-7).reduce((n, c) => n + c.n, 0);

  // consecutive rows of the same day under one heading
  const days: { key: string; rows: typeof rows }[] = [];
  for (const r of rows) {
    const key = indiaDay(r.createdAt);
    if (days[days.length - 1]?.key === key) days[days.length - 1].rows.push(r);
    else days.push({ key, rows: [r] });
  }
  const dayName = (key: string) => (key === dateInput(today) ? "Today" : key === dateInput(addDays(today, -1)) ? "Yesterday" : null);

  const href = (patch: Record<string, string | undefined>) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries({ q: text || undefined, kind, by, from: from ? dateInput(from) : undefined, to: to ? dateInput(to) : undefined, ...patch })) if (v) u.set(k, v);
    return u.size ? `${base}?${u}` : base;
  };

  return (
    <>
      <PageHeader icon={History} title="Activity Log" subtitle="Everything that happens in your club, who did it and when." />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4 2xl:grid-cols-[repeat(4,minmax(0,1fr))_minmax(0,2.2fr)]">
        <MiniStat icon={Zap} tone="green" label="Today" value={todayCount.toLocaleString("en-IN")} sub={`${yesterdayCount} yesterday`} />
        <MiniStat icon={CalendarClock} tone="blue" label="Last 7 days" value={week.toLocaleString("en-IN")} sub={week >= 7 ? `About ${Math.round(week / 7)} a day` : "Including today"} />
        <MiniStat icon={CalendarRange} tone="amber" label="Last 30 days" value={last30.toLocaleString("en-IN")} sub="Including today" />
        <MiniStat icon={Layers} tone="violet" label="All time" value={all.toLocaleString("en-IN")} sub="Recorded activities" />
        <Card className="col-span-2 flex flex-col p-3.5 lg:col-span-4 2xl:col-span-1">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Last {CHART_DAYS} days</p>
          <div className="mt-2 flex h-20 items-stretch gap-1.5">
            {chart.map((c) => {
              const on = !!from && !!to && dateInput(from) === c.key && dateInput(to) === c.key;
              return (
                <Link
                  key={c.key}
                  href={on ? href({ from: undefined, to: undefined }) : href({ from: c.key, to: c.key })}
                  scroll={false}
                  title={`${weekday.format(c.d)}: ${c.n} ${c.n === 1 ? "activity" : "activities"}`}
                  aria-label={`Show ${weekday.format(c.d)}, ${c.n} ${c.n === 1 ? "activity" : "activities"}`}
                  className="group flex min-w-0 flex-1 flex-col items-center gap-1"
                >
                  <span className="flex w-full min-h-0 flex-1 items-end justify-center">
                    <span
                      className={cn("w-full max-w-9 rounded-md transition group-hover:brightness-110", c.n === 0 ? "bg-slate-100 group-hover:bg-slate-200" : on ? "bg-gradient-to-t from-violet-600 to-fuchsia-500" : "bg-gradient-to-t from-brand-600 to-sky-400")}
                      style={{ height: c.n === 0 ? 4 : `${Math.max(12, Math.round((c.n / peak) * 100))}%` }}
                    />
                  </span>
                  <span className={cn("text-[10px] leading-none", on ? "font-bold text-violet-700" : "text-muted")}>{c.d.getUTCDate()}</span>
                </Link>
              );
            })}
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader title={filtered ? "Matching activity" : "All activity"} action={<span className="text-xs font-semibold text-muted">{total.toLocaleString("en-IN")} {total === 1 ? "entry" : "entries"}</span>} />
        <FilterBar base={base} q={text} qPlaceholder="Search by name, notice, event, amount…">
          {kind && <input type="hidden" name="kind" value={kind} />}
          <FilterSelect name="by" label="Done by" value={by} options={[{ value: "", label: "Everyone" }, ...people.map((p) => ({ value: p.actor!, label: p.actor! }))]} />
          <FilterDate name="from" label="From" value={from ? dateInput(from) : undefined} />
          <FilterDate name="to" label="To" value={to ? dateInput(to) : undefined} />
        </FilterBar>

        <nav aria-label="Type of activity" className="flex flex-wrap gap-1.5 px-4 pb-1 pt-3">
          <Chip href={href({ kind: undefined })} active={!kind} label="All" count={matching} />
          {(Object.keys(ACTIVITY_KINDS) as ActivityKind[])
            .filter((k) => countOf(k) > 0 || k === kind)
            .map((k) => {
              const { icon: Icon } = activityLook(k);
              return <Chip key={k} href={href({ kind: k })} active={kind === k} label={ACTIVITY_KINDS[k]} count={countOf(k)} icon={<Icon className="h-3.5 w-3.5" />} />;
            })}
        </nav>

        {rows.length === 0 ? (
          <EmptyState
            icon={filtered ? SearchX : ActivityIcon}
            title={filtered ? "Nothing matches these filters" : "No activity yet"}
            text={filtered ? "Try another name, type or date range." : "New members, payments, notices, events and changes will appear here as they happen."}
            action={
              filtered && (
                <Link href={base} className="text-sm font-semibold text-brand-600 hover:underline">
                  Clear all filters
                </Link>
              )
            }
          />
        ) : (
          <div className="pb-2 pt-2">
            {days.map((day) => (
              <section key={day.key} aria-label={dayName(day.key) ?? day.key}>
                <h3 className="flex items-center gap-3 px-4 pb-1.5 pt-4 text-xs font-bold text-ink">
                  <span className="shrink-0 rounded-full bg-navy-950 px-3 py-1 text-[11px] text-white">
                    {dayName(day.key) ? `${dayName(day.key)} · ` : ""}
                    {weekday.format(new Date(`${day.key}T00:00:00.000Z`))}
                  </span>
                  <span className="h-px flex-1 bg-line" />
                </h3>
                <ul className="px-2 sm:px-3">
                  {day.rows.map((a) => {
                    const look = activityLook(a.kind);
                    const label = ACTIVITY_KINDS[a.kind as ActivityKind] ?? "Other";
                    return (
                      <li key={a.id} className="group relative flex items-start gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-brand-50/50 lg:items-center">
                        <span aria-hidden className="absolute bottom-[-6px] left-[23px] top-11 w-px bg-line group-last:hidden" />
                        <IconTile icon={look.icon} tone={look.tone} soft size="sm" />
                        <div className="min-w-0 flex-1 lg:grid lg:grid-cols-[minmax(0,1fr)_150px_minmax(0,230px)_150px] lg:items-center lg:gap-4">
                          <p className="text-[13.5px] font-medium leading-snug text-ink [overflow-wrap:anywhere]">{a.message}</p>
                          <span className={cn("hidden w-fit rounded-full px-2.5 py-0.5 text-[11px] font-semibold lg:inline-block", TONES[look.tone].soft)}>{label}</span>
                          <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted lg:mt-0 lg:flex-nowrap">
                            {a.actor ? (
                              <>
                                <Avatar name={a.actor} size={24} className="hidden ring-0 lg:inline-flex" />
                                <UserRound className="h-3.5 w-3.5 lg:hidden" />
                                <span className="min-w-0 truncate font-semibold text-ink lg:text-[13px]">{a.actor}</span>
                                {a.actorRole === "member" && <Pill tone="blue" className="shrink-0 px-2 text-[10px]">Member</Pill>}
                              </>
                            ) : (
                              <span className="hidden lg:inline" title="Recorded before names were saved">Name not recorded</span>
                            )}
                            <span className="lg:hidden">
                              {a.actor ? "· " : ""}
                              {clock.format(a.createdAt)}
                            </span>
                          </div>
                          <time dateTime={a.createdAt.toISOString()} title={fmtDateTime(a.createdAt)} className="hidden text-right text-xs lg:block">
                            <span className="block font-semibold text-ink">{clock.format(a.createdAt)}</span>
                            <span className="text-muted">{timeAgo(a.createdAt)}</span>
                          </time>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
        <div className="border-t border-line/70">
          <Pagination base={base} params={q} total={total} page={page} size={size} noun="activities" />
        </div>
      </Card>
    </>
  );
}

function Chip({ href, active, label, count, icon }: { href: string; active: boolean; label: string; count: number; icon?: React.ReactNode }) {
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={active ? "true" : undefined}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ring-inset transition",
        active ? "bg-gradient-to-b from-brand-500 to-brand-700 text-white shadow-md shadow-brand-600/25 ring-brand-600" : "bg-white text-ink ring-line hover:bg-brand-50 hover:text-brand-700",
      )}
    >
      {icon}
      {label}
      <span className={cn("rounded-full px-1.5 text-[10.5px] font-bold", active ? "bg-white/20" : "bg-slate-100 text-muted")}>{count.toLocaleString("en-IN")}</span>
    </Link>
  );
}
