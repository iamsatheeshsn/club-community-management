import "server-only";
import { db } from "@/lib/db";
import { computeLedger, fyFromKey, fyRange } from "@/lib/domain";
import { addMonths, fmtDate, parseDateInput, todayUTC } from "@/lib/format";
import { fyOpening } from "@/lib/org";

export async function fyOptions(org: { id: number; fyStartMonth: number }) {
  const first = await db.transaction.findFirst({ where: { orgId: org.id }, orderBy: { date: "asc" }, select: { date: true } });
  const cur = fyRange(todayUTC(), org.fyStartMonth);
  const out = [cur];
  let s = first ? fyRange(first.date, org.fyStartMonth) : cur;
  const seen = new Set([cur.key]);
  while (s.start < cur.start && out.length < 15) {
    if (!seen.has(s.key)) out.push(s);
    seen.add(s.key);
    s = fyRange(addMonths(s.start, 12), org.fyStartMonth);
  }
  return out.sort((a, b) => b.start.getTime() - a.start.getTime()).map((f) => ({ value: f.key, label: f.label }));
}

export type Period = {
  fy: ReturnType<typeof fyRange>;
  start: Date;
  end: Date;
  /** YYYY-MM-DD as typed, only when valid and applied */
  from?: string;
  to?: string;
  /** true when From / To replace the financial year */
  custom: boolean;
  /** set when From is after To; the dates are then ignored */
  error?: string;
  label: string;
  /** no From Date and no financial year: starts with the very first entry */
  openStart?: boolean;
  /** for file names, e.g. 2026-04-01-to-2027-03-31 or all-dates */
  slug: string;
};

/** `fy` value "All Years" of the Ledger, Income and Expense tabs (and their PDFs): an empty date is then no limit. */
export const ALL_DATES = "all";
const FIRST_DAY = new Date("1900-01-01T00:00:00Z");
const LAST_DAY = new Date("9999-12-31T00:00:00Z");
const iso = (d: Date) => d.toISOString().slice(0, 10);

/**
 * The period a finance page or report shows: the chosen financial year, or From / To when given (either one alone
 * runs to / from the end of that year, or of its own year when it lies outside). From later than To is rejected with a message and the year is used.
 * With fy = ALL_DATES there is no year: a date that is not given does not limit the entries.
 */
export function periodFrom(org: { fyStartMonth: number }, get: (k: string) => string | undefined): Period {
  const fy = fyFromKey(get("fy"), org.fyStartMonth, todayUTC());
  const fromS = get("from")?.trim();
  const toS = get("to")?.trim();
  const from = parseDateInput(fromS);
  const to = parseDateInput(toS);
  if (get("fy") === ALL_DATES) {
    const bad = !!(from && to && from > to);
    const f = bad ? null : from;
    const t = bad ? null : to;
    return {
      fy,
      start: f ?? FIRST_DAY,
      end: t ?? LAST_DAY,
      from: f ? fromS : undefined,
      to: t ? toS : undefined,
      custom: !!(f || t),
      openStart: !f,
      error: bad ? "From Date cannot be later than To Date. Showing all dates instead." : undefined,
      label: f && t ? `${fmtDate(f)} – ${fmtDate(t)}` : f ? `From ${fmtDate(f)}` : t ? `Up to ${fmtDate(t)}` : "All dates",
      slug: f && t ? `${iso(f)}-to-${iso(t)}` : f ? `from-${iso(f)}` : t ? `up-to-${iso(t)}` : "all-dates",
    };
  }
  if (from && to && from > to) return { fy, start: fy.start, end: fy.end, custom: false, error: "From Date cannot be later than To Date. Showing the whole financial year instead.", label: `FY ${fy.label}`, slug: fy.key };
  if (!from && !to) return { fy, start: fy.start, end: fy.end, custom: false, label: `FY ${fy.label}`, slug: fy.key };
  // a single date outside the year (a To before it, a From after it) uses the financial year of that date
  const start = from ?? (to! < fy.start ? fyRange(to!, org.fyStartMonth).start : fy.start);
  const end = to ?? (from! > fy.end ? fyRange(from!, org.fyStartMonth).end : fy.end);
  return { fy, start, end, from: from ? fromS : undefined, to: to ? toS : undefined, custom: true, label: `${fmtDate(start)} – ${fmtDate(end)}`, slug: `${iso(start)}-to-${iso(end)}` };
}

/**
 * The period of the Ledger, Income and Expense tabs: All Years unless a year is picked. Dates narrow the picked year;
 * a date outside it moves the filter to All Years, so the year shown is always the one applied. `fy` is the value for
 * the year filter and the PDF link.
 */
export function tabPeriod(org: { fyStartMonth: number }, get: (k: string) => string | undefined): { period: Period; fy: string } {
  const all = () => ({ period: periodFrom(org, (k) => (k === "fy" ? ALL_DATES : get(k))), fy: ALL_DATES });
  if (!get("fy") || get("fy") === ALL_DATES) return all();
  const period = periodFrom(org, get);
  const outside = [period.from, period.to].map(parseDateInput).some((d) => d && (d < period.fy.start || d > period.fy.end));
  return outside ? all() : { period, fy: period.fy.key };
}

/** Year filter choices for those tabs. */
export async function tabFyOptions(org: { id: number; fyStartMonth: number }) {
  return [{ value: ALL_DATES, label: "All Years" }, ...(await fyOptions(org))];
}

/** Bank and cash balance at the start of a day: that year's opening plus everything before the day. */
export async function openingAsOf(org: { id: number; fyStartMonth: number }, day: Date) {
  const fy = fyRange(day, org.fyStartMonth);
  const base = await fyOpening(org.id, fy.start);
  if (day <= fy.start) return base;
  const sums = await db.transaction.groupBy({ by: ["type", "account"], where: { orgId: org.id, date: { gte: fy.start, lt: day } }, _sum: { amount: true } });
  for (const x of sums) {
    const v = Number(x._sum.amount ?? 0) * (x.type === "INCOME" ? 1 : -1);
    if (x.account === "BANK") base.bank += v;
    else base.cash += v;
  }
  return base;
}

/**
 * Balance before the first entry, for a ledger without a From Date. Worked back from the balance on its last day, so
 * it closes on the same figure as that financial year's own ledger, whichever years have a saved opening balance.
 */
async function openingBeforeAll(org: { id: number; fyStartMonth: number }, period: Period, txns: Parameters<typeof computeLedger>[0]) {
  const today = todayUTC();
  const last = txns.length && txns[txns.length - 1].date > today ? txns[txns.length - 1].date : today;
  const day = period.end < last ? period.end : last;
  const base = await openingAsOf(org, day);
  const before = computeLedger(txns.filter((t) => t.date < day), { bank: 0, cash: 0 }).totals;
  return { bank: toPaise(base.bank - before.bank), cash: toPaise(base.cash - before.cash) };
}
const toPaise = (v: number) => Math.round(v * 100) / 100;

/**
 * Ledger rows with running balance for a financial year (key) or a Period. With a category, only that category's
 * entries are listed: the running balance then can't be the account balance, so `byCategory` tells pages to hide it.
 */
export async function ledgerFor(org: { id: number; fyStartMonth: number }, p?: string | Period, categoryId?: number) {
  const period = typeof p === "object" ? p : periodFrom(org, (k) => (k === "fy" ? p : undefined));
  const txns = await db.transaction.findMany({
    where: { orgId: org.id, date: { gte: period.start, lte: period.end }, categoryId },
    include: { category: true },
    orderBy: [{ date: "asc" }, { id: "asc" }],
  });
  const opening = period.openStart ? await openingBeforeAll(org, period, categoryId ? [] : txns) : await openingAsOf(org, period.start);
  const openingDate = !period.openStart ? period.start : txns.length ? fyRange(txns[0].date, org.fyStartMonth).start : null;
  return { fy: period.fy, period, opening, openingDate, byCategory: !!categoryId, ...computeLedger(txns, opening) };
}
