import { redirect } from "next/navigation";
import { MobileShell } from "@/components/mobile-shell";
import { LiveContent } from "@/components/new-content";
import { requireMember } from "@/lib/auth/session";
import { memberLive } from "@/lib/notifications";
import { fileUrl } from "@/lib/storage";

export default async function PwaLayout({ children, params }: LayoutProps<"/o/[slug]/app">) {
  const { slug } = await params;
  const { org, member } = await requireMember(slug);
  if (member.mustChangePin) redirect(`/o/${slug}/app/pin`);
  return (
    <LiveContent url={`/o/${slug}/app/new-content`} initial={await memberLive(org, member)}>
      <MobileShell base={`/o/${slug}/app`} orgName={org.name} logo={fileUrl(org.logoFileId)} notifyScope={`member-${org.id}-${member.id}`}>
        {children}
      </MobileShell>
    </LiveContent>
  );
}
