import "server-only";
import { db } from "@/lib/db";
import { payModes } from "@/lib/pay-modes";
import { payModeLabel } from "@/lib/constants";
import { fyOptions, ledgerFor, periodFrom, type Period } from "@/lib/finance-data";
import { fmtDate, fmtDateTime, inr, num, toNum } from "@/lib/format";
import { currentFeePlan } from "@/lib/org";
import type { Feature } from "@/lib/permissions";

/* One builder per report. Each returns the same Report shape, which the report pages render as tables
 * (reports/[key]/page.tsx) and /api/reports/[key] turns into a PDF (src/lib/report-pdf.ts), so the screen and
 * the download always show the same rows for the same filters. */

export type Tone = "green" | "red" | "amber" | "brand" | "violet" | "sky" | "muted" | "ink";
export type Cell = string | number | { text: string; sub?: string; bold?: boolean; tone?: Tone; pill?: Tone };
export type Row = Cell[] | { cells: Cell[]; tone: Tone };
export type Column = { title: string; w: number; align?: "left" | "right" | "center" };
export type Section = { title?: string; columns: Column[]; rows: Row[]; total?: Cell[]; empty: string; note?: string };
export type Tile = { label: string; value: string; tone: Tone; sub?: string };
type Opt = { value: string; label: string };
export type Control =
  | { kind: "period"; fy?: string; fyOptions?: Opt[]; from?: string; to?: string }
  | { kind: "select"; name: string; label: string; value: string; options: Opt[] }
  | { kind: "search"; name: string; value: string; placeholder: string };

export type Report = {
  key: ReportKey;
  title: string;
  /** the period or scope, printed under the title */
  scope: string;
  error?: string;
  filters: string[];
  controls: Control[];
  tiles: Tile[];
  sections: Section[];
  headline?: { value: string; label: string };
  orientation: "portrait" | "landscape";
  filename: string;
  /** other pages / downloads that go with this report (admin-relative hrefs, or /api/… links) */
  links?: { href: string; label: string; download?: boolean }[];
};

type Org = { id: number; slug: string; fyStartMonth: number };
type Get = (k: string) => string | undefined;

/** The reports listed on the Reports page, in order. `feature` is what a user needs to download one outside Reports. */
export const REPORTS = [
  { key: "income-expense", title: "Income vs Expense by Category", hint: "Totals per income and expense category for a period", feature: "finance" },
  { key: "summary", title: "Financial Summary", hint: "Opening balance, income, expense and closing balance", feature: "finance" },
  { key: "fees", title: "Membership Fee Collection", hint: "Paid and not paid dues per fee plan and member", feature: "fees" },
  { key: "events", title: "Event Collection", hint: "Registrations and collections per event", feature: "registrations" },
  { key: "members", title: "Members by Category", hint: "Member counts by category and status", feature: "members" },
  { key: "attendance", title: "Meeting Attendance", hint: "Invited, accepted and attended per meeting", feature: "meetings" },
] as const satisfies readonly { key: string; title: string; hint: string; feature: Feature }[];

/** Finance downloads that are not on the Reports page (Ledger / Income / Expense tabs). */
const EXTRA = { ledger: "finance", income: "finance", expense: "finance" } as const;
export type ReportKey = (typeof REPORTS)[number]["key"] | keyof typeof EXTRA;
export const isReportKey = (k: string): k is ReportKey => REPORTS.some((r) => r.key === k) || k in EXTRA;
export const reportFeature = (k: ReportKey): Feature => (k in EXTRA ? EXTRA[k as keyof typeof EXTRA] : REPORTS.find((r) => r.key === k)!.feature);

const day = (d: Date) => d.toISOString().slice(0, 10);
const money = (v: number) => inr(v);
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "–");
const periodControl = async (org: Org, p: Period): Promise<Control> => ({ kind: "period", fy: p.fy.key, fyOptions: await fyOptions(org), from: p.from, to: p.to });
const periodQs = (p: Period) => (p.custom ? `from=${p.from ?? day(p.start)}&to=${p.to ?? day(p.end)}` : `fy=${p.fy.key}`);

export async function buildReport(key: ReportKey, org: Org, get: Get): Promise<Report> {
  switch (key) {
    case "income-expense":
      return incomeExpense(org, get);
    case "summary":
      return summary(org, get);
    case "fees":
      return fees(org, get);
    case "events":
      return events(org, get);
    case "members":
      return members(org, get);
    case "attendance":
      return attendance(org, get);
    case "ledger":
      return ledger(org, get);
    case "income":
    case "expense":
      return transactions(org, get, key === "income" ? "INCOME" : "EXPENSE");
  }
}

/* ───────── finance ───────── */

async function incomeExpense(org: Org, get: Get): Promise<Report> {
  const p = periodFrom(org, get);
  const l = await ledgerFor(org, p);
  const group = (type: "INCOME" | "EXPENSE") => {
    const m = new Map<string, { n: number; amt: number }>();
    for (const r of l.rows) {
      if (r.type !== type) continue;
      const x = m.get(r.category.name) ?? { n: 0, amt: 0 };
      x.n++;
      x.amt += toNum(r.amount);
      m.set(r.category.name, x);
    }
    return [...m.entries()].sort((a, b) => b[1].amt - a[1].amt);
  };
  const section = (type: "INCOME" | "EXPENSE"): Section => {
    const rows = group(type);
    const total = type === "INCOME" ? l.totals.income : l.totals.expense;
    const tone: Tone = type === "INCOME" ? "green" : "red";
    return {
      title: type === "INCOME" ? "Income" : "Expense",
      columns: [
        { title: "Category", w: 4 },
        { title: "Entries", w: 1, align: "right" },
        { title: "Share", w: 1, align: "right" },
        { title: "Amount", w: 1.6, align: "right" },
      ],
      rows: rows.map(([k, v]) => [k, v.n, pct(v.amt, total), { text: money(v.amt), tone, bold: true }]),
      total: [`Total ${type === "INCOME" ? "income" : "expense"}`, rows.reduce((a, [, v]) => a + v.n, 0), total ? "100%" : "–", { text: money(total), tone, bold: true }],
      empty: type === "INCOME" ? "No income in this period." : "No expenses in this period.",
    };
  };
  const net = l.totals.income - l.totals.expense;
  return {
    key: "income-expense",
    title: "Income vs Expense by Category",
    scope: p.label,
    error: p.error,
    filters: [],
    controls: [await periodControl(org, p)],
    tiles: [
      { label: "Total income", value: money(l.totals.income), tone: "green" },
      { label: "Total expense", value: money(l.totals.expense), tone: "red" },
      { label: net >= 0 ? "Surplus" : "Deficit", value: money(Math.abs(net)), tone: net >= 0 ? "brand" : "amber" },
      { label: "Entries", value: num(l.rows.length), tone: "violet" },
    ],
    sections: [section("INCOME"), section("EXPENSE")],
    headline: { value: money(Math.abs(net)), label: net >= 0 ? "net surplus" : "net deficit" },
    orientation: "portrait",
    filename: `income-vs-expense-${p.custom ? `${day(p.start)}-to-${day(p.end)}` : p.fy.key}`,
    links: [{ href: `finance?${periodQs(p)}`, label: "Finance overview" }],
  };
}

async function summary(org: Org, get: Get): Promise<Report> {
  const p = periodFrom(org, get);
  const l = await ledgerFor(org, p);
  const totals = (type: "INCOME" | "EXPENSE") => {
    const m = new Map<string, number>();
    for (const r of l.rows) if (r.type === type) m.set(r.category.name, (m.get(r.category.name) ?? 0) + toNum(r.amount));
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  };
  const rows: Row[] = [
    { cells: [{ text: "Opening balance", bold: true, sub: `Bank ${money(l.opening.bank)} · Cash ${money(l.opening.cash)}` }, { text: money(l.totals.opening), bold: true }], tone: "muted" },
    ...totals("INCOME").map(([k, v]): Row => [`+ ${k}`, { text: money(v), tone: "green" }]),
    { cells: [{ text: "Total income", bold: true }, { text: money(l.totals.income), bold: true, tone: "green" }], tone: "green" },
    ...totals("EXPENSE").map(([k, v]): Row => [`− ${k}`, { text: money(v), tone: "red" }]),
    { cells: [{ text: "Total expense", bold: true }, { text: money(l.totals.expense), bold: true, tone: "red" }], tone: "red" },
  ];
  return {
    key: "summary",
    title: "Financial Summary",
    scope: p.label,
    error: p.error,
    filters: [],
    controls: [await periodControl(org, p)],
    tiles: [
      { label: "Opening balance", value: money(l.totals.opening), tone: "sky" },
      { label: "Income", value: money(l.totals.income), tone: "green" },
      { label: "Expense", value: money(l.totals.expense), tone: "red" },
      { label: "Closing balance", value: money(l.totals.balance), tone: "brand" },
    ],
    sections: [
      {
        columns: [
          { title: "Particulars", w: 4 },
          { title: "Amount", w: 1.5, align: "right" },
        ],
        rows,
        total: [{ text: "Closing balance", sub: `Bank ${money(l.totals.bank)} · Cash ${money(l.totals.cash)}` }, money(l.totals.balance)],
        empty: "",
      },
    ],
    headline: { value: money(l.totals.balance), label: "closing balance" },
    orientation: "portrait",
    filename: `financial-summary-${p.custom ? `${day(p.start)}-to-${day(p.end)}` : p.fy.key}`,
    links: [{ href: `finance/ledger?${periodQs(p)}`, label: "Full ledger" }],
  };
}

async function ledger(org: Org, get: Get): Promise<Report> {
  const p = periodFrom(org, get);
  const cats = await db.financeCategory.findMany({ where: { orgId: org.id }, orderBy: [{ type: "asc" }, { name: "asc" }] });
  const cat = cats.find((c) => c.id === Number(get("category")));
  const l = await ledgerFor(org, p, cat?.id);
  const cols: Column[] = [
    { title: "#", w: 0.5, align: "center" },
    { title: "Date", w: 1.2 },
    { title: "Ref No.", w: 1.3 },
    { title: "Category", w: 1.8 },
    { title: "Description", w: 3.2 },
    { title: "Income", w: 1.3, align: "right" },
    { title: "Expense", w: 1.3, align: "right" },
    ...(l.byCategory ? [] : [{ title: "Balance", w: 1.4, align: "right" as const }]),
  ];
  const rows: Row[] = l.rows.map((r, i) => [
    i + 1,
    fmtDate(r.date),
    r.refNo,
    r.category.name,
    { text: r.description || r.party || "–", sub: r.description && r.party ? r.party : undefined },
    r.type === "INCOME" ? { text: num(r.amount), tone: "green" } : "–",
    r.type === "EXPENSE" ? { text: num(r.amount), tone: "red" } : "–",
    ...(l.byCategory ? [] : [{ text: num(r.balance), bold: true }]),
  ]);
  if (!l.byCategory) rows.unshift({ cells: ["–", fmtDate(p.start), "–", { text: "Opening Balance", bold: true }, `Bank ${money(l.opening.bank)} · Cash ${money(l.opening.cash)}`, "–", "–", { text: num(l.totals.opening), bold: true }], tone: "muted" });
  const closing = l.rows.length ? toNum(l.rows[l.rows.length - 1].balance) : l.totals.opening;
  return {
    key: "ledger",
    title: "Financial Ledger",
    scope: p.label,
    error: p.error,
    filters: cat ? [`Category: ${cat.name} (${cat.type === "INCOME" ? "income" : "expense"})`] : [],
    controls: [await periodControl(org, p), { kind: "select", name: "category", label: "Category", value: cat ? String(cat.id) : "", options: [{ value: "", label: "All Categories" }, ...cats.map((c) => ({ value: String(c.id), label: `${c.name} (${c.type === "INCOME" ? "Income" : "Expense"})` }))] }],
    tiles: l.byCategory
      ? [
          { label: "Income", value: money(l.totals.income), tone: "green" },
          { label: "Expense", value: money(l.totals.expense), tone: "red" },
          { label: "Entries", value: num(l.rows.length), tone: "violet" },
        ]
      : [
          { label: "Opening balance", value: money(l.totals.opening), tone: "sky" },
          { label: "Income", value: money(l.totals.income), tone: "green" },
          { label: "Expense", value: money(l.totals.expense), tone: "red" },
          { label: "Closing balance", value: money(closing), tone: "brand" },
        ],
    sections: [
      {
        columns: cols,
        rows,
        total: ["", "", "", "", { text: "Total", bold: true }, { text: money(l.totals.income), tone: "green" }, { text: money(l.totals.expense), tone: "red" }, ...(l.byCategory ? [] : [money(closing)])],
        empty: "No entries in this period.",
      },
    ],
    orientation: "landscape",
    filename: `ledger-${p.custom ? `${day(p.start)}-to-${day(p.end)}` : p.fy.key}${cat ? `-${cat.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}` : ""}`,
  };
}

async function transactions(org: Org, get: Get, type: "INCOME" | "EXPENSE"): Promise<Report> {
  const inc = type === "INCOME";
  const p = periodFrom(org, get);
  const cats = await db.financeCategory.findMany({ where: { orgId: org.id, type }, orderBy: { name: "asc" } });
  const cat = cats.find((c) => c.id === Number(get("category")));
  const modes = await payModes(org.id);
  const mode = modes.find((m) => m.code === get("mode"))?.code;
  const search = get("q")?.trim() ?? "";
  const rows = await db.transaction.findMany({
    where: {
      orgId: org.id,
      type,
      date: { gte: p.start, lte: p.end },
      categoryId: cat?.id,
      mode,
      ...(search ? { OR: [{ party: { contains: search } }, { refNo: { contains: search } }, { description: { contains: search } }, { receivedBy: { contains: search } }] } : {}),
    },
    include: { category: true, subCategory: true },
    orderBy: [{ date: "asc" }, { id: "asc" }],
  });
  const sum = (a?: string) => rows.filter((r) => !a || r.account === a).reduce((x, r) => x + toNum(r.amount), 0);
  const tone: Tone = inc ? "green" : "red";
  return {
    key: inc ? "income" : "expense",
    title: inc ? "Income Register" : "Expense Register",
    scope: p.label,
    error: p.error,
    filters: [cat && `Category: ${cat.name}`, mode && `Mode: ${payModeLabel(mode, modes)}`, search && `Search: "${search}"`].filter((x): x is string => !!x),
    controls: [await periodControl(org, p)],
    tiles: [
      { label: inc ? "Total income" : "Total expense", value: money(sum()), tone },
      { label: "Entries", value: num(rows.length), tone: "violet" },
      { label: "Bank", value: money(sum("BANK")), tone: "sky" },
      { label: "Cash", value: money(sum("CASH")), tone: "amber" },
    ],
    sections: [
      {
        columns: [
          { title: "#", w: 0.5, align: "center" },
          { title: "Date", w: 1.2 },
          { title: inc ? "Receipt No." : "Voucher No.", w: 1.4 },
          { title: "Category", w: 1.8 },
          { title: inc ? "Received from / Description" : "Paid to / Description", w: 3.6 },
          { title: "Mode", w: 1.8 },
          { title: "Amount", w: 1.4, align: "right" },
        ],
        rows: rows.map((r, i) => [i + 1, fmtDate(r.date), r.refNo, { text: r.category.name, sub: r.subCategory?.name }, { text: r.party || r.description || "–", sub: r.party && r.description ? r.description : undefined }, { text: payModeLabel(r.mode, modes), sub: r.receivedBy ? `Received by ${r.receivedBy}` : undefined }, { text: num(r.amount), tone, bold: true }]),
        total: ["", "", "", "", { text: "Total", bold: true }, "", { text: money(sum()), tone }],
        empty: `No ${inc ? "income" : "expense"} entries match these filters.`,
      },
    ],
    orientation: "landscape",
    filename: `${inc ? "income" : "expense"}-${p.custom ? `${day(p.start)}-to-${day(p.end)}` : p.fy.key}`,
  };
}

/* ───────── membership fees ───────── */

async function fees(org: Org, get: Get): Promise<Report> {
  const plans = await db.feePlan.findMany({ where: { orgId: org.id }, orderBy: { periodStart: "desc" } });
  const current = await currentFeePlan(org.id);
  const asked = get("plan");
  const plan = asked === "all" ? null : (plans.find((x) => x.id === Number(asked)) ?? (asked ? null : (current ?? plans[0] ?? null)));
  const status = get("status") === "PAID" || get("status") === "UNPAID" ? (get("status") as "PAID" | "UNPAID") : undefined;
  const search = get("q")?.trim() ?? "";
  const groups = await db.memberFee.groupBy({ by: ["feePlanId", "status"], where: { orgId: org.id, feePlanId: plan?.id }, _sum: { amount: true }, _count: true });
  const g = (planId: number, s: string) => groups.find((x) => x.feePlanId === planId && x.status === s);
  const shownPlans = plan ? [plan] : plans;
  let paidN = 0, dueN = 0, paidAmt = 0, dueAmt = 0;
  const planRows: Row[] = shownPlans.map((x) => {
    const pd = g(x.id, "PAID");
    const un = g(x.id, "UNPAID");
    paidN += pd?._count ?? 0;
    dueN += un?._count ?? 0;
    paidAmt += toNum(pd?._sum.amount);
    dueAmt += toNum(un?._sum.amount);
    return [
      { text: x.name, bold: true, sub: `${fmtDate(x.periodStart)} – ${fmtDate(x.periodEnd)} · ${money(toNum(x.amount))}` },
      (pd?._count ?? 0) + (un?._count ?? 0),
      { text: num(pd?._count ?? 0), tone: "green" },
      { text: num(un?._count ?? 0), tone: "red" },
      { text: money(toNum(pd?._sum.amount)), tone: "green", bold: true },
      { text: money(toNum(un?._sum.amount)), tone: "red", bold: true },
    ];
  });
  const sections: Section[] = [
    {
      title: plan ? "Fee plan" : "Fee plans",
      columns: [
        { title: "Plan", w: 3.4 },
        { title: "Members", w: 1, align: "right" },
        { title: "Paid", w: 1, align: "right" },
        { title: "Not Paid", w: 1, align: "right" },
        { title: "Collected", w: 1.5, align: "right" },
        { title: "Outstanding", w: 1.5, align: "right" },
      ],
      rows: planRows,
      total: plan ? undefined : [{ text: "Total", bold: true }, paidN + dueN, paidN, dueN, money(paidAmt), money(dueAmt)],
      empty: "No fee plans yet.",
    },
  ];
  if (plan) {
    const modes = await payModes(org.id);
    const dues = await db.memberFee.findMany({
      where: { orgId: org.id, feePlanId: plan.id, status, ...(search ? { member: { OR: [{ name: { contains: search } }, { membershipCode: { contains: search } }, { mobile: { contains: search } }] } } : {}) },
      include: { member: { select: { name: true, membershipCode: true, mobile: true } } },
      orderBy: [{ status: "asc" }, { member: { membershipCode: "asc" } }],
    });
    sections.push({
      title: `Member dues · ${plan.name}`,
      columns: [
        { title: "#", w: 0.5, align: "center" },
        { title: "Member", w: 3 },
        { title: "Mobile", w: 1.5 },
        { title: "Amount", w: 1.2, align: "right" },
        { title: "Status", w: 1.2, align: "center" },
        { title: "Paid on", w: 1.3 },
        { title: "Mode / Reference", w: 2 },
      ],
      rows: dues.map((d, i) => [
        i + 1,
        { text: d.member.name, bold: true, sub: d.member.membershipCode },
        d.member.mobile,
        money(toNum(d.amount)),
        { text: d.status === "PAID" ? "Paid" : "Not Paid", pill: d.status === "PAID" ? "green" : "red" },
        d.paidOn ? fmtDate(d.paidOn) : "–",
        d.mode ? { text: payModeLabel(d.mode, modes), sub: d.reference ?? undefined } : "–",
      ]),
      total: ["", { text: `${dues.length} member${dues.length === 1 ? "" : "s"}`, bold: true }, "", money(dues.reduce((a, d) => a + toNum(d.amount), 0)), "", "", ""],
      empty: "No member dues match these filters.",
    });
  }
  return {
    key: "fees",
    title: "Membership Fee Collection",
    scope: plan ? `${plan.name} (${fmtDate(plan.periodStart)} – ${fmtDate(plan.periodEnd)})` : "All fee plans",
    filters: [status && `Status: ${status === "PAID" ? "Paid" : "Not Paid"}`, search && `Search: "${search}"`].filter((x): x is string => !!x),
    controls: [
      { kind: "select", name: "plan", label: "Fee Plan", value: plan ? String(plan.id) : "all", options: [{ value: "all", label: "All plans (summary)" }, ...plans.map((x) => ({ value: String(x.id), label: x.name }))] },
      ...(plan
        ? [
            { kind: "select" as const, name: "status", label: "Payment Status", value: status ?? "", options: [{ value: "", label: "All" }, { value: "PAID", label: "Paid" }, { value: "UNPAID", label: "Not Paid" }] },
            { kind: "search" as const, name: "q", value: search, placeholder: "Member name, ID or mobile…" },
          ]
        : []),
    ],
    tiles: [
      { label: "Members billed", value: num(paidN + dueN), tone: "violet" },
      { label: "Paid", value: num(paidN), tone: "green", sub: pct(paidN, paidN + dueN) },
      { label: "Collected", value: money(paidAmt), tone: "brand" },
      { label: "Outstanding", value: money(dueAmt), tone: "red", sub: `${num(dueN)} not paid` },
    ],
    sections,
    headline: { value: money(paidAmt), label: "collected" },
    orientation: "portrait",
    filename: `membership-fees-${plan ? plan.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") : "all-plans"}`,
    links: [{ href: `members${plan ? `?plan=${plan.id}` : ""}`, label: "Members and fees" }],
  };
}

/* ───────── events ───────── */

async function events(org: Org, get: Get): Promise<Report> {
  const p = periodFrom(org, get);
  const all = await db.event.findMany({ where: { orgId: org.id }, orderBy: { fromDate: "desc" }, select: { id: true, name: true, fromDate: true } });
  const event = get("event") ? await db.event.findFirst({ where: { orgId: org.id, id: Number(get("event")) || 0 } }) : null;
  const status = get("status") === "PAID" || get("status") === "UNPAID" || get("status") === "PROOF" ? get("status")! : "";
  const STATUS_LABEL: Record<string, string> = { PAID: "Paid", UNPAID: "Not Paid", PROOF: "Not Paid · screenshot sent" };
  const controls: Control[] = [
    { kind: "select", name: "event", label: "Event", value: event ? String(event.id) : "", options: [{ value: "", label: "All events in period" }, ...all.map((e) => ({ value: String(e.id), label: `${e.name} (${fmtDate(e.fromDate)})` }))] },
  ];

  if (event) {
    const fee = toNum(event.amount);
    const free = fee === 0;
    const search = get("q")?.trim() ?? "";
    const regs = await db.eventRegistration.findMany({
      where: {
        eventId: event.id,
        ...(status === "PROOF" ? { paymentStatus: "UNPAID", referenceNo: { not: null } } : status ? { paymentStatus: status as "PAID" } : {}),
        ...(search ? { member: { OR: [{ name: { contains: search } }, { membershipCode: { contains: search } }, { mobile: { contains: search } }] } } : {}),
      },
      include: { member: { select: { name: true, membershipCode: true, mobile: true } } },
      orderBy: [{ member: { name: "asc" } }],
    });
    const counts = await db.eventRegistration.groupBy({ by: ["paymentStatus"], where: { eventId: event.id }, _count: true });
    const n = (s: string) => counts.find((c) => c.paymentStatus === s)?._count ?? 0;
    const total = n("PAID") + n("UNPAID");
    controls.push(
      ...(free ? [] : [{ kind: "select" as const, name: "status", label: "Payment Status", value: status, options: [{ value: "", label: "All" }, { value: "PAID", label: "Paid" }, { value: "UNPAID", label: "Not Paid" }, { value: "PROOF", label: "Not Paid · screenshot sent" }] }]),
      { kind: "search", name: "q", value: search, placeholder: "Member name, ID or mobile…" },
    );
    const modes = await payModes(org.id);
    return {
      key: "events",
      title: "Event Collection",
      scope: `${event.name} · ${fmtDate(event.fromDate)}${event.toDate.getTime() !== event.fromDate.getTime() ? ` – ${fmtDate(event.toDate)}` : ""}${free ? " · Free" : ` · ${money(fee)} per member`}`,
      filters: [status && `Status: ${STATUS_LABEL[status]}`, search && `Search: "${search}"`].filter((x): x is string => !!x),
      controls,
      tiles: free
        ? [{ label: "Registered", value: num(total), tone: "brand" }]
        : [
            { label: "Registered", value: num(total), tone: "violet" },
            { label: "Paid", value: num(n("PAID")), tone: "green", sub: pct(n("PAID"), total) },
            { label: "Collected", value: money(fee * n("PAID")), tone: "brand" },
            { label: "Outstanding", value: money(fee * n("UNPAID")), tone: "red", sub: `${num(n("UNPAID"))} not paid` },
          ],
      sections: [
        {
          title: "Registrations",
          columns: [
            { title: "#", w: 0.5, align: "center" },
            { title: "Member", w: 3 },
            { title: "Mobile", w: 1.5 },
            ...(free
              ? []
              : [
                  { title: "Status", w: 1.4, align: "center" as const },
                  { title: "Mode / Reference", w: 2 },
                  { title: "Paid on", w: 1.6 },
                ]),
            { title: "Registered on", w: 1.6 },
          ],
          rows: regs.map((r, i) => [
            i + 1,
            { text: r.member.name, bold: true, sub: r.member.membershipCode },
            r.member.mobile,
            ...(free
              ? []
              : [
                  { text: r.paymentStatus === "PAID" ? "Paid" : "Not Paid", pill: (r.paymentStatus === "PAID" ? "green" : "red") as Tone, sub: r.paymentStatus === "UNPAID" && r.referenceNo ? `${r.proofFileId ? "Screenshot sent" : "Payment details sent"} – check` : undefined },
                  r.mode || r.referenceNo ? { text: r.mode ? payModeLabel(r.mode, modes) : "UPI", sub: r.referenceNo ? `Ref ${r.referenceNo}` : undefined } : "–",
                  r.paidAt ? fmtDateTime(r.paidAt) : "–",
                ]),
            fmtDateTime(r.registeredAt),
          ]),
          empty: "No registrations match these filters.",
        },
      ],
      headline: free ? { value: num(total), label: "registered" } : { value: money(fee * n("PAID")), label: "collected" },
      orientation: "landscape",
      filename: `event-collection-${(event.code || event.name).toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
      links: [{ href: `events/${event.id}`, label: "Open event" }],
    };
  }

  const list = await db.event.findMany({
    where: { orgId: org.id, fromDate: { gte: p.start, lte: p.end } },
    orderBy: { fromDate: "asc" },
    include: { registrations: { where: { deactivatedAt: null }, select: { paymentStatus: true, referenceNo: true } } },
  });
  let reg = 0, paid = 0, unpaid = 0, collected = 0, outstanding = 0;
  const rows: Row[] = list.map((e) => {
    const fee = toNum(e.amount);
    const pd = e.registrations.filter((r) => r.paymentStatus === "PAID").length;
    const un = e.registrations.length - pd;
    const sent = e.registrations.filter((r) => r.paymentStatus === "UNPAID" && r.referenceNo).length;
    reg += e.registrations.length;
    if (fee) {
      paid += pd;
      unpaid += un;
      collected += fee * pd;
      outstanding += fee * un;
    }
    return [
      { text: e.name, bold: true, sub: `${fmtDate(e.fromDate)} · ${fee ? `${money(fee)} per member` : "Free"}` },
      e.registrations.length,
      fee ? { text: num(pd), tone: "green" } : "–",
      fee ? { text: num(un), tone: "red", sub: sent ? `${sent} screenshot${sent === 1 ? "" : "s"} to check` : undefined } : "–",
      fee ? { text: money(fee * pd), tone: "green", bold: true } : "Free",
      fee ? { text: money(fee * un), tone: "red" } : "–",
    ];
  });
  controls.unshift(await periodControl(org, p));
  return {
    key: "events",
    title: "Event Collection",
    scope: p.label,
    error: p.error,
    filters: [],
    controls,
    tiles: [
      { label: "Events", value: num(list.length), tone: "violet" },
      { label: "Registrations", value: num(reg), tone: "sky" },
      { label: "Collected", value: money(collected), tone: "green", sub: `${num(paid)} paid` },
      { label: "Outstanding", value: money(outstanding), tone: "red", sub: `${num(unpaid)} not paid` },
    ],
    sections: [
      {
        columns: [
          { title: "Event", w: 3.4 },
          { title: "Registered", w: 1.1, align: "right" },
          { title: "Paid", w: 1, align: "right" },
          { title: "Not Paid", w: 1.3, align: "right" },
          { title: "Collected", w: 1.5, align: "right" },
          { title: "Outstanding", w: 1.5, align: "right" },
        ],
        rows,
        total: [{ text: "Total", bold: true }, reg, paid, unpaid, money(collected), money(outstanding)],
        empty: "No events in this period.",
      },
    ],
    headline: { value: money(collected), label: "collected" },
    orientation: "portrait",
    filename: `event-collection-${p.custom ? `${day(p.start)}-to-${day(p.end)}` : p.fy.key}`,
    links: [{ href: "events", label: "All events" }],
  };
}

/* ───────── members ───────── */

const MEMBER_STATUS = { ACTIVE: "Active", PENDING: "Pending", EXPIRED: "Expired", INACTIVE: "Inactive" } as const;

async function members(org: Org, get: Get): Promise<Report> {
  const status = (Object.keys(MEMBER_STATUS) as (keyof typeof MEMBER_STATUS)[]).find((s) => s === get("status"));
  const cats = await db.memberCategory.findMany({ where: { orgId: org.id }, orderBy: { name: "asc" } });
  const cat = cats.find((c) => c.id === Number(get("category")));
  const groups = await db.member.groupBy({ by: ["status", "categoryId"], where: { orgId: org.id, status, categoryId: cat?.id }, _count: true });
  const byCat = new Map<string, Record<string, number>>();
  const order = [...cats.map((c) => c.name), "Uncategorised"];
  for (const x of groups) {
    const k = cats.find((c) => c.id === x.categoryId)?.name ?? "Uncategorised";
    const r = byCat.get(k) ?? {};
    r[x.status] = (r[x.status] ?? 0) + x._count;
    byCat.set(k, r);
  }
  const keys = [...byCat.keys()].sort((a, b) => order.indexOf(a) - order.indexOf(b));
  const tot = (s?: string) => groups.filter((x) => !s || x.status === s).reduce((a, x) => a + x._count, 0);
  const qs = new URLSearchParams(Object.entries({ status: status ?? "", category: cat ? String(cat.id) : "" }).filter(([, v]) => v)).toString();
  return {
    key: "members",
    title: "Members by Category",
    scope: `As of ${fmtDate(new Date())}`,
    filters: [status && `Status: ${MEMBER_STATUS[status]}`, cat && `Category: ${cat.name}`].filter((x): x is string => !!x),
    controls: [
      { kind: "select", name: "status", label: "Member Status", value: status ?? "", options: [{ value: "", label: "All" }, ...Object.entries(MEMBER_STATUS).map(([value, label]) => ({ value, label }))] },
      { kind: "select", name: "category", label: "Category", value: cat ? String(cat.id) : "", options: [{ value: "", label: "All Categories" }, ...cats.map((c) => ({ value: String(c.id), label: c.name }))] },
    ],
    tiles: [
      { label: "Members", value: num(tot()), tone: "brand" },
      { label: "Active", value: num(tot("ACTIVE")), tone: "green" },
      { label: "Pending", value: num(tot("PENDING")), tone: "amber" },
      { label: "Expired / Inactive", value: num(tot("EXPIRED") + tot("INACTIVE")), tone: "red" },
    ],
    sections: [
      {
        columns: [
          { title: "Category", w: 3.4 },
          { title: "Active", w: 1, align: "right" },
          { title: "Pending", w: 1, align: "right" },
          { title: "Expired", w: 1, align: "right" },
          { title: "Inactive", w: 1, align: "right" },
          { title: "Total", w: 1, align: "right" },
        ],
        rows: keys.map((k) => {
          const r = byCat.get(k)!;
          const sum = Object.values(r).reduce((a, b) => a + b, 0);
          return [{ text: k, bold: true }, r.ACTIVE ?? 0, r.PENDING ?? 0, r.EXPIRED ?? 0, r.INACTIVE ?? 0, { text: num(sum), bold: true }];
        }),
        total: [{ text: "Total", bold: true }, tot("ACTIVE"), tot("PENDING"), tot("EXPIRED"), tot("INACTIVE"), tot()],
        empty: "No members match these filters.",
      },
    ],
    headline: { value: num(tot()), label: tot() === 1 ? "member" : "members" },
    orientation: "portrait",
    filename: "members-by-category",
    links: [
      { href: `members${qs ? `?${qs}` : ""}`, label: "Member list" },
      { href: `/api/members-pdf?org=${org.slug}${qs ? `&${qs}` : ""}`, label: "Member directory PDF (with photos)", download: true },
    ],
  };
}

/* ───────── meetings ───────── */

async function attendance(org: Org, get: Get): Promise<Report> {
  const p = periodFrom(org, get);
  const committees = await db.committee.findMany({ where: { orgId: org.id }, orderBy: { name: "asc" }, select: { id: true, name: true } });
  const c = get("committee");
  const committee = committees.find((x) => String(x.id) === c);
  const meetings = await db.meeting.findMany({
    where: { orgId: org.id, status: "COMPLETED", date: { gte: p.start, lte: p.end }, committeeId: c === "general" ? null : committee?.id },
    include: { committee: { select: { name: true } }, invitees: { select: { attended: true, response: true } } },
    orderBy: { date: "asc" },
  });
  let inv = 0, acc = 0, att = 0;
  const rows: Row[] = meetings.map((m) => {
    const a = m.invitees.filter((i) => i.response === "ACCEPTED").length;
    const t = m.invitees.filter((i) => i.attended).length;
    inv += m.invitees.length;
    acc += a;
    att += t;
    return [{ text: m.title, bold: true, sub: m.committee?.name ?? "General Body" }, fmtDate(m.date), m.invitees.length, a, { text: num(t), bold: true }, { text: pct(t, m.invitees.length), tone: "brand" }];
  });
  return {
    key: "attendance",
    title: "Meeting Attendance",
    scope: p.label,
    error: p.error,
    filters: [c === "general" ? "General Body meetings" : committee ? `Committee: ${committee.name}` : ""].filter(Boolean),
    controls: [
      await periodControl(org, p),
      { kind: "select", name: "committee", label: "Committee", value: c === "general" ? "general" : committee ? String(committee.id) : "", options: [{ value: "", label: "All meetings" }, { value: "general", label: "General Body" }, ...committees.map((x) => ({ value: String(x.id), label: x.name }))] },
    ],
    tiles: [
      { label: "Meetings held", value: num(meetings.length), tone: "violet" },
      { label: "Invited", value: num(inv), tone: "sky" },
      { label: "Attended", value: num(att), tone: "green" },
      { label: "Average attendance", value: pct(att, inv), tone: "brand" },
    ],
    sections: [
      {
        columns: [
          { title: "Meeting", w: 3.6 },
          { title: "Date", w: 1.3 },
          { title: "Invited", w: 1, align: "right" },
          { title: "Accepted", w: 1, align: "right" },
          { title: "Attended", w: 1, align: "right" },
          { title: "Attendance", w: 1.1, align: "right" },
        ],
        rows,
        total: [{ text: "Total", bold: true }, "", inv, acc, att, pct(att, inv)],
        empty: "No completed meetings in this period.",
      },
    ],
    headline: { value: pct(att, inv), label: "average attendance" },
    orientation: "portrait",
    filename: `meeting-attendance-${p.custom ? `${day(p.start)}-to-${day(p.end)}` : p.fy.key}`,
    links: [{ href: `meetings?status=COMPLETED&from=${day(p.start)}&to=${day(p.end)}`, label: "Completed meetings" }],
  };
}

