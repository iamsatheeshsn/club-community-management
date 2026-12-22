import Link from "next/link";
import { Lock, MessageCircle, MessagesSquare, Pin, Plus } from "lucide-react";
import { AdminTag, PhotoGrid } from "@/components/forum";
import { MobileTitle } from "@/components/mobile-shell";
import { NewDot } from "@/components/new-content";
import { Pagination, Tabs, paginate, sp } from "@/components/list-tools";
import { Avatar } from "@/components/ui";
import { requireMember } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { ACTIVE } from "@/lib/deactivate";
import { authorPhotos } from "@/lib/forum-data";
import { timeAgo } from "@/lib/format";
import { newIds } from "@/lib/new-content";
import { thumbUrl } from "@/lib/image-rules";
import { toggleForumLike } from "@/server/forums";
import { LikeButton } from "./like-button";

export const metadata = { title: "Discussions" };

export default async function MemberForums({ params, searchParams }: PageProps<"/o/[slug]/app/forums">) {
  const { slug } = await params;
  const q = await searchParams;
  const { org, member } = await requireMember(slug);
  const base = `/o/${slug}/app/forums`;
  const tab = sp(q, "tab") === "mine" ? "mine" : sp(q, "tab") === "photos" ? "photos" : "";
  const threads = await db.forumThread.findMany({
    where: { orgId: org.id, ...(tab === "mine" ? { OR: [{ memberId: member.id }, { replies: { some: { memberId: member.id, ...ACTIVE } } }] } : tab === "photos" ? { images: { some: {} } } : {}) },
    orderBy: [{ pinned: "desc" }, { lastPostAt: "desc" }],
    include: {
      member: { select: { photoFileId: true } },
      images: { orderBy: { sortOrder: "asc" }, select: { fileId: true } },
      likes: { where: { memberId: member.id }, select: { id: true } },
      _count: { select: { replies: { where: ACTIVE }, likes: true } },
    },
    take: 200,
  });
  const pg = paginate(threads, q, 10);
  const [photoOf, fresh] = await Promise.all([authorPhotos(org.id, pg.items), newIds("forums", member)]);

  return (
    <>
      <MobileTitle
        title="Discussions"
        subtitle="Talk, share photos and ideas"
        right={
          <Link href={`${base}/new`} className="flex h-9 items-center gap-1 rounded-xl bg-white px-3 text-xs font-extrabold text-brand-700 shadow-md transition active:scale-95">
            <Plus className="h-4 w-4" /> New
          </Link>
        }
      >
        <Tabs
          items={[
            { href: base, label: "Latest", active: !tab },
            { href: `${base}?tab=photos`, label: "Photos", active: tab === "photos" },
            { href: `${base}?tab=mine`, label: "My activity", active: tab === "mine" },
          ]}
        />
      </MobileTitle>

      <Link href={`${base}/new`} className="mb-3 flex items-center gap-3 rounded-2xl bg-white p-3 shadow-card ring-1 ring-line/50 transition active:scale-[0.98]">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-violet-500 text-white shadow">
          <MessagesSquare className="h-4 w-4" />
        </span>
        <span className="flex-1 rounded-full bg-slate-100 px-3.5 py-2 text-sm text-slate-500">Start a discussion, {member.name.split(" ")[0]}…</span>
      </Link>

      <div className="space-y-3">
        {pg.items.length === 0 && (
          <div className="flex flex-col items-center gap-2 rounded-2xl bg-white p-8 text-center text-sm text-muted shadow-card">
            <MessagesSquare className="h-8 w-8 text-slate-300" />
            {tab === "mine" ? "You haven't posted yet." : "No discussions yet. Start the first one!"}
          </div>
        )}
        {pg.items.map((t) => (
          <article key={t.id} className={`overflow-hidden rounded-2xl bg-white shadow-card ring-1 ${t.pinned ? "ring-amber-200" : "ring-line/50"}`}>
            <Link href={`${base}/${t.id}`} className="block p-3.5 pb-2 transition active:bg-slate-50">
              <div className="flex items-center gap-2.5">
                <Avatar src={thumbUrl(photoOf(t), 36)} name={t.authorName} size={36} />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 truncate text-[13px] font-bold text-navy-900">
                    <span className="truncate">{t.authorName}</span> {t.orgUserId && <AdminTag />}
                  </p>
                  <p className="text-[11px] text-muted">{timeAgo(t.createdAt)}</p>
                </div>
                {t.pinned && (
                  <span className="flex items-center gap-0.5 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                    <Pin className="h-3 w-3" /> Pinned
                  </span>
                )}
                {t.locked && <Lock className="h-3.5 w-3.5 text-slate-400" aria-label="Locked" />}
              </div>
              <h3 className="mt-2.5 text-[15px] font-extrabold leading-snug text-navy-900 [overflow-wrap:anywhere]">
                <NewDot show={fresh.has(t.id)} />
                {t.title}
              </h3>
              <p className="mt-0.5 line-clamp-3 whitespace-pre-line text-[13px] text-slate-600 [overflow-wrap:anywhere]">{t.body}</p>
              {t.images.length > 0 && <PhotoGrid ids={t.images.map((i) => i.fileId)} small inLink className="mt-2.5" />}
            </Link>
            <div className="flex items-center gap-2 border-t border-line/60 px-3.5 py-2">
              <LikeButton liked={t.likes.length > 0} count={t._count.likes} action={toggleForumLike.bind(null, slug, t.id)} size="sm" />
              <Link href={`${base}/${t.id}#replies`} className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600">
                <MessageCircle className="h-3.5 w-3.5" /> {t._count.replies || "Reply"}
              </Link>
            </div>
          </article>
        ))}
      </div>
      {pg.total > pg.size && <Pagination base={base} params={q} total={pg.total} page={pg.page} size={pg.size} noun="discussions" />}
    </>
  );
}
