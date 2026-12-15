import { notFound } from "next/navigation";
import { Pagination, paginate } from "@/components/list-tools";
import QRCode from "qrcode";
import { CalendarDays, CheckCircle2, Clock, Download, Hourglass, MapPin, Paperclip, Smartphone, Users } from "lucide-react";
import { CopyButton } from "@/components/client-bits";
import { MobileTitle } from "@/components/mobile-shell";
import { Avatar, Notice } from "@/components/ui";
import { requireMember } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { eventPhase, upiLink } from "@/lib/domain";
import { fmtDate, fmtDateTime, inr, toNum, todayUTC } from "@/lib/format";
import { fileUrl } from "@/lib/storage";
import { registerForEvent, submitEventPayment } from "@/server/member-app";
import { ReferenceForm, RegisterButton } from "../event-actions";

export const metadata = { title: "Event" };

export default async function MemberEvent({ params, searchParams }: PageProps<"/o/[slug]/app/events/[id]">) {
  const { slug, id } = await params;
  const q = await searchParams;
  const { org, member } = await requireMember(slug);
  const e = await db.event.findFirst({ where: { id: Number(id) || 0, orgId: org.id } });
  if (!e) notFound();
  const today = todayUTC();
  const [reg, registered] = await Promise.all([
    db.eventRegistration.findUnique({ where: { eventId_memberId: { eventId: e.id, memberId: member.id } } }),
    db.eventRegistration.findMany({ where: { eventId: e.id }, include: { member: { select: { name: true, photoFileId: true } } }, orderBy: { registeredAt: "asc" }, take: 60 }),
  ]);
  const phase = eventPhase(e, today);
  const amount = toNum(e.amount);
  const upi = org.upiId && amount > 0 ? upiLink({ upiId: org.upiId, payee: org.upiPayeeName || org.name, amount, note: `${e.code || e.name} ${member.membershipCode}`.slice(0, 60) }) : null;
  const upiQr = upi ? await QRCode.toDataURL(upi, { margin: 1, width: 200 }) : null;

  const pgR = paginate(registered, q, 12, "rpage");
  return (
    <>
      <MobileTitle title="Event Details" back={`/o/${slug}/app/events`} />
      <div className="overflow-hidden rounded-3xl bg-white shadow-card ring-1 ring-line/50">
        {e.bannerFileId ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={fileUrl(e.bannerFileId)!} alt="" className="h-44 w-full object-cover" />
        ) : (
          <div className="relative h-28 overflow-hidden bg-gradient-to-br from-navy-900 via-brand-600 to-sky-500">
            <div className="bg-dots-white absolute inset-0 [mask-image:linear-gradient(to_left,black,transparent)]" />
            <span className="glow-orb -right-6 -top-8 h-32 w-32 bg-violet-400/40" />
          </div>
        )}
        <div className="space-y-3 p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold text-navy-900">{e.name}</h2>
              {e.eventType && <p className="text-xs font-semibold uppercase tracking-wide text-brand-600">{e.eventType}</p>}
            </div>
            <span className="rounded-xl bg-brand-50 px-3 py-1.5 text-sm font-bold text-brand-700">{amount ? inr(amount) : "Free"}</span>
          </div>
          <div className="space-y-1.5 text-sm text-ink">
            <div className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-brand-600" /> {fmtDate(e.fromDate, "long")}
              {e.toDate > e.fromDate && ` – ${fmtDate(e.toDate, "long")}`}
            </div>
            {e.venue && (
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-brand-600" /> {e.venue}
              </div>
            )}
            {(e.regStart || e.regEnd) && (
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-brand-600" /> Registration {fmtDate(e.regStart) || "now"} – {fmtDate(e.regEnd) || "event day"}
              </div>
            )}
          </div>
          {e.description && <p className="whitespace-pre-line text-sm text-muted">{e.description}</p>}
          {e.attachmentFileId && (
            <a href={`${fileUrl(e.attachmentFileId)}?download=1`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-600">
              <Paperclip className="h-4 w-4" /> Download brochure
            </a>
          )}
        </div>
      </div>

      <div className="mt-5 space-y-4">
        {!reg && phase === "OPEN" && member.status === "ACTIVE" && <RegisterButton action={registerForEvent.bind(null, slug, e.id)} label={amount ? `Register · ${inr(amount)}` : "Register for Free"} />}
        {!reg && phase !== "OPEN" && <Notice tone="amber">{phase === "COMPLETED" ? "This event is over." : phase === "UPCOMING" ? `Registration opens on ${fmtDate(e.regStart)}.` : "Registration is closed."}</Notice>}

        {reg?.paymentStatus === "PAID" && (
          <div className="flex items-center gap-3 rounded-2xl bg-emerald-50 p-4 ring-1 ring-emerald-100">
            <CheckCircle2 className="h-6 w-6 text-emerald-600" />
            <div className="text-sm">
              <div className="font-bold text-emerald-800">You are registered!</div>
              <div className="text-emerald-700">{amount ? `Payment confirmed${reg.paidAt ? ` on ${fmtDateTime(reg.paidAt)}` : ""}.` : "See you there."}</div>
            </div>
          </div>
        )}
        {reg?.paymentStatus === "PENDING_VERIFICATION" && (
          <div className="flex items-center gap-3 rounded-2xl bg-amber-50 p-4 ring-1 ring-amber-100">
            <Hourglass className="h-6 w-6 text-amber-600" />
            <div className="text-sm">
              <div className="font-bold text-amber-800">Payment under verification</div>
              <div className="text-amber-700">Reference {reg.referenceNo} submitted. You&apos;ll see “Paid” once the treasurer confirms.</div>
            </div>
          </div>
        )}
        {reg && reg.paymentStatus !== "PAID" && amount > 0 && (
          <div className="space-y-4 rounded-3xl bg-white p-4 shadow-card ring-1 ring-line/50">
            <h3 className="flex items-center gap-2 font-bold text-navy-900">
              <Smartphone className="h-5 w-5 text-brand-600" /> Pay by UPI
            </h3>
            {upi ? (
              <>
                {/* The club uses a personal UPI ID, and UPI apps block "pay" links to personal IDs from other apps,
                    so members copy the ID and pay from their own UPI app (or save the QR and scan it from the gallery). */}
                <div className="flex items-center gap-4">
                  <div className="flex shrink-0 flex-col items-center gap-1">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={upiQr!} alt="UPI QR code" className="h-28 w-28 rounded-xl ring-1 ring-line" />
                    <a href={upiQr!} download={`pay-${(e.code || "event").replace(/[^A-Za-z0-9-]/g, "")}-qr.png`} className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700">
                      <Download className="h-3.5 w-3.5" /> Save QR
                    </a>
                  </div>
                  <div className="min-w-0 text-sm">
                    <div className="text-muted">Pay to</div>
                    <div className="font-semibold text-navy-900">{org.upiPayeeName || org.name}</div>
                    <div className="break-all font-mono text-xs text-muted">{org.upiId}</div>
                    <div className="mt-1 text-lg font-extrabold text-brand-700">{inr(amount, { decimals: amount % 1 !== 0 })}</div>
                  </div>
                </div>

                <ol className="space-y-3 rounded-2xl bg-slate-50 p-3 text-sm text-navy-900 ring-1 ring-inset ring-line/70">
                  <li className="flex gap-2.5">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white">1</span>
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold">Copy the UPI ID</div>
                      <div className="mt-1.5 flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 ring-1 ring-line">
                        <span className="truncate font-mono text-[13px]">{org.upiId}</span>
                        <CopyButton text={org.upiId!} label="Copy" className="shrink-0 text-xs" />
                      </div>
                    </div>
                  </li>
                  <li className="flex gap-2.5">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white">2</span>
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold">Pay from your UPI app</div>
                      <p className="text-xs text-muted">Open GPay, PhonePe, Paytm or your bank app, choose “Pay to UPI ID”, paste the ID and check the name shows “{org.upiPayeeName || org.name}”.</p>
                    </div>
                  </li>
                  <li className="flex gap-2.5">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white">3</span>
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold">Pay exactly {inr(amount, { decimals: amount % 1 !== 0 })}</div>
                      <div className="mt-1.5 flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 ring-1 ring-line">
                        <span className="truncate text-[13px] text-muted">
                          Note: <span className="font-mono text-navy-900">{`${e.code || e.name} ${member.membershipCode}`.slice(0, 60)}</span>
                        </span>
                        <CopyButton text={amount % 1 === 0 ? String(amount) : amount.toFixed(2)} label="Amount" className="shrink-0 text-xs" />
                      </div>
                    </div>
                  </li>
                  <li className="flex gap-2.5">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white">4</span>
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold">Come back, enter the transaction ID and attach the screenshot</div>
                      <p className="text-xs text-muted">The 12-digit UPI transaction ID / UTR is on the payment success screen and in your app&apos;s payment history. Take a screenshot of that screen too.</p>
                    </div>
                  </li>
                </ol>
                <p className="text-xs text-muted">Prefer scanning? Tap “Save QR”, then use “Scan from gallery” / “Upload QR” in your UPI app.</p>
              </>
            ) : (
              <Notice tone="amber">The organization has not set up a UPI ID yet. Please pay the treasurer directly.</Notice>
            )}
            {upi && <ReferenceForm action={submitEventPayment.bind(null, slug, e.id)} current={reg.referenceNo} proofUrl={fileUrl(reg.proofFileId)} />}
          </div>
        )}

        <div className="rounded-3xl bg-white p-4 shadow-card ring-1 ring-line/50">
          <h3 className="mb-3 flex items-center gap-2 font-bold text-navy-900">
            <Users className="h-5 w-5 text-brand-600" /> Registered Members ({registered.length})
          </h3>
          {registered.length === 0 ? (
            <p className="text-sm text-muted">Be the first to register!</p>
          ) : (
            <div className="grid grid-cols-4 gap-3">
              {pgR.items.map((r) => (
                <div key={r.id} className="flex flex-col items-center gap-1 text-center">
                  <Avatar src={fileUrl(r.member.photoFileId)} name={r.member.name} size={44} />
                  <span className="line-clamp-2 text-[11px] font-medium leading-tight">{r.member.name}</span>
                </div>
              ))}
            </div>
          )}
          <Pagination compact base={`/o/${slug}/app/events/${e.id}`} params={q} total={pgR.total} page={pgR.page} size={pgR.size} param="rpage" noun="registered" />
        </div>
      </div>
    </>
  );
}
