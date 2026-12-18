/* "Gulmohar Memories of 97" (the SSLC 1997 batch reunion of Govt. VHSS Vellanad), added to the demo data with the club's
 * permission. Its content comes from prisma/seed-assets/gulmohar/club.json and the images beside it (office-bearer
 * photos cropped from the club's own posters); files are referenced as "seed:gulmohar/<file>" like the demo avatars.
 *
 * seedGulmohar() builds the whole club and is called by prisma/seed.ts (which first empties the database).
 * addGulmoharMeetings(), addGulmoharEvents(), addGulmoharFees() and activateGulmoharMember() are exported separately so an existing copy of the club
 * can be brought up to date without re-seeding. */
import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import type { PrismaClient } from "../src/generated/prisma/client";
import { DEFAULT_EXPENSE_CATEGORIES, DEFAULT_INCOME_CATEGORIES } from "../src/lib/constants";
import { GULMOHAR_ENGAGE, seedEngagement } from "./seed-engage";

const DIR = path.join(process.cwd(), "prisma", "seed-assets", "gulmohar");
export const GULMOHAR_SLUG = "gulmohar97";
/** The club admin's own password, as a bcrypt hash only (never the password itself: this repository is public).
 *  The club keeps the password; SEED_GULMOHAR_ADMIN_HASH overrides it without a code change. */
const ADMIN_PASSWORD_HASH = process.env.SEED_GULMOHAR_ADMIN_HASH || "$2b$10$HoZv7iSVEVRml26c/chqS.TxJt5VLVbFqvVGoflQ/t9h.bwobJCaW";
/** The one member who can sign in to the member app (General Secretary). */
export const GULMOHAR_LOGIN = { code: "GM97-003", mobile: "9000097003" };

type Club = {
  org: { slug: string; name: string; regNo: string | null; tagline: string | null; monthlyAmount: number; startDate: string; endDate: string; upiPayeeName: string | null; fyStartMonth: number; logo: string | null; banner: string | null };
  categories: string[];
  openingBalances: { fyStart: string; bank: number; cash: number }[];
  notices: { title: string; bodyHtml: string; priority: "LOW" | "MEDIUM" | "HIGH"; noticeDate: string; publishDate: string; validFrom: string; validTo: string; status: "DRAFT" | "PUBLISHED" | "ARCHIVED"; createdBy: string; files: string[] }[];
  events: { name: string; code: string | null; eventType: string | null; venue: string | null; fromDate: string; toDate: string; regStart: string | null; regEnd: string | null; amount: number; regOpen: boolean; description: string | null; banner: string | null }[];
  members: { code: string; name: string; category: string | null; notes: string | null; photo: string | null }[];
  committees: { name: string; description: string | null; fromDate: string; toDate: string; isActive: boolean; members: [string, string][] }[];
};

const d = (s: string) => new Date(`${s}T00:00:00.000Z`);
const dn = (s: string | null) => (s ? d(s) : null);

export async function seedGulmohar(db: PrismaClient, opts: { memberPinHash: string }) {
  const club = JSON.parse(readFileSync(path.join(DIR, "club.json"), "utf8")) as Club;
  const { logo, banner, ...o } = club.org;
  const org = await db.organization.create({ data: { ...o, startDate: d(o.startDate), endDate: d(o.endDate), isActive: true } });

  const file = async (name: string | null, module: string, isPublic = false) =>
    name
      ? (
          await db.fileAsset.create({
            data: { orgId: org.id, module, originalName: path.basename(name), storedPath: `seed:gulmohar/${name}`, mime: name.endsWith(".webp") ? "image/webp" : "image/jpeg", size: statSync(path.join(DIR, name)).size, isPublic, uploadedBy: "Club setup" },
          })
        ).id
      : null;

  await db.organization.update({ where: { id: org.id }, data: { logoFileId: await file(logo, "logo", true), bannerFileId: await file(banner, "banner", true) } });
  await db.orgUser.create({ data: { orgId: org.id, username: "admin", passwordHash: ADMIN_PASSWORD_HASH, name: "Gulmohar Admin", role: "ORG_ADMIN" } });

  const cats = new Map<string, number>();
  for (const name of club.categories) cats.set(name, (await db.memberCategory.create({ data: { orgId: org.id, name } })).id);
  for (const name of DEFAULT_INCOME_CATEGORIES) await db.financeCategory.create({ data: { orgId: org.id, type: "INCOME", name } });
  for (const name of DEFAULT_EXPENSE_CATEGORIES) await db.financeCategory.create({ data: { orgId: org.id, type: "EXPENSE", name } });
  for (const b of club.openingBalances) await db.openingBalance.create({ data: { orgId: org.id, fyStart: d(b.fyStart), bank: b.bank, cash: b.cash } });

  for (const { files, ...n } of club.notices) {
    const ids: number[] = [];
    for (const f of files) ids.push((await file(f, "notices"))!);
    await db.notice.create({
      data: {
        ...n,
        orgId: org.id,
        noticeDate: d(n.noticeDate),
        publishDate: d(n.publishDate),
        validFrom: d(n.validFrom),
        validTo: d(n.validTo),
        audienceType: "ALL",
        attachments: { create: ids.map((fileId) => ({ fileId })) },
      },
    });
  }

  for (const { banner: b, ...e } of club.events) {
    await db.event.create({
      data: { ...e, orgId: org.id, fromDate: d(e.fromDate), toDate: d(e.toDate), regStart: dn(e.regStart), regEnd: dn(e.regEnd), bannerFileId: await file(b, "events") },
    });
  }

  const memberId = new Map<string, number>();
  for (const m of club.members) {
    const created = await db.member.create({
      data: {
        orgId: org.id,
        membershipCode: m.code,
        name: m.name,
        mobile: `TBD-${m.code}`,
        status: "ACTIVE",
        categoryId: m.category ? cats.get(m.category) : null,
        notes: m.notes,
        photoFileId: await file(m.photo, "members"),
        mustChangePin: true,
      },
    });
    memberId.set(m.code, created.id);
  }

  for (const c of club.committees) {
    await db.committee.create({
      data: {
        orgId: org.id,
        name: c.name,
        description: c.description,
        fromDate: d(c.fromDate),
        toDate: d(c.toDate),
        isActive: c.isActive,
        members: { create: c.members.map(([code, designation]) => ({ memberId: memberId.get(code)!, designation })) },
      },
    });
  }

  await activateGulmoharMember(db, org.id, opts.memberPinHash);
  await addGulmoharMeetings(db, org.id);
  await addGulmoharEvents(db, org.id);
  await addGulmoharFees(db, org.id);
  await seedEngagement(db, org.id, GULMOHAR_ENGAGE, { image: async (name) => (await file(name, "forums"))! });
  return org.id;
}

/** Gives the General Secretary a mobile number and PIN so the member app can be tried. Everyone else is Active (so they count
 *  in polls and reports) but has no mobile number yet, so cannot log in. */
export async function activateGulmoharMember(db: PrismaClient, orgId: number, pinHash: string) {
  await db.member.update({
    where: { orgId_membershipCode: { orgId, membershipCode: GULMOHAR_LOGIN.code } },
    data: { mobile: GULMOHAR_LOGIN.mobile, status: "ACTIVE", pinHash, mustChangePin: false, joinedAt: d("2017-03-26") },
  });
}

/** A completed preparatory meeting for Ente Vidyalayam Season 10 and three upcoming ones (dated from today, so they stay upcoming). */
export async function addGulmoharMeetings(db: PrismaClient, orgId: number) {
  const now = new Date();
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const inDays = (n: number) => new Date(today.getTime() + n * 86400000);
  const committees = await db.committee.findMany({ where: { orgId }, include: { members: { orderBy: { id: "asc" } } } });
  const byName = (prefix: string) => committees.find((c) => c.name.startsWith(prefix))!;
  const council = byName("Office Bearers");
  const advisory = byName("Advisory");
  const invite = (c: (typeof committees)[number]) => c.members.map((m) => ({ memberId: m.memberId, designation: m.designation.split(" · ")[0].slice(0, 60) }));
  const everyone = (await db.member.findMany({ where: { orgId, status: { not: "INACTIVE" } }, select: { id: true } })).map((m) => ({ memberId: m.id }));

  await db.meeting.create({
    data: {
      orgId,
      committeeId: council.id,
      title: "Ente Vidyalayam Season 10 – Preparatory Meeting",
      date: d("2026-11-08"),
      startTime: "10:30",
      endTime: "12:30",
      venue: "Govt. VHSS Vellanad",
      description: "Planning for എന്റെ വിദ്യാലയം Season 10 on 22 November 2026.",
      status: "COMPLETED",
      agendas: { create: [{ seq: 1, title: "Programme schedule for the day" }, { seq: 2, title: "Students and teachers to be felicitated" }, { seq: 3, title: "Volunteer duties and arrangements" }] },
      invitees: { create: invite(council) },
    },
  });
  await db.meeting.create({
    data: {
      orgId,
      committeeId: council.id,
      title: "Governing Council Meeting",
      date: inDays(10),
      startTime: "19:30",
      endTime: "20:30",
      venue: "Online (Google Meet)",
      description: "ഭരണസമിതി യോഗം — monthly meeting of the office bearers and governing council.",
      responseMode: "ACCEPT_REJECT_TENTATIVE",
      agendas: { create: [{ seq: 1, title: "Review of Ente Vidyalayam Season 10" }, { seq: 2, title: "Accounts and membership update" }, { seq: 3, title: "10th anniversary celebration – first discussion" }] },
      invitees: { create: invite(council) },
    },
  });
  await db.meeting.create({
    data: {
      orgId,
      committeeId: advisory.id,
      title: "Advisory Committee Meeting",
      date: inDays(17),
      startTime: "18:00",
      endTime: "19:00",
      venue: "Online (Google Meet)",
      description: "ഉപദേശകസമിതി യോഗം.",
      agendas: { create: [{ seq: 1, title: "Suggestions for the 10th anniversary" }, { seq: 2, title: "Charitable activities for 2027" }] },
      invitees: { create: invite(advisory) },
    },
  });
  await db.meeting.create({
    data: {
      orgId,
      committeeId: null,
      title: "10th Anniversary – General Body Meeting",
      date: inDays(45),
      startTime: "10:00",
      endTime: "13:00",
      venue: "Govt. VHSS Vellanad",
      description: "പൊതുയോഗം — all batch members are invited.",
      agendas: { create: [{ seq: 1, title: "Annual report and accounts" }, { seq: 2, title: "10th anniversary celebration plan" }, { seq: 3, title: "Any other matters with the permission of the Chair" }] },
      invitees: { create: everyone },
    },
  });
}

/** SENT = the member sent a UPI reference that the treasurer hasn't checked yet: still Not Paid (UNPAID). */
type Pay = "PAID" | "SENT" | "UNPAID";
const EVENTS = [
  { code: "ONAM26", name: "Onam Celebration 2026", eventType: "Cultural", venue: "Govt. VHSS Vellanad", from: "2026-08-30", to: "2026-08-30", regStart: "2026-08-01", regEnd: "2026-08-25", amount: 400, regs: 22, stride: 3, offset: 0,
    description: "ഓണാഘോഷം 2026 — Onam sadya, pookkalam and games for batch members and their families." },
  { code: "XMAS26", name: "Christmas & New Year Get-together", eventType: "Get-together", venue: "Vellanad", from: "2026-12-27", to: "2026-12-27", regStart: "2026-12-05", regEnd: "2026-12-24", amount: 300, regs: 15, stride: 5, offset: 1,
    description: "ക്രിസ്മസ് – പുതുവത്സര സംഗമം — an evening together with carols, cake and dinner." },
  { code: "TRIP27", name: "Family Trip to Ponmudi", eventType: "Tour", venue: "Ponmudi", from: "2027-02-14", to: "2027-02-14", regStart: "2026-12-10", regEnd: "2027-02-05", amount: 1200, regs: 9, stride: 7, offset: 4,
    description: "പൊന്മുടി കുടുംബയാത്ര — a day trip for members and families. Bus, breakfast and lunch included." },
  { code: "AN10", name: "10th Anniversary Celebration", eventType: "Anniversary", venue: "Govt. VHSS Vellanad", from: "2027-03-28", to: "2027-03-28", regStart: "2026-12-15", regEnd: "2027-03-20", amount: 500, regs: 7, stride: 9, offset: 6,
    description: "പത്താം വാർഷികാഘോഷം — ten years since our first reunion. Cultural programmes, felicitations and lunch." },
];

/** Registrations for Ente Vidyalayam Season 10 plus four more events (one past, three upcoming) with paid and not-paid
 *  registrations; paid ones post an "Event Collection" receipt like the app does. The member who can sign in (GM97-003) is
 *  registered for some events and left free to register for the Ponmudi trip. */
export async function addGulmoharEvents(db: PrismaClient, orgId: number) {
  const now = new Date();
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const members = await db.member.findMany({ where: { orgId }, orderBy: { membershipCode: "asc" }, select: { id: true, name: true, membershipCode: true } });
  const me = members.findIndex((m) => m.membershipCode === GULMOHAR_LOGIN.code);
  const category = await db.financeCategory.findFirstOrThrow({ where: { orgId, type: "INCOME", name: "Event Collection" } });
  const last = await db.transaction.findMany({ where: { orgId, type: "INCOME", refNo: { startsWith: "RCPT-" } }, select: { refNo: true } });
  let rcpt = last.reduce((m, t) => Math.max(m, Number(t.refNo.slice(5)) || 0), 1000);

  const pick = (n: number, stride: number, offset: number) => {
    const out: number[] = [];
    for (let i = 0; out.length < Math.min(n, members.length); i++) {
      const k = (offset + i * stride) % members.length;
      if (!out.includes(k)) out.push(k);
    }
    return out;
  };
  const register = async (ev: { id: number; name: string; amount: number }, idx: number[], dayOf: (i: number) => Date, statusOf: (i: number, k: number) => Pay) => {
    for (const [i, k] of idx.entries()) {
      const m = members[k];
      const day = dayOf(i);
      const at = new Date(day.getTime() + (240 + ((i * 7) % 12) * 60 + ((i * 13) % 60)) * 60000); // 9:30 am – 9:30 pm IST
      const free = ev.amount === 0;
      const pay: Pay = free ? "PAID" : statusOf(i, k);
      const status = pay === "PAID" ? "PAID" : "UNPAID";
      const mode = free || pay === "UNPAID" ? null : pay === "SENT" || i % 3 !== 0 ? "GPAY" : "CASH";
      const ref = mode === "GPAY" ? String(612400000000 + (ev.id * 7919 + i * 104729) % 99999999) : null;
      const reg = await db.eventRegistration.create({
        data: { orgId, eventId: ev.id, memberId: m.id, registeredAt: at, paymentStatus: status, mode, referenceNo: ref, paidAt: status === "PAID" && !free ? at : null, verifiedBy: status === "PAID" && !free ? "Gulmohar Admin" : null },
      });
      if (status === "PAID" && !free) {
        const t = await db.transaction.create({
          data: { orgId, type: "INCOME", date: day, refNo: `RCPT-${++rcpt}`, categoryId: category.id, party: m.name, amount: ev.amount, mode: mode!, account: mode === "CASH" ? "CASH" : "BANK", description: `${ev.name} registration`, source: "EVENT", sourceId: reg.id, createdBy: "Gulmohar Admin" },
        });
        await db.eventRegistration.update({ where: { id: reg.id }, data: { transactionId: t.id } });
      }
    }
  };

  // Ente Vidyalayam Season 10 (free): 20 members registered in the fortnight before the day.
  const ev10 = await db.event.findFirst({ where: { orgId, name: { startsWith: "Ente Vidyalayam" } } });
  if (ev10 && !(await db.eventRegistration.count({ where: { eventId: ev10.id } }))) {
    const idx = pick(20, 1, 0);
    await register({ id: ev10.id, name: ev10.name, amount: Number(ev10.amount) }, idx, (i) => d(`2026-11-${String(5 + (i % 15)).padStart(2, "0")}`), () => "PAID");
  }

  for (const e of EVENTS) {
    const from = d(e.from);
    const regEnd = d(e.regEnd);
    const ev = await db.event.create({
      data: { orgId, code: e.code, name: e.name, eventType: e.eventType, venue: e.venue, fromDate: from, toDate: d(e.to), regStart: d(e.regStart), regEnd, amount: e.amount, regOpen: regEnd >= today, description: e.description },
    });
    let idx = pick(e.regs, e.stride, e.offset);
    if (e.code === "TRIP27") idx = idx.filter((k) => k !== me);
    else if (me >= 0 && !idx.includes(me)) idx = [me, ...idx.slice(0, -1)];
    const past = d(e.to) < today;
    const start = d(e.regStart).getTime();
    const end = Math.min(regEnd.getTime(), today.getTime());
    const span = Math.max(1, Math.round((end - start) / 86400000));
    await register(
      { id: ev.id, name: e.name, amount: e.amount },
      idx,
      (i) => new Date(start + ((i * 3) % (span + 1)) * 86400000),
      (i, k) => (past ? "PAID" : k === me ? (e.code === "AN10" ? "UNPAID" : "PAID") : i % 5 === 3 ? "UNPAID" : i % 6 === 4 ? "SENT" : "PAID"),
    );
  }
}

/** Annual membership 2026–27 (₹600) for all 26 members, 21 paid and 5 due (the member who can sign in among the due),
 *  plus contributions: sponsorship for Ente Vidyalayam Season 10 and pledges to the 10th anniversary fund.
 *  Every payment posts a receipt to Finance with the same wording the app uses. */
export async function addGulmoharFees(db: PrismaClient, orgId: number) {
  if (await db.feePlan.count({ where: { orgId } })) return;
  const now = new Date();
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const members = await db.member.findMany({ where: { orgId }, orderBy: { membershipCode: "asc" }, select: { id: true, name: true, membershipCode: true } });
  const byCode = new Map(members.map((m) => [m.membershipCode, m]));
  const cat = async (name: string) => (await db.financeCategory.findFirstOrThrow({ where: { orgId, type: "INCOME", name } })).id;
  const [feeCat, contribCat] = [await cat("Membership Fee"), await cat("Contribution")];
  const last = await db.transaction.findMany({ where: { orgId, type: "INCOME", refNo: { startsWith: "RCPT-" } }, select: { refNo: true } });
  let rcpt = last.reduce((m, t) => Math.max(m, Number(t.refNo.slice(5)) || 0), 1000);
  const receipt = (date: Date, categoryId: number, m: { name: string; membershipCode: string }, amount: number, mode: "CASH" | "GPAY" | "UPI", description: string, source: "MEMBERSHIP_FEE" | "CONTRIBUTION", sourceId: number) =>
    db.transaction.create({
      data: { orgId, type: "INCOME", date, refNo: `RCPT-${++rcpt}`, categoryId, party: `${m.name} (${m.membershipCode})`, amount, mode, account: mode === "CASH" ? "CASH" : "BANK", description, source, sourceId, createdBy: "Gulmohar Admin" },
    });
  const modeOf = (i: number) => (["CASH", "GPAY", "UPI"] as const)[i % 3];
  const refOf = (mode: string, i: number) => (mode === "CASH" ? null : String(615200000000 + ((i + 1) * 7919 * 104729) % 99999999));

  const plan = await db.feePlan.create({ data: { orgId, name: "Annual Membership 2026–27", periodStart: d("2026-04-01"), periodEnd: d("2027-03-31"), amount: 600 } });
  for (const [i, m] of members.entries()) {
    const due = i % 5 === 2; // GM97-003, 008, 013, 018, 023
    const paidOn = new Date(Math.min(d("2026-04-05").getTime() + ((i * 9) % 200) * 86400000, today.getTime()));
    const mode = modeOf(i);
    const reference = due ? null : refOf(mode, i);
    const fee = await db.memberFee.create({
      data: { orgId, memberId: m.id, feePlanId: plan.id, amount: 600, status: due ? "UNPAID" : "PAID", paidOn: due ? null : paidOn, mode: due ? null : mode, reference },
    });
    if (!due) {
      const t = await receipt(paidOn, feeCat, m, 600, mode, `${plan.name}${reference ? ` · Ref ${reference}` : ""}`, "MEMBERSHIP_FEE", fee.id);
      await db.memberFee.update({ where: { id: fee.id }, data: { transactionId: t.id } });
    }
  }

  const sponsor = "Ente Vidyalayam Season 10";
  const fund = "10th Anniversary Fund";
  // [code, title, purpose, amount, date, paid]
  const contributions: [string, string, string, number, string, boolean][] = [
    ["GM97-001", sponsor, "Student felicitation & mementos", 5000, "2026-10-20", true],
    ["GM97-010", sponsor, "Student felicitation & mementos", 3000, "2026-10-22", true],
    ["GM97-002", sponsor, "Student felicitation & mementos", 2500, "2026-10-25", true],
    ["GM97-005", sponsor, "Student felicitation & mementos", 2000, "2026-10-28", true],
    ["GM97-004", sponsor, "Student felicitation & mementos", 2000, "2026-11-01", true],
    ["GM97-006", sponsor, "Student felicitation & mementos", 1500, "2026-11-04", true],
    ["GM97-011", sponsor, "Student felicitation & mementos", 1000, "2026-11-07", true],
    ["GM97-019", sponsor, "Student felicitation & mementos", 1000, "2026-11-10", true],
    ["GM97-026", sponsor, "Student felicitation & mementos", 1000, "2026-11-14", true],
    ["GM97-012", fund, "Anniversary celebration 2027", 2000, "2026-12-08", true],
    ["GM97-020", fund, "Anniversary celebration 2027", 2000, "2026-12-09", true],
    ["GM97-007", fund, "Anniversary celebration 2027", 2000, "2026-12-10", false],
    ["GM97-009", fund, "Anniversary celebration 2027", 2000, "2026-12-10", false],
    ["GM97-014", fund, "Anniversary celebration 2027", 2000, "2026-12-11", false],
  ];
  for (const [i, [code, title, purpose, amount, day, paid]] of contributions.entries()) {
    const m = byCode.get(code);
    if (!m) continue;
    const date = new Date(Math.min(d(day).getTime(), today.getTime()));
    const mode = modeOf(i + 1);
    const c = await db.contribution.create({
      data: { orgId, memberId: m.id, title, purpose, amount, date, status: paid ? "PAID" : "UNPAID", mode: paid ? mode : null, reference: paid ? refOf(mode, i + 40) : null },
    });
    if (paid) {
      const t = await receipt(date, contribCat, m, amount, mode, `${title} – ${purpose}`, "CONTRIBUTION", c.id);
      await db.contribution.update({ where: { id: c.id }, data: { transactionId: t.id } });
    }
  }
}
