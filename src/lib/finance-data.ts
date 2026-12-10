import "server-only";
import { db } from "@/lib/db";
import { computeLedger, fyFromKey, fyRange } from "@/lib/domain";
import { addMonths, todayUTC } from "@/lib/format";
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

export async function ledgerFor(org: { id: number; fyStartMonth: number }, fyKey?: string) {
  const fy = fyFromKey(fyKey, org.fyStartMonth, todayUTC());
  const [txns, opening] = await Promise.all([
    db.transaction.findMany({
      where: { orgId: org.id, date: { gte: fy.start, lte: fy.end } },
      include: { category: true },
      orderBy: [{ date: "asc" }, { id: "asc" }],
    }),
    fyOpening(org.id, fy.start),
  ]);
  return { fy, opening, ...computeLedger(txns, opening) };
}
