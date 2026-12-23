/* Demo data for local development. All names are fictional. Run: npx prisma db seed */
import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaClient } from "../src/generated/prisma/client";
import { makeAdapter } from "../src/lib/db-adapter";
import { DEFAULT_EXPENSE_CATEGORIES, DEFAULT_INCOME_CATEGORIES, designationRows, payModeRows } from "../src/lib/constants";
import { assignDemoPhotos } from "./demo-photos";
import { DEMO_ENGAGE, seedEngagement } from "./seed-engage";
import { GULMOHAR_LOGIN, GULMOHAR_SLUG, seedGulmohar } from "./seed-gulmohar";
import { FEATURES, type Feature } from "../src/lib/permissions";

/** View everything (except admin users); full rights on the given features. */
function access(manage: Feature[]) {
  return Object.fromEntries(FEATURES.filter((f) => f.key !== "users").map((f) => [f.key, manage.includes(f.key) ? [...f.actions] : ["view"]]));
}

const db = new PrismaClient({ adapter: makeAdapter(process.env.DATABASE_URL!) });

// Demo credentials. Override them with env vars when seeding a publicly reachable database.
const SUPER = { username: "superadmin", password: process.env.SEED_SUPERADMIN_PASSWORD || "Super@123" };
const ORG_PASSWORD = process.env.SEED_ORG_PASSWORD || "Admin@123";
const MEMBER_PIN = process.env.SEED_MEMBER_PIN || "1234";

const d = (s: string) => new Date(`${s}T00:00:00.000Z`);
const today = new Date();
const todayUTC = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
const plusDays = (n: number) => new Date(todayUTC.getTime() + n * 86400000);
const monthStart = (y: number, m: number) => new Date(Date.UTC(y, m, 1));

const FIRST = ["Arjun", "Rahul", "Vivek", "Anil", "Suresh", "Deepak", "Kiran", "Manoj", "Nikhil", "Pradeep", "Rajesh", "Sanjay", "Vinod", "Ajay", "Harish", "Gokul", "Akhil", "Midhun", "Sreejith", "Biju", "Anitha", "Priya", "Lakshmi", "Meera", "Divya", "Sneha", "Kavya", "Asha", "Reshma", "Neha"];
const LAST = ["Menon", "Nair", "Kumar", "Pillai", "Varma", "Das", "Thomas", "George", "Joseph", "Krishnan", "Raj", "Mohan"];
const BLOOD = ["A+", "B+", "O+", "AB+", "O-", "A-", "B-"];
const PLACES = ["Green Valley", "Lake View", "Hill Top", "Riverside", "Market Road", "Temple Street"];

async function main() {
  console.log("Clearing tables…");
  // order matters for FK constraints
  await db.forumLike.deleteMany();
  await db.forumImage.deleteMany();
  await db.forumReply.deleteMany();
  await db.forumThread.deleteMany();
  await db.pollVote.deleteMany();
  await db.pollOption.deleteMany();
  await db.poll.deleteMany();
  await db.eventRegistration.deleteMany();
  await db.event.deleteMany();
  await db.meetingAttachment.deleteMany();
  await db.meetingInvitee.deleteMany();
  await db.agendaItem.deleteMany();
  await db.meeting.deleteMany();
  await db.committeeMember.deleteMany();
  await db.committee.deleteMany();
  await db.contribution.deleteMany();
  await db.memberFee.deleteMany();
  await db.feePlan.deleteMany();
  await db.transaction.deleteMany();
  await db.openingBalance.deleteMany();
  await db.financeCategory.deleteMany();
  await db.noticeAttachment.deleteMany();
  await db.notice.deleteMany();
  await db.activity.deleteMany();
  await db.member.deleteMany();
  await db.memberCategory.deleteMany();
  await db.orgUser.deleteMany();
  await db.subscriptionPayment.deleteMany();
  await db.fileAsset.deleteMany();
  await db.organization.deleteMany();
  await db.superAdmin.deleteMany();

  await db.superAdmin.create({
    data: { username: SUPER.username, passwordHash: await bcrypt.hash(SUPER.password, 10), name: "Platform Admin" },
  });

  const orgPw = await bcrypt.hash(ORG_PASSWORD, 10);
  const pin = await bcrypt.hash(MEMBER_PIN, 10);

  const y = todayUTC.getUTCFullYear();
  const m = todayUTC.getUTCMonth();

  const orgs = [
    { slug: "demo", name: "Green Valley Sports Club", regNo: "GV/12/2024", amount: 300, start: monthStart(y, m - 8), end: new Date(Date.UTC(y + 1, m, 0)), active: true, members: 42 },
    { slug: "riverside", name: "Riverside Residents Association", regNo: "RRA/7/2023", amount: 200, start: monthStart(y, m - 11), end: plusDays(20), active: true, members: 14 },
    { slug: "alumni", name: "City High Alumni Association", regNo: "CHAA/3/2022", amount: 250, start: monthStart(y - 1, m), end: plusDays(-10), active: true, members: 8 },
    { slug: "arts", name: "Harmony Arts Collective", regNo: null, amount: 150, start: monthStart(y, m - 3), end: new Date(Date.UTC(y + 1, m + 6, 0)), active: false, members: 6 },
  ];

  for (const o of orgs) {
    const org = await db.organization.create({
      data: {
        slug: o.slug,
        name: o.name,
        regNo: o.regNo,
        tagline: "A vibrant community, a brighter future",
        monthlyAmount: o.amount,
        startDate: o.start,
        endDate: o.end,
        isActive: o.active,
        upiId: `${o.slug}club@okaxis`,
        upiPayeeName: o.name,
      },
    });

    // subscription payments: all past months paid except the last overdue one for "riverside"
    for (let i = 0; ; i++) {
      const month = monthStart(o.start.getUTCFullYear(), o.start.getUTCMonth() + i);
      if (month > monthStart(y, m - 1) || month > o.end) break;
      if (o.slug === "riverside" && month.getTime() === monthStart(y, m - 1).getTime()) continue;
      await db.subscriptionPayment.create({
        data: { orgId: org.id, month, amount: o.amount, paidOn: new Date(month.getTime() + 4 * 86400000), mode: "UPI", recordedBy: "Platform Admin" },
      });
    }

    await db.orgUser.createMany({
      data: [
        { orgId: org.id, username: "admin", passwordHash: orgPw, name: "Satheesh S", role: "ORG_ADMIN" },
        // limited admin users: their own feature permissions (see src/lib/permissions.ts); the admin has full access
        { orgId: org.id, username: "treasurer", passwordHash: orgPw, name: "Lekha Mohan", role: "VIEWER", mobile: "9847100201", permissions: access(["fees", "registrations", "finance", "bank"]) },
        { orgId: org.id, username: "secretary", passwordHash: orgPw, name: "Ravi Shankar", role: "VIEWER", mobile: "9847100202", permissions: access(["members", "committees", "notices", "events", "meetings", "polls", "forums"]) },
        { orgId: org.id, username: "viewer", passwordHash: orgPw, name: "Audit Viewer", role: "VIEWER", permissions: access([]) },
      ],
    });

    const [full, assoc] = await Promise.all([
      db.memberCategory.create({ data: { orgId: org.id, name: "Full Member" } }),
      db.memberCategory.create({ data: { orgId: org.id, name: "Associate Member" } }),
    ]);

    const prefix = o.slug.slice(0, 3).toUpperCase();
    const members: Awaited<ReturnType<typeof db.member.create>>[] = [];
    for (let i = 0; i < o.members; i++) {
      const name = `${FIRST[(i * 7) % FIRST.length]} ${LAST[(i * 5) % LAST.length]}`;
      const female = FIRST.indexOf(name.split(" ")[0]) >= 20;
      const status = i % 17 === 5 ? "EXPIRED" : i % 13 === 7 ? "PENDING" : "ACTIVE";
      members.push(
        await db.member.create({
          data: {
            orgId: org.id,
            membershipCode: `${prefix}${String(i + 1).padStart(3, "0")}`,
            name,
            nickname: name.split(" ")[0],
            dob: d(`${1965 + (i % 30)}-${String((i % 12) + 1).padStart(2, "0")}-${String((i % 27) + 1).padStart(2, "0")}`),
            gender: female ? "Female" : "Male",
            bloodGroup: BLOOD[i % BLOOD.length],
            maritalStatus: i % 3 === 0 ? "Single" : "Married",
            mobile: `98${String(47000000 + i * 1379 + o.slug.length * 100000).padStart(8, "0")}`,
            whatsapp: `98${String(47000000 + i * 1379 + o.slug.length * 100000).padStart(8, "0")}`,
            email: `${name.split(" ")[0].toLowerCase()}${i}@example.com`,
            address: `House ${10 + i}, ${PLACES[i % PLACES.length]}`,
            locality: PLACES[i % PLACES.length],
            emergencyContactName: `${LAST[(i * 3) % LAST.length]} Family`,
            emergencyContactNumber: `94470${String(10000 + i).padStart(5, "0")}`,
            occupation: ["Engineer", "Teacher", "Business", "Doctor", "Accountant", "Retired"][i % 6],
            qualification: ["Graduate", "Post Graduate", "Diploma", "Professional"][i % 4],
            status,
            validTill: status === "EXPIRED" ? plusDays(-30) : new Date(Date.UTC(y + 1, 2, 31)),
            categoryId: i % 5 === 0 ? assoc.id : full.id,
            pinHash: pin,
            mustChangePin: false,
            joinedAt: new Date(Date.now() - (o.members - i) * 5 * 86400000),
          },
        }),
      );
    }

    // finance
    const cats = new Map<string, number>();
    for (const n of DEFAULT_INCOME_CATEGORIES) cats.set(`I:${n}`, (await db.financeCategory.create({ data: { orgId: org.id, type: "INCOME", name: n } })).id);
    for (const n of DEFAULT_EXPENSE_CATEGORIES) cats.set(`E:${n}`, (await db.financeCategory.create({ data: { orgId: org.id, type: "EXPENSE", name: n } })).id);
    const fyY = m + 1 >= 4 ? y : y - 1;
    const fyStart = new Date(Date.UTC(fyY, 3, 1));
    await db.openingBalance.create({ data: { orgId: org.id, fyStart, bank: 150000, cash: 25000 } });

    if (o.slug !== "demo") continue;

    // --- rich demo data for the main org ---
    let rc = 1000;
    let vc = 200;
    const tx = async (type: "INCOME" | "EXPENSE", date: Date, cat: string, party: string, amount: number, mode: "CASH" | "UPI" | "BANK" | "GPAY", desc: string, source: "MANUAL" | "MEMBERSHIP_FEE" | "EVENT" | "CONTRIBUTION" = "MANUAL", sourceId?: number) =>
      db.transaction.create({
        data: {
          orgId: org.id,
          type,
          date,
          refNo: type === "INCOME" ? `RCPT-${++rc}` : `VCH-${String(++vc).padStart(4, "0")}`,
          categoryId: cats.get(`${type === "INCOME" ? "I" : "E"}:${cat}`)!,
          party,
          amount,
          mode,
          account: mode === "CASH" ? "CASH" : "BANK",
          description: desc,
          source,
          sourceId,
          createdBy: "Lekha Mohan",
        },
      });

    const monthsSoFar = Math.min(9, (y - fyY) * 12 + m - 3 + 1);
    for (let i = 0; i < monthsSoFar; i++) {
      const base = new Date(Date.UTC(fyY, 3 + i, 1));
      const at = (day: number) => new Date(base.getTime() + (day - 1) * 86400000);
      if (at(5) > todayUTC) break;
      await tx("INCOME", at(5), "Sponsorship", ["Sunrise Traders", "Metro Motors", "Valley Bank"][i % 3], 20000 + (i % 4) * 7500, "BANK", "Tournament sponsorship");
      await tx("INCOME", at(12), "Canteen Income", "Canteen Team", 6000 + (i % 3) * 1500, "CASH", "Tea & refreshments (match days)");
      if (i % 2 === 0) await tx("INCOME", at(20), "Donation", "Well-wisher", 10000, "UPI", "Support for ground maintenance");
      await tx("INCOME", at(25), "Interest Income", "Bank", 900 + i * 40, "BANK", "Bank interest");
      await tx("EXPENSE", at(3), "Ground Maintenance", "Green Field Services", 12000 + (i % 3) * 2000, "BANK", "Pitch rolling and ground work");
      await tx("EXPENSE", at(9), "Equipment", "Sports Hub", 6500 + (i % 2) * 2800, "UPI", "Balls, stumps and practice nets");
      await tx("EXPENSE", at(15), "Utilities", "Electricity Board", 3800 + i * 120, "BANK", "Ground electricity");
      await tx("EXPENSE", at(22), "Event Expense", "Canteen Team", 5200 + (i % 4) * 900, "CASH", "Match day arrangements");
      if (i % 3 === 1) await tx("EXPENSE", at(18), "Printing & Publicity", "Print World", 4500, "CASH", "Banners and posters");
    }

    // membership fees
    const plan = await db.feePlan.create({
      data: { orgId: org.id, name: `Annual Membership ${fyY}-${String(fyY + 1).slice(2)}`, periodStart: fyStart, periodEnd: new Date(Date.UTC(fyY + 1, 2, 31)), amount: 1200 },
    });
    for (const [i, mem] of members.entries()) {
      const paid = i % 6 !== 3;
      const fee = await db.memberFee.create({
        data: { orgId: org.id, memberId: mem.id, feePlanId: plan.id, amount: 1200, status: paid ? "PAID" : "UNPAID", paidOn: paid ? new Date(fyStart.getTime() + (i % 40) * 86400000) : null, mode: paid ? (i % 2 ? "GPAY" : "CASH") : null },
      });
      if (paid) {
        const t = await tx("INCOME", fee.paidOn!, "Membership Fee", mem.name, 1200, fee.mode as "CASH" | "GPAY", `Membership fee – ${mem.membershipCode}`, "MEMBERSHIP_FEE", fee.id);
        await db.memberFee.update({ where: { id: fee.id }, data: { transactionId: t.id } });
      }
    }

    // contributions
    for (const mem of members.slice(0, 10)) {
      const c = await db.contribution.create({
        data: { orgId: org.id, memberId: mem.id, title: "Club Contribution", purpose: "Ground Maintenance", amount: 1000, date: plusDays(-25), status: "PAID", mode: "GPAY" },
      });
      const t = await tx("INCOME", c.date, "Contribution", mem.name, 1000, "GPAY", "Ground maintenance contribution", "CONTRIBUTION", c.id);
      await db.contribution.update({ where: { id: c.id }, data: { transactionId: t.id } });
    }

    // committees
    const committeeDefs = [
      { name: "Executive Committee", members: [0, 1, 2, 3, 4], designations: ["President", "Secretary", "Treasurer", "Vice President", "Member"] },
      { name: "Sports Committee", members: [5, 6, 7, 8, 9, 10, 11], designations: ["Convener"] },
      { name: "Cultural Committee", members: [12, 13, 14, 15, 16, 17], designations: ["Convener"] },
      { name: "Finance Committee", members: [2, 18, 19, 20], designations: ["Chairman"] },
    ];
    const committees = [];
    for (const c of committeeDefs) {
      committees.push(
        await db.committee.create({
          data: {
            orgId: org.id,
            name: c.name,
            description: `${c.name} of ${org.name}`,
            fromDate: fyStart,
            toDate: new Date(Date.UTC(fyY + 2, 2, 31)),
            members: { create: c.members.map((idx, j) => ({ memberId: members[idx].id, designation: c.designations[j] ?? "Member" })) },
          },
          include: { members: true },
        }),
      );
    }

    // meetings
    const exec = committees[0];
    const past = await db.meeting.create({
      data: {
        orgId: org.id,
        committeeId: exec.id,
        title: "Monthly Review Meeting",
        date: plusDays(-6),
        startTime: "19:00",
        endTime: "21:00",
        venue: "Club House",
        description: "Monthly review of club activities and finance.",
        status: "COMPLETED",
        discussionPoints: "Reviewed the conduct of last weekend's matches.\nDiscussed the condition of the ground and nets.\nExplored cost estimates for repairs.",
        agendas: {
          create: [
            { seq: 1, title: "Review of previous meeting minutes", resolution: "Minutes approved unanimously.", visibility: "COMMITTEE" },
            { seq: 2, title: "Ground maintenance and net practice", resolution: "Ground maintenance work to start next week.", visibility: "ALL_MEMBERS" },
            { seq: 3, title: "Budget for upcoming events", resolution: "Provisional budget of ₹50,000 approved for upcoming events.", visibility: "ALL_MEMBERS" },
          ],
        },
        invitees: {
          create: exec.members.map((cm, i) => ({ memberId: cm.memberId, designation: cm.designation, response: i === 4 ? "REJECTED" : "ACCEPTED", respondedAt: plusDays(-8), viewedAt: plusDays(-8), attended: i !== 4 })),
        },
      },
    });
    void past;
    await db.meeting.create({
      data: {
        orgId: org.id,
        committeeId: exec.id,
        title: "Annual Day Planning",
        date: plusDays(5),
        startTime: "10:00",
        endTime: "12:00",
        venue: "Club Conference Hall",
        description: "Plan the annual day celebration.",
        responseMode: "ACCEPT_REJECT_TENTATIVE",
        agendas: { create: [{ seq: 1, title: "Annual day date and venue" }, { seq: 2, title: "Budget approval" }, { seq: 3, title: "Any other matters with the permission of the Chair" }] },
        invitees: { create: exec.members.map((cm, i) => ({ memberId: cm.memberId, designation: cm.designation, response: i < 2 ? "ACCEPTED" : i === 2 ? "TENTATIVE" : null, respondedAt: i < 3 ? plusDays(-1) : null, viewedAt: i < 4 ? plusDays(-1) : null })) },
      },
    });
    await db.meeting.create({
      data: {
        orgId: org.id,
        committeeId: null,
        title: "Annual General Body Meeting",
        date: plusDays(14),
        startTime: "17:00",
        endTime: "19:00",
        venue: "Community Hall",
        responseMode: "ACCEPT_REJECT",
        agendas: { create: [{ seq: 1, title: "Annual report" }, { seq: 2, title: "Audited accounts" }, { seq: 3, title: "Election of office bearers" }] },
        invitees: { create: members.filter((x) => x.status === "ACTIVE").map((x) => ({ memberId: x.id })) },
      },
    });

    // events
    const events = [
      { name: "Annual Sports Meet", type: "Sports", venue: "Club Ground", from: plusDays(10), to: plusDays(11), amount: 500, regs: 18 },
      { name: "Christmas Celebration", type: "Cultural", venue: "Club Hall", from: plusDays(15), to: plusDays(15), amount: 250, regs: 9 },
      { name: "Cultural Fest", type: "Cultural", venue: "Club Ground", from: plusDays(31), to: plusDays(32), amount: 300, regs: 0 },
      { name: "Friendship Cup T20", type: "Tournament", venue: "Club Ground", from: plusDays(-40), to: plusDays(-35), amount: 400, regs: 22 },
    ];
    for (const [ei, e] of events.entries()) {
      const ev = await db.event.create({
        data: {
          orgId: org.id,
          name: e.name,
          code: `EV${ei + 1}`,
          eventType: e.type,
          venue: e.venue,
          fromDate: e.from,
          toDate: e.to,
          regStart: plusDays(-20 - ei * 10),
          regEnd: new Date(e.from.getTime() - 86400000),
          amount: e.amount,
          regOpen: e.to > todayUTC,
          description: `${e.name} for all members and families.`,
        },
      });
      for (let i = 0; i < e.regs; i++) {
        const mem = members[(i * 3 + ei) % members.length];
        const sent = i % 5 !== 2 && i % 7 === 3; // UPI reference sent, not checked yet: still Not Paid
        const status = i % 5 === 2 || sent ? "UNPAID" : "PAID";
        const mode = sent ? "GPAY" : status === "UNPAID" ? null : i % 3 === 0 ? "CASH" : "GPAY";
        const reg = await db.eventRegistration.create({
          data: { orgId: org.id, eventId: ev.id, memberId: mem.id, paymentStatus: status, mode, referenceNo: mode === "GPAY" ? `4${String(100000000 + i * 7919 + ei)}` : mode === "CASH" ? `CASH-${100 + i}` : null, paidAt: status === "PAID" ? new Date() : null, verifiedBy: status === "PAID" ? "Lekha Mohan" : null },
        }).catch(() => null);
        if (reg && status === "PAID") {
          const t = await tx("INCOME", e.to < todayUTC ? e.from : todayUTC, "Event Collection", mem.name, e.amount, mode as "CASH" | "GPAY", `${e.name} registration`, "EVENT", reg.id);
          await db.eventRegistration.update({ where: { id: reg.id }, data: { transactionId: t.id } });
        }
      }
    }

    // notices
    const notices = [
      { title: "Annual Sports Meet – Registrations Open", priority: "HIGH", body: "<p>Registrations for the <strong>Annual Sports Meet</strong> are now open. Register through the member app before the deadline.</p>" },
      { title: "Annual General Body Meeting", priority: "HIGH", body: "<p>The AGM will be held at the Community Hall. All members are requested to attend.</p>" },
      { title: "Membership Renewal Reminder", priority: "MEDIUM", body: "<p>Please renew your membership for the next year on or before the due date.</p>" },
      { title: "Ground Closed for Maintenance", priority: "LOW", body: "<p>The ground will be closed on Monday for maintenance work.</p>" },
    ] as const;
    for (const [i, n] of notices.entries()) {
      await db.notice.create({
        data: { orgId: org.id, title: n.title, bodyHtml: n.body, priority: n.priority, noticeDate: plusDays(-i * 3), publishDate: plusDays(-i * 3), validFrom: plusDays(-i * 3), validTo: plusDays(20), status: "PUBLISHED", publishedAt: new Date(), createdBy: "Satheesh S" },
      });
    }
    await db.notice.create({
      data: { orgId: org.id, title: "Draft: Coaching Camp", bodyHtml: "<p>Details to follow.</p>", priority: "LOW", noticeDate: todayUTC, publishDate: plusDays(3), validFrom: plusDays(3), validTo: plusDays(30), status: "DRAFT", createdBy: "Satheesh S" },
    });

    const acts: [string, string, number][] = [
      ["member", `New member ${members[members.length - 1].name} joined the club`, 2],
      ["event", "Annual Sports Meet scheduled", 3],
      ["payment", `Payment received from ${members[3].name}`, 4],
      ["notice", "New notice: Annual General Body Meeting", 5],
    ];
    for (const [kind, message, hrs] of acts) {
      await db.activity.create({ data: { orgId: org.id, kind, message, actor: "Satheesh S", actorRole: "admin", createdAt: new Date(Date.now() - hrs * 3600000) } });
    }

    // polls and discussion forum
    await seedEngagement(db, org.id, DEMO_ENGAGE);
  }

  console.log(`Profile photos: ${await assignDemoPhotos(db)}`);
  // A real club, seeded after the stock photos so its members keep their own.
  await seedGulmohar(db, { memberPinHash: pin });

  // committee designations (Settings › Master Data): the defaults plus whatever the seeded committees use
  for (const { id } of await db.organization.findMany({ select: { id: true } })) {
    const used = await db.committeeMember.findMany({ where: { committee: { orgId: id } }, select: { designation: true }, distinct: ["designation"] });
    await db.paymentMode.createMany({ data: payModeRows(id) });
    await db.committeeDesignation.createMany({ data: designationRows(id, used.map((u) => u.designation)) });
  }
  console.log("Seed complete.");
  console.log(`  Super Admin:  /admin/login  ${SUPER.username} / ${SUPER.password}`);
  console.log(`  Org Admin:    /o/demo/admin/login  admin | treasurer | secretary | viewer / ${ORG_PASSWORD}`);
  console.log(`  Member PWA:   /o/demo/app/login  mobile of any member (see Members list) / PIN ${MEMBER_PIN}`);
  console.log(`  Gulmohar:     /o/${GULMOHAR_SLUG}/admin/login  admin / (the club's own password)  ·  /o/${GULMOHAR_SLUG}/app/login  ${GULMOHAR_LOGIN.mobile} / PIN ${MEMBER_PIN}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
