import { notFound } from "next/navigation";
import { BadgeCheck, CalendarDays, CheckCircle2, Clock, Download, HandCoins, Image as ImageIcon, IndianRupee, Lock, MapPin, Paperclip, Pencil, Trash2, Undo2, Unlock, UserPlus, Users, X } from "lucide-react";
import { Modal } from "@/components/client-bits";
import { InlineAction } from "@/components/form";
import { FilterBar, FilterSelect, Pagination, pageOf, sp } from "@/components/list-tools";
import { Avatar, Card, DL, LinkButton, MiniStat, PageHeader, Pill, StatusPill, Table, Td, Th, buttonClass } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { payModeLabel } from "@/lib/constants";
import { db } from "@/lib/db";
import { eventPhase } from "@/lib/domain";
import { dateInput, fmtDate, fmtDateTime, inr, toNum, todayUTC } from "@/lib/format";
import { fileUrl } from "@/lib/storage";
import { adminRegister, deleteEvent, recordEventPayment, rejectEventPayment, removeRegistration, toggleEventRegistration, undoEventPayment, verifyEventPayment } from "@/server/events";
import type { Prisma } from "@/generated/prisma/client";
import { EventPayForm, RegisterMemberForm } from "../event-forms";
import { thumbUrl } from "@/lib/image-rules";

export const metadata = { title: "Event" };

export default async function EventView({ params, searchParams }: PageProps<"/o/[slug]/admin/events/[id]">) {
  const { slug, id } = await params;
  const q = await searchParams;
  const { org, can } = await requireOrgAdmin(slug);
  const e = await db.event.findFirst({ where: { id: Number(id) || 0, orgId: org.id } });
  if (!e) notFound();
  const base = `/o/${slug}/admin/events/${e.id}`;
  const today = todayUTC();
  const free = toNum(e.amount) === 0;
  const status = sp(q, "status");
  const search = sp(q, "q") ?? "";
  const where: Prisma.EventRegistrationWhereInput = {
    eventId: e.id,
    paymentStatus: status ? (status as "PAID") : undefined,
    ...(search ? { member: { OR: [{ name: { contains: search } }, { membershipCode: { contains: search } }, { mobile: { contains: search } }] } } : {}),
  };
  const { page, size, skip, take } = pageOf(q, 15);
  const [total, regs, groups, members] = await Promise.all([
    db.eventRegistration.count({ where }),
    db.eventRegistration.findMany({ where, include: { member: true }, orderBy: [{ registeredAt: "desc" }], skip, take }),
    db.eventRegistration.groupBy({ by: ["paymentStatus"], where: { eventId: e.id }, _count: true }),
    can("events:payments")
      ? db.member.findMany({ where: { orgId: org.id, status: "ACTIVE", registrations: { none: { eventId: e.id } } }, orderBy: { name: "asc" }, select: { id: true, name: true, membershipCode: true } })
      : [],
  ]);
  const g = (s: string) => groups.find((x) => x.paymentStatus === s)?._count ?? 0;
  const regTotal = g("PAID") + g("UNPAID") + g("PENDING_VERIFICATION");
  const phase = eventPhase(e, today);
  const pay = can("events:payments");
  const write = can("events:write");

  return (
    <>
      <PageHeader
        title={e.name}
        subtitle={[e.code, e.eventType].filter(Boolean).join(" · ") || "Event"}
        back={{ href: `/o/${slug}/admin/events`, label: "Events" }}
        actions={
          <div className="flex flex-wrap gap-2">
            <a href={`/api/export/registrations?org=${slug}&event=${e.id}`} className={buttonClass("outline")}>
              <Download className="h-4 w-4" /> Export
            </a>
            {write && (
              <>
                <InlineAction action={toggleEventRegistration.bind(null, slug)} hidden={{ id: e.id }} btn={buttonClass("outline")} confirm={e.regOpen ? "Close registration for this event? Members will no longer be able to register." : "Open registration for this event so members can register?"}>
                  {e.regOpen ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />} {e.regOpen ? "Close Registration" : "Open Registration"}
                </InlineAction>
                <LinkButton href={`${base}/edit`} variant="outline">
                  <Pencil className="h-4 w-4" /> Edit
                </LinkButton>
              </>
            )}
            {pay && (
              <Modal title="Register Member" trigger={<><UserPlus className="h-4 w-4" /> Register Member</>}>
                <RegisterMemberForm action={adminRegister.bind(null, slug, e.id)} members={members.map((m) => ({ id: m.id, label: `${m.name} (${m.membershipCode})` }))} free={free} />
              </Modal>
            )}
          </div>
        }
      />
      <div className="mb-4 grid gap-4 xl:grid-cols-[1fr_380px]">
        <Card className="overflow-hidden">
          {e.bannerFileId && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={thumbUrl(fileUrl(e.bannerFileId)!, 640, "width")} alt="" className="h-52 w-full object-cover" />
          )}
          <div className="space-y-4 p-5">
            <div className="flex flex-wrap gap-2">
              <StatusPill status={phase} label={phase === "UPCOMING" ? "Registration not started" : phase === "OPEN" ? "Registration open" : undefined} />
              <Pill tone="blue">{free ? "Free event" : `${inr(e.amount)} per member`}</Pill>
            </div>
            <DL
              cols={2}
              items={[
                ["Dates", <span key="d" className="flex items-center gap-1.5"><CalendarDays className="h-4 w-4 text-brand-600" />{fmtDate(e.fromDate)}{e.toDate > e.fromDate ? ` – ${fmtDate(e.toDate)}` : ""}</span>],
                ["Venue", <span key="v" className="flex items-center gap-1.5"><MapPin className="h-4 w-4 text-brand-600" />{e.venue ?? "–"}</span>],
                ["Registration Window", e.regStart || e.regEnd ? `${fmtDate(e.regStart) || "Now"} – ${fmtDate(e.regEnd) || "Event start"}` : "Until the event"],
                ["Attachment", e.attachmentFileId ? <a key="a" href={fileUrl(e.attachmentFileId)!} target="_blank" className="inline-flex items-center gap-1 font-semibold text-brand-600 hover:underline"><Paperclip className="h-4 w-4" /> Download</a> : "–"],
              ]}
            />
            {e.description && <p className="whitespace-pre-line text-sm text-muted">{e.description}</p>}
          </div>
        </Card>
        <div className="grid grid-cols-2 content-start gap-3">
          <MiniStat icon={Users} tone="blue" label="Registered" value={regTotal} />
          <MiniStat icon={CheckCircle2} tone="green" label="Paid" value={g("PAID")} />
          <MiniStat icon={Clock} tone="amber" label="To Verify" value={g("PENDING_VERIFICATION")} />
          <MiniStat icon={IndianRupee} tone="violet" label="Collected" value={inr(toNum(e.amount) * g("PAID"))} />
          {write && (
            <Card className="col-span-2 p-4">
              <InlineAction action={deleteEvent.bind(null, slug)} hidden={{ id: e.id }} confirm="Delete this event, its registrations and linked ledger income?" btn="inline-flex items-center gap-2 text-sm font-semibold text-rose-600 hover:underline">
                <Trash2 className="h-4 w-4" /> Delete event
              </InlineAction>
            </Card>
          )}
        </div>
      </div>

      <Card>
        <div className="px-4 pt-4">
          <h2 className="text-base font-bold">Registrations</h2>
        </div>
        <FilterBar base={base} q={search} qPlaceholder="Search member name, ID, mobile…">
          {!free && (
            <FilterSelect
              name="status"
              label="Payment"
              value={status}
              options={[
                { value: "", label: "All" },
                { value: "PAID", label: "Paid" },
                { value: "PENDING_VERIFICATION", label: "Pending verification" },
                { value: "UNPAID", label: "Not paid" },
              ]}
            />
          )}
        </FilterBar>
        <div className="p-4">
          <Table>
            <thead>
              <tr>
                <Th>Member</Th>
                <Th>Mobile</Th>
                <Th>Registered</Th>
                {!free && <Th>Payment</Th>}
                {!free && <Th>Mode / Reference</Th>}
                <Th className="text-right">Actions</Th>
              </tr>
            </thead>
            <tbody>
              {regs.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/60">
                  <Td>
                    <div className="flex items-center gap-3">
                      <Avatar src={fileUrl(r.member.photoFileId)} name={r.member.name} size={32} />
                      <div>
                        <div className="font-semibold">{r.member.name}</div>
                        <div className="text-xs text-muted">{r.member.membershipCode}</div>
                      </div>
                    </div>
                  </Td>
                  <Td>{r.member.mobile}</Td>
                  <Td className="whitespace-nowrap text-xs text-muted">{fmtDateTime(r.registeredAt)}</Td>
                  {!free && (
                    <Td>
                      <StatusPill status={r.paymentStatus} label={r.paymentStatus === "PENDING_VERIFICATION" ? "Pending verification" : undefined} />
                    </Td>
                  )}
                  {!free && (
                    <Td className="text-xs">
                      {r.mode ? <span className="font-semibold">{payModeLabel(r.mode)}</span> : "–"}
                      {r.referenceNo && <span className="block text-muted">Ref: {r.referenceNo}</span>}
                      {r.proofFileId && (
                        <a href={fileUrl(r.proofFileId)!} target="_blank" rel="noopener" className="mt-0.5 inline-flex items-center gap-1 font-semibold text-brand-600 hover:underline">
                          <ImageIcon className="h-3.5 w-3.5" /> View screenshot
                        </a>
                      )}
                      {r.verifiedBy && <span className="block text-muted">by {r.verifiedBy}</span>}
                    </Td>
                  )}
                  <Td>
                    {pay && (
                      <div className="flex justify-end gap-1">
                        {!free && r.paymentStatus === "PENDING_VERIFICATION" && (
                          <>
                            <InlineAction action={verifyEventPayment.bind(null, slug)} hidden={{ id: r.id }} confirm={`Confirm ${inr(e.amount)} received with reference ${r.referenceNo ?? "–"}?`} btn={buttonClass("success", "sm")}>
                              <BadgeCheck className="h-4 w-4" /> Verify
                            </InlineAction>
                            <InlineAction action={rejectEventPayment.bind(null, slug)} hidden={{ id: r.id }} confirm="Reject this reference? The member will need to pay again." btn="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50">
                              <X className="h-4 w-4" />
                            </InlineAction>
                          </>
                        )}
                        {!free && r.paymentStatus === "UNPAID" && (
                          <Modal title={`Record Payment · ${r.member.name}`} size="sm" trigger={<><HandCoins className="h-4 w-4" /> Record</>}>
                            <EventPayForm action={recordEventPayment.bind(null, slug, r.id)} amount={inr(e.amount)} today={dateInput(today)} />
                          </Modal>
                        )}
                        {!free && r.paymentStatus === "PAID" && r.transactionId && (
                          <InlineAction action={undoEventPayment.bind(null, slug)} hidden={{ id: r.id }} confirm="Undo this payment? The ledger income entry will be removed." btn={buttonClass("ghost", "sm")}>
                            <Undo2 className="h-4 w-4" />
                          </InlineAction>
                        )}
                        <InlineAction action={removeRegistration.bind(null, slug)} hidden={{ id: r.id }} confirm={`Remove ${r.member.name}'s registration?`} btn="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50">
                          <Trash2 className="h-4 w-4" />
                        </InlineAction>
                      </div>
                    )}
                  </Td>
                </tr>
              ))}
              {regs.length === 0 && (
                <tr>
                  <Td colSpan={6} className="py-10 text-center text-muted">
                    No registrations yet.
                  </Td>
                </tr>
              )}
            </tbody>
          </Table>
        </div>
        <Pagination base={base} params={q} total={total} page={page} size={size} noun="registrations" />
      </Card>
    </>
  );
}
