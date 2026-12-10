import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { MobileShell } from "@/components/mobile-shell";
import { requireMember } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { addDays, todayUTC } from "@/lib/format";
import { noticeWhere } from "@/lib/member-data";
import { fileUrl } from "@/lib/storage";

export async function generateMetadata({ params }: LayoutProps<"/o/[slug]/app">): Promise<Metadata> {
  const { slug } = await params;
  return { manifest: `/o/${slug}/manifest.webmanifest`, appleWebApp: { capable: true, title: "Member App", statusBarStyle: "default" } };
}

export default async function PwaLayout({ children, params }: LayoutProps<"/o/[slug]/app">) {
  const { slug } = await params;
  const { org, member } = await requireMember(slug);
  if (member.mustChangePin) redirect(`/o/${slug}/app/pin`);
  const unread = await db.notice.count({ where: { ...(await noticeWhere(org.id, member)), publishDate: { gte: addDays(todayUTC(), -7), lte: todayUTC() } } });
  return (
    <MobileShell base={`/o/${slug}/app`} orgName={org.name} logo={fileUrl(org.logoFileId)} unread={unread}>
      {children}
    </MobileShell>
  );
}
