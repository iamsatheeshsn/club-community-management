// Members › Contributions: voluntary contributions and pledges from members.
import { Ban, CheckCircle2, Clock, HandCoins, Plus } from "lucide-react";
import { Modal } from "@/components/client-bits";
import { DeactivatedBanner, DeactivatedTag, DeactivatedToggle, ReactivateButton, showingDeactivated } from "@/components/deactivated";
import { InlineAction } from "@/components/form";
import { FilterBar, FilterSelect, Pagination, pageOf, sp } from "@/components/list-tools";
import { Card, EmptyState, MiniStat, Pill, StatusPill, Table, Td, Th } from "@/components/ui";
import { payModeLabel } from "@/lib/constants";
import { db } from "@/lib/db";
import { modeChoices, payModes } from "@/lib/pay-modes";
import { ONLY_DEACTIVATED } from "@/lib/deactivate";
import { fmtDate, inr, num, toNum } from "@/lib/format";
import { deleteContribution, markContributionPaid, saveContribution } from "@/server/fees";
import type { Prisma } from "@/generated/prisma/client";
import { ContributionForm, PayForm } from "./fee-forms";

export type FeePerm = { create: boolean; edit: boolean; del: boolean };

export async function ContributionsTab({ slug, orgId, base, q, perm, today }: { slug: string; orgId: number; base: string; q: Record<string, string | string[] | undefined>; perm: FeePerm; today: string }) {
  const status = sp(q, "status");
  const search = sp(q, "q") ?? "";
  const off = showingDeactivated(q);
  const where: Prisma.ContributionWhereInput = {
    orgId,
    status: status === "PAID" || status === "UNPAID" ? status : undefined,
    ...(search ? { OR: [{ title: { contains: search } }, { member: { name: { contains: search } } }, { member: { membershipCode: { contains: search } } }] } : {}),
    ...(off ? ONLY_DEACTIVATED : {}),
  };
  const keep = { tab: "contributions" };
  const { page, size, skip, take } = pageOf(q, 10);
  const [total, rows, agg, members, offCount] = await Promise.all([
    db.contribution.count({ where }),
    db.contribution.findMany({ where, include: { member: true }, orderBy: [{ date: "desc" }, { id: "desc" }], skip, take }),
    db.contribution.groupBy({ by: ["status"], where: { orgId }, _sum: { amount: true }, _count: true }),
    perm.create ? db.member.findMany({ where: { orgId, status: "ACTIVE" }, orderBy: { name: "asc" }, select: { id: true, name: true, membershipCode: true } }) : [],
    db.contribution.count({ where: { orgId, ...ONLY_DEACTIVATED } }),
  ]);
  const [modes, choices] = await Promise.all([payModes(orgId), modeChoices(orgId)]);
  const g = (s: "PAID" | "UNPAID") => agg.find((a) => a.status === s);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <MiniStat icon={CheckCircle2} tone="green" label="Received" value={inr(toNum(g("PAID")?._sum.amount))} sub={`${g("PAID")?._count ?? 0} contributions`} />
        <MiniStat icon={Clock} tone="rose" label="Pledged / Not Paid" value={inr(toNum(g("UNPAID")?._sum.amount))} sub={`${g("UNPAID")?._count ?? 0} contributions`} />
        <MiniStat icon={HandCoins} tone="violet" label="Total" value={inr(toNum(g("PAID")?._sum.amount) + toNum(g("UNPAID")?._sum.amount))} />
      </div>
      <Card>
        <FilterBar
          base={base}
          q={search}
          qPlaceholder="Search title or member…"
          extra={
            (perm.create || perm.del) && (
              <div className="ml-auto flex flex-wrap gap-2">
                {perm.del && <DeactivatedToggle base={base} showing={off} count={offCount} keep={keep} />}
                {perm.create && <Modal title="Add Contribution" wide trigger={<><Plus className="h-4 w-4" /> Add Contribution</>}>
                  <ContributionForm action={saveContribution.bind(null, slug)} members={members.map((m) => ({ id: m.id, label: `${m.name} (${m.membershipCode})` }))} today={today} modes={choices} />
                </Modal>}
              </div>
            )
          }
        >
          <input type="hidden" name="tab" value="contributions" />
          {off && <input type="hidden" name="deactivated" value="1" />}
          <FilterSelect name="status" label="Status" value={status} options={[{ value: "", label: "All" }, { value: "PAID", label: "Paid" }, { value: "UNPAID", label: "Not Paid" }]} />
        </FilterBar>
        {off && <DeactivatedBanner what="contributions" base={base} keep={keep} />}
        <div className="p-4">
          {rows.length === 0 ? (
            <EmptyState icon={HandCoins} title={off ? "No deactivated contributions" : "No contributions"} text={off ? undefined : "Record voluntary contributions and donations from members."} />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Date</Th>
                  <Th>Member</Th>
                  <Th>Title</Th>
                  <Th className="text-right">Amount (₹)</Th>
                  <Th>Status</Th>
                  <Th>Mode</Th>
                  <Th className="text-right">Actions</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/60">
                    <Td className="whitespace-nowrap">{fmtDate(c.date)}</Td>
                    <Td>
                      <div className="font-semibold">{c.member.name}</div>
                      <div className="text-xs text-muted">{c.member.membershipCode}</div>
                    </Td>
                    <Td>
                      <div className="font-medium">{c.title}</div>
                      {c.purpose && <div className="text-xs text-muted">{c.purpose}</div>}
                    </Td>
                    <Td className="text-right font-semibold">{num(c.amount)}</Td>
                    <Td>
                      <StatusPill status={c.status} />
                      {off && <div className="mt-1"><DeactivatedTag at={c.deactivatedAt} /></div>}
                    </Td>
                    <Td>{c.mode ? <Pill tone={modes.find((m) => m.code === c.mode)?.account === "CASH" ? "amber" : "blue"}>{payModeLabel(c.mode, modes)}</Pill> : "–"}</Td>
                    <Td>
                      {off ? (
                        perm.del && (
                          <div className="flex justify-end">
                            <ReactivateButton slug={slug} kind="contribution" id={c.id} compact />
                          </div>
                        )
                      ) : (perm.edit || perm.del) && (
                        <div className="flex justify-end gap-1">
                          {perm.edit && c.status === "UNPAID" && (
                            <Modal title={`Mark Paid · ${c.member.name}`} size="sm" trigger={<><HandCoins className="h-4 w-4" /> Mark Paid</>}>
                              <PayForm action={markContributionPaid.bind(null, slug, c.id)} today={today} amount={inr(c.amount)} modes={choices} />
                            </Modal>
                          )}
                          {perm.del && (
                            <InlineAction action={deleteContribution.bind(null, slug)} hidden={{ id: c.id }} confirm="Deactivate this contribution? It and any linked ledger income entry leave the totals and reports, but are kept and you can reactivate them later." btn="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50" title="Deactivate">
                              <Ban className="h-4 w-4" />
                            </InlineAction>
                          )}
                        </div>
                      )}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </div>
        <Pagination base={base} params={q} total={total} page={page} size={size} noun="contributions" />
      </Card>
    </div>
  );
}
