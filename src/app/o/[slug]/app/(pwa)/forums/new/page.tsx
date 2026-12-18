import { ThreadForm } from "@/components/forum-forms";
import { MobileTitle } from "@/components/mobile-shell";
import { requireMember } from "@/lib/auth/session";
import { memberStartThread } from "@/server/forums";

export const metadata = { title: "New Discussion" };

export default async function NewMemberThread({ params }: PageProps<"/o/[slug]/app/forums/new">) {
  const { slug } = await params;
  await requireMember(slug);
  return (
    <>
      <MobileTitle title="New Discussion" back={`/o/${slug}/app/forums`} subtitle="Visible to all club members" />
      <div className="rounded-2xl bg-white p-4 shadow-card ring-1 ring-line/50">
        <ThreadForm action={memberStartThread.bind(null, slug)} app />
      </div>
      <p className="mt-3 px-2 text-center text-[11px] text-muted">Be kind and respectful. Club admins can remove posts that break the rules.</p>
    </>
  );
}
