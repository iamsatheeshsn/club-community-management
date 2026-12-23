import "server-only";
import type { ActivityKind } from "@/lib/activity";
import { db } from "@/lib/db";
import { INCLUDE_DEACTIVATED } from "@/lib/deactivate";
import { fyRange } from "@/lib/domain";
import { todayUTC } from "@/lib/format";
import { modeAccount } from "@/lib/pay-modes";
import type { TxnSource, TxnType } from "@/generated/prisma/client";

/** Adds an entry to the club's Activity Log. `by` is the name of the admin user (or member, with role "member") who did it. */
export async function logActivity(orgId: number, kind: ActivityKind, message: string, by: string, role: "admin" | "member" = "admin") {
  await db.activity.create({ data: { orgId, kind, message: message.slice(0, 250), actor: by.slice(0, 120), actorRole: role } }).catch(() => null);
}

/** Next receipt (RCPT-1234) or voucher (VCH-0123) number for the org. */
export async function nextRefNo(orgId: number, type: TxnType) {
  const prefix = type === "INCOME" ? "RCPT-" : "VCH-";
  const recent = await db.transaction.findMany({
    where: { orgId, type, refNo: { startsWith: prefix }, ...INCLUDE_DEACTIVATED }, // never reuse a deactivated entry's number
    select: { refNo: true },
    orderBy: { id: "desc" },
    take: 200,
  });
  const max = recent.reduce((m, r) => Math.max(m, Number(r.refNo.slice(prefix.length)) || 0), type === "INCOME" ? 1000 : 0);
  return `${prefix}${String(max + 1).padStart(4, "0")}`;
}

export async function categoryId(orgId: number, type: TxnType, name: string) {
  const c = await db.financeCategory.upsert({
    where: { orgId_type_name: { orgId, type, name } },
    update: {},
    create: { orgId, type, name },
  });
  return c.id;
}

/** Creates the income transaction for a confirmed fee / event / contribution payment. */
export async function postAutoIncome(p: {
  orgId: number;
  date: Date;
  categoryName: string;
  party: string;
  memberId: number;
  amount: number;
  mode: string;
  description: string;
  source: TxnSource;
  sourceId: number;
  by: string;
}) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const t = await db.transaction.create({
        data: {
          orgId: p.orgId,
          type: "INCOME",
          date: p.date,
          refNo: await nextRefNo(p.orgId, "INCOME"),
          categoryId: await categoryId(p.orgId, "INCOME", p.categoryName),
          party: p.party,
          memberId: p.memberId,
          amount: p.amount,
          mode: p.mode,
          account: await modeAccount(p.orgId, p.mode),
          description: p.description,
          source: p.source,
          sourceId: p.sourceId,
          createdBy: p.by,
        },
      });
      return t.id;
    } catch (e) {
      if ((e as { code?: string }).code !== "P2002" || attempt === 2) throw e;
    }
  }
  return null;
}

/** Deactivates a linked income/expense entry (kept in the database, left out of totals and reports). */
export async function removeTransaction(orgId: number, id: number | null | undefined, at = new Date()) {
  if (!id) return;
  await db.transaction.updateMany({ where: { id, orgId, deactivatedAt: null }, data: { deactivatedAt: at } });
}

/** Fee plan whose period covers today (latest first), falling back to the most recent plan. */
export async function currentFeePlan(orgId: number) {
  const today = todayUTC();
  return (
    (await db.feePlan.findFirst({ where: { orgId, periodStart: { lte: today }, periodEnd: { gte: today } }, orderBy: { periodStart: "desc" } })) ??
    (await db.feePlan.findFirst({ where: { orgId }, orderBy: { periodStart: "desc" } }))
  );
}

export async function openingFor(orgId: number, fyStart: Date) {
  const ob = await db.openingBalance.findUnique({ where: { orgId_fyStart: { orgId, fyStart } } });
  return { bank: Number(ob?.bank ?? 0), cash: Number(ob?.cash ?? 0) };
}

/** Opening balance for an FY = stored opening (if set) else carried forward from all earlier transactions. */
export async function fyOpening(orgId: number, fyStart: Date) {
  const stored = await db.openingBalance.findUnique({ where: { orgId_fyStart: { orgId, fyStart } } });
  if (stored) return { bank: Number(stored.bank), cash: Number(stored.cash) };
  const earliest = await db.openingBalance.findFirst({ where: { orgId, fyStart: { lt: fyStart } }, orderBy: { fyStart: "desc" } });
  const base = { bank: Number(earliest?.bank ?? 0), cash: Number(earliest?.cash ?? 0) };
  const sums = await db.transaction.groupBy({
    by: ["type", "account"],
    where: { orgId, date: { lt: fyStart, gte: earliest?.fyStart } },
    _sum: { amount: true },
  });
  for (const s of sums) {
    const v = Number(s._sum.amount ?? 0) * (s.type === "INCOME" ? 1 : -1);
    if (s.account === "BANK") base.bank += v;
    else base.cash += v;
  }
  return base;
}

export function currentFy(org: { fyStartMonth: number }) {
  return fyRange(todayUTC(), org.fyStartMonth);
}

/** Splits a membership ID into its prefix and running number: "GM97-012" → ["GM97-", "012"], "DEM7" → ["DEM", "7"]. */
export function splitMembershipCode(code: string): [prefix: string, digits: string] {
  const m = code.match(/^(.*?)(\d+)$/);
  return m ? [m[1], m[2]] : [code, ""];
}

/** Next membership ID with the same prefix as the club's latest member, e.g. GM97-013 after GM97-012. */
export async function nextMembershipCode(orgId: number, prefix: string, width = 3) {
  const all = await db.member.findMany({ where: { orgId, membershipCode: { startsWith: prefix } }, select: { membershipCode: true } });
  const max = all.reduce((m, r) => {
    const rest = r.membershipCode.slice(prefix.length);
    return /^\d+$/.test(rest) ? Math.max(m, Number(rest)) : m; // "GM" must not read "GM97-001" as number 97
  }, 0);
  return `${prefix}${String(max + 1).padStart(width, "0")}`;
}
