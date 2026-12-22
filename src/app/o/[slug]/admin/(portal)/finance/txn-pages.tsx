import { notFound } from "next/navigation";
import { Ban, Banknote, Download, Landmark, Paperclip, Pencil, Plus, Receipt, TrendingDown, TrendingUp } from "lucide-react";
import { DeactivatedBanner, DeactivatedTag, DeactivatedToggle, ReactivateButton, showingDeactivated } from "@/components/deactivated";
import { InlineAction } from "@/components/form";
import { FilterBar, FilterSelect, Pagination, pageOf, sp, type SP } from "@/components/list-tools";
import { Card, EmptyState, LinkButton, MiniStat, Notice, PageHeader, Pill, Table, Td, Th } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { payModeLabel } from "@/lib/constants";
import { db } from "@/lib/db";
import { ONLY_DEACTIVATED } from "@/lib/deactivate";
import { dateInput, fmtDate, inr, num, toNum, todayUTC } from "@/lib/format";
import { fyOptions, periodFrom } from "@/lib/finance-data";
import { PeriodFields } from "@/components/period-fields";
import { nextRefNo } from "@/lib/org";
import { fileUrl } from "@/lib/storage";
import { deleteTransaction, saveTransaction } from "@/server/finance";
import type { Prisma } from "@/generated/prisma/client";
import { TxnForm } from "./txn-form";

type T = "INCOME" | "EXPENSE";
const seg = (t: T) => (t === "INCOME" ? "income" : "expense");
const SOURCE_LABEL: Record<string, string> = { MEMBERSHIP_FEE: "Membership fee", EVENT: "Event", CONTRIBUTION: "Contribution" };

export async function TxnListPage({ slug, type, q }: { slug: string; type: T; q: SP }) {
  const { org, can } = await requireOrgAdmin(slug, "finance");
  const inc = type === "INCOME";
  const base = `/o/${slug}/admin/finance/${seg(type)}`;
  const period = periodFrom(org, (k) => sp(q, k));
  const fy = period.fy;
  const cat = Number(sp(q, "category")) || undefined;
  const mode = sp(q, "mode");
  const search = sp(q, "q") ?? "";
  const off = showingDeactivated(q);
  const where: Prisma.TransactionWhereInput = {
    orgId: org.id,
    type,
    date: { gte: period.start, lte: period.end },
    categoryId: cat,
    mode: mode ? (mode as "CASH") : undefined,
    ...(search ? { OR: [{ party: { contains: search } }, { refNo: { contains: search } }, { description: { contains: search } }] } : {}),
  };
  // the list shows deactivated entries when switched; the totals above it are always the active ones
  const listWhere: Prisma.TransactionWhereInput = { ...where, ...(off ? ONLY_DEACTIVATED : {}) };
  const { page, size, skip, take } = pageOf(q, 10);
  const [opts, categories, total, rows, sums, offCount] = await Promise.all([
    fyOptions(org),
    db.financeCategory.findMany({ where: { orgId: org.id, type }, orderBy: { name: "asc" } }),
    db.transaction.count({ where: listWhere }),
    db.transaction.findMany({ where: listWhere, include: { category: true }, orderBy: [{ date: "desc" }, { id: "desc" }], skip, take }),
    db.transaction.groupBy({ by: ["account"], where, _sum: { amount: true }, _count: true }),
    db.transaction.count({ where: { orgId: org.id, type, ...ONLY_DEACTIVATED } }),
  ]);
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
                href={`/api/reports/${seg(type)}?${new URLSearchParams(Object.entries({ org: slug, fy: period.custom ? "" : fy.key, from: period.from ?? "", to: period.to ?? "", category: cat ? String(cat) : "", mode: mode ?? "", q: search }).filter(([, v]) => v))}`}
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
          <PeriodFields fy={fy.key} fyOptions={opts} from={period.from} to={period.to} />
          <FilterSelect name="category" label="Category" value={sp(q, "category")} options={[{ value: "", label: "All Categories" }, ...categories.map((c) => ({ value: String(c.id), label: c.name }))]} />
          <FilterSelect
            name="mode"
            label="Mode"
            value={mode}
            options={[{ value: "", label: "All Modes" }, ...["CASH", "UPI", "GPAY", "BANK", "CHEQUE"].map((m) => ({ value: m, label: payModeLabel(m) }))]}
          />
        </FilterBar>
        {off && <DeactivatedBanner what={inc ? "income entries" : "expense entries"} base={base} />}
        <div className="p-4">
          {period.error && <div className="mb-3"><Notice tone="red">{period.error}</Notice></div>}
          {rows.length === 0 ? (
            <EmptyState icon={Receipt} title={`No ${off ? "deactivated " : ""}${inc ? "income" : "expense"} records`} text="Try a different financial year or filter." />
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
                    <Td className="whitespace-nowrap font-semibold text-brand-700">{r.refNo}</Td>
                    <Td className="whitespace-nowrap">{fmtDate(r.date)}</Td>
                    <Td>
                      {r.category.name}
                      {r.source !== "MANUAL" && <Pill tone="violet" className="ml-2">{SOURCE_LABEL[r.source]}</Pill>}
                      {off && <span className="ml-2"><DeactivatedTag at={r.deactivatedAt} /></span>}
                    </Td>
                    <Td className="font-medium">{r.party}</Td>
                    <Td className="max-w-[260px] truncate text-muted">{r.description}</Td>
                    <Td>
                      <Pill tone={r.account === "CASH" ? "amber" : "blue"}>{payModeLabel(r.mode)}</Pill>
                    </Td>
                    <Td className={`text-right font-bold ${inc ? "text-emerald-700" : "text-rose-600"}`}>{num(r.amount)}</Td>
                    <Td>
                      <div className="flex items-center justify-end gap-1">
                        {r.attachmentFileId && (
                          <a href={fileUrl(r.attachmentFileId)!} target="_blank" className="rounded-lg p-1.5 text-muted hover:bg-slate-100" title="Attachment">
                            <Paperclip className="h-4 w-4" />
                          </a>
                        )}
                        {off ? (
                          can("finance:delete") &&
                          (r.source === "MANUAL" ? (
                            <ReactivateButton slug={slug} kind="transaction" id={r.id} compact />
                          ) : (
                            <span className="whitespace-nowrap text-xs text-muted" title="Automatic entries come back when their contribution, registration or event is reactivated, or when the payment is recorded again.">Automatic entry</span>
                          ))
                        ) : r.source === "MANUAL" && (
                          <>
                            {can("finance:edit") && (
                              <LinkButton href={`${base}/${r.id}/edit`} variant="ghost" size="sm" title="Edit">
                                <Pencil className="h-4 w-4" />
                              </LinkButton>
                            )}
                            {can("finance:delete") && (
                              <InlineAction action={deleteTransaction.bind(null, slug)} hidden={{ id: r.id }} confirm={`Deactivate ${r.refNo}? It leaves the totals and reports but is kept, and you can reactivate it later.`} btn="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50" title="Deactivate">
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
  const categories = await db.financeCategory.findMany({ where: { orgId: org.id, type }, orderBy: { name: "asc" }, select: { id: true, name: true } });
  let values;
  let attachment: number | null = null;
  if (id) {
    const t = await db.transaction.findFirst({ where: { id, orgId: org.id, type, source: "MANUAL" } });
    if (!t) notFound();
    attachment = t.attachmentFileId;
    values = { refNo: t.refNo, date: dateInput(t.date), categoryId: String(t.categoryId), party: t.party, amount: String(toNum(t.amount)), mode: t.mode, description: t.description ?? "" };
  } else {
    values = { refNo: await nextRefNo(org.id, type), date: dateInput(todayUTC()) };
  }
  return (
    <>
      <PageHeader title={`${id ? "Edit" : "Add"} ${inc ? "Income" : "Expense"}`} subtitle={inc ? "Record money received by the organization." : "Record money spent by the organization."} back={{ href: base, label: inc ? "Income" : "Expenses" }} />
      <TxnForm type={type} action={saveTransaction.bind(null, slug, type, id ?? null)} values={values} categories={categories} attachmentUrl={fileUrl(attachment)} cancelHref={base} />
    </>
  );
}
