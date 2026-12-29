import Link from "next/link";
import { notFound } from "next/navigation";
import { Ban, Heart, Lock, MessageCircle, MessagesSquare, Pencil, Pin, PinOff, Unlock } from "lucide-react";
import { DeactivatedBanner, DeactivatedTag, DeactivatedToggle, ReactivateButton, showingDeactivated } from "@/components/deactivated";
import { AdminTag, AudienceTag, PhotoGrid, PostText } from "@/components/forum";
import { ReplyForm } from "@/components/forum-forms";
import { InlineAction } from "@/components/form";
import { Avatar, Card, CardHeader, Notice, PageHeader } from "@/components/ui";
import { requireOrgAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { ACTIVE, ONLY_DEACTIVATED } from "@/lib/deactivate";
import { audienceNames, authorPhotos } from "@/lib/forum-data";
import { fmtDateTime, timeAgo } from "@/lib/format";
import { thumbUrl } from "@/lib/image-rules";
import { adminReply, moderateForum } from "@/server/forums";

export const metadata = { title: "Discussion" };

export default async function ThreadPage({ params, searchParams }: PageProps<"/o/[slug]/admin/forums/[id]">) {
  const { slug, id } = await params;
  const { org, can } = await requireOrgAdmin(slug, "forums");
  const off = showingDeactivated(await searchParams) && can("forums:delete");
  const t = await db.forumThread.findFirst({
    where: { id: Number(id) || 0, orgId: org.id },
    include: {
      member: { select: { photoFileId: true, membershipCode: true } },
      images: { orderBy: { sortOrder: "asc" }, select: { fileId: true } },
      replies: { where: ACTIVE, orderBy: { createdAt: "asc" }, include: { member: { select: { photoFileId: true } } } },
      likes: { orderBy: { createdAt: "desc" }, take: 12, include: { member: { select: { name: true, photoFileId: true } } } },
      _count: { select: { likes: true } },
    },
  });
  if (!t) notFound();
  // this discussion's deactivated replies (admins with forums:delete can see and reactivate them)
  const [offCount, offReplies] = can("forums:delete")
    ? await Promise.all([
        db.forumReply.count({ where: { threadId: t.id, ...ONLY_DEACTIVATED } }),
        off ? db.forumReply.findMany({ where: { threadId: t.id, ...ONLY_DEACTIVATED }, orderBy: { createdAt: "asc" }, include: { member: { select: { photoFileId: true } } } }) : [],
      ])
    : [0, []];
  const replies = off ? offReplies : t.replies;
  const here = `/o/${slug}/admin/forums/${t.id}`;
  const [photoOf, audienceOf] = await Promise.all([authorPhotos(org.id, [t, ...replies]), audienceNames(org.id, [t])]);
  const committee = audienceOf(t);
  const act = moderateForum.bind(null, slug);
  const heroBtn = "inline-flex h-9 items-center gap-2 rounded-xl bg-white/15 px-3.5 text-sm font-bold text-white ring-1 ring-inset ring-white/25 hover:bg-white/25";

  return (
    <>
      <PageHeader
        title={t.title}
        icon={MessagesSquare}
        subtitle={`Started by ${t.authorName} · ${fmtDateTime(t.createdAt)}`}
        back={{ href: `/o/${slug}/admin/forums`, label: "Discussion Forums" }}
        actions={
          <>
            {can("forums:edit") && (
              <Link href={`${here}/edit`} className={heroBtn}>
                <Pencil className="h-4 w-4" /> Edit
              </Link>
            )}
            {can("forums:edit") && (
              <InlineAction action={act} hidden={{ id: t.id, op: t.pinned ? "unpin" : "pin" }} btn={heroBtn}>
                {t.pinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />} {t.pinned ? "Unpin" : "Pin"}
              </InlineAction>
            )}
            {can("forums:edit") && (
              <InlineAction action={act} hidden={{ id: t.id, op: t.locked ? "unlock" : "lock" }} confirm={t.locked ? undefined : "Lock this discussion? Members will no longer be able to reply."} btn={heroBtn}>
                {t.locked ? <Unlock className="h-4 w-4" /> : <Lock className="h-4 w-4" />} {t.locked ? "Unlock" : "Lock"}
              </InlineAction>
            )}
            {can("forums:delete") && (
              <InlineAction action={act} hidden={{ id: t.id, op: "delete" }} confirm="Deactivate this discussion? It will be hidden from members. Its replies and photos are kept, and you can reactivate it later." btn={`${heroBtn} hover:bg-rose-500`}>
                <Ban className="h-4 w-4" /> Deactivate
              </InlineAction>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="space-y-4">
          <Card className="p-5">
            <div className="flex items-center gap-3">
              <Avatar src={thumbUrl(photoOf(t), 48)} name={t.authorName} size={48} className="shadow" />
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 font-bold text-ink">
                  {t.authorName} {t.orgUserId && <AdminTag />}
                </p>
                <p className="text-xs text-muted">
                  {t.member?.membershipCode ? `${t.member.membershipCode} · ` : ""}
                  {timeAgo(t.createdAt)}
                </p>
              </div>
              <div className="ml-auto flex min-w-0 flex-wrap justify-end gap-1.5">
                <AudienceTag name={committee} />
                {t.pinned && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-700 ring-1 ring-inset ring-amber-200">
                    <Pin className="h-3 w-3" /> Pinned
                  </span>
                )}
                {t.locked && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-600">
                    <Lock className="h-3 w-3" /> Locked
                  </span>
                )}
              </div>
            </div>
            <PostText text={t.body} className="mt-4 text-[15px] leading-relaxed text-ink" />
            {t.images.length > 0 && <PhotoGrid ids={t.images.map((i) => i.fileId)} className="mt-4 max-w-2xl" />}
            <div className="mt-4 flex items-center gap-4 border-t border-line/70 pt-3 text-sm">
              <span className="inline-flex items-center gap-1.5 font-semibold text-rose-600">
                <Heart className="h-4 w-4 fill-rose-500 text-rose-500" /> {t._count.likes} {t._count.likes === 1 ? "like" : "likes"}
              </span>
              <span className="inline-flex items-center gap-1.5 font-semibold text-brand-700">
                <MessageCircle className="h-4 w-4" /> {t.replies.length} {t.replies.length === 1 ? "reply" : "replies"}
              </span>
            </div>
          </Card>

          <Card>
            <CardHeader
              title={off ? `Deactivated replies (${replies.length})` : `Replies (${t.replies.length})`}
              action={can("forums:delete") && <DeactivatedToggle base={here} showing={off} count={offCount} className="h-8" />}
            />
            {off && <DeactivatedBanner what="replies" base={here} />}
            <div className="p-4">
              {replies.length === 0 && <p className="rounded-xl bg-slate-50 p-4 text-center text-sm text-muted">{off ? "No deactivated replies." : "No replies yet. Be the first to respond."}</p>}
              <ul className="space-y-4">
                {replies.map((r) => (
                  <li key={r.id} className="group flex gap-3">
                    <Avatar src={thumbUrl(photoOf(r), 36)} name={r.authorName} size={36} />
                    <div className="min-w-0 flex-1">
                      <div className={`rounded-2xl rounded-tl-sm px-4 py-2.5 ${r.orgUserId ? "bg-linear-to-br from-brand-50 to-violet-50 ring-1 ring-inset ring-brand-100" : "bg-slate-50 ring-1 ring-inset ring-line/70"}`}>
                        <p className="flex items-center gap-1.5 text-xs font-bold text-ink">
                          {r.authorName} {r.orgUserId && <AdminTag />}
                        </p>
                        <PostText text={r.body} className="mt-0.5 text-sm text-ink" />
                        {r.imageFileId && <PhotoGrid ids={[r.imageFileId]} small className="mt-2 max-w-xs" />}
                      </div>
                      <div className="mt-1 flex items-center gap-3 pl-2 text-[11px] text-muted">
                        <span title={fmtDateTime(r.createdAt)}>{timeAgo(r.createdAt)}</span>
                        {off ? (
                          <>
                            <DeactivatedTag at={r.deactivatedAt} />
                            <ReactivateButton slug={slug} kind="reply" id={r.id} compact />
                          </>
                        ) : (
                          can("forums:delete") && (
                            <InlineAction action={act} hidden={{ id: r.id, op: "delete-reply" }} confirm="Deactivate this reply? It will be hidden from members. It is kept and you can reactivate it later.">
                              <button className="font-semibold text-rose-600 opacity-70 hover:underline group-hover:opacity-100">Deactivate</button>
                            </InlineAction>
                          )
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
              {!off && can("forums:create") && (
                <div className="mt-5 border-t border-line/70 pt-4">
                  {t.locked && (
                    <div className="mb-3">
                      <Notice tone="amber">This discussion is locked for members. As an admin you can still reply.</Notice>
                    </div>
                  )}
                  <ReplyForm action={adminReply.bind(null, slug, t.id)} placeholder="Reply as admin…" />
                </div>
              )}
            </div>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader title={`Liked by (${t._count.likes})`} />
            <div className="p-4">
              {t.likes.length === 0 ? (
                <p className="text-sm text-muted">No likes yet.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {t.likes.map((l) => (
                    <span key={l.id} className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 py-0.5 pl-0.5 pr-2.5 text-xs font-medium text-rose-900 ring-1 ring-inset ring-rose-100">
                      <Avatar src={thumbUrl(l.member.photoFileId ? `/api/files/${l.member.photoFileId}` : null, 20)} name={l.member.name} size={20} /> {l.member.name}
                    </span>
                  ))}
                  {t._count.likes > t.likes.length && <span className="px-1 text-xs text-muted">+{t._count.likes - t.likes.length} more</span>}
                </div>
              )}
            </div>
          </Card>
          <Card className="p-4 text-xs text-muted">
            <p className="mb-1 font-bold text-ink">Audience</p>
            <p className="mb-3">{committee ? `Only members of ${committee} can see this discussion and reply.` : "All members can see this discussion and reply."}</p>
            <p className="mb-1 font-bold text-ink">Moderation</p>
            Pin important discussions to keep them on top, lock a discussion to stop new replies, or deactivate posts that break the club&apos;s rules (they are kept and can be reactivated). Members can deactivate their own posts from the app.
          </Card>
        </div>
      </div>
    </>
  );
}
