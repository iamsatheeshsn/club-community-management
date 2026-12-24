import Link from "next/link";
import { Ban, Heart, ImageIcon, Lock, MessageCircle, MessagesSquare, Pencil, Pin, PinOff, Plus, Unlock, Users } from "lucide-react";
import { DeactivatedBanner, DeactivatedTag, DeactivatedToggle, ReactivateButton, showingDeactivated } from "@/components/deactivated";
import { AdminTag, AudienceTag, PhotoGrid } from "@/components/forum";
import { InlineAction } from "@/components/form";
import { Pagination, Tabs, pageOf, sp } from "@/components/list-tools";
import { Avatar, Card, EmptyState, LinkButton, MiniStat, PageHeader } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { ACTIVE, ONLY_DEACTIVATED } from "@/lib/deactivate";
import { audienceNames, authorPhotos } from "@/lib/forum-data";
import { timeAgo } from "@/lib/format";
import { thumbUrl } from "@/lib/image-rules";
import { moderateForum } from "@/server/forums";
import type { Prisma } from "@/generated/prisma/client";

export const metadata = { title: "Discussion Forums" };

export default async function ForumsPage({ params, searchParams }: PageProps<"/o/[slug]/admin/forums">) {
  const { slug } = await params;
  const q = await searchParams;
  const { org, can } = await requireOrgAdmin(slug, "forums");
  const base = `/o/${slug}/admin/forums`;
  const tab = sp(q, "tab") ?? "";
  const search = sp(q, "q") ?? "";
  const off = showingDeactivated(q);
  const byTab: Record<string, Prisma.ForumThreadWhereInput> = {
    pinned: { pinned: true },
    locked: { locked: true },
    members: { memberId: { not: null } },
    photos: { images: { some: {} } },
  };
  const where: Prisma.ForumThreadWhereInput = { orgId: org.id, ...(byTab[tab] ?? {}), ...(search ? { OR: [{ title: { contains: search } }, { body: { contains: search } }, { authorName: { contains: search } }] } : {}), ...(off ? ONLY_DEACTIVATED : {}) };
  const { page, size, skip, take } = pageOf(q, 10);
  const [total, threads, all, replies, photos, people, pinnedN, lockedN, offCount] = await Promise.all([
    db.forumThread.count({ where }),
    db.forumThread.findMany({
      where,
      orderBy: [{ pinned: "desc" }, { lastPostAt: "desc" }],
      skip,
      take,
      include: {
        member: { select: { photoFileId: true } },
        images: { orderBy: { sortOrder: "asc" }, select: { fileId: true } },
        _count: { select: { replies: { where: ACTIVE }, likes: true } },
        replies: { where: ACTIVE, orderBy: { createdAt: "desc" }, take: 1, select: { authorName: true, createdAt: true } },
      },
    }),
    db.forumThread.count({ where: { orgId: org.id } }),
    db.forumReply.count({ where: { thread: { orgId: org.id } } }),
    db.forumImage.count({ where: { thread: { orgId: org.id } } }).then(async (n) => n + (await db.forumReply.count({ where: { thread: { orgId: org.id }, imageFileId: { not: null } } }))),
    Promise.all([
      db.forumThread.findMany({ where: { orgId: org.id, memberId: { not: null } }, select: { memberId: true }, distinct: ["memberId"] }),
      db.forumReply.findMany({ where: { thread: { orgId: org.id }, memberId: { not: null } }, select: { memberId: true }, distinct: ["memberId"] }),
    ]).then(([a, b]) => new Set([...a, ...b].map((x) => x.memberId)).size),
    db.forumThread.count({ where: { orgId: org.id, pinned: true } }),
    db.forumThread.count({ where: { orgId: org.id, locked: true } }),
    db.forumThread.count({ where: { orgId: org.id, ...ONLY_DEACTIVATED } }),
  ]);
  const [photoOf, audienceOf] = await Promise.all([authorPhotos(org.id, threads), audienceNames(org.id, threads)]);
  const act = moderateForum.bind(null, slug);
  const tabHref = (t: string) => {
    const s = new URLSearchParams();
    if (t) s.set("tab", t);
    if (search) s.set("q", search);
    if (off) s.set("deactivated", "1");
    return s.toString() ? `${base}?${s}` : base;
  };

  return (
    <>
      <PageHeader
        title="Discussion Forums"
        icon={MessagesSquare}
        subtitle="Conversations started by admins, for all members or one committee."
        actions={
          can("forums:create") && (
            <LinkButton href={`${base}/new`}>
              <Plus className="h-4 w-4" /> Start Discussion
            </LinkButton>
          )
        }
      >
        <Tabs
          items={[
            { href: tabHref(""), label: "All", active: !tab, count: off ? undefined : all },
            { href: tabHref("pinned"), label: "Pinned", active: tab === "pinned", count: off ? undefined : pinnedN },
            { href: tabHref("members"), label: "By members", active: tab === "members" },
            { href: tabHref("photos"), label: "With photos", active: tab === "photos" },
            { href: tabHref("locked"), label: "Locked", active: tab === "locked", count: off ? undefined : lockedN },
          ]}
        />
      </PageHeader>

      <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MiniStat icon={MessagesSquare} tone="violet" label="Discussions" value={all} />
        <MiniStat icon={MessageCircle} tone="blue" label="Replies" value={replies} />
        <MiniStat icon={ImageIcon} tone="amber" label="Photos Shared" value={photos} />
        <MiniStat icon={Users} tone="green" label="Members Taking Part" value={people} />
      </div>

      <form action={base} className="mb-4 flex gap-2">
        {tab && <input type="hidden" name="tab" value={tab} />}
        {off && <input type="hidden" name="deactivated" value="1" />}
        <input name="q" defaultValue={search} placeholder="Search discussions, messages or names…" className="h-10 w-full max-w-md rounded-xl border border-line bg-white px-3 text-sm shadow-sm focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100" />
        <button className="rounded-xl bg-navy-900 px-4 text-sm font-semibold text-white">Search</button>
        {can("forums:delete") && <DeactivatedToggle base={base} showing={off} count={offCount} className="ml-auto h-10" />}
      </form>
      {off && (
        <div className="-mx-4 -mt-4 mb-4">
          <DeactivatedBanner what="discussions" base={base} />
        </div>
      )}

      {threads.length === 0 ? (
        <Card className="p-6">
          {off ? (
            <EmptyState icon={MessagesSquare} title="No deactivated discussions" text={search || tab ? "Try another tab or search." : undefined} />
          ) : (
            <EmptyState icon={MessagesSquare} title={search || tab ? "No discussions match" : "No discussions yet"} text={search || tab ? "Try another tab or search." : "Start the first conversation, for all members or for one committee."} />
          )}
        </Card>
      ) : (
        <div className="space-y-3">
          {threads.map((t) => {
            const last = t.replies[0];
            return (
              <Card key={t.id} className={`overflow-hidden transition hover:shadow-lg ${t.pinned ? "ring-2 ring-amber-200" : ""}`}>
                <div className="flex gap-4 p-4">
                  <Avatar src={thumbUrl(photoOf(t), 44)} name={t.authorName} size={44} className="shadow-sm" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                      <span className="font-bold text-ink">{t.authorName}</span>
                      {t.orgUserId && <AdminTag />}
                      <span className="text-muted">· {timeAgo(t.createdAt)}</span>
                      {t.pinned && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 ring-1 ring-inset ring-amber-200">
                          <Pin className="h-3 w-3" /> Pinned
                        </span>
                      )}
                      {t.locked && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                          <Lock className="h-3 w-3" /> Locked
                        </span>
                      )}
                      <AudienceTag name={audienceOf(t)} />
                      {off && <DeactivatedTag at={t.deactivatedAt} />}
                    </div>
                    {off ? (
                      <p className="mt-1 text-[15px] font-extrabold leading-snug text-muted">{t.title}</p>
                    ) : (
                      <Link href={`${base}/${t.id}`} className="mt-1 block text-[15px] font-extrabold leading-snug text-navy-900 hover:text-brand-700">
                        {t.title}
                      </Link>
                    )}
                    <p className="mt-1 line-clamp-2 text-sm text-slate-600">{t.body}</p>
                    {t.images.length > 0 &&
                      (off ? (
                        <PhotoGrid ids={t.images.map((i) => i.fileId)} small className="mt-2.5 max-w-md" />
                      ) : (
                        <Link href={`${base}/${t.id}`} className="mt-2.5 block max-w-md">
                          <PhotoGrid ids={t.images.map((i) => i.fileId)} small inLink />
                        </Link>
                      ))}
                    <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-muted">
                      <span className="inline-flex items-center gap-1 font-semibold text-brand-700">
                        <MessageCircle className="h-4 w-4" /> {t._count.replies} {t._count.replies === 1 ? "reply" : "replies"}
                      </span>
                      <span className="inline-flex items-center gap-1 font-semibold text-rose-600">
                        <Heart className="h-4 w-4" /> {t._count.likes}
                      </span>
                      {last && (
                        <span>
                          Last reply by <span className="font-semibold text-ink">{last.authorName}</span> · {timeAgo(last.createdAt)}
                        </span>
                      )}
                    </div>
                  </div>
                  {off ? (
                    can("forums:delete") && (
                      <div className="shrink-0">
                        <ReactivateButton slug={slug} kind="thread" id={t.id} />
                      </div>
                    )
                  ) : (can("forums:edit") || can("forums:delete")) && (
                    <div className="flex shrink-0 flex-col gap-0.5">
                      {can("forums:edit") && (
                        <Link href={`${base}/${t.id}/edit`} className="rounded-lg p-2 text-brand-600 hover:bg-brand-50" title="Edit">
                          <Pencil className="h-4 w-4" />
                        </Link>
                      )}
                      {can("forums:edit") && (
                        <InlineAction action={act} hidden={{ id: t.id, op: t.pinned ? "unpin" : "pin" }}>
                          <button className="rounded-lg p-2 text-amber-600 hover:bg-amber-50" title={t.pinned ? "Unpin" : "Pin to top"}>
                            {t.pinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
                          </button>
                        </InlineAction>
                      )}
                      {can("forums:edit") && (
                        <InlineAction action={act} hidden={{ id: t.id, op: t.locked ? "unlock" : "lock" }} confirm={t.locked ? undefined : "Lock this discussion? Members will no longer be able to reply."}>
                          <button className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" title={t.locked ? "Unlock" : "Lock replies"}>
                            {t.locked ? <Unlock className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
                          </button>
                        </InlineAction>
                      )}
                      {can("forums:delete") && (
                        <InlineAction action={act} hidden={{ id: t.id, op: "delete" }} confirm={`Deactivate “${t.title}”? Members will no longer see it. Its replies and photos are kept, and you can reactivate it later.`}>
                          <button className="rounded-lg p-2 text-rose-600 hover:bg-rose-50" title="Deactivate">
                            <Ban className="h-4 w-4" />
                          </button>
                        </InlineAction>
                      )}
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
      {total > size && (
        <Card className="mt-4">
          <Pagination base={base} params={q} total={total} page={page} size={size} noun="discussions" />
        </Card>
      )}
    </>
  );
}
