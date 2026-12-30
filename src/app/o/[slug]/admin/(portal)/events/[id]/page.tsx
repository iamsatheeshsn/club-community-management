import { notFound } from "next/navigation";
import { BadgeCheck, CalendarDays, CheckCircle2, Clock, Download, HandCoins, Image as ImageIcon, IndianRupee, Lock, MapPin, Paperclip, Pencil, Ban, Undo2, Unlock, UserPlus, Users, X } from "lucide-react";
import { Modal } from "@/components/client-bits";
import { DeactivatedBanner, DeactivatedTag, DeactivatedToggle, ReactivateButton, showingDeactivated } from "@/components/deactivated";
import { InlineAction } from "@/components/form";
import { FilterBar, FilterSelect, Pagination, pageOf, sp } from "@/components/list-tools";
import { Avatar, Card, DL, LinkButton, MiniStat, PageHeader, Pill, StatusPill, Table, Td, Th, buttonClass } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { payModeLabel } from "@/lib/constants";
import { db } from "@/lib/db";
import { modeChoices, payModes } from "@/lib/pay-modes";
import { ONLY_DEACTIVATED } from "@/lib/deactivate";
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
  const { org, can } = await requireOrgAdmin(slug, "events");
  const e = await db.event.findFirst({ where: { id: Number(id) || 0, orgId: org.id } });
  if (!e) notFound();
  const base = `/o/${slug}/admin/events/${e.id}`;
  const today = todayUTC();
  const free = toNum(e.amount) === 0;
  const status = sp(q, "status");
  const search = sp(q, "q") ?? "";
  const off = showingDeactivated(q);
  const where: Prisma.EventRegistrationWhereInput = {
    eventId: e.id,
    // "PROOF" = not paid yet, but the member sent a UPI reference / screenshot to check
    ...(status === "PROOF" ? { paymentStatus: "UNPAID", referenceNo: { not: null } } : status === "PAID" || status === "UNPAID" ? { paymentStatus: status } : {}),
    ...(search ? { member: { OR: [{ name: { contains: search } }, { membershipCode: { contains: search } }, { mobile: { contains: search } }] } } : {}),
    ...(off ? ONLY_DEACTIVATED : {}),
  };
  const { page, size, skip, take } = pageOf(q, 15);
  const [total, regs, groups, members, offCount] = await Promise.all([
    db.eventRegistration.count({ where }),
    db.eventRegistration.findMany({ where, include: { member: true }, orderBy: [{ registeredAt: "desc" }], skip, take }),
    db.eventRegistration.groupBy({ by: ["paymentStatus"], where: { eventId: e.id }, _count: true }),
    // no deactivatedAt filter on purpose: a member whose registration was deactivated is brought back with Reactivate, not registered again
    can("registrations:create")
      ? db.member.findMany({ where: { orgId: org.id, status: "ACTIVE", registrations: { none: { eventId: e.id } } }, orderBy: { name: "asc" }, select: { id: true, name: true, membershipCode: true } })
      : [],
    db.eventRegistration.count({ where: { eventId: e.id, ...ONLY_DEACTIVATED } }),
  ]);
  const g = (s: string) => groups.find((x) => x.paymentStatus === s)?._count ?? 0;
  const regTotal = g("PAID") + g("UNPAID");
  const toCheck = free ? 0 : await db.eventRegistration.count({ where: { eventId: e.id, paymentStatus: "UNPAID", referenceNo: { not: null } } });
  const [modes, choices] = await Promise.all([payModes(org.id), modeChoices(org.id)]);
  const phase = eventPhase(e, today);
  const regAdd = can("registrations:create");
  const regEdit = can("registrations:edit");
  const regDelete = can("registrations:delete");
  const evEdit = can("events:edit");
  const evDelete = can("events:delete");

  return (
    <>
      <PageHeader
        title={e.name}
        subtitle={[e.code, e.eventType].filter(Boolean).join(" · ") || "Event"}
        back={{ href: `/o/${slug}/admin/events`, label: "Events" }}
        actions={
          <div className="flex flex-wrap gap-2">
{can("registrations:view") && (
            <a href={`/api/reports/events?${new URLSearchParams({ org: slug, event: String(e.id), ...(status ? { status } : {}), ...(search ? { q: search } : {}) })}`} className={buttonClass("outline")}>
              <Download className="h-4 w-4" /> Download PDF
            </a>
            )}
            {evEdit && (
              <>
                <InlineAction action={toggleEventRegistration.bind(null, slug)} hidden={{ id: e.id }} btn={buttonClass("outline")} confirm={e.regOpen ? "Close registration for this event? Members will no longer be able to register." : "Open registration for this event so members can register?"}>
                  {e.regOpen ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />} {e.regOpen ? "Close Registration" : "Open Registration"}
                </InlineAction>
                <LinkButton href={`${base}/edit`} variant="outline">
                  <Pencil className="h-4 w-4" /> Edit
                </LinkButton>
              </>
            )}
            {regAdd && (
              <Modal title="Register Member" trigger={<><UserPlus className="h-4 w-4" /> Register Member</>}>
                <RegisterMemberForm action={adminRegister.bind(null, slug, e.id)} members={members.map((m) => ({ id: m.id, label: `${m.name} (${m.membershipCode})` }))} free={free} modes={choices} />
              </Modal>
            )}
          </div>
        }
      />
      <div className="mb-4 grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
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
          <MiniStat icon={Clock} tone="rose" label="Not Paid" value={g("UNPAID")} sub={toCheck ? `${toCheck} screenshot${toCheck === 1 ? "" : "s"} to check` : undefined} />
          <MiniStat icon={IndianRupee} tone="violet" label="Collected" value={inr(toNum(e.amount) * g("PAID"))} />
          {evDelete && (
            <Card className="no-print col-span-2 p-4">
              <InlineAction action={deleteEvent.bind(null, slug)} hidden={{ id: e.id }} confirm="Deactivate this event? It will be hidden from members and lists, and its registration income leaves the accounts. Everything is kept and you can reactivate it later." btn="inline-flex items-center gap-2 text-sm font-semibold text-rose-600 hover:underline">
                <Ban className="h-4 w-4" /> Deactivate event
              </InlineAction>
            </Card>
          )}
        </div>
      </div>

      {can("registrations:view") && <Card>
        <div className="px-4 pt-4">
          <h2 className="text-base font-bold">Registrations</h2>
        </div>
        <FilterBar base={base} q={search} qPlaceholder="Search member name, ID, mobile…" extra={regDelete && <DeactivatedToggle base={base} showing={off} count={offCount} />}>
          {off && <input type="hidden" name="deactivated" value="1" />}
          {!free && (
            <FilterSelect
              name="status"
              label="Payment"
              value={status}
              options={[
                { value: "", label: "All" },
                { value: "PAID", label: "Paid" },
                { value: "UNPAID", label: "Not Paid" },
                { value: "PROOF", label: "Not Paid · screenshot sent" },
              ]}
            />
          )}
        </FilterBar>
        {off && <DeactivatedBanner what="registrations" base={base} />}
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
                        {off && <DeactivatedTag at={r.deactivatedAt} />}
                      </div>
                    </div>
                  </Td>
                  <Td>{r.member.mobile}</Td>
                  <Td className="whitespace-nowrap text-muted">{fmtDateTime(r.registeredAt)}</Td>
                  {!free && (
                    <Td>
                      <StatusPill status={r.paymentStatus} />
                      {r.paymentStatus === "UNPAID" && r.referenceNo && <span className="mt-1 block text-[11px] font-semibold text-amber-700">{r.proofFileId ? "Screenshot sent" : "Payment details sent"} – check</span>}
                    </Td>
                  )}
                  {!free && (
                    <Td>
                      {r.mode ? <span className="font-semibold">{payModeLabel(r.mode, modes)}</span> : "–"}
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
                    {off ? (
                      regDelete && (
                        <div className="flex justify-end">
                          <ReactivateButton slug={slug} kind="registration" id={r.id} compact />
                        </div>
                      )
                    ) : (regEdit || regDelete) && (
                      <div className="flex justify-end gap-1">
                        {regEdit && !free && r.paymentStatus === "UNPAID" && r.referenceNo && (
                          <>
                            <InlineAction action={verifyEventPayment.bind(null, slug)} hidden={{ id: r.id }} confirm={`Confirm ${inr(e.amount)} received with reference ${r.referenceNo ?? "–"}?`} btn={buttonClass("success", "sm")}>
                              <BadgeCheck className="h-4 w-4" /> Mark Paid
                            </InlineAction>
                            <InlineAction action={rejectEventPayment.bind(null, slug)} hidden={{ id: r.id }} confirm="Reject this reference? The member will need to pay again." btn="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50" title="Reference not valid">
                              <X className="h-4 w-4" />
                            </InlineAction>
                          </>
                        )}
                        {regEdit && !free && r.paymentStatus === "UNPAID" && !r.referenceNo && (
                          <Modal title={`Record Payment · ${r.member.name}`} size="sm" trigger={<><HandCoins className="h-4 w-4" /> Record</>}>
                            <EventPayForm action={recordEventPayment.bind(null, slug, r.id)} amount={inr(e.amount)} today={dateInput(today)} modes={choices} />
                          </Modal>
                        )}
                        {regEdit && !free && r.paymentStatus === "PAID" && r.transactionId && (
                          <InlineAction action={undoEventPayment.bind(null, slug)} hidden={{ id: r.id }} confirm="Undo this payment? The ledger income entry will be removed." btn={buttonClass("ghost", "sm")}>
                            <Undo2 className="h-4 w-4" />
                          </InlineAction>
                        )}
                        {regDelete && (
                          <InlineAction action={removeRegistration.bind(null, slug)} hidden={{ id: r.id }} confirm={`Deactivate ${r.member.name}'s registration? Any payment for it leaves the accounts. It is kept and you can reactivate it later.`} btn="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50" title="Deactivate">
                            <Ban className="h-4 w-4" />
                          </InlineAction>
                        )}
                      </div>
                    )}
                  </Td>
                </tr>
              ))}
              {regs.length === 0 && (
                <tr>
                  <Td colSpan={6} className="py-10 text-center text-muted">
                    {off ? "No deactivated registrations." : "No registrations yet."}
                  </Td>
                </tr>
              )}
            </tbody>
          </Table>
        </div>
        <Pagination base={base} params={q} total={total} page={page} size={size} noun="registrations" />
      </Card>}
    </>
  );
}
