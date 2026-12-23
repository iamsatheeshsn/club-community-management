import Link from "next/link";
import { Archive, Ban, CheckCircle2, Copy, FileText, Megaphone, Paperclip, Pencil, Plus, Send } from "lucide-react";
import { DeactivatedBanner, DeactivatedTag, DeactivatedToggle, ReactivateButton, showingDeactivated } from "@/components/deactivated";
import { InlineAction } from "@/components/form";
import { FilterBar, FilterDate, FilterSelect, Pagination, pageOf, sp } from "@/components/list-tools";
import { Card, EmptyState, LinkButton, MiniStat, PageHeader, StatusPill, Table, Td, Th } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { audienceLabel, audienceOptions } from "@/lib/audience";
import { db } from "@/lib/db";
import { ACTIVE, ONLY_DEACTIVATED } from "@/lib/deactivate";
import { fmtDate, parseDateInput, todayUTC } from "@/lib/format";
import { noticeAction } from "@/server/notices";
import type { Prisma } from "@/generated/prisma/client";

export const metadata = { title: "Notices" };

export default async function NoticesPage({ params, searchParams }: PageProps<"/o/[slug]/admin/notices">) {
  const { slug } = await params;
  const q = await searchParams;
  const { org, can } = await requireOrgAdmin(slug, "notices");
  const base = `/o/${slug}/admin/notices`;
  const today = todayUTC();
  const search = sp(q, "q") ?? "";
  const priority = sp(q, "priority") ?? "";
  const status = sp(q, "status") ?? "";
  const audience = sp(q, "audience") ?? "";
  const from = sp(q, "from");
  const to = sp(q, "to");
  const audiences = await audienceOptions(org.id);
  const off = showingDeactivated(q);

  const expiredCond: Prisma.NoticeWhereInput = { OR: [{ status: "ARCHIVED" }, { status: "PUBLISHED", validTo: { lt: today } }] };
  const statusCond: Prisma.NoticeWhereInput =
    status === "EXPIRED" ? expiredCond : status === "PUBLISHED" ? { status: "PUBLISHED", validTo: { gte: today } } : status === "DRAFT" ? { status: "DRAFT" } : {};
  const [aType, aRef] = audience.split(":");
  const where: Prisma.NoticeWhereInput = {
    orgId: org.id,
    priority: priority ? (priority as "HIGH") : undefined,
    title: search ? { contains: search } : undefined,
    noticeDate: { gte: parseDateInput(from) ?? undefined, lte: parseDateInput(to) ?? undefined },
    ...(audience ? { audienceType: aType as "ALL", audienceRefId: aRef ? Number(aRef) : null } : {}),
    AND: [statusCond],
    ...(off ? ONLY_DEACTIVATED : {}),
  };
  const { page, size, skip, take } = pageOf(q, 10);
  const [total, rows, all, published, drafts, expired, offCount] = await Promise.all([
    db.notice.count({ where }),
    db.notice.findMany({ where, orderBy: [{ noticeDate: "desc" }, { id: "desc" }], skip, take, include: { _count: { select: { attachments: { where: ACTIVE } } } } }),
    db.notice.count({ where: { orgId: org.id } }),
    db.notice.count({ where: { orgId: org.id, status: "PUBLISHED", validTo: { gte: today } } }),
    db.notice.count({ where: { orgId: org.id, status: "DRAFT" } }),
    db.notice.count({ where: { orgId: org.id, ...expiredCond } }),
    db.notice.count({ where: { orgId: org.id, ...ONLY_DEACTIVATED } }),
  ]);
  const act = noticeAction.bind(null, slug);

  return (
    <>
      <PageHeader
        title="Notices & Announcements"
        subtitle="Create, manage and publish notices for members."
        actions={
          can("notices:create") && (
            <LinkButton href={`${base}/new`}>
              <Plus className="h-4 w-4" /> Create Notice
            </LinkButton>
          )
        }
      />
      <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MiniStat icon={FileText} tone="blue" label="Total Notices" value={all} />
        <MiniStat icon={CheckCircle2} tone="green" label="Published" value={published} />
        <MiniStat icon={Pencil} tone="amber" label="Drafts" value={drafts} />
        <MiniStat icon={Archive} tone="violet" label="Expired / Archived" value={expired} />
      </div>
      <Card>
        <FilterBar base={base} q={search} qPlaceholder="Search by title…" extra={can("notices:delete") && <DeactivatedToggle base={base} showing={off} count={offCount} />}>
          {off && <input type="hidden" name="deactivated" value="1" />}
          <FilterSelect name="priority" label="Priority" value={priority} options={[{ value: "", label: "All Priorities" }, { value: "HIGH", label: "High" }, { value: "MEDIUM", label: "Medium" }, { value: "LOW", label: "Low" }]} />
          <FilterSelect name="status" label="Status" value={status} options={[{ value: "", label: "All Status" }, { value: "PUBLISHED", label: "Published" }, { value: "DRAFT", label: "Draft" }, { value: "EXPIRED", label: "Expired / Archived" }]} />
          <FilterSelect name="audience" label="Publish To" value={audience} options={[{ value: "", label: "Everyone" }, ...audiences]} />
          <FilterDate name="from" label="From" value={from} />
          <FilterDate name="to" label="To" value={to} />
        </FilterBar>
        {off && <DeactivatedBanner what="notices" base={base} />}
        <div className="p-4">
          {rows.length === 0 ? (
            <EmptyState icon={Megaphone} title={off ? "No deactivated notices" : "No notices found"} />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>#</Th>
                  <Th>Title</Th>
                  <Th>Notice Date</Th>
                  <Th>Publish Date</Th>
                  <Th>Valid Period</Th>
                  <Th>Priority</Th>
                  <Th>Publish To</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Actions</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((n, i) => {
                  const st = n.status === "PUBLISHED" && n.validTo < today ? "ARCHIVED" : n.status;
                  return (
                    <tr key={n.id} className="hover:bg-slate-50/60">
                      <Td>{skip + i + 1}</Td>
                      <Td>
                        {off ? (
                          <span className="font-semibold text-muted">{n.title}</span>
                        ) : (
                          <Link href={`${base}/${n.id}`} className="font-semibold hover:text-brand-600">
                            {n.title}
                          </Link>
                        )}
                        {n._count.attachments > 0 && (
                          <span className="ml-2 inline-flex items-center gap-0.5 text-xs text-muted">
                            <Paperclip className="h-3 w-3" />
                            {n._count.attachments}
                          </span>
                        )}
                      </Td>
                      <Td className="whitespace-nowrap">{fmtDate(n.noticeDate)}</Td>
                      <Td className="whitespace-nowrap">{fmtDate(n.publishDate)}</Td>
                      <Td className="whitespace-nowrap text-muted">
                        <div>{fmtDate(n.validFrom)}</div>
                        <div>to {fmtDate(n.validTo)}</div>
                      </Td>
                      <Td>
                        <StatusPill status={n.priority} />
                      </Td>
                      <Td className="text-muted">{audienceLabel(audiences, n.audienceType, n.audienceRefId)}</Td>
                      <Td>{off ? <DeactivatedTag at={n.deactivatedAt} /> : <StatusPill status={st} />}</Td>
                      <Td>
                        {off ? (
                          can("notices:delete") && (
                            <div className="flex justify-end">
                              <ReactivateButton slug={slug} kind="notice" id={n.id} />
                            </div>
                          )
                        ) : (can("notices:edit") || can("notices:create") || can("notices:delete")) && (
                          <div className="flex justify-end gap-0.5">
                            {can("notices:edit") && n.status === "DRAFT" && (
                              <InlineAction action={act} hidden={{ id: n.id, op: "publish" }} confirm="Publish this notice to members now?">
                                <button className="rounded-lg p-2 text-emerald-600 hover:bg-emerald-50" title="Publish">
                                  <Send className="h-4 w-4" />
                                </button>
                              </InlineAction>
                            )}
                            {can("notices:edit") && (
                              <Link href={`${base}/${n.id}/edit`} className="rounded-lg p-2 text-brand-600 hover:bg-brand-50" title="Edit">
                                <Pencil className="h-4 w-4" />
                              </Link>
                            )}
                            {can("notices:create") && <InlineAction action={act} hidden={{ id: n.id, op: "duplicate" }} confirm={`Create a draft copy of “${n.title}”?`}>
                              <button className="rounded-lg p-2 text-muted hover:bg-slate-100" title="Duplicate as draft">
                                <Copy className="h-4 w-4" />
                              </button>
                            </InlineAction>}
                            {can("notices:edit") && n.status === "PUBLISHED" && (
                              <InlineAction action={act} hidden={{ id: n.id, op: "archive" }} confirm="Archive this notice? Members will no longer see it.">
                                <button className="rounded-lg p-2 text-muted hover:bg-slate-100" title="Archive">
                                  <Archive className="h-4 w-4" />
                                </button>
                              </InlineAction>
                            )}
                            {can("notices:delete") && (
                              <InlineAction action={act} hidden={{ id: n.id, op: "delete" }} confirm="Deactivate this notice? Members will no longer see it. It is kept, with its attachments, and you can reactivate it later.">
                                <button className="rounded-lg p-2 text-rose-600 hover:bg-rose-50" title="Deactivate">
                                  <Ban className="h-4 w-4" />
                                </button>
                              </InlineAction>
                            )}
                          </div>
                        )}
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )}
        </div>
        <Pagination base={base} params={q} total={total} page={page} size={size} noun="notices" />
      </Card>
    </>
  );
}
