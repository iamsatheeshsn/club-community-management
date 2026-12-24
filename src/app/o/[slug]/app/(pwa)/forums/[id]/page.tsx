import { notFound } from "next/navigation";
import { Ban, Lock, MessageCircle, Pin } from "lucide-react";
import { AdminTag, AudienceTag, PhotoGrid, PostText } from "@/components/forum";
import { ReplyForm } from "@/components/forum-forms";
import { InlineAction } from "@/components/form";
import { MobileTitle } from "@/components/mobile-shell";
import { Avatar } from "@/components/ui";
import { requireMember } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { ACTIVE } from "@/lib/deactivate";
import { audienceNames, authorPhotos } from "@/lib/forum-data";
import { cn, fmtDateTime, timeAgo } from "@/lib/format";
import { thumbUrl } from "@/lib/image-rules";
import { forumWhere } from "@/lib/member-data";
import { markViewed } from "@/lib/new-content";
import { memberDeletePost, memberReply, toggleForumLike } from "@/server/forums";
import { LikeButton } from "../like-button";

export const metadata = { title: "Discussion" };

export default async function MemberThread({ params }: PageProps<"/o/[slug]/app/forums/[id]">) {
  const { slug, id } = await params;
  const { org, member } = await requireMember(slug);
  const t = await db.forumThread.findFirst({
    where: { ...(await forumWhere(org.id, member.id)), id: Number(id) || 0 },
    include: {
      member: { select: { photoFileId: true } },
      images: { orderBy: { sortOrder: "asc" }, select: { fileId: true } },
      replies: { where: ACTIVE, orderBy: { createdAt: "asc" }, include: { member: { select: { photoFileId: true } } } },
      likes: { where: { memberId: member.id }, select: { id: true } },
      _count: { select: { likes: true } },
    },
  });
  if (!t) notFound();
  await markViewed(member.id, "forum", t.id);
  const [photoOf, audienceOf] = await Promise.all([authorPhotos(org.id, [t, ...t.replies]), audienceNames(org.id, [t])]);
  const del = memberDeletePost.bind(null, slug);
  const mineThread = t.memberId === member.id;

  return (
    <>
      <MobileTitle title="Discussion" back={`/o/${slug}/app/forums`} subtitle={`${t.replies.length} ${t.replies.length === 1 ? "reply" : "replies"}`} />
      <article className="overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-line/50">
        <div className="p-4">
          <div className="flex items-center gap-2.5">
            <Avatar src={thumbUrl(photoOf(t), 40)} name={t.authorName} size={40} />
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 text-sm font-bold text-navy-900">
                <span className="truncate">{t.authorName}</span> {t.orgUserId && <AdminTag />}
              </p>
              <p className="text-[11px] text-muted" title={fmtDateTime(t.createdAt)}>
                {timeAgo(t.createdAt)}
              </p>
            </div>
            {t.pinned && (
              <span className="flex items-center gap-0.5 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                <Pin className="h-3 w-3" /> Pinned
              </span>
            )}
          </div>
          {t.audienceType === "COMMITTEE" && (
            <div className="mt-3 flex">
              <AudienceTag name={audienceOf(t)} />
            </div>
          )}
          <h1 className="mt-3 text-lg font-extrabold leading-snug text-navy-900 [overflow-wrap:anywhere]">{t.title}</h1>
          <PostText text={t.body} className="mt-1.5 text-[14px] leading-relaxed text-slate-700" />
          {t.images.length > 0 && <PhotoGrid ids={t.images.map((i) => i.fileId)} className="mt-3" />}
        </div>
        <div className="flex items-center gap-2 border-t border-line/60 px-4 py-2.5">
          <LikeButton liked={t.likes.length > 0} count={t._count.likes} action={toggleForumLike.bind(null, slug, t.id)} />
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3.5 py-1.5 text-sm font-bold text-slate-600">
            <MessageCircle className="h-4 w-4" /> {t.replies.length}
          </span>
          {mineThread && (
            <InlineAction action={del} hidden={{ id: t.id, kind: "thread" }} confirm="Deactivate your discussion? It will be hidden from members, with its replies and photos. A club admin can reactivate it." className="ml-auto">
              <button className="rounded-full p-2 text-rose-500 transition hover:bg-rose-50" aria-label="Deactivate my discussion" title="Deactivate">
                <Ban className="h-4 w-4" />
              </button>
            </InlineAction>
          )}
        </div>
      </article>

      <section id="replies" className="mt-4 scroll-mt-20">
        <h2 className="mb-2 px-1 text-sm font-extrabold text-navy-900">Replies</h2>
        {t.replies.length === 0 && <p className="rounded-2xl bg-white/70 p-4 text-center text-sm text-muted">No replies yet. Start the conversation!</p>}
        <ul className="space-y-3">
          {t.replies.map((r) => {
            const mine = r.memberId === member.id;
            return (
              <li key={r.id} className={cn("flex gap-2", mine && "flex-row-reverse")}>
                <Avatar src={thumbUrl(photoOf(r), 30)} name={r.authorName} size={30} className="mt-1" />
                <div className={cn("min-w-0 max-w-[80%]", mine && "items-end text-right")}>
                  <div
                    className={cn(
                      "inline-block rounded-2xl px-3.5 py-2 text-left shadow-sm",
                      mine ? "rounded-tr-sm bg-gradient-to-br from-brand-600 to-violet-600 text-white" : r.orgUserId ? "rounded-tl-sm bg-gradient-to-br from-indigo-50 to-violet-50 ring-1 ring-inset ring-brand-100" : "rounded-tl-sm bg-white ring-1 ring-inset ring-line/60",
                    )}
                  >
                    {!mine && (
                      <p className="flex items-center gap-1 text-[11px] font-bold text-navy-900">
                        {r.authorName} {r.orgUserId && <AdminTag />}
                      </p>
                    )}
                    <PostText text={r.body} className={cn("text-[13.5px] leading-snug", mine ? "text-white" : "text-slate-700")} />
                    {r.imageFileId && <PhotoGrid ids={[r.imageFileId]} small className="mt-2 w-56 max-w-full" />}
                  </div>
                  <div className={cn("mt-0.5 flex items-center gap-2 px-1 text-[10px] text-muted", mine && "justify-end")}>
                    <span title={fmtDateTime(r.createdAt)}>{timeAgo(r.createdAt)}</span>
                    {mine && (
                      <InlineAction action={del} hidden={{ id: r.id, kind: "reply" }} confirm="Deactivate your reply? It will be hidden from members. A club admin can reactivate it.">
                        <button className="font-semibold text-rose-500">Deactivate</button>
                      </InlineAction>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <div className="mt-4 rounded-2xl bg-white p-3 shadow-card ring-1 ring-line/50">
        {t.locked ? (
          <p className="flex items-center justify-center gap-2 py-2 text-sm text-muted">
            <Lock className="h-4 w-4" /> This discussion is locked by the admins.
          </p>
        ) : (
          <ReplyForm action={memberReply.bind(null, slug, t.id)} app placeholder={`Reply to ${t.authorName.split(" ")[0]}…`} />
        )}
      </div>
    </>
  );
}
