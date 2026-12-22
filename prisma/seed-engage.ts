/* Demo polls and discussion-forum posts, dated relative to today so live polls stay live. */
import type { PrismaClient } from "../src/generated/prisma/client";

type PollDef = {
  question: string;
  description?: string;
  options: string[];
  /** days from today */
  start: number;
  end: number;
  status?: "DRAFT" | "PUBLISHED";
  multiple?: boolean;
  maxChoices?: number;
  anonymous?: boolean;
  results?: "ALWAYS" | "AFTER_VOTE" | "AFTER_CLOSE";
  /** name prefix of the committee that votes; everyone when left out */
  committee?: string;
  /** share of active members who vote (0–1) */
  turnout?: number;
  /** relative popularity of each option */
  weights?: number[];
  /** index (by member id, among the voters) of a member left without a vote, e.g. the demo login, so the app shows "needs your vote" */
  skipMember?: number;
};

type Post = { by: number | "admin"; text: string; hoursAgo: number; image?: string };
type ThreadDef = Post & { title: string; images?: string[]; pinned?: boolean; locked?: boolean; replies?: Post[]; likes?: number };

export type EngageContent = { polls: PollDef[]; threads: ThreadDef[] };

export const DEMO_ENGAGE: EngageContent = {
  polls: [
    {
      question: "Which slot suits you best for the weekend practice sessions?",
      description: "We will fix the timetable for January based on this poll.",
      options: ["Saturday morning", "Saturday evening", "Sunday morning", "Sunday evening"],
      start: -3,
      end: 5,
      turnout: 0.6,
      weights: [3, 2, 5, 1],
      skipMember: 0,
    },
    {
      question: "Which new activities should the club add next year?",
      description: "Pick up to two. The committee will start with the most popular ones.",
      options: ["Badminton coaching", "Yoga & fitness", "Swimming", "Chess club", "Cycling group"],
      start: -1,
      end: 10,
      multiple: true,
      maxChoices: 2,
      results: "ALWAYS",
      turnout: 0.45,
      weights: [4, 5, 2, 1, 3],
    },
    {
      question: "Choose the colour for the new club jersey",
      options: ["Royal blue", "Emerald green", "Maroon", "Black & gold"],
      start: -14,
      end: -4,
      anonymous: true,
      results: "AFTER_CLOSE",
      turnout: 0.8,
      weights: [5, 2, 1, 3],
    },
    {
      question: "Venue for the next executive committee retreat",
      options: ["Club house", "Hill-station resort", "Online (video call)"],
      start: 4,
      end: 12,
      committee: "Executive",
    },
    {
      question: "Should the annual subscription be revised for 2027–28?",
      options: ["Yes, a small increase is fine", "No, keep it the same", "Need more details first"],
      start: 7,
      end: 21,
      status: "DRAFT",
    },
  ],
  threads: [
    {
      by: "admin",
      title: "Welcome to the club discussion board 👋",
      text: "This is the place to share ideas, photos and questions with fellow members.\n\nA few simple rules: be kind, stay on topic and no advertising. Admins may remove posts that break these rules.",
      hoursAgo: 24 * 12,
      pinned: true,
      likes: 26,
      replies: [
        { by: 3, text: "Great idea! Much better than scrolling through the WhatsApp group.", hoursAgo: 24 * 11 },
        { by: 8, text: "Can we share match photos here too?", hoursAgo: 24 * 11 - 5 },
        { by: "admin", text: "Yes, absolutely. You can attach up to four photos to every post.", hoursAgo: 24 * 11 - 6 },
        { by: 17, text: "Thank you for setting this up. Will the notices still come on the app?", hoursAgo: 24 * 10 },
        { by: "admin", text: "Yes, notices stay where they are. This board is for conversations between members.", hoursAgo: 24 * 10 - 2 },
        { by: 21, text: "Nice and simple to use, even for those of us who aren't great with phones 👍", hoursAgo: 24 * 7 },
      ],
    },
    {
      by: 2,
      title: "Anyone up for a morning run this Sunday?",
      text: "Planning a 5 km run around the lake, starting 6:00 am from the club gate. All paces welcome!",
      hoursAgo: 30,
      likes: 18,
      replies: [
        { by: 5, text: "Count me in 🏃", hoursAgo: 28 },
        { by: 11, text: "I'll join, but I may walk the last kilometre 😄", hoursAgo: 20 },
        { by: 19, text: "Can we start at 6:15 instead? The buses from Market Road only come at 5:50.", hoursAgo: 16 },
        { by: 2, text: "Sure, let's make it 6:15 at the club gate.", hoursAgo: 15 },
        { by: 0, text: "See you there. I'll bring some water bottles.", hoursAgo: 6 },
        { by: 14, text: "Is it okay to bring my 12-year-old son?", hoursAgo: 3 },
        { by: 2, text: "Of course! Kids are very welcome. We'll keep a relaxed pace for the first lap.", hoursAgo: 2 },
        { by: 23, text: "I'll bring the first-aid kit from the club office, just in case.", hoursAgo: 1 },
      ],
    },
    {
      by: 6,
      title: "Ideas for the annual day cultural programme",
      text: "The cultural committee is collecting ideas. Skits, music, a quiz, a family talent show… what would you like to see this year?",
      hoursAgo: 24 * 4,
      likes: 21,
      replies: [
        { by: 12, text: "A family quiz would be fun, with mixed teams of kids and parents.", hoursAgo: 24 * 4 - 3 },
        { by: 9, text: "Please keep a slot for the veterans' music band!", hoursAgo: 24 * 3 },
        { by: 15, text: "+1 for the talent show. Last year's dance by the juniors was the highlight.", hoursAgo: 24 * 2 },
        { by: 1, text: "Could we do a short photo slideshow of the year's events at the start?", hoursAgo: 26 },
        { by: 25, text: "A short drama by the seniors would be lovely. Happy to help with the script.", hoursAgo: 22 },
        { by: "admin", text: "Noted, everyone. The committee meets on Friday and will share a draft programme here.", hoursAgo: 10 },
        { by: 6, text: "Thanks for all the ideas! Volunteers for the quiz, please reply here so we can plan the rounds.", hoursAgo: 7 },
        { by: 12, text: "I'll volunteer for the quiz 🙋", hoursAgo: 5 },
      ],
    },
    {
      by: 10,
      title: "Lost: blue water bottle near court 2",
      text: "Left a blue steel bottle with my name sticker near court 2 on Tuesday evening. Has anyone seen it?",
      hoursAgo: 24 * 2,
      likes: 7,
      replies: [
        { by: 4, text: "I saw a blue bottle on the bench near the scoreboard yesterday.", hoursAgo: 24 * 2 - 2 },
        { by: "admin", text: "It's with the caretaker at the club office. You can collect it any evening.", hoursAgo: 24 * 2 - 4 },
        { by: 10, text: "Got it back. Thank you both! 🙏", hoursAgo: 24 },
      ],
    },
    {
      by: "admin",
      title: "Ground closed for maintenance next weekend",
      text: "The main ground will be closed on Saturday and Sunday for re-turfing. The indoor courts stay open as usual.",
      hoursAgo: 24 * 6,
      locked: true,
      likes: 13,
      replies: [
        { by: 7, text: "Will the Sunday coaching batch move to the indoor court?", hoursAgo: 24 * 6 - 3 },
        { by: "admin", text: "Yes, the coaches will run both batches indoors on Sunday at the usual time. Closing this thread now.", hoursAgo: 24 * 6 - 4 },
      ],
    },
  ],
};

export const GULMOHAR_ENGAGE: EngageContent = {
  polls: [
    {
      question: "Which month suits you for our 30th anniversary get-together in 2027?",
      description: "Thirty years since we left school! Vote for the month that works best for you and your family.",
      options: ["January 2027", "April 2027 (summer holidays)", "May 2027", "December 2027"],
      start: -2,
      end: 12,
      turnout: 0.7,
      weights: [2, 6, 3, 2],
      // GM97-003, the member who can log in, still has to vote
      skipMember: 2,
    },
    {
      question: "What should we gift our school for the 30th anniversary?",
      description: "Pick up to two. We will present the most popular gift at the anniversary function.",
      options: ["Library books", "Sports equipment", "Smart classroom projector", "Scholarship fund"],
      start: -1,
      end: 20,
      multiple: true,
      maxChoices: 2,
      results: "ALWAYS",
      turnout: 0.55,
      weights: [3, 4, 5, 4],
    },
  ],
  threads: [
    {
      by: "admin",
      title: "Welcome to the Gulmohar discussion board 🌺",
      text: "Share your school memories, old photos and news here. Let's keep it friendly and respectful.",
      hoursAgo: 24 * 9,
      pinned: true,
      likes: 6,
      replies: [{ by: 2, text: "Wonderful! Will dig out some old photos from 1997.", hoursAgo: 24 * 8 }],
    },
    {
      by: 0,
      title: "Photos from Ente Vidyalayam Season 10",
      text: "A few pictures from the felicitation programme at our school. Thank you all for coming!",
      hoursAgo: 24 * 3,
      images: ["notice-1-2.webp", "notice-1-3.webp", "event-1.webp"],
      likes: 9,
      replies: [
        { by: 3, text: "Such a proud moment for all of us 👏", hoursAgo: 24 * 3 - 4 },
        { by: 5, text: "Great to see our teachers again after so many years.", hoursAgo: 40 },
        { by: 2, text: "Here is one more from the stage.", hoursAgo: 20, image: "notice-1-4.webp" },
      ],
    },
    {
      by: 9,
      title: "Who remembers our 10th standard tour?",
      text: "Thinking of the trip we took in 1997. Does anyone still have photos from it? It would be lovely to show them at the anniversary.",
      hoursAgo: 30,
      likes: 4,
      replies: [
        { by: 11, text: "I think Reji had a camera on that trip!", hoursAgo: 26 },
        { by: 1, text: "I'll check with my brother, he kept all the albums.", hoursAgo: 8 },
      ],
    },
  ],
};

const DAY = 86400000;

/** Creates the polls and discussions for one organisation from active members (polls) and all members (posts). */
export async function seedEngagement(db: PrismaClient, orgId: number, content: EngageContent, opts: { image?: (name: string) => Promise<number> } = {}) {
  const now = new Date();
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const inDays = (n: number) => new Date(today.getTime() + n * DAY);
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600000);

  const admin = await db.orgUser.findFirst({ where: { orgId, role: "ORG_ADMIN" }, orderBy: { id: "asc" } });
  const members = await db.member.findMany({ where: { orgId, status: { not: "INACTIVE" } }, orderBy: { id: "asc" }, select: { id: true, name: true, status: true } });
  const active = members.filter((m) => m.status === "ACTIVE");
  if (!admin || !members.length) return;
  const committees = await db.committee.findMany({ where: { orgId }, include: { members: { select: { memberId: true } } } });

  for (const p of content.polls) {
    const committee = p.committee ? committees.find((c) => c.name.startsWith(p.committee!)) : undefined;
    const ended = p.end < 0;
    const poll = await db.poll.create({
      data: {
        orgId,
        publishedAt: new Date(),
        question: p.question,
        description: p.description ?? null,
        multiple: !!p.multiple,
        maxChoices: p.maxChoices ?? null,
        anonymous: !!p.anonymous,
        results: p.results ?? "AFTER_VOTE",
        startDate: inDays(p.start),
        endDate: inDays(p.end),
        status: p.status ?? "PUBLISHED",
        audienceType: committee ? "COMMITTEE" : "ALL",
        audienceRefId: committee?.id ?? null,
        createdBy: admin.name,
        createdAt: inDays(Math.min(p.start, 0) - 2),
        options: { create: p.options.map((text, i) => ({ text, sortOrder: i })) },
      },
      include: { options: { orderBy: { sortOrder: "asc" } } },
    });
    // Only polls that have opened get votes.
    if (poll.status !== "PUBLISHED" || p.start > 0 || !p.turnout) continue;
    const pool = committee ? active.filter((m) => committee.members.some((c) => c.memberId === m.id)) : active;
    const weights = p.weights ?? p.options.map(() => 1);
    const bag = weights.flatMap((w, i) => Array<number>(w).fill(i));
    const votes: { pollId: number; optionId: number; memberId: number; createdAt: Date }[] = [];
    const span = Math.max(1, Math.min(p.end, 0) - p.start);
    pool.forEach((m, i) => {
      if (i === p.skipMember || ((i * 37) % 100) / 100 >= p.turnout!) return;
      const first = bag[(i * 7 + 3) % bag.length];
      const picks = new Set([first]);
      if (p.multiple && i % 3 !== 0) picks.add(bag[(i * 11 + 5) % bag.length]);
      for (const o of [...picks].slice(0, p.maxChoices ?? picks.size)) {
        votes.push({ pollId: poll.id, optionId: poll.options[o].id, memberId: m.id, createdAt: new Date(inDays(p.start).getTime() + ((i % span) + 0.4) * DAY) });
      }
    });
    if (votes.length) await db.pollVote.createMany({ data: votes });
    if (ended) await db.poll.update({ where: { id: poll.id }, data: { closedAt: inDays(p.end + 1) } });
  }

  const author = (by: number | "admin") =>
    by === "admin" ? { orgUserId: admin.id, memberId: null, authorName: admin.name } : { orgUserId: null, memberId: members[by % members.length].id, authorName: members[by % members.length].name };

  for (const t of content.threads) {
    const images: number[] = [];
    if (opts.image) for (const name of t.images ?? []) images.push(await opts.image(name));
    const replies = t.replies ?? [];
    const last = replies.length ? Math.min(...replies.map((r) => r.hoursAgo)) : t.hoursAgo;
    const thread = await db.forumThread.create({
      data: {
        orgId,
        title: t.title,
        body: t.text,
        ...author(t.by),
        pinned: !!t.pinned,
        locked: !!t.locked,
        createdAt: hoursAgo(t.hoursAgo),
        lastPostAt: hoursAgo(last),
        images: { create: images.map((fileId, i) => ({ fileId, sortOrder: i })) },
      },
    });
    for (const r of replies) {
      await db.forumReply.create({
        data: { threadId: thread.id, body: r.text, ...author(r.by), imageFileId: r.image && opts.image ? await opts.image(r.image) : null, createdAt: hoursAgo(r.hoursAgo) },
      });
    }
    // a fixed but well-mixed set of members (101 is prime, so every member gets a different rank)
    const likers = members
      .map((m, i) => ({ m, rank: (i * 37 + t.title.length * 11) % 101 }))
      .sort((a, b) => a.rank - b.rank)
      .slice(0, t.likes ?? 0)
      .map((x) => x.m);
    if (likers.length) await db.forumLike.createMany({ data: likers.map((m) => ({ threadId: thread.id, memberId: m.id, createdAt: hoursAgo(t.hoursAgo / 2) })) });
  }
}
