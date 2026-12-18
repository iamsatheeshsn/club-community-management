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
};

/**
 * The period a finance page or report shows: the chosen financial year, or From / To when given (either one alone
 * runs to / from the end of that year). From later than To is rejected with a message and the year is used.
 */
export function periodFrom(org: { fyStartMonth: number }, get: (k: string) => string | undefined): Period {
  const fy = fyFromKey(get("fy"), org.fyStartMonth, todayUTC());
  const fromS = get("from")?.trim();
  const toS = get("to")?.trim();
  const from = parseDateInput(fromS);
  const to = parseDateInput(toS);
  if (from && to && from > to) return { fy, start: fy.start, end: fy.end, custom: false, error: "From Date cannot be later than To Date. Showing the whole financial year instead.", label: `FY ${fy.label}` };
  if (!from && !to) return { fy, start: fy.start, end: fy.end, custom: false, label: `FY ${fy.label}` };
  const start = from ?? fy.start;
  const end = to ?? fy.end;
  return { fy, start, end, from: from ? fromS : undefined, to: to ? toS : undefined, custom: true, label: `${fmtDate(start)} – ${fmtDate(end)}` };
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
 * Ledger rows with running balance for a financial year (key) or a Period. With a category, only that category's
 * entries are listed: the running balance then can't be the account balance, so `byCategory` tells pages to hide it.
 */
export async function ledgerFor(org: { id: number; fyStartMonth: number }, p?: string | Period, categoryId?: number) {
  const period = typeof p === "object" ? p : periodFrom(org, (k) => (k === "fy" ? p : undefined));
  const [txns, opening] = await Promise.all([
    db.transaction.findMany({
      where: { orgId: org.id, date: { gte: period.start, lte: period.end }, categoryId },
      include: { category: true },
      orderBy: [{ date: "asc" }, { id: "asc" }],
    }),
    openingAsOf(org, period.start),
  ]);
  return { fy: period.fy, period, opening, byCategory: !!categoryId, ...computeLedger(txns, opening) };
}
