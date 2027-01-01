import Link from "next/link";
import { notFound } from "next/navigation";
import { Ban, Banknote, Download, Landmark, Paperclip, Pencil, Plus, Receipt, TrendingDown, TrendingUp } from "lucide-react";
import { DeactivatedBanner, DeactivatedTag, DeactivatedToggle, ReactivateButton, showingDeactivated } from "@/components/deactivated";
import { InlineAction } from "@/components/form";
import { FilterBar, FilterSelect, Pagination, pageOf, sp, type SP } from "@/components/list-tools";
import { Card, EmptyState, LinkButton, MiniStat, Notice, PageHeader, Pill, Table, Td, Th } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { payModeLabel } from "@/lib/constants";
import { db } from "@/lib/db";
import { modeChoices, payModes } from "@/lib/pay-modes";
import { INCLUDE_DEACTIVATED, ONLY_DEACTIVATED } from "@/lib/deactivate";
import { isMembershipFee } from "@/lib/fee-match";
import { dateInput, fmtDate, inr, num, toNum, todayUTC } from "@/lib/format";
import { tabFyOptions, tabPeriod } from "@/lib/finance-data";
import { PeriodFields } from "@/components/period-fields";
import { nextRefNo } from "@/lib/org";
import { fileUrl } from "@/lib/storage";
import { deleteTransaction, saveTransaction } from "@/server/finance";
import type { Prisma } from "@/generated/prisma/client";
import { TxnForm, type TxnMember } from "./txn-form";
import { TxnView } from "./txn-view";

type T = "INCOME" | "EXPENSE";
const seg = (t: T) => (t === "INCOME" ? "income" : "expense");
const memberPick = { select: { id: true, name: true, membershipCode: true, photoFileId: true } } as const;
/** What else changes when an entry that came from a payment is deactivated. */
const SOURCE_UNDONE: Record<string, string> = {
  MEMBERSHIP_FEE: "The member’s membership fee goes back to Not Paid.",
  CONTRIBUTION: "The member’s contribution is deactivated with it. You can reactivate both later.",
  EVENT: "The member’s event registration goes back to Not Paid.",
};
const SOURCE_FIXED: Record<string, string> = {
  MEMBERSHIP_FEE: "This income is a member’s membership fee. You can correct the receipt number, date, category, mode, receiver and description; the date and mode are updated in the fee too. If the member or the amount is wrong, deactivate this entry and add it again.",
  CONTRIBUTION: "This income is a member’s contribution. You can correct the receipt number, date, category, mode, receiver and description; the date and mode are updated in the contribution too. If the member or the amount is wrong, deactivate this entry and add it again as income.",
  EVENT: "This income is a member’s event payment. You can correct the receipt number, date, category, mode, receiver and description; the date and mode are updated in the registration too. If the member or the amount is wrong, deactivate this entry and record it again.",
};

export async function TxnListPage({ slug, type, q }: { slug: string; type: T; q: SP }) {
  const { org, can } = await requireOrgAdmin(slug, "finance");
  const inc = type === "INCOME";
  const base = `/o/${slug}/admin/finance/${seg(type)}`;
  const { period, fy } = tabPeriod(org, (k) => sp(q, k));
  const cat = Number(sp(q, "category")) || undefined;
  const mode = sp(q, "mode");
  const search = sp(q, "q") ?? "";
  const off = showingDeactivated(q);
  const where: Prisma.TransactionWhereInput = {
    orgId: org.id,
    type,
    date: { gte: period.start, lte: period.end },
    categoryId: cat,
    mode: mode || undefined,
    ...(search ? { OR: [{ party: { contains: search } }, { refNo: { contains: search } }, { description: { contains: search } }, { receivedBy: { contains: search } }] } : {}),
  };
  // the list shows deactivated entries when switched; the totals above it are always the active ones
  const listWhere: Prisma.TransactionWhereInput = { ...where, ...(off ? ONLY_DEACTIVATED : {}) };
  const { page, size, skip, take } = pageOf(q, 10);
  const [opts, categories, total, rows, sums, offCount] = await Promise.all([
    tabFyOptions(org),
    db.financeCategory.findMany({ where: { orgId: org.id, type }, orderBy: { name: "asc" } }),
    db.transaction.count({ where: listWhere }),
    db.transaction.findMany({ where: listWhere, include: { category: true, subCategory: true, member: memberPick }, orderBy: [{ date: "desc" }, { id: "desc" }], skip, take }),
    db.transaction.groupBy({ by: ["account"], where, _sum: { amount: true }, _count: true }),
    db.transaction.count({ where: { orgId: org.id, type, ...ONLY_DEACTIVATED } }),
  ]);
  const modes = await payModes(org.id);
  const sum = (a?: string) => sums.filter((s) => !a || s.account === a).reduce((x, s) => x + toNum(s._sum.amount), 0);
  const count = sums.reduce((x, s) => x + s._count, 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MiniStat icon={inc ? TrendingUp : TrendingDown} tone={inc ? "green" : "rose"} label={inc ? "Total Income" : "Total Expense"} value={inr(sum())} sub={period.label} />
        <MiniStat icon={Receipt} tone="violet" label="Entries" value={count} />
        <MiniStat icon={Landmark} tone="sky" label="Bank" value={inr(sum("BANK"))} />
        <MiniStat icon={Banknote} tone="amber" label="Cash" value={inr(sum("CASH"))} />
      </div>
      <Card>
        <FilterBar
          base={base}
          q={search}
          qPlaceholder={inc ? "Search received from, receipt no…" : "Search paid to, voucher no…"}
          extra={
            <div className="ml-auto flex flex-wrap gap-2">
              {can("finance:delete") && <DeactivatedToggle base={base} showing={off} count={offCount} />}
              <a
                href={`/api/reports/${seg(type)}?${new URLSearchParams(Object.entries({ org: slug, fy, from: period.from ?? "", to: period.to ?? "", category: cat ? String(cat) : "", mode: mode ?? "", q: search }).filter(([, v]) => v))}`}
                className="flex h-9 items-center gap-2 rounded-xl border border-line bg-white px-3 text-sm font-semibold hover:bg-slate-50"
              >
                <Download className="h-4 w-4" /> Download PDF
              </a>
              {can("finance:create") && (
                <LinkButton href={`${base}/new`}>
                  <Plus className="h-4 w-4" /> Add {inc ? "Income" : "Expense"}
                </LinkButton>
              )}
            </div>
          }
        >
          {off && <input type="hidden" name="deactivated" value="1" />}
          <PeriodFields fy={fy} fyOptions={opts} from={period.from} to={period.to} />
          <FilterSelect name="category" label="Category" value={sp(q, "category")} options={[{ value: "", label: "All Categories" }, ...categories.map((c) => ({ value: String(c.id), label: c.name }))]} />
          <FilterSelect
            name="mode"
            label="Mode"
            value={mode}
            options={[{ value: "", label: "All Modes" }, ...modes.map((m) => ({ value: m.code, label: m.name }))]}
          />
        </FilterBar>
        {off && <DeactivatedBanner what={inc ? "income entries" : "expense entries"} base={base} />}
        <div className="p-4">
          {period.error && <div className="mb-3"><Notice tone="red">{period.error}</Notice></div>}
          {rows.length === 0 ? (
            <EmptyState icon={Receipt} title={`No ${off ? "deactivated " : ""}${inc ? "income" : "expense"} records`} text="Try a different financial year, dates or filter." />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>{inc ? "Receipt No." : "Voucher No."}</Th>
                  <Th>Date</Th>
                  <Th>Category</Th>
                  <Th>{inc ? "Received From" : "Paid To"}</Th>
                  <Th>Description</Th>
                  <Th>Mode</Th>
                  <Th className="text-right">Amount (₹)</Th>
                  <Th className="text-right">Actions</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/60">
                    <Td className="whitespace-nowrap font-semibold text-brand-700">
                      {r.refNo}
                      {off && <span className="mt-1 block"><DeactivatedTag at={r.deactivatedAt} /></span>}
                    </Td>
                    <Td className="whitespace-nowrap">{fmtDate(r.date)}</Td>
                    <Td>
                      {r.category.name}
                      {r.subCategory && <span className="block text-xs text-muted">{r.subCategory.name}</span>}
                    </Td>
                    <Td className="font-medium">{r.party}</Td>
                    <Td className="text-muted">
                      <div className="line-clamp-2 min-w-[150px] max-w-[260px]" title={r.description ?? undefined}>
                        {r.description}
                      </div>
                    </Td>
                    <Td>
                      <Pill tone={r.account === "CASH" ? "amber" : "blue"} className="whitespace-nowrap">{payModeLabel(r.mode, modes)}</Pill>
                      {r.receivedBy && <span className="mt-1 block max-w-[170px] text-xs text-muted">Received by {r.receivedBy}</span>}
                    </Td>
                    <Td className={`text-right font-bold ${inc ? "text-emerald-700" : "text-rose-600"}`}>{num(r.amount)}</Td>
                    <Td>
                      <div className="flex items-center justify-end gap-1">
                        {r.attachmentFileId && (
                          <a href={fileUrl(r.attachmentFileId)!} target="_blank" className="rounded-lg p-1.5 text-muted hover:bg-slate-100" title="Attachment">
                            <Paperclip className="h-4 w-4" />
                          </a>
                        )}
                        <TxnView r={r} mode={payModeLabel(r.mode, modes)} memberHref={r.member && can("members:view") ? `/o/${slug}/admin/members/${r.member.id}` : undefined} />
                        {off ? (
                          can("finance:delete") &&
                          (r.source === "MANUAL" || r.source === "CONTRIBUTION" ? (
                            <ReactivateButton slug={slug} kind="transaction" id={r.id} compact />
                          ) : (
                            <span className="whitespace-nowrap text-xs text-muted" title="This income came from a member’s payment. Record that payment again to bring the money back, or reactivate its registration or event.">Automatic entry</span>
                          ))
                        ) : (
                          <>
                            {can("finance:edit") && (
                              <Link href={`${base}/${r.id}/edit`} className="rounded-lg p-1.5 text-muted hover:bg-slate-100 hover:text-ink" title="Edit" aria-label="Edit">
                                <Pencil className="h-4 w-4" />
                              </Link>
                            )}
                            {can("finance:delete") && (
                              <InlineAction action={deleteTransaction.bind(null, slug)} hidden={{ id: r.id }} confirm={r.source === "MANUAL" ? `Deactivate ${r.refNo}? It leaves the totals and reports but is kept, and you can reactivate it later.` : `Deactivate ${r.refNo}? It leaves the totals and reports. ${SOURCE_UNDONE[r.source]}`} btn="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50" title="Deactivate">
                                <Ban className="h-4 w-4" />
                              </InlineAction>
                            )}
                          </>
                        )}
                      </div>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </div>
        <Pagination base={base} params={q} total={total} page={page} size={size} />
      </Card>
    </div>
  );
}

export async function TxnEditPage({ slug, type, id }: { slug: string; type: T; id?: number }) {
  const { org } = await requireOrgAdmin(slug, id ? "finance:edit" : "finance:create", "page");
  const inc = type === "INCOME";
  const base = `/o/${slug}/admin/finance/${seg(type)}`;
  const t = id ? await db.transaction.findFirst({ where: { id, orgId: org.id, type } }) : null;
  if (id && !t) notFound();
  const linked = !!t && t.source !== "MANUAL";
  // what the entry already has stays on offer, even if it was deactivated in Settings since then
  const orCurrent = (current: number | null | undefined) => ({ OR: [{ deactivatedAt: null }, ...(current ? [{ id: current }] : [])] });
  const [categories, members, plans, modes] = await Promise.all([
    db.financeCategory.findMany({
      where: { orgId: org.id, type, ...INCLUDE_DEACTIVATED, ...orCurrent(t?.categoryId) },
      orderBy: { name: "asc" },
      select: { id: true, name: true, subCategories: { where: orCurrent(t?.subCategoryId), orderBy: { name: "asc" }, select: { id: true, name: true } } },
    }),
    inc && !linked
      ? db.member.findMany({
          where: { orgId: org.id },
          orderBy: { membershipCode: "asc" },
          select: { id: true, name: true, membershipCode: true, photoFileId: true, fees: { select: { feePlanId: true, status: true, amount: true, deactivatedAt: true } } },
        })
      : [],
    inc && !linked ? db.feePlan.findMany({ where: { orgId: org.id }, orderBy: { periodStart: "desc" } }) : [],
    modeChoices(org.id, t?.mode),
  ]);
  const people: TxnMember[] = members.map((m) => ({
    id: m.id,
    label: `${m.membershipCode} – ${m.name}`,
    name: m.name,
    photo: fileUrl(m.photoFileId),
    fees: Object.fromEntries(m.fees.map((f) => [f.feePlanId, { status: f.deactivatedAt ? ("OFF" as const) : f.status, amount: toNum(f.amount) }])),
  }));
  const values = t
    ? {
        refNo: t.refNo,
        date: dateInput(t.date),
        categoryId: String(t.categoryId),
        subCategoryId: t.subCategoryId ? String(t.subCategoryId) : "",
        memberId: t.memberId ? String(t.memberId) : "",
        party: t.party,
        amount: String(toNum(t.amount)),
        mode: t.mode,
        receivedBy: t.receivedBy ?? "",
        description: t.description ?? "",
      }
    : { refNo: await nextRefNo(org.id, type), date: dateInput(todayUTC()) };
  return (
    <>
      <PageHeader title={`${id ? "Edit" : "Add"} ${inc ? "Income" : "Expense"}`} subtitle={inc ? "Record money received by the organization." : "Record money spent by the organization."} back={{ href: base, label: inc ? "Income" : "Expenses" }} />
      <TxnForm
        type={type}
        action={saveTransaction.bind(null, slug, type, id ?? null)}
        values={values}
        categories={categories.filter((c) => !linked || t!.source === "MEMBERSHIP_FEE" || c.id === t!.categoryId || !isMembershipFee(c.name)).map((c) => ({ id: c.id, name: c.name, subs: c.subCategories }))}
        members={people}
        plans={plans.map((p) => ({ id: p.id, name: p.name, start: dateInput(p.periodStart), end: dateInput(p.periodEnd), amount: toNum(p.amount) }))}
        modes={modes}
        linked={linked ? SOURCE_FIXED[t!.source] : undefined}
        attachmentUrl={fileUrl(t?.attachmentFileId)}
        cancelHref={base}
      />
    </>
  );
}
