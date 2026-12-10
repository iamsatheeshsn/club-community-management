import { db } from "@/lib/db";
import { getOrgSession } from "@/lib/auth/session";
import { fmtDate, fmtDateTime, toNum } from "@/lib/format";
import { payModeLabel } from "@/lib/constants";
import { computeLedger, fyFromKey } from "@/lib/domain";
import { fyOpening } from "@/lib/org";
import type { Prisma } from "@/generated/prisma/client";

function csv(rows: (string | number | null | undefined)[][]) {
  const esc = (v: string | number | null | undefined) => {
    const s = v === null || v === undefined ? "" : String(v);
    // neutralise spreadsheet formula injection
    const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
    return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return "﻿" + rows.map((r) => r.map(esc).join(",")).join("\r\n");
}

// CSV exports for org admins. ?org=<slug> must match the signed-in admin's organization.
export async function GET(req: Request, ctx: RouteContext<"/api/export/[kind]">) {
  const { kind } = await ctx.params;
  const url = new URL(req.url);
  const s = await getOrgSession();
  const org = s ? await db.organization.findUnique({ where: { id: s.orgId } }) : null;
  if (!s || !org || org.slug !== url.searchParams.get("org")) return new Response("Unauthorized", { status: 401 });
  const q = (k: string) => url.searchParams.get(k) || undefined;
  let rows: (string | number | null | undefined)[][] = [];
  let name = kind;

  if (kind === "members") {
    const search = q("q");
    const where: Prisma.MemberWhereInput = {
      orgId: org.id,
      status: q("status") as "ACTIVE" | undefined,
      categoryId: Number(q("category")) || undefined,
      ...(search ? { OR: [{ name: { contains: search } }, { membershipCode: { contains: search } }, { mobile: { contains: search } }] } : {}),
    };
    const members = await db.member.findMany({ where, include: { category: true }, orderBy: { membershipCode: "asc" } });
    rows = [["Member ID", "Name", "Mobile", "WhatsApp", "Email", "Category", "Status", "Valid Till", "Blood Group", "Locality", "Occupation"]];
    for (const m of members) rows.push([m.membershipCode, m.name, m.mobile, m.whatsapp, m.email, m.category?.name, m.status, fmtDate(m.validTill), m.bloodGroup, m.locality, m.occupation]);
  } else if (kind === "ledger" || kind === "income" || kind === "expense") {
    const fy = fyFromKey(q("fy"), org.fyStartMonth, new Date());
    const type = kind === "income" ? "INCOME" : kind === "expense" ? "EXPENSE" : undefined;
    const txns = await db.transaction.findMany({
      where: { orgId: org.id, type, date: { gte: fy.start, lte: fy.end } },
      include: { category: true },
      orderBy: [{ date: "asc" }, { id: "asc" }],
    });
    if (kind === "ledger") {
      const l = computeLedger(txns, await fyOpening(org.id, fy.start));
      rows = [["Date", "Ref No", "Category", "Description", "Party", "Mode", "Income", "Expense", "Balance"], ["", "", "Opening Balance", "", "", "", "", "", l.totals.opening]];
      for (const t of l.rows) rows.push([fmtDate(t.date), t.refNo, t.category.name, t.description, t.party, payModeLabel(t.mode), t.type === "INCOME" ? toNum(t.amount) : "", t.type === "EXPENSE" ? toNum(t.amount) : "", t.balance]);
    } else {
      rows = [["Date", kind === "income" ? "Receipt No" : "Voucher No", "Category", "Description", kind === "income" ? "Paid From" : "Paid To", "Mode", "Amount"]];
      for (const t of txns) rows.push([fmtDate(t.date), t.refNo, t.category.name, t.description, t.party, payModeLabel(t.mode), toNum(t.amount)]);
    }
    name = `${kind}-${fy.key}`;
  } else if (kind === "registrations") {
    const event = await db.event.findFirst({ where: { id: Number(q("event")) || 0, orgId: org.id } });
    if (!event) return new Response("Not found", { status: 404 });
    const regs = await db.eventRegistration.findMany({ where: { eventId: event.id }, include: { member: true }, orderBy: { registeredAt: "asc" } });
    rows = [["Member ID", "Member Name", "Mobile", "Payment Status", "Payment Mode", "Reference No", "Registered On", "Paid At"]];
    for (const r of regs) rows.push([r.member.membershipCode, r.member.name, r.member.mobile, r.paymentStatus, payModeLabel(r.mode), r.referenceNo, fmtDateTime(r.registeredAt), r.paidAt ? fmtDateTime(r.paidAt) : ""]);
    name = `registrations-${event.code || event.id}`;
  } else {
    return new Response("Unknown export", { status: 404 });
  }

  return new Response(csv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${org.slug}-${name}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
