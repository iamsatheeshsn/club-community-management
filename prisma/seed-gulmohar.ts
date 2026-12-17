/* "Gulmohar Memories of 97" (the SSLC 1997 batch reunion of Govt. VHSS Vellanad), added to the demo data with the club's
 * permission. Its content comes from prisma/seed-assets/gulmohar/club.json and the images beside it (office-bearer
 * photos cropped from the club's own posters); files are referenced as "seed:gulmohar/<file>" like the demo avatars.
 *
 * seedGulmohar() builds the whole club and is called by prisma/seed.ts (which first empties the database).
 * addGulmoharMeetings() and activateGulmoharMember() are exported separately so an existing copy of the club
 * can be brought up to date without re-seeding. */
import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import type { PrismaClient } from "../src/generated/prisma/client";
import { DEFAULT_EXPENSE_CATEGORIES, DEFAULT_INCOME_CATEGORIES } from "../src/lib/constants";

const DIR = path.join(process.cwd(), "prisma", "seed-assets", "gulmohar");
export const GULMOHAR_SLUG = "gulmohar97";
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

export async function seedGulmohar(db: PrismaClient, opts: { orgPasswordHash: string; memberPinHash: string }) {
  const club = JSON.parse(readFileSync(path.join(DIR, "club.json"), "utf8")) as Club;
  const { logo, banner, ...o } = club.org;
  const org = await db.organization.create({ data: { ...o, startDate: d(o.startDate), endDate: d(o.endDate), isActive: true } });

  const file = async (name: string | null, module: string, isPublic = false) =>
    name
      ? (
          await db.fileAsset.create({
            data: { orgId: org.id, module, originalName: path.basename(name), storedPath: `seed:gulmohar/${name}`, mime: "image/jpeg", size: statSync(path.join(DIR, name)).size, isPublic, uploadedBy: "Club setup" },
          })
        ).id
      : null;

  await db.organization.update({ where: { id: org.id }, data: { logoFileId: await file(logo, "logo", true), bannerFileId: await file(banner, "banner", true) } });
  await db.orgUser.create({ data: { orgId: org.id, username: "admin", passwordHash: opts.orgPasswordHash, name: "Gulmohar Admin", role: "ORG_ADMIN" } });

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
        status: "PENDING",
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
  return org.id;
}

/** Gives the General Secretary a mobile number and PIN so the member app can be tried; everyone else stays Pending. */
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
